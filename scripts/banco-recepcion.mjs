// Banco de pruebas de la Recepción, con tu foto, tu catálogo y la IA reales.
// No toca Supabase, el servidor ni el stock. Uso (PowerShell, en la carpeta del proyecto):
//   node --experimental-strip-types scripts/banco-recepcion.mjs
// Lee: la clave de .env.recepcion.local, las fotos .recepcion-pruebas/*.jpg (con su
// respuesta correcta en .recepcion-pruebas/esperado.json) y el Excel de inventario
// más reciente (en .recepcion-pruebas o en Descargas). Repite cada foto 5 veces.
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import XLSX from 'xlsx'
import { leerFoto, MODELO_VISION } from '../src/lib/recepcionVision.ts'
import { filasDeFoto } from '../src/lib/recepcionBorrador.ts'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const PRUEBAS = join(RAIZ, '.recepcion-pruebas')
const VECES = Number(process.env.VECES || 5)
const MODELO = process.env.MODELO || MODELO_VISION

const clave = process.env.OPENROUTER_API_KEY || readFileSync(join(RAIZ, '.env.recepcion.local'), 'utf8').match(/^OPENROUTER_API_KEY=(\S+)/m)?.[1]
if (!clave) throw new Error('Falta la clave: corre antes scripts/comparar-vision.mjs para guardarla.')

const carpetas = [PRUEBAS, join(homedir(), 'Downloads')].filter(existsSync)
const excel = carpetas.flatMap(c => readdirSync(c).filter(f => /^inventario.*\.xlsx$/i.test(f)).map(f => join(c, f)))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
if (!excel) throw new Error('No encontré el Excel de inventario en Descargas.')
const filasExcel = XLSX.utils.sheet_to_json(XLSX.readFile(excel).Sheets[XLSX.readFile(excel).SheetNames[0]], { header: 1 }).slice(1)
// Misma regla de tu POS: "Marca - Producto - Sabor" (el último tramo es el sabor si hay 2 o más guiones).
const catalogo = filasExcel.filter(r => r[1]).map((r, i) => {
  const n = String(r[1]).trim(), p = n.split(' - ')
  const [prod, sabor] = p.length >= 3 ? [p.slice(0, -1).join(' - '), p.at(-1)] : [n, null]
  return { id: `v${i}`, product_id: prod.toLowerCase(), name: prod, flavor: sabor, barcode: String(r[0] ?? ''), stock: 0 }
})
console.log(`Catálogo: ${catalogo.length} sabores de ${excel}\nModelo: ${MODELO}\n`)

const esperado = JSON.parse(readFileSync(join(PRUEBAS, 'esperado.json'), 'utf8'))
const resumen = []
for (const [foto, lista] of Object.entries(esperado)) {
  const base64 = readFileSync(join(PRUEBAS, foto)).toString('base64')
  for (let vez = 1; vez <= VECES; vez++) {
    const inicio = Date.now()
    let leidos
    try { leidos = await leerFoto({ base64, mime: 'image/jpeg' }, clave, MODELO) }
    catch (e) { console.log(`${foto} #${vez}: FALLÓ ${e.message}`); resumen.push({ foto, vez, fallo: e.message }); continue }
    const { filas, cortados } = filasDeFoto(leidos, 0, catalogo, [], () => Math.random().toString(36))
    const desc = f => {
      const v = catalogo.find(x => x.id === f.variantId)
      return f.estado === 'listo' ? `${v.name} - ${v.flavor}` : f.estado === 'sabor' ? `PREGUNTA SABOR de ${catalogo.find(x => x.product_id === f.productId)?.name}` : f.estado === 'producto' ? 'PREGUNTA PRODUCTO' : 'PENDIENTE'
    }
    const obtenidos = filas.map(f => ({ leido: f.leido, resultado: desc(f), cantidad: f.cantidad }))
    let bien = 0, pregunta = 0, mal = 0
    const usados = new Set()
    for (const e of lista) {
      const i = obtenidos.findIndex((o, k) => !usados.has(k) && (o.resultado === e.correcto || o.resultado === `PREGUNTA SABOR de ${e.producto}`))
      if (i < 0) continue
      usados.add(i)
      if (obtenidos[i].resultado === e.correcto) bien++; else pregunta++
    }
    mal = obtenidos.filter((o, k) => !usados.has(k) && !o.resultado.startsWith('PREGUNTA') && o.resultado !== 'PENDIENTE').length
    const faltan = lista.length - bien - pregunta
    console.log(`${foto} #${vez} (${((Date.now() - inicio) / 1000).toFixed(1)} s): ${bien} listos bien, ${pregunta} preguntan, ${faltan} no aparecen, ${mal} ERRORES${cortados ? `, ${cortados} cortados` : ''}`)
    for (const o of obtenidos) console.log(`     se leyó "${o.leido}"  →  ${o.resultado}${o.cantidad !== '1' ? ` (x${o.cantidad})` : ''}`)
    resumen.push({ foto, vez, bien, pregunta, faltan, mal, cortados, obtenidos, leidos })
  }
}
const ok = resumen.filter(r => !r.fallo)
const total = k => ok.reduce((s, r) => s + r[k], 0)
console.log(`\nTOTAL (${ok.length} lecturas): ${total('bien')} listos bien, ${total('pregunta')} preguntan, ${total('faltan')} no aparecen, ${total('mal')} errores`)
writeFileSync(join(PRUEBAS, 'banco.json'), JSON.stringify(resumen, null, 2))
console.log('Detalle guardado en .recepcion-pruebas/banco.json')
