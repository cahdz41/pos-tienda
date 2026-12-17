#!/usr/bin/env node
// Conecta el reporte semanal con la cuenta de Google del dueño (solo lectura de Analytics y
// Search Console). Se corre UNA vez en el servidor:
//
//   node scripts/google-conectar.mjs [ruta-del-archivo]
//
// Pide el "ID de cliente" y el "Secreto del cliente" (el secreto no se ve al pegarlo), muestra una
// liga para autorizar con tu cuenta de Google y luego pide que pegues la dirección a la que te
// mandó Google. Prueba Analytics y Search Console y guarda el acceso en el archivo (permiso 600).
// Ruta por defecto: /etc/chocholand/google-reporte.json (la de GOOGLE_CREDENCIALES_ARCHIVO).

import { createHash, randomBytes } from 'node:crypto'
import { copyFile, readFile, writeFile, chmod } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import readline from 'node:readline'

const RUTA = process.argv[2] || '/etc/chocholand/google-reporte.json'
const PROPIEDAD_GA = process.env.GA4_PROPERTY_ID || '567618187'
const SITIO = process.env.SEARCH_CONSOLE_SITIO || 'sc-domain:chocholand.cloud'
const REGRESO = 'http://127.0.0.1:8765'
const ALCANCES = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'https://www.googleapis.com/auth/webmasters.readonly',
].join(' ')

function preguntar(texto, { oculto = false } = {}) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (oculto) {
      rl._writeToOutput = s => { if (s.includes(texto)) rl.output.write(s) }
    }
    rl.question(texto, r => {
      rl.close()
      if (oculto) process.stdout.write('\n')
      resolve(r.trim())
    })
  })
}

const b64url = b => Buffer.from(b).toString('base64url')

// Quita comillas, comas y espacios que se cuelan al copiar del JSON ("client_id": "…",).
const limpiar = v => v.trim().replace(/^"?(client_id|client_secret)"?\s*:\s*/, '').replace(/^["']+|["',]+$/g, '').trim()

async function pedirConfirmado({ texto, oculto = false, valido, error, mostrar }) {
  for (;;) {
    const v = limpiar(await preguntar(texto, { oculto }))
    if (!valido(v)) { console.log(`   ✗ ${error}\n`); continue }
    console.log(`   Recibí: ${mostrar(v)}`)
    const ok = (await preguntar('   ¿Se pegó bien? Escribe s (sí) o n (no) y Enter: ')).toLowerCase()
    if (ok.startsWith('s')) { console.log('   ✓ Guardado.\n'); return v }
    console.log('   Va de nuevo.\n')
  }
}

async function main() {
  console.log('\n=== Conectar el reporte con tu cuenta de Google (solo lectura) ===\n')
  const client_id = await pedirConfirmado({
    texto: 'PASO 1 de 3. Pega el ID de cliente (client_id) y presiona Enter: ',
    valido: v => v.endsWith('.apps.googleusercontent.com'),
    error: 'Eso no parece el ID de cliente: debe terminar en .apps.googleusercontent.com. Intenta otra vez.',
    mostrar: v => v,
  })
  const client_secret = await pedirConfirmado({
    texto: 'PASO 2 de 3. Pega el Secreto del cliente (client_secret; no se verá) y presiona Enter: ',
    oculto: true,
    valido: v => v.length >= 20 && !/\s/.test(v),
    error: 'El secreto quedó vacío, incompleto o con espacios. Intenta otra vez.',
    mostrar: v => `${v.slice(0, 7)}…${v.slice(-3)} (${v.length} caracteres)`,
  })

  const verificador = b64url(randomBytes(32))
  const reto = b64url(createHash('sha256').update(verificador).digest())
  const liga = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id,
    redirect_uri: REGRESO,
    response_type: 'code',
    scope: ALCANCES,
    access_type: 'offline',
    prompt: 'consent',
    code_challenge: reto,
    code_challenge_method: 'S256',
  })
  console.log('\nAhora abre esta liga en tu computadora o celular y entra con tu cuenta de Google:\n')
  console.log(liga)
  console.log('\n   Al final el navegador mostrará "No se puede acceder a este sitio". Es normal.')
  console.log('   Copia la dirección COMPLETA de arriba (empieza con http://127.0.0.1:8765/?...).\n')
  let codigo = ''
  while (!codigo) {
    const pegado = limpiar(await preguntar('PASO 3 de 3. Pega aquí esa dirección y presiona Enter: '))
    try {
      const u = new URL(pegado)
      if (u.searchParams.get('error')) throw new Error(`Google respondió: ${u.searchParams.get('error')}`)
      codigo = u.searchParams.get('code') || ''
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Google respondió')) throw e
    }
    if (!codigo) console.log('   ✗ No encontré el código en esa dirección. Cópiala completa (empieza con http://127.0.0.1:8765/?) e intenta otra vez.\n')
  }
  console.log('   ✓ Dirección recibida, tiene el código de Google.')

  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: codigo,
      client_id,
      client_secret,
      redirect_uri: REGRESO,
      code_verifier: verificador,
    }),
  })
  const t = await r.json()
  if (!r.ok || !t.access_token) throw new Error(`Google no dio acceso: ${t.error_description || t.error || r.status}`)
  if (!t.refresh_token) {
    throw new Error('Google no dio acceso permanente. Quita el acceso en myaccount.google.com/permissions y repite.')
  }

  console.log('\nProbando…')
  const auth = { Authorization: `Bearer ${t.access_token}`, 'Content-Type': 'application/json' }
  const ga = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPIEDAD_GA}:runReport`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ dateRanges: [{ startDate: '7daysAgo', endDate: 'yesterday' }], metrics: [{ name: 'totalUsers' }] }),
  }).then(async x => ({ ok: x.ok, j: await x.json() }))
  console.log(ga.ok
    ? `   Analytics OK: ${ga.j.rows?.[0]?.metricValues?.[0]?.value ?? 0} visitantes en los últimos 7 días.`
    : `   Analytics FALLÓ: ${ga.j.error?.message ?? 'sin detalle'}`)
  const sc = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITIO)}/searchAnalytics/query`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ startDate: fecha(-10), endDate: fecha(-3) }),
  }).then(async x => ({ ok: x.ok, j: await x.json() }))
  console.log(sc.ok
    ? `   Search Console OK: ${sc.j.rows?.[0]?.clicks ?? 0} clics y ${sc.j.rows?.[0]?.impressions ?? 0} apariciones en Google.`
    : `   Search Console FALLÓ: ${sc.j.error?.message ?? 'sin detalle'}`)

  if (existsSync(RUTA)) {
    const anterior = JSON.parse(await readFile(RUTA, 'utf8').catch(() => '{}'))
    if (anterior.type === 'service_account') {
      await copyFile(RUTA, `${RUTA}.robot.bak`)
      await chmod(`${RUTA}.robot.bak`, 0o600)
    }
  }
  const datos = { type: 'authorized_user', client_id, client_secret, refresh_token: t.refresh_token }
  await writeFile(RUTA, JSON.stringify(datos, null, 2) + '\n', { mode: 0o600 })
  await chmod(RUTA, 0o600)
  console.log(`\nListo: acceso guardado en ${RUTA}`)
  if (!ga.ok || !sc.ok) console.log('Ojo: algo falló arriba; mándale ese mensaje a Claude.')
}

function fecha(dias) {
  return new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
}

main().catch(e => {
  console.error(`\nNo se pudo: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
