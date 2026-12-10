// Categorías propias de chocholand.cloud para el catálogo nacional.
// TSN manda ~90 categorías (muchas repetidas o casi iguales); aquí se reducen a 18 fijas.
// En TSN no cambia nada: esto solo decide cómo se agrupan los productos en la tienda.
// Funciones puras: se prueban en tests/categoriasChocholand.test.mjs.

import { slugProducto } from './productoNacionalUrl.ts'

/** En este orden se muestran en la tienda (Combos primero: son los que más se promueven). */
export const CATEGORIAS_CHOCHOLAND = [
  'Combos',
  'Proteína Suero de Leche',
  'Proteína Aislada o Hidrolizada',
  'Proteína Mezcla',
  'Proteína de Carne',
  'Pre-entreno con estimulante',
  'Pre-entreno sin estimulantes',
  'Termogénicos',
  'Carnitina y CLA',
  'Creatina',
  'Glutamina',
  'Aminoácidos',
  'Vitaminas y Salud',
  'Shakers y Accesorios',
  'Ropa Deportiva',
  'Snacks y Bebidas',
  'Fármacos',
  'CBD y Delta 8',
] as const

export type CategoriaChocholand = (typeof CATEGORIAS_CHOCHOLAND)[number]

/** Si TSN manda una categoría que no conocemos, el producto cae aquí (nunca se pierde). */
export const CATEGORIA_RESPALDO: CategoriaChocholand = 'Vitaminas y Salud'

const [COMBOS, SUERO, AISLADA, MEZCLA, CARNE, PRE_STIM, PRE_NO, TERMO, CARNI, CREATINA, GLUTAMINA, AMINO, SALUD, ACCESORIOS, ROPA, SNACKS, FARMACOS, CBD] =
  CATEGORIAS_CHOCHOLAND

/** Categorías de TSN (escritas como slug) que van completas a una categoría de chocholand. */
const POR_CATEGORIA_TSN: Record<string, CategoriaChocholand> = {
  'combo': COMBOS,
  'farmaco': FARMACOS,
  'cbd': CBD,
  'delta-8': CBD,
  'ropa': ROPA,
  'accesorio': ACCESORIOS,
  'pintura-o-bronceador': ACCESORIOS,
  'pegamento-para-bikini': ACCESORIOS,
  'locion-hidratante-y-tonificante': ACCESORIOS,
  'bebida-energetica': SNACKS,
  'galleta-o-barra': SNACKS,
  'dip': SNACKS,
  'carbohidratos': SNACKS,
  'proteina-bebida': SNACKS,
  'cafe-proteina': SNACKS,
  'proteina-de-carne': CARNE,
  'pre-entreno-high-stim': PRE_STIM,
  'pre-entreno-non-stim': PRE_NO,
  'nootropico-pump': PRE_NO,
  'citrulina': PRE_NO,
  'arginina': PRE_NO,
  'arginina-citrulina': PRE_NO,
  'beta-alanina': PRE_NO,
  'precursor-de-oxido-nitrico-antioxidante': PRE_NO,
  'cafeina': PRE_STIM,
  'cafeina-teanina': PRE_STIM,
  'creatina': CREATINA,
  'recuperador-muscular': CREATINA,
  'glutamina': GLUTAMINA,
  'aminoacidos': AMINO,
  'aminoacidos-cafeina': AMINO,
  'leucina': AMINO,
  'termogenico': TERMO,
  'termogenico-non-stim': TERMO,
  'gel-termogenico': TERMO,
  'te-verde': TERMO,
  'vinagre-de-manzana': TERMO,
  'control-de-peso': TERMO,
  'bloqueador-de-carbohidratos': TERMO,
  'diuretico': TERMO,
}

const texto = (s: string | null | undefined) =>
  ` ${(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

const ES_AISLADA = / (iso\w*|isolate|aislada|hidroliz\w*|hydroly\w*|clear) /
const ES_PRE_SIN_ESTIMULANTE = / (stim free|non stim|glyco\w*|glycerol|pumptropic|pump n flow) /
// Ampolletas y peptonas (aplicación estética): van con los fármacos aunque TSN las marque como combo.
const ES_AMPOLLETA = / (\w*peptona\w*|ampul\w*|ampolleta\w*|mesoterapia) /
const ES_CARNITINA_O_CLA = / (\w*carnit\w*|carnigen|carnicut|cla) /

export interface ProductoParaCategoria {
  nombre: string
  categoria: string | null
  es_combo?: boolean
  restringido?: boolean
}

/** La categoría de chocholand para un producto de TSN. Siempre regresa una de CATEGORIAS_CHOCHOLAND. */
export function categoriaChocholand(p: ProductoParaCategoria): CategoriaChocholand {
  const c = slugProducto(p.categoria ?? '')
  const n = texto(p.nombre)

  if (ES_AMPOLLETA.test(n)) return FARMACOS
  if (p.es_combo) return COMBOS
  if (POR_CATEGORIA_TSN[c] === COMBOS || POR_CATEGORIA_TSN[c] === FARMACOS || POR_CATEGORIA_TSN[c] === CBD) return POR_CATEGORIA_TSN[c]
  // Restringidos sin categoría clara: CBD / Delta 8 por su nombre; lo demás, fármaco.
  if (p.restringido) return / (cbd|delta 8|delta 9|thc) /.test(n) ? CBD : FARMACOS

  // Proteínas: se separan por el nombre (ISO, Isolate, Clear…) y luego por la categoría de TSN.
  if (c === 'proteina-de-carne' || / (beef|carnivor) /.test(n)) return CARNE
  if (c.startsWith('proteina') || c.startsWith('blend-protein') || c === 'caseina') {
    if (POR_CATEGORIA_TSN[c] === SNACKS) return SNACKS
    if (ES_AISLADA.test(n) || c.includes('aislada') || c.includes('isolatada')) return AISLADA
    if (c.startsWith('blend') || c.includes('mezcla') || c.includes('blend') || c === 'proteina-vegetal' || c === 'caseina') return MEZCLA
    return SUERO
  }

  // Pre-entrenos: con estimulante salvo que TSN o el nombre digan lo contrario.
  if (c.startsWith('pre-entreno')) {
    if (POR_CATEGORIA_TSN[c]) return POR_CATEGORIA_TSN[c]
    return ES_PRE_SIN_ESTIMULANTE.test(n) ? PRE_NO : PRE_STIM
  }

  // Las carnitinas y el CLA vienen de TSN como termogénico o salud.
  if (ES_CARNITINA_O_CLA.test(n) && (c.startsWith('termogenico') || c === 'salud')) return CARNI
  if (c === 'salud' && / dextrose /.test(n)) return SNACKS

  return POR_CATEGORIA_TSN[c] ?? CATEGORIA_RESPALDO
}

/** Producto con la categoría ya cambiada a la de chocholand (no toca nada más). */
export const conCategoriaChocholand = <T extends ProductoParaCategoria>(p: T): T => ({ ...p, categoria: categoriaChocholand(p) })

/** Posición de una categoría para ordenar (las desconocidas, al final). */
export function ordenCategoria(nombre: string): number {
  const i = (CATEGORIAS_CHOCHOLAND as readonly string[]).indexOf(nombre)
  return i === -1 ? CATEGORIAS_CHOCHOLAND.length : i
}

/** Ligas viejas que ya circulan (estados de WhatsApp, Google) y no coinciden por regla. */
const SLUGS_VIEJOS: Record<string, CategoriaChocholand> = {
  'proteina': SUERO,
  'proteinas': SUERO,
  'pre-entreno': PRE_STIM,
  'pre-entrenos': PRE_STIM,
  'vitaminas': SALUD,
  'salud': SALUD,
}

/**
 * Para una liga vieja /c/<slug> (categoría de TSN), la categoría nueva a la que hay que mandar.
 * null si el slug no se parece a nada conocido.
 */
export function categoriaDeSlugViejo(slug: string): CategoriaChocholand | null {
  if (SLUGS_VIEJOS[slug]) return SLUGS_VIEJOS[slug]
  const nombreTsn = slug.replace(/-/g, ' ')
  const categoria = categoriaChocholand({ nombre: '', categoria: nombreTsn })
  // Solo si la regla la reconoce de verdad (no el respaldo por no saber qué es).
  const conocida = POR_CATEGORIA_TSN[slug] || slug.startsWith('proteina') || slug.startsWith('blend-protein') || slug.startsWith('pre-entreno') || slug === 'caseina'
  return conocida ? categoria : null
}

// ── Productos que NO se venden en chocholand.cloud ──────────────────────────────
// Mercado Pago (Mercado Libre) prohíbe medicamentos, productos farmacéuticos y CBD, y
// restringió la cuenta al verlos en la tienda (dic 2026). Siguen en TSN; aquí solo
// dejan de mostrarse y de poder pedirse (catálogo, fichas, combos, pedidos, sitemap, feed).
const CATEGORIAS_FUERA: readonly CategoriaChocholand[] = [FARMACOS, CBD]
// Nombres que delatan un fármaco o CBD aunque TSN lo tenga en otra categoría.
const NOMBRE_FUERA = / (cbd|thc|delta 8|delta 9|hemp|cannabi\w*|kratom|yohimb\w*|sarms?|hgh|somatrop\w*|ibutamoren|mk 677|cle[mn]?b[ua]ter\w*|esteroide\w*|anabolic\w*|anabolico\w*|testost\w*|testoenanth\w*|testopropio\w*|sustanon|dianabol|deca|nandro\w*|boldeno\w*|bolde|primobolan|masteron\w*|maste|trenbol\w*|trembol\w*|tritrembo|winstrol|estanozol\w*|stanozol\w*|oxandrol\w*|oxan drolone|oximethol\w*|oxymethol\w*|anadrol|turinabol|halotestin|proviron|endurabol|k blend|arimidex|anastroz\w*|aromasin|exemestan\w*|letroz\w*|tamoxif\w*|clomi\w*|hcg|tesofensin\w*|semaglut\w*|tirzepat\w*|ozempic|sildenaf\w*|tadalaf\w*) /

/** ¿Se puede mostrar y vender este producto en chocholand.cloud? (sin fármacos ni CBD/Delta 8) */
export function permitidoEnTienda(p: ProductoParaCategoria): boolean {
  if (p.restringido) return false
  if (CATEGORIAS_FUERA.includes(categoriaChocholand(p))) return false
  return !NOMBRE_FUERA.test(texto(p.nombre))
}
