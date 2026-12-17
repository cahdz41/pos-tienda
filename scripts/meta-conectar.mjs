#!/usr/bin/env node
// Conecta el reporte semanal con Meta (anuncios, página de Facebook e Instagram), solo lectura.
// Se corre UNA vez en el servidor:
//
//   node scripts/meta-conectar.mjs [ruta-del-archivo]
//
// Pide el token del "usuario del sistema" (no se ve al pegarlo), muestra qué cuenta de anuncios,
// página e Instagram puede ver, deja escoger, prueba y guarda todo en el archivo (permiso 600).
// Ruta por defecto: /etc/chocholand/meta-reporte.json (la que lee src/lib/metaDatos.ts).

import { writeFile, chmod } from 'node:fs/promises'
import readline from 'node:readline'

const RUTA = process.argv[2] || '/etc/chocholand/meta-reporte.json'
const VERSION = 'v23.0'

function preguntar(texto, { oculto = false } = {}) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (oculto) rl._writeToOutput = s => { if (s.includes(texto)) rl.output.write(s) }
    rl.question(texto, r => {
      rl.close()
      if (oculto) process.stdout.write('\n')
      resolve(r.trim())
    })
  })
}

const limpiar = v => v.trim().replace(/^["']+|["',]+$/g, '').trim()

async function graph(token, ruta, params = {}) {
  const r = await fetch(`https://graph.facebook.com/${VERSION}/${ruta}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const j = await r.json()
  if (!r.ok || j.error) throw new Error(j.error?.message || `error ${r.status}`)
  return j
}

async function escoger(titulo, opciones, mostrar) {
  if (!opciones.length) {
    console.log(`   (No encontré ${titulo}. Revisa que se lo hayas asignado al usuario del sistema.)`)
    return null
  }
  if (opciones.length === 1) {
    console.log(`   ✓ ${titulo}: ${mostrar(opciones[0])}`)
    return opciones[0]
  }
  console.log(`   Encontré varias opciones de ${titulo}:`)
  opciones.forEach((o, i) => console.log(`     ${i + 1}) ${mostrar(o)}`))
  for (;;) {
    const r = Number(await preguntar(`   Escribe el número de la que quieres (1 a ${opciones.length}) y Enter: `))
    if (r >= 1 && r <= opciones.length) {
      console.log(`   ✓ ${titulo}: ${mostrar(opciones[r - 1])}`)
      return opciones[r - 1]
    }
    console.log('   ✗ Ese número no está en la lista.')
  }
}

async function main() {
  console.log('\n=== Conectar el reporte con Facebook e Instagram (solo lectura) ===\n')

  let token = '', yo = null
  while (!yo) {
    token = limpiar(await preguntar('PASO 1 de 2. Pega el token de Meta (no se verá) y presiona Enter: ', { oculto: true }))
    if (!/^EA[A-Za-z0-9]{20,}$/.test(token)) {
      console.log(`   ✗ Eso no parece un token de Meta (empieza con "EA" y es muy largo; recibí ${token.length} caracteres). Intenta otra vez.\n`)
      continue
    }
    console.log(`   Recibí: ${token.slice(0, 6)}…${token.slice(-4)} (${token.length} caracteres)`)
    try {
      yo = await graph(token, 'me', { fields: 'id,name' })
      console.log(`   ✓ Meta lo aceptó. Conectado como: ${yo.name}\n`)
    } catch (e) {
      console.log(`   ✗ Meta no aceptó el token: ${e.message}\n     Cópialo de nuevo completo e intenta otra vez.\n`)
    }
  }

  console.log('PASO 2 de 2. Buscando tus cuentas…')
  const cuentas = (await graph(token, 'me/adaccounts', { fields: 'id,name,account_status', limit: '50' }).catch(e => {
    console.log(`   ✗ No pude leer cuentas de anuncios: ${e.message}`); return { data: [] }
  })).data ?? []
  const cuenta = await escoger('cuenta de anuncios', cuentas, c => `${c.name} (${c.id})`)

  const paginas = (await graph(token, 'me/accounts', { fields: 'id,name,instagram_business_account{id,username}', limit: '50' }).catch(e => {
    console.log(`   ✗ No pude leer páginas: ${e.message}`); return { data: [] }
  })).data ?? []
  const pagina = await escoger('página de Facebook', paginas, p => p.name)
  const ig = pagina?.instagram_business_account ?? null
  console.log(ig
    ? `   ✓ Instagram: @${ig.username}`
    : '   (Esa página no tiene Instagram de empresa conectado; el reporte no traerá Instagram.)')

  if (!cuenta && !pagina) throw new Error('No encontré ni cuenta de anuncios ni página. Revisa los activos asignados y vuelve a correrlo.')

  console.log('\nProbando…')
  if (cuenta) {
    try {
      const j = await graph(token, `${cuenta.id}/insights`, { fields: 'spend,reach', date_preset: 'last_7d' })
      const f = j.data?.[0]
      console.log(`   Anuncios OK: últimos 7 días gastaste $${Number(f?.spend ?? 0).toFixed(0)} y llegaste a ${f?.reach ?? 0} personas.`)
    } catch (e) { console.log(`   Anuncios FALLÓ: ${e.message}`) }
  }
  if (pagina) {
    try {
      const j = await graph(token, pagina.id, { fields: 'followers_count,fan_count' })
      console.log(`   Facebook OK: ${j.followers_count ?? j.fan_count ?? 0} seguidores.`)
    } catch (e) { console.log(`   Facebook FALLÓ: ${e.message}`) }
  }
  if (ig) {
    try {
      const j = await graph(token, ig.id, { fields: 'followers_count' })
      console.log(`   Instagram OK: ${j.followers_count ?? 0} seguidores.`)
    } catch (e) { console.log(`   Instagram FALLÓ: ${e.message}`) }
  }

  const datos = { token, cuenta_anuncios_id: cuenta?.id, pagina_id: pagina?.id, instagram_id: ig?.id }
  await writeFile(RUTA, JSON.stringify(datos, null, 2) + '\n', { mode: 0o600 })
  await chmod(RUTA, 0o600)
  console.log(`\nListo: acceso guardado en ${RUTA}`)
}

main().catch(e => {
  console.error(`\nNo se pudo: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
