import 'server-only'

import { cotizarEnvio, type CotizacionEnvio, type ModoEntrega } from '@/lib/envioNacional'
import { catalogoTsn, productoTsn, type TsnProducto } from '@/lib/tsnApi'

export const MAX_LINEAS_NACIONAL = 30
export const MAX_PIEZAS_POR_LINEA = 20

export interface LineaPedida {
  id: string
  cantidad: number
}

export interface LineaValidada {
  tsn_product_id: string
  nombre: string
  cantidad: number
  precio: number
  precio_distribuidor: number
  peso_kg: number
  participa_envio_gratis: boolean
  foto_url: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Valida la forma del carrito que manda el navegador (ids y cantidades). */
export function leerLineas(value: unknown): LineaPedida[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_LINEAS_NACIONAL) return null
  const porId = new Map<string, number>()
  for (const raw of value) {
    const id = raw?.id
    const cantidad = Number(raw?.cantidad)
    if (typeof id !== 'string' || !UUID.test(id) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_PIEZAS_POR_LINEA) return null
    porId.set(id, (porId.get(id) ?? 0) + cantidad)
  }
  return [...porId].map(([id, cantidad]) => ({ id, cantidad }))
}

export type ResultadoValidacion =
  | { ok: true; lineas: LineaValidada[]; cotizacion: CotizacionEnvio }
  | { ok: false; error: string; noDisponibles: string[] }

/**
 * Precios, pesos y disponibilidad salen de TSN, nunca del navegador.
 * `enVivo`: consulta cada producto al momento (al guardar el pedido); si no, usa el
 * catálogo en caché (para cotizar mientras el cliente arma su carrito).
 */
export async function validarCarrito(pedidas: LineaPedida[], enVivo: boolean, modo: ModoEntrega = 'paqueteria'): Promise<ResultadoValidacion> {
  let productos: Map<string, TsnProducto | null>
  if (enVivo) {
    const encontrados = await Promise.all(pedidas.map(l => productoTsn(l.id)))
    productos = new Map(pedidas.map((l, i) => [l.id, encontrados[i]]))
  } else {
    const catalogo = await catalogoTsn()
    const porId = new Map(catalogo.map(p => [p.id, p]))
    productos = new Map(pedidas.map(l => [l.id, porId.get(l.id) ?? null]))
  }

  const lineas: LineaValidada[] = []
  const noDisponibles: string[] = []
  for (const pedida of pedidas) {
    const p = productos.get(pedida.id)
    if (!p || p.disponibilidad === 'agotado' || p.restringido || p.es_combo) {
      noDisponibles.push(pedida.id)
      continue
    }
    lineas.push({
      tsn_product_id: p.id,
      nombre: p.nombre,
      cantidad: pedida.cantidad,
      precio: p.precio_publico_sugerido,
      precio_distribuidor: p.precio_distribuidor,
      peso_kg: p.peso_kg,
      participa_envio_gratis: p.participa_envio_gratis,
      foto_url: p.foto_url,
    })
  }
  if (noDisponibles.length) {
    return { ok: false, error: 'Algunos productos ya no están disponibles. Quítalos del carrito para continuar.', noDisponibles }
  }

  const cotizacion = cotizarEnvio(lineas.map(l => ({
    cantidad: l.cantidad,
    precio_publico: l.precio,
    precio_distribuidor: l.precio_distribuidor,
    peso_kg: l.peso_kg,
    participa_envio_gratis: l.participa_envio_gratis,
  })), modo)
  return { ok: true, lineas, cotizacion }
}

/** Cotización que sí puede ver el cliente (sin ganancia). */
export function cotizacionPublica(c: CotizacionEnvio) {
  return {
    modo: c.modo,
    subtotal: c.subtotal,
    costo_envio: c.costo_envio,
    envio_gratis: c.envio_gratis,
    faltan_para_gratis: c.faltan_para_gratis,
    guias: c.guias,
    peso_kg: c.peso_kg,
    total: c.total,
  }
}
