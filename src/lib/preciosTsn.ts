// Precios propios de chocholand para productos de TSN (Config. Tienda → Precios TSN).
// TSN siempre cobra el precio de distribuidor; aquí solo cambia lo que paga el cliente.
// Funciones puras: se prueban en tests/preciosTsn.test.mjs.
//
// Protecciones (decididas con el dueño):
//  - Nunca se vende a precio menor o igual al de distribuidor. Si TSN sube su precio y el
//    precio propio queda abajo, se ignora y vuelve el precio sugerido de TSN.
//  - "Participa en envío gratis" se recalcula con el precio propio (ganancia ≥ $150).

/** Igual que en TSN (lib/socios/apiCatalogo.ts): ganancia mínima para el envío gratis. */
export const GANANCIA_ENVIO_GRATIS = 150
/** Debajo de esta ganancia el panel avisa (pero deja guardar). */
export const GANANCIA_BAJA = 50

export interface ProductoConPrecio {
  id: string
  nombre: string
  precio_distribuidor: number
  precio_publico_sugerido: number
  ganancia: number
  participa_envio_gratis: boolean
}

const round = (n: number) => Math.round(n * 100) / 100

/** Un precio propio solo vale si deja ganancia (mayor al precio de distribuidor). */
export const precioValido = (precio: number, distribuidor: number) =>
  Number.isFinite(precio) && precio > 0 && round(precio) > round(distribuidor)

/** El producto con el precio propio aplicado (si es válido). Si no, sin cambios. */
export function conPrecioPropio<T extends ProductoConPrecio>(p: T, precio: number | undefined): T {
  if (precio === undefined || !precioValido(precio, p.precio_distribuidor)) return p
  const ganancia = round(precio - p.precio_distribuidor)
  return {
    ...p,
    precio_publico_sugerido: round(precio),
    ganancia,
    participa_envio_gratis: ganancia >= GANANCIA_ENVIO_GRATIS,
  }
}

export function aplicarPreciosPropios<T extends ProductoConPrecio>(productos: T[], precios: Map<string, number>): T[] {
  if (precios.size === 0) return productos
  return productos.map(p => conPrecioPropio(p, precios.get(p.id)))
}

/** "GAT SPORT. CREATINE CHEWS, 30 SERV. SABOR: FRUIT PUNCH" → base y sabor. */
export function baseYSabor(nombre: string): { base: string; sabor: string | null } {
  const [base, ...resto] = nombre.split(/\s+SABOR:\s*/i)
  const sabor = resto.join(' ').trim()
  return { base: base.trim(), sabor: sabor || null }
}

export interface RevisionPrecio {
  ok: boolean
  error?: string
  aviso?: string
  ganancia: number
  /** Ganancia sobre el precio de venta, en %. */
  margen: number
  participa_envio_gratis: boolean
}

/** Lo que el panel le dice al dueño mientras escribe un precio. */
export function revisarPrecio(precio: number, distribuidor: number): RevisionPrecio {
  const ganancia = round(precio - distribuidor)
  const margen = precio > 0 ? Math.round((ganancia / precio) * 1000) / 10 : 0
  const participa = ganancia >= GANANCIA_ENVIO_GRATIS
  if (!Number.isFinite(precio) || precio <= 0) {
    return { ok: false, error: 'Escribe un precio mayor a $0.', ganancia: 0, margen: 0, participa_envio_gratis: false }
  }
  if (!precioValido(precio, distribuidor)) {
    return { ok: false, error: `Tiene que ser mayor a lo que le pagas a TSN ($${round(distribuidor)}).`, ganancia, margen, participa_envio_gratis: false }
  }
  return {
    ok: true,
    ...(ganancia < GANANCIA_BAJA ? { aviso: `Ganancia baja: solo $${ganancia}.` } : {}),
    ganancia,
    margen,
    participa_envio_gratis: participa,
  }
}
