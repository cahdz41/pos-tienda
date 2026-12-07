// Medición de ventas: Google Analytics 4 y píxel de Meta (Facebook/Instagram).
// Solo se activa si existen NEXT_PUBLIC_GA_ID y/o NEXT_PUBLIC_META_PIXEL_ID; si no, no hace nada.
// Nunca mandamos datos personales (nombre, teléfono, correo, dirección): solo productos y montos.

// El ID de Google Analytics no es secreto (va en el código de la página). Si no hay variable,
// se usa el de la tienda, solo en producción (así las pruebas locales no ensucian las cifras).
const GA_ID_TIENDA = 'G-6YLZM3188K'
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() || (process.env.NODE_ENV === 'production' ? GA_ID_TIENDA : '')
// Píxel de Meta (Facebook/Instagram), conjunto de datos "Chocholand tienda web". Tampoco es secreto.
const META_PIXEL_TIENDA = '3678783452285798'
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || (process.env.NODE_ENV === 'production' ? META_PIXEL_TIENDA : '')

export interface ArticuloMedido {
  id: string
  nombre: string
  precio: number
  cantidad: number
  categoria?: string | null
  marca?: string | null
}

type Evento = 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase'

// Nombres equivalentes en el píxel de Meta.
const META: Record<Evento, string> = {
  view_item: 'ViewContent',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  purchase: 'Purchase',
}

type Ventana = Window & {
  gtag?: (...args: unknown[]) => void
  fbq?: (...args: unknown[]) => void
}

export function medir(evento: Evento, articulos: ArticuloMedido[], extra: { valor?: number; folio?: string } = {}) {
  if (typeof window === 'undefined') return
  const w = window as Ventana
  const valor = extra.valor ?? articulos.reduce((s, a) => s + a.precio * a.cantidad, 0)
  try {
    w.gtag?.('event', evento, {
      currency: 'MXN',
      value: Number(valor.toFixed(2)),
      ...(extra.folio ? { transaction_id: extra.folio } : {}),
      items: articulos.map(a => ({
        item_id: a.id,
        item_name: a.nombre,
        price: a.precio,
        quantity: a.cantidad,
        ...(a.categoria ? { item_category: a.categoria } : {}),
        ...(a.marca ? { item_brand: a.marca } : {}),
      })),
    })
    w.fbq?.('track', META[evento], {
      currency: 'MXN',
      value: Number(valor.toFixed(2)),
      content_type: 'product',
      content_ids: articulos.map(a => a.id),
      contents: articulos.map(a => ({ id: a.id, quantity: a.cantidad })),
      num_items: articulos.reduce((s, a) => s + a.cantidad, 0),
    }, extra.folio ? { eventID: `compra-${extra.folio}` } : undefined)
  } catch {
    // La medición nunca debe romper la compra.
  }
}

/** La compra se cuenta una sola vez por pedido, aunque el cliente recargue la página. */
export function medirCompraUnaVez(folio: string, articulos: ArticuloMedido[], valor: number) {
  if (typeof window === 'undefined') return
  const clave = `medida_compra_${folio}`
  try {
    if (localStorage.getItem(clave)) return
    localStorage.setItem(clave, '1')
  } catch { /* sin localStorage: se mide igual */ }
  medir('purchase', articulos, { valor, folio })
}
