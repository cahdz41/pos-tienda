// Lista de productos para Google Merchant Center (aparecer gratis en Google Shopping).
// Funciones puras: se prueban en tests/feedGoogle.test.mjs.
//
// Reglas:
//  - Solo productos con foto (Google rechaza los que no tienen imagen).
//  - Nunca CBD, Delta 8 ni fármacos (`restringido`): Google los prohíbe y puede suspender la cuenta.
//  - Sin agotados.

import { slugProducto } from './productoNacionalUrl.ts'

export interface ProductoFeed {
  id: string
  nombre: string
  marca: string | null
  categoria: string | null
  restringido: boolean
  foto_url: string | null
  precio_publico_sugerido: number
  disponibilidad: 'disponible' | 'pocas_piezas' | 'agotado'
  peso_kg: number
  participa_envio_gratis: boolean
}

// Palabras que delatan productos prohibidos aunque TSN no los marque como restringidos.
const PROHIBIDAS = /\b(cbd|thc|delta[\s-]?8|delta[\s-]?9|cannabi\w*|hemp|kratom|sarms?|clenbuterol|esteroide\w*)\b/i
// Suplementos que Google no aprueba ("Atención sanitaria y medicamentos: suplementos no aprobados").
// Se siguen vendiendo en la tienda; solo no van a Google Shopping.
const NO_APROBADOS_GOOGLE = /\b(melaton\w*|dhea|yohimb\w*|efedr\w*|ephedr\w*|hcg|dmaa|dmha|phenibut|fenibut|synephrine|sinefrina|tesofensin\w*|peptona\w*|ampul\w*|ampolleta\w*|mesoterapia)\b/i

export function entraEnFeed(p: ProductoFeed): boolean {
  return !p.restringido
    && !!p.foto_url
    && p.disponibilidad !== 'agotado'
    && p.precio_publico_sugerido > 0
    && !PROHIBIDAS.test(`${p.nombre} ${p.categoria ?? ''}`)
    && !NO_APROBADOS_GOOGLE.test(p.nombre)
}

const escapar = (s: string) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
  // Caracteres de control no permitidos en XML.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

const recortar = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`)

export function descripcionFeed(p: ProductoFeed, piezasGratis: number): string {
  return `${p.nombre}${p.marca ? ` de ${p.marca}` : ''}. Producto original, nuevo y sellado. `
    + `Envío a todo México con número de guía`
    + (p.participa_envio_gratis ? `; envío gratis llevando ${piezasGratis} productos participantes.` : '.')
    + ' Pago seguro con Mercado Pago. Entrega local en Querétaro.'
}

export function itemFeed(
  p: ProductoFeed,
  opciones: { sitio: string; foto: (url: string) => string; piezasGratis: number },
): string {
  const link = `${opciones.sitio}/tienda/nacional/p/${slugProducto(p.nombre)}-${p.id}`
  const campos: [string, string][] = [
    ['g:id', p.id],
    ['g:title', recortar(p.nombre, 150)],
    ['g:description', recortar(descripcionFeed(p, opciones.piezasGratis), 5000)],
    ['g:link', link],
    ['g:image_link', opciones.foto(p.foto_url!)],
    ['g:availability', 'in_stock'],
    ['g:price', `${p.precio_publico_sugerido.toFixed(2)} MXN`],
    ['g:condition', 'new'],
    // TSN no manda código de barras (GTIN) ni número de parte: Google pide 'no' en ese caso.
    ['g:identifier_exists', 'no'],
  ]
  if (p.marca) campos.push(['g:brand', p.marca])
  if (p.categoria) campos.push(['g:product_type', p.categoria])
  if (p.peso_kg > 0) campos.push(['g:shipping_weight', `${p.peso_kg} kg`])
  return `<item>\n${campos.map(([k, v]) => `  <${k}>${escapar(v)}</${k}>`).join('\n')}\n</item>`
}

export function feedGoogle(
  productos: ProductoFeed[],
  opciones: { sitio: string; foto: (url: string) => string; piezasGratis: number },
): { xml: string; incluidos: number; excluidos: number } {
  const dentro = productos.filter(entraEnFeed)
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel>\n'
    + `<title>Chocholand — Envíos a todo México</title>\n<link>${escapar(`${opciones.sitio}/tienda/nacional`)}</link>\n`
    + '<description>Suplementos deportivos con envío a todo México</description>\n'
    + dentro.map(p => itemFeed(p, opciones)).join('\n')
    + '\n</channel>\n</rss>\n'
  return { xml, incluidos: dentro.length, excluidos: productos.length - dentro.length }
}
