// Sugerencias para enlazar tus sabores (nombres propios de chocholand) con los de TSN,
// para usar la foto por sabor de TSN. La computadora solo SUGIERE: el dueño confirma.
// Funciones puras: se prueban en tests/enlaceTsn.test.mjs.
//
// Tus nombres:  "Insane Labz - Psychotic Gold 35serv"  + sabor "Uva"
// TSN:          "INSANE LABZ. PSYCHOTIC GOLD, 35 SERV., 190-204 GR. SABOR: GRAPE"

export interface ProductoTsnFoto {
  id: string
  nombre: string
  marca: string | null
  foto_url: string | null
}

export interface SugerenciaTsn {
  id: string
  nombre: string
  sabor: string
  foto_url: string | null
  /** 0 a 100: qué tan parecido es (producto + sabor). */
  puntos: number
}

// ── Texto ────────────────────────────────────────────────────────────────────

export const normalizar = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9.]+/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim()

// Palabras que no ayudan a distinguir un producto de otro.
const RELLENO = new Set(('serv servs servings serving lb lbs libras gr grs gramos g kg oz floz ml lt caps capsulas capsules tabs tablets '
  + 'pre workout preworkout prework pre-workout protein proteina the and de del con y x pza pzas pz pack edicion edition version '
  + 'n w with sabor flavor').split(' '))

// Español → inglés para sabores (TSN escribe casi todo en inglés).
const SABORES: [RegExp, string][] = [
  [/\bponche de frutas?\b/g, 'fruit punch'], [/\bponche\b/g, 'fruit punch'], [/\bmora azul\b/g, 'blue raspberry'],
  [/\bblue raz+\b/g, 'blue raspberry'], [/\bfrutos rojos\b/g, 'berry'], [/\bsin sabor\b/g, 'unflavored'], [/\bnatural\b/g, 'unflavored'],
  [/\bmantequilla de (mani|cacahuate)\b/g, 'peanut butter'], [/\bcrema de cacahuate\b/g, 'peanut butter'],
  [/\buvas?\b/g, 'grape'], [/\bfresas?\b/g, 'strawberry'], [/\bsandia\b/g, 'watermelon'], [/\bvainilla\b/g, 'vanilla'],
  [/\blimon\b/g, 'lemon'], [/\bnaranja\b/g, 'orange'], [/\bpina\b/g, 'pineapple'], [/\bcereza\b/g, 'cherry'],
  [/\bmanzana\b/g, 'apple'], [/\bverde\b/g, 'green'], [/\bdurazno\b/g, 'peach'], [/\bcoco\b/g, 'coconut'],
  [/\bgalletas?\b/g, 'cookies'], [/\bcookie\b/g, 'cookies'], [/\bcacahuate\b/g, 'peanut'], [/\bmani\b/g, 'peanut'],
  [/\bcrema\b/g, 'cream'], [/\bplatano\b/g, 'banana'], [/\bmoka\b/g, 'mocha'], [/\bcapuchino\b/g, 'cappuccino'],
  [/\bframbuesa\b/g, 'raspberry'], [/\bmora\b/g, 'berry'], [/\bchurros\b/g, 'churro'], [/\bcanela\b/g, 'cinnamon'],
  [/\bpastel de cumpleanos\b/g, 'birthday cake'], [/\bpastel\b/g, 'cake'], [/\bpanque\b/g, 'cake'],
]

const traducirSabor = (s: string) => SABORES.reduce((t, [re, en]) => t.replace(re, en), ` ${normalizar(s)} `).trim()

const palabras = (s: string) => s.split(' ').filter(p => p.length > 1 && !RELLENO.has(p) && !/^\d/.test(p))

/** Distancia de edición (para faltas de ortografía: "Dragaon" ≈ "Dragon"). */
function distancia(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

/** ¿La palabra aparece en el otro texto? Tolera pegados ("iso phorm"/"isophorm") y una letra de diferencia. */
function aparece(p: string, otras: string[], otroPegado: string): boolean {
  if (otras.includes(p)) return true
  if (p.length >= 4 && otroPegado.includes(p)) return true
  if (p.length >= 5) return otras.some(o => o.length >= 5 && distancia(p, o) <= 1)
  return false
}

/** Parecido 0..1 entre dos listas de palabras (promedio de lo que encuentra cada una en la otra). */
function parecido(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const pegadoA = a.join(''), pegadoB = b.join('')
  const enB = a.filter(p => aparece(p, b, pegadoB)).length / a.length
  const enA = b.filter(p => aparece(p, a, pegadoA)).length / b.length
  return (enA + enB) / 2
}

// Marcas que se escriben muy distinto en tu sistema y en TSN.
const MARCAS_IGUALES: [string, string][] = [
  ['on', 'optimumnutrition'], ['raw', 'rawbum'], ['redcon', 'redcon1'], ['redcont1', 'redcon1'], ['bpisport', 'bpisports'],
  ['gatsports', 'gatsport'], ['insanelabs', 'insanelabz'], ['condemned', 'condemnedlabz'], ['hl', 'hlpharma'],
]

function mismaMarca(a: string, b: string): boolean {
  const x = normalizar(a).replace(/[^a-z0-9]/g, ''), y = normalizar(b).replace(/[^a-z0-9]/g, '')
  if (!x || !y) return false
  if (x === y || (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x)))) return true
  if (x.length >= 5 && distancia(x, y) <= 1) return true
  return MARCAS_IGUALES.some(([m1, m2]) => (x === m1 && y.startsWith(m2)) || (y === m1 && x.startsWith(m2)))
}

const numeros = (s: string) => new Set((normalizar(s).match(/\d+(?:\.\d+)?(?=\s*(?:lbs?|serv|gr|g|kg|caps|tabs|oz|ml)\b)/g) ?? []))

// ── Partes de un nombre ──────────────────────────────────────────────────────

/** "MARCA. PRODUCTO, 35 SERV. SABOR: GRAPE" → partes. */
export function partesTsn(nombre: string, marca: string | null) {
  const [base, ...resto] = nombre.split(/\s+SABOR:\s*/i)
  const sabor = resto.join(' ').trim()
  const punto = base.indexOf('. ')
  return { marca: marca ?? (punto > 0 ? base.slice(0, punto) : ''), producto: punto > 0 ? base.slice(punto + 2) : base, sabor }
}

/** "Marca - Producto 5lbs" → partes (la marca de la columna brand si viene). */
export function partesLocal(nombre: string, marca: string | null) {
  const guion = nombre.indexOf(' - ')
  return {
    marca: guion > 0 ? nombre.slice(0, guion) : (marca ?? ''),
    producto: guion > 0 ? nombre.slice(guion + 3) : nombre,
  }
}

// ── Sugerencias ──────────────────────────────────────────────────────────────

interface TsnPreparado {
  p: ProductoTsnFoto
  base: string
  marca: string
  producto: string[]
  sabor: string
  saborPalabras: string[]
  numeros: Set<string>
}

/** Prepara el catálogo de TSN una vez (para no normalizar en cada comparación). */
export function prepararTsn(productos: ProductoTsnFoto[]): TsnPreparado[] {
  return productos.map(p => {
    const partes = partesTsn(p.nombre, p.marca)
    return {
      p,
      base: p.nombre.split(/\s+SABOR:/i)[0],
      marca: partes.marca,
      producto: palabras(normalizar(partes.producto)),
      sabor: partes.sabor,
      saborPalabras: palabras(traducirSabor(partes.sabor)),
      numeros: numeros(partes.producto),
    }
  })
}

/** Qué tan parecido es tu producto (sin sabor) a cada producto base de TSN. 0..1 */
function puntosProducto(local: { marca: string; producto: string[]; numeros: Set<string> }, t: TsnPreparado): number {
  let s = parecido(local.producto, t.producto)
  if (s === 0) return 0
  if ([...local.numeros].some(n => t.numeros.has(n))) s += 0.1
  if (!mismaMarca(local.marca, t.marca)) s *= 0.5
  return Math.min(1, s)
}

const SIN_SABOR = /^(|varios|surtido|unico|n a|na|sin sabor)$/

/** Qué tan parecido es tu sabor al de TSN. 0..1 (null = no hay sabor que comparar). */
function puntosSabor(saborLocal: string | null, t: TsnPreparado): number | null {
  const local = palabras(traducirSabor(saborLocal ?? ''))
  if (SIN_SABOR.test(normalizar(saborLocal)) || !local.length) return null
  if (!t.saborPalabras.length) return 0.3
  return parecido(local, t.saborPalabras)
}

/**
 * Las mejores sugerencias de TSN para cada sabor de un producto tuyo.
 * Devuelve { [id del sabor]: sugerencias } con hasta `cuantas` por sabor, de mejor a peor.
 */
export function sugerenciasTsn(
  local: { nombre: string; marca: string | null; sabores: { id: string; flavor: string | null }[] },
  tsn: TsnPreparado[],
  cuantas = 3,
): Record<string, SugerenciaTsn[]> {
  const partes = partesLocal(local.nombre, local.marca)
  const l = { marca: partes.marca, producto: palabras(normalizar(partes.producto)), numeros: numeros(partes.producto) }

  // Primero el producto (igual para todos tus sabores); solo los candidatos razonables pasan.
  const candidatos = tsn
    .map(t => ({ t, prod: puntosProducto(l, t) }))
    .filter(c => c.prod >= 0.3)

  const resultado: Record<string, SugerenciaTsn[]> = {}
  for (const sabor of local.sabores) {
    resultado[sabor.id] = candidatos
      .map(({ t, prod }) => {
        const sab = puntosSabor(sabor.flavor, t)
        const total = sab === null ? prod * 0.9 : prod * 0.55 + sab * 0.45
        return { t, total }
      })
      .sort((a, b) => b.total - a.total || Number(!!b.t.p.foto_url) - Number(!!a.t.p.foto_url) || a.t.p.nombre.localeCompare(b.t.p.nombre))
      .slice(0, cuantas)
      .map(({ t, total }) => ({ id: t.p.id, nombre: t.base, sabor: t.sabor, foto_url: t.p.foto_url, puntos: Math.round(total * 100) }))
  }
  return resultado
}

/** Búsqueda libre en TSN (cuando ninguna sugerencia es la buena). */
export function buscarEnTsn(texto: string, tsn: TsnPreparado[], cuantas = 12): SugerenciaTsn[] {
  const buscadas = palabras(traducirSabor(texto))
  if (!buscadas.length) return []
  return tsn
    .map(t => {
      const todo = [...palabras(normalizar(t.marca)), ...t.producto, ...t.saborPalabras]
      const pegado = todo.join('')
      const hallados = buscadas.filter(p => aparece(p, todo, pegado)).length
      return { t, puntos: hallados / buscadas.length }
    })
    .filter(x => x.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || a.t.p.nombre.localeCompare(b.t.p.nombre))
    .slice(0, cuantas)
    .map(({ t, puntos }) => ({ id: t.p.id, nombre: t.base, sabor: t.sabor, foto_url: t.p.foto_url, puntos: Math.round(puntos * 100) }))
}

// ── Foto que se muestra en la tienda local ───────────────────────────────────

interface ProductoConFotos {
  image_url: string | null
  product_variants: { id: string; image_url: string | null }[]
}

/**
 * Pone la foto de TSN en cada sabor enlazado. Orden:
 *   1. foto del sabor en TSN (si está enlazado y TSN tiene foto)
 *   2. tu foto (del sabor o la general del producto)
 * La foto general del producto (tarjeta del catálogo) pasa a ser la de TSN del primer
 * sabor enlazado. No cambia nada en la base: solo lo que se muestra.
 */
export function ponerFotosTsn<P extends ProductoConFotos>(
  productos: P[],
  enlaces: Map<string, string>,
  fotosTsn: Map<string, string>,
): P[] {
  return productos.map(p => {
    let primera: string | null = null
    const product_variants = p.product_variants.map(v => {
      const tsnId = enlaces.get(v.id)
      const foto = tsnId ? fotosTsn.get(tsnId) : undefined
      if (!foto) return v
      primera ??= foto
      return { ...v, image_url: foto }
    })
    return { ...p, image_url: primera ?? p.image_url, product_variants }
  })
}
