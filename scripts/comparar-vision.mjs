// Compara modelos de visión leyendo las fotos de .recepcion-pruebas/
// Uso:  node scripts/comparar-vision.mjs
// La clave de OpenRouter se pide la primera vez y se guarda en
// .env.recepcion.local (git la ignora). No toca la base de datos ni el stock.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENV = join(RAIZ, '.env.recepcion.local')
const FOTOS = join(RAIZ, '.recepcion-pruebas')
const BASE = process.env.OPENROUTER_BASE ?? 'https://openrouter.ai/api/v1'
const MODELOS = ['deepseek/deepseek-v4.1-flash', 'google/gemini-3.1-flash-lite', 'google/gemini-3.5-flash-lite']

// Lo que debería leerse en las fotos: [palabras del producto, palabras del sabor]
const ESPERADO = {
  'foto1.jpg': [['venom', 'sour gummy'], ['psychotic', 'hawaiian orange'], ['collagen', 'fruit punch']],
  'foto2.jpg': [['critical whey', 'chocolate milkshake'], ['venom', 'sour gummy']],
}

const PROMPT = `Eres el lector de etiquetas de una tienda de suplementos. En la foto hay productos recién llegados sobre una mesa.
Lista SOLO los envases que están sobre la mesa en primer plano. Ignora anaqueles, pantallas y vasos.
Lee la etiqueta; no completes con lo que sabes del producto. Si algo no se lee, usa null.
"saborLegible" es true solo si el sabor se lee completo y sin duda. "completo" es false si el envase sale cortado.
Responde solo JSON: {"productos":[{"marca":string|null,"producto":string|null,"tamano":string|null,"sabor":string|null,"saborLegible":boolean,"completo":boolean}]}`

async function obtenerClave() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY
  const m = existsSync(ENV) && readFileSync(ENV, 'utf8').match(/^OPENROUTER_API_KEY=(\S+)/m)
  if (m) return m[1]
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const clave = (await rl.question('Pega tu clave de OpenRouter y presiona Enter: ')).trim()
  rl.close()
  if (!clave.startsWith('sk-or-')) throw new Error('Esa no parece una clave de OpenRouter (empiezan con sk-or-).')
  writeFileSync(ENV, `OPENROUTER_API_KEY=${clave}\n`)
  console.log('Clave guardada en .env.recepcion.local\n')
  return clave
}

async function leer(modelo, foto, clave) {
  const inicio = Date.now()
  const r = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      model: modelo, temperature: 0, max_tokens: 1500, reasoning: { enabled: false },
      messages: [{ role: 'user', content: [
        { type: 'text', text: PROMPT },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${readFileSync(join(FOTOS, foto)).toString('base64')}` } },
      ] }],
    }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error(`${r.status} ${j.error?.message ?? 'sin detalle'}`)
  const texto = j.choices?.[0]?.message?.content ?? ''
  const json = texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1)
  return { productos: JSON.parse(json).productos ?? [], ms: Date.now() - inicio, costo: j.usage?.cost ?? null }
}

const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim()

function calificar(foto, productos) {
  let prod = 0, sabor = 0, inventados = 0
  const esperados = ESPERADO[foto] ?? []
  for (const [p, s] of esperados) {
    const x = productos.find(y => norm(y.producto).includes(p))
    if (!x) continue
    prod++
    if (norm(x.sabor).includes(s)) sabor++
    else if (x.sabor && x.saborLegible) inventados++ // lo peor: equivocarse con seguridad
  }
  return { prod, sabor, inventados, total: esperados.length }
}

const clave = await obtenerClave()
const fotos = readdirSync(FOTOS).filter(f => /\.jpe?g$/i.test(f)).sort()
const resumen = []
const crudo = {}
for (const modelo of MODELOS) {
  const t = { modelo, productos: 0, sabores: 0, 'sabor equivocado con seguridad': 0, total: 0, ms: 0, costo: 0, fallos: 0, ok: 0, sinCosto: 0 }
  console.log(`\n=== ${modelo}`)
  for (const foto of fotos) {
    try {
      const r = await leer(modelo, foto, clave)
      const c = calificar(foto, r.productos)
      t.productos += c.prod; t.sabores += c.sabor; t['sabor equivocado con seguridad'] += c.inventados; t.total += c.total
      t.ms += r.ms; t.ok++
      if (r.costo === null) t.sinCosto++; else t.costo += r.costo
      ;(crudo[modelo] ??= {})[foto] = r
      for (const p of r.productos) console.log(`  ${foto}: ${p.marca ?? '?'} | ${p.producto ?? '?'} | ${p.tamano ?? '-'} | ${p.sabor ?? '?'}${p.saborLegible ? '' : ' (dudoso)'}${p.completo === false ? ' [cortado]' : ''}`)
    } catch (e) {
      t.fallos++; t.total += (ESPERADO[foto] ?? []).length
      console.log(`  ${foto}: FALLÓ - ${e.message}`)
    }
  }
  resumen.push(t)
}
console.log('\n===== RESUMEN =====')
console.table(resumen.map(t => ({
  modelo: t.modelo, productos: `${t.productos}/${t.total}`, sabores: `${t.sabores}/${t.total}`,
  'errores con seguridad': t['sabor equivocado con seguridad'],
  'seg por foto': t.ok ? (t.ms / t.ok / 1000).toFixed(1) : '-',
  'USD por 100 fotos': t.ok && !t.sinCosto ? (t.costo / t.ok * 100).toFixed(4) : '-', fallos: t.fallos,
})))
writeFileSync(join(FOTOS, 'resultado.json'), JSON.stringify({ resumen, crudo }, null, 2))
console.log('Guardado en .recepcion-pruebas/resultado.json')
