// Recepción de mercancía: decide a qué variante del catálogo corresponde lo que
// la IA leyó en una foto. Lógica pura (sin red ni base de datos) para probarla.
import { rankVoiceProductMatches } from './voiceProductMatch.ts'
import { removeAccents } from './voiceNormalize.ts'

export interface VarianteCatalogo {
  id: string
  product_id: string
  name: string
  flavor: string | null
  barcode: string
  stock: number
}

export interface LecturaFoto {
  marca: string
  producto: string
  tamano: string | null
  sabor: string | null
  /** true solo si el sabor se lee completo en la etiqueta */
  saborLegible: boolean
  /** Producto y sabor de tu catálogo que eligió la IA, si eligió alguno */
  productId?: string | null
  variantId?: string | null
}

export type Resolucion =
  | { estado: 'listo'; variante: VarianteCatalogo }
  | { estado: 'preguntar_sabor'; productId: string; nombre: string; opciones: VarianteCatalogo[]; sugerida: VarianteCatalogo | null }
  | { estado: 'elegir_producto'; opciones: { productId: string; nombre: string }[] }
  | { estado: 'pendiente'; motivo: 'producto_no_encontrado' | 'sabor_no_encontrado'; productId: string | null }

const MIN_PRODUCTO = 0.72
const MARGEN_PRODUCTO = 0.08

// Español -> inglés, porque las etiquetas vienen en inglés y tú hablas en español.
const SINONIMOS: [RegExp, string][] = [
  [/\b(chocolate|choco)\b/g, 'chocolate'], [/\bvainilla\b/g, 'vanilla'], [/\bfresa\b/g, 'strawberry'],
  [/\bgalletas?\b/g, 'cookies'], [/\bcrema\b/g, 'cream'], [/\b(ponche|punch) (de )?frutas\b/g, 'fruit punch'],
  [/\bnaranja\b/g, 'orange'], [/\buva\b/g, 'grape'], [/\bsandia\b/g, 'watermelon'], [/\blimon\b/g, 'lemon'],
  [/\bmango\b/g, 'mango'], [/\bpina\b/g, 'pineapple'], [/\bplatano\b/g, 'banana'], [/\bcafe\b/g, 'coffee'],
  [/\b(sin sabor|natural)\b/g, 'unflavored'], [/\bmalteada\b/g, 'milkshake'], [/\bhawaiana?\b/g, 'hawaiian'],
  [/\bgomitas?\b/g, 'gummy'], [/\bacid[ao]s?\b/g, 'sour'], [/\bmanzana\b/g, 'apple'], [/\bcereza\b/g, 'cherry'],
  [/\b(frambuesa azul|mora azul)\b/g, 'blue raspberry'], [/\b(lichi|litchi|lichee|lychi)\b/g, 'lychee'],
  [/\bmaracuya\b/g, 'passion fruit'], [/\bfrutos rojos\b/g, 'berry'], [/\bcoco\b/g, 'coconut'], [/\bmenta\b/g, 'mint'],
]

function palabrasSabor(texto: string): string[] {
  let t = removeAccents(texto.toLowerCase())
  for (const [re, en] of SINONIMOS) t = t.replace(re, en)
  return [...new Set(t.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(p => p && !['de', 'con', 'y', 'and', 'sabor', 'flavor', 'the', 'es'].includes(p)))]
}

function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = fila[0]; fila[0] = i
    for (let j = 1; j <= b.length; j++) { const arriba = fila[j]; fila[j] = a[i - 1] === b[j - 1] ? diag : Math.min(diag, arriba, fila[j - 1]) + 1; diag = arriba }
  }
  return fila[b.length]
}
/** Palabras iguales o casi iguales ("lychee" ~ "lichee", "cookies" ~ "cookie"). */
const casi = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && distancia(a, b) <= (Math.max(a.length, b.length) >= 7 ? 2 : 1))

/** Devuelve la variante solo si hay UNA ganadora clara; ante empate, null. */
export function buscarSabor(dicho: string, opciones: VarianteCatalogo[]): VarianteCatalogo | null {
  return compararSabor(dicho, opciones).variante
}

/** Como buscarSabor, pero distingue "no está" de "hay varios iguales" (sabores repetidos en el catálogo). */
export function compararSabor(dicho: string, opciones: VarianteCatalogo[]): { variante: VarianteCatalogo | null; ambiguo: boolean } {
  const una = (xs: { v: VarianteCatalogo }[]) => ({ variante: xs.length === 1 ? xs[0].v : null, ambiguo: xs.length > 1 })
  const q = palabrasSabor(dicho)
  if (!q.length) return { variante: null, ambiguo: false }
  const puntos = opciones.map(v => {
    const s = palabrasSabor(v.flavor ?? '')
    const comunes = q.filter(p => s.some(x => casi(p, x))).length
    return { v, exacto: comunes === q.length && comunes === s.length, todas: comunes === q.length, alguna: comunes > 0 }
  })
  const exactos = puntos.filter(x => x.exacto)
  if (exactos.length) return una(exactos)
  // "chocolate" solo vale si un único sabor lo contiene.
  const contienen = puntos.filter(x => x.todas)
  if (contienen.length) return una(contienen)
  // "Lychee Splash" leído contra "Lychee" en tu base: vale si solo un sabor comparte palabra.
  const parecidos = puntos.filter(x => x.alguna)
  if (q.length > 3 || !parecidos.length) return { variante: null, ambiguo: false }
  return una(parecidos)
}

/** Todas las palabras del sabor leído están en el sabor del catálogo (tolerando una letra). */
function saborCompleto(leido: string, catalogo: string | null): boolean {
  const q = palabrasSabor(leido), c = palabrasSabor(catalogo ?? '')
  return q.length > 0 && q.every(p => c.some(x => casi(p, x)))
}

/** ¿El tamaño leído contradice al del catálogo? (2kg contra 5lbs) */
function tamanoContradice(leido: string | null, nombre: string): boolean {
  const gramos = (t: string): number[] => [...t.toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*(kg|kilos?|lbs?|libras?|gr?s?|g)\b/g)]
    .map(m => Number(m[1]) * (m[2].startsWith('k') ? 1000 : m[2].startsWith('l') ? 453.6 : 1))
  const a = gramos(leido ?? ''), b = gramos(nombre)
  return a.length > 0 && b.length > 0 && !a.some(x => b.some(y => Math.abs(x - y) / y < 0.04))
}

const palabrasNombre = (t: string) => removeAccents(t.toLowerCase()).split(/[^a-z0-9]+/).filter(w => w.length >= 3)
const compacto = (t: string) => removeAccents(t.toLowerCase()).replace(/[^a-z0-9]/g, '')

/** Qué tan parecido es lo leído a un producto: prueba varias formas y se queda con la mejor. */
export function puntuar(l: LecturaFoto, productos: { id: string; name: string; flavor: null; stock: number }[]) {
  const puntos = new Map<string, number>()
  const consultas = [`${l.marca} ${l.producto}`, l.producto, `${l.marca} ${l.producto} ${l.tamano ?? ''}`].filter(q => q.trim())
  for (const q of consultas) {
    for (const m of rankVoiceProductMatches(q, productos, 8)) puntos.set(m.item.id, Math.max(puntos.get(m.item.id) ?? 0, m.score))
  }
  // Nombres pegados o separados: "NanoWhey" = "Nano Whey". Palabras de más ("Performance") no estorban.
  const palabras = removeAccents(l.producto.toLowerCase()).split(/[^a-z0-9]+/).filter(p => p.length >= 4)
  // Palabras que casi todas las marcas comparten no identifican a ninguna ("SPORTS", "NUTRITION").
  const GENERICAS = /\b(sports?|nutrition|nutricion|labs?|laboratories|pharma|premium|gourmet|supplements?|suplementos|whey|protein|proteina|the|inc|co)\b/g
  const marca = compacto(removeAccents(l.marca.toLowerCase()).replace(GENERICAS, ' '))
  for (const p of productos) {
    const nombre = compacto(p.name)
    const clave = palabras.filter(w => nombre.includes(w)).length
    if (compacto(l.producto).length >= 5 && nombre.includes(compacto(l.producto))) puntos.set(p.id, Math.max(puntos.get(p.id) ?? 0, 0.9))
    else if (clave > 0 && clave >= Math.ceil(palabras.length / 2) && (!marca || nombre.includes(marca.slice(0, 5)))) {
      puntos.set(p.id, Math.max(puntos.get(p.id) ?? 0, 0.75 + 0.05 * clave))
    }
  }
  // La marca manda: si la marca leída aparece en el nombre (o se parece a la del catálogo), solo esos compiten.
  const conMarca = (n: string) => {
    const c = compacto(n), m = compacto(n.split(' - ')[0] ?? '')
    return marca.length >= 3 && (c.includes(marca) || (m.length >= 3 && (marca.includes(m) || casi(marca, m))))
  }
  const leidas = new Set(removeAccents(`${l.marca} ${l.producto} ${l.tamano ?? ''}`.toLowerCase()).split(/[^a-z0-9.]+/).filter(Boolean))
  const leidasCompacto = compacto(`${l.marca} ${l.producto}`)
  const RUIDO = /^(\d+(\.\d+)?(lbs?|kg|g|gr|serv|servings|caps|tabs|ml|oz|pza)?|lbs?|kg|serv|servings|pre|workout|preworkout|protein|proteina|de|con|y|the)$/
  const sobrantes = (n: string) => removeAccents(n.split(' - ').slice(1).join(' ').toLowerCase()).split(/[^a-z0-9.]+/)
    .filter(w => w.length >= 3 && !RUIDO.test(w) && !leidas.has(w) && !leidasCompacto.includes(w) && ![...leidas].some(x => x.length >= 4 && casi(x, w))).length
  let lista = [...puntos].map(([id, score]) => {
    const p = productos.find(x => x.id === id)!
    const extra = sobrantes(p.name)
    return { id, score: score - Math.min(0.15, 0.05 * extra), marca: conMarca(p.name), extra }
  })
  if (lista.some(x => x.marca)) lista = lista.filter(x => x.marca)
  // Si la marca coincide pero el nombre no entró al ranking ("Nano Whey" contra "NanoWhey"), se compara pegado.
  for (const p of productos) {
    if (lista.some(x => x.id === p.id) || !conMarca(p.name)) continue
    const resto = compacto(p.name.split(' - ').slice(1).join(' ')).replace(/\d.*$/, '')
    if (resto.length >= 4 && compacto(l.producto).includes(resto)) { const extra = sobrantes(p.name); lista.push({ id: p.id, score: 0.8 - Math.min(0.15, 0.05 * extra), marca: true, extra }) }
  }
  return lista.map(({ id, score, extra, marca: m }) => ({ id, score, extra, marca: m })).sort((a, b) => b.score - a.score)
}

/**
 * El mismo producto a veces está dado de alta dos veces con nombre casi igual
 * ("Raw - Cbum Essential 30serv" y "RAW - CBUM Essential Pre-Workout 30 serv").
 * Busca el sabor en esos gemelos; solo acepta si hay uno solo.
 */
function enGemelos(sabor: string, productId: string, catalogo: VarianteCatalogo[]): VarianteCatalogo | null {
  const base = catalogo.find(v => v.product_id === productId)
  if (!base) return null
  const pal = (t: string) => new Set(removeAccents(t.toLowerCase()).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !['pre', 'workout', 'serv', 'servings', 'proteina', 'protein'].includes(w)))
  const mias = pal(base.name)
  if (!mias.size) return null
  const gemelos = catalogo.filter(v => {
    if (v.product_id === productId || tamanoContradice(base.name, v.name)) return false
    const suyas = pal(v.name)
    const comunes = [...mias].filter(w => suyas.has(w)).length
    return comunes >= Math.max(2, Math.ceil(Math.min(mias.size, suyas.size) * 0.75))
  })
  return gemelos.length ? buscarSabor(sabor, gemelos) : null
}

export function resolverLectura(l: LecturaFoto, catalogo: VarianteCatalogo[]): Resolucion {
  const grupos = new Map<string, VarianteCatalogo[]>()
  for (const v of catalogo) grupos.set(v.product_id, [...(grupos.get(v.product_id) ?? []), v])
  const productos = [...grupos].filter(([, vs]) => !tamanoContradice(l.tamano, vs[0].name))
    .map(([id, vs]) => ({ id, name: vs[0].name, flavor: null, stock: 0 }))
  const todos = puntuar(l, productos)
  const nombre = (id: string) => grupos.get(id)![0].name
  // Sin marca reconocida no hay "listo": la IA pudo leer un lema ("Born Different") como marca.
  // Se te muestran las opciones más probables, primero las que tienen el sabor leído completo.
  const marcaConocida = todos.some(m => m.marca)
  if (!marcaConocida) {
    const conSabor = (id: string) => (l.sabor && grupos.get(id)!.some(v => saborCompleto(l.sabor!, v.flavor)) ? 1 : 0)
    // Productos de tu catálogo con el sabor leído completo y el tamaño compatible, aunque el nombre no coincida.
    const porSabor = l.sabor ? productos.filter(p => conSabor(p.id) && !todos.some(m => m.id === p.id)).map(p => ({ id: p.id, score: 0.5 })) : []
    const generico = palabrasNombre(l.producto)
    const afin = (id: string) => generico.filter(w => palabrasNombre(nombre(id)).includes(w)).length
    const parecidos = [...todos.filter(m => m.score >= 0.5), ...porSabor]
      .sort((a, b) => conSabor(b.id) - conSabor(a.id) || afin(b.id) - afin(a.id) || b.score - a.score).slice(0, 4)
    return parecidos.length
      ? { estado: 'elegir_producto', opciones: parecidos.map(m => ({ productId: m.id, nombre: nombre(m.id) })) }
      : { estado: 'pendiente', motivo: 'producto_no_encontrado', productId: null }
  }
  const top = todos.filter(m => m.score >= MIN_PRODUCTO)
  if (!top.length) {
    const parecidos = todos.filter(m => m.score >= 0.5).slice(0, 4)
    return parecidos.length
      ? { estado: 'elegir_producto', opciones: parecidos.map(m => ({ productId: m.id, nombre: nombre(m.id) })) }
      : { estado: 'pendiente', motivo: 'producto_no_encontrado', productId: null }
  }
  let cerca = top.filter(m => top[0].score - m.score < MARGEN_PRODUCTO)
  // Empate entre productos parecidos: el sabor leído decide, si solo uno lo tiene.
  if (cerca.length > 1 && l.sabor) {
    // Primero los que tienen el sabor completo ("Triple Chocolate"); si ninguno, los que lo tienen parecido.
    const completo = cerca.filter(m => grupos.get(m.id)!.some(v => saborCompleto(l.sabor!, v.flavor)))
    const conSabor = completo.length ? completo : cerca.filter(m => buscarSabor(l.sabor!, grupos.get(m.id)!) !== null)
    if (conSabor.length) cerca = conSabor
  }
  // Empate sin sabor: gana el único cuyo nombre no tiene palabras de más ("Mutant Whey" sobre "Mutant Hardcore Whey").
  if (cerca.length > 1) {
    const min = Math.min(...cerca.map(m => m.extra))
    const limpios = cerca.filter(m => m.extra === min)
    if (limpios.length === 1 && cerca.some(m => m.extra > min)) cerca = limpios
  }
  if (cerca.length > 1) return { estado: 'elegir_producto', opciones: cerca.slice(0, 4).map(m => ({ productId: m.id, nombre: nombre(m.id) })) }

  const id = cerca[0].id
  const opciones = grupos.get(id)!
  if (opciones.length === 1 && !opciones[0].flavor) return { estado: 'listo', variante: opciones[0] }
  const cmp = l.sabor ? compararSabor(l.sabor, opciones) : { variante: null, ambiguo: false }
  if (l.sabor && l.saborLegible && cmp.variante) return { estado: 'listo', variante: cmp.variante }
  // Solo si el sabor de plano no está en este producto se busca en un registro gemelo.
  if (l.sabor && l.saborLegible && !cmp.ambiguo) {
    const gemelo = enGemelos(l.sabor, id, catalogo)
    if (gemelo) return { estado: 'listo', variante: gemelo }
  }
  return { estado: 'preguntar_sabor', productId: id, nombre: nombre(id), opciones, sugerida: cmp.variante }
}

/** Respuesta hablada a "¿qué sabor es?": coincide con la base o se va a pendientes. */
export function resolverSaborDicho(dicho: string, productId: string, catalogo: VarianteCatalogo[]): Resolucion {
  const v = buscarSabor(dicho, catalogo.filter(x => x.product_id === productId))
  return v ? { estado: 'listo', variante: v } : { estado: 'pendiente', motivo: 'sabor_no_encontrado', productId }
}

/**
 * Usa primero lo que eligió la IA viendo tu catálogo; si no eligió nada,
 * compara nombres (resolverLectura).
 */
export function resolverConCatalogo(l: LecturaFoto, catalogo: VarianteCatalogo[]): Resolucion {
  const opciones = l.productId ? catalogo.filter(v => v.product_id === l.productId) : []
  if (!opciones.length) return resolverLectura(l, catalogo)
  const elegida = l.variantId ? opciones.find(v => v.id === l.variantId) ?? null : null
  if (opciones.length === 1 && !opciones[0].flavor) return { estado: 'listo', variante: opciones[0] }
  if (elegida && l.saborLegible) return { estado: 'listo', variante: elegida }
  if (l.sabor && l.saborLegible && !elegida) {
    const cmp = compararSabor(l.sabor, opciones)
    const porTexto = cmp.variante ?? (cmp.ambiguo ? null : enGemelos(l.sabor, l.productId!, catalogo))
    if (porTexto) return { estado: 'listo', variante: porTexto }
  }
  return {
    estado: 'preguntar_sabor', productId: l.productId!, nombre: opciones[0].name, opciones,
    sugerida: elegida ?? (l.sabor ? buscarSabor(l.sabor, opciones) : null),
  }
}
