import 'server-only'

import { cotizarEnvio, type CotizacionEnvio, type ModoEntrega } from '@/lib/envioNacional'
import { catalogoTsn, comboTsn, productoTsn, type TsnProducto } from '@/lib/tsnApi'

export const MAX_LINEAS_NACIONAL = 30
export const MAX_PIEZAS_POR_LINEA = 20

export interface LineaPedida {
  id: string
  cantidad: number
  /** Solo combos: id del sabor elegido en cada lugar del combo, en orden. */
  sabores: string[]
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
  es_combo?: boolean
  /** Combos: nombre de cada sabor elegido (lo que se muestra al dueño y al cliente). */
  sabores?: { id: string; nombre: string }[]
  /** Combos: lo que viene incluido sin elegir. */
  incluye?: string[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Valida la forma del carrito que manda el navegador (ids y cantidades). */
export function leerLineas(value: unknown): LineaPedida[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_LINEAS_NACIONAL) return null
  // El mismo producto con los mismos sabores se junta en un renglón.
  const porClave = new Map<string, LineaPedida>()
  for (const raw of value) {
    const id = raw?.id
    const cantidad = Number(raw?.cantidad)
    if (typeof id !== 'string' || !UUID.test(id) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_PIEZAS_POR_LINEA) return null
    const sabores = raw?.sabores ?? []
    if (!Array.isArray(sabores) || sabores.length > 30 || !sabores.every((s: unknown) => typeof s === 'string' && UUID.test(s))) return null
    const clave = `${id}|${sabores.join(',')}`
    const previa = porClave.get(clave)
    if (previa) {
      previa.cantidad += cantidad
      if (previa.cantidad > MAX_PIEZAS_POR_LINEA) return null
    } else {
      porClave.set(clave, { id, cantidad, sabores: [...sabores] })
    }
  }
  return [...porClave.values()]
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
  const ids = [...new Set(pedidas.map(l => l.id))]
  if (enVivo) {
    const encontrados = await Promise.all(ids.map(id => productoTsn(id)))
    productos = new Map(ids.map((id, i) => [id, encontrados[i]]))
  } else {
    const catalogo = await catalogoTsn()
    const porId = new Map(catalogo.map(p => [p.id, p]))
    productos = new Map(pedidas.map(l => [l.id, porId.get(l.id) ?? null]))
  }

  const lineas: LineaValidada[] = []
  const noDisponibles: string[] = []
  for (const pedida of pedidas) {
    const p = productos.get(pedida.id)
    if (!p || p.disponibilidad === 'agotado') {
      noDisponibles.push(pedida.id)
      continue
    }
    let combo: Pick<LineaValidada, 'es_combo' | 'sabores' | 'incluye'> = {}
    if (p.es_combo) {
      // Al guardar el pedido se revisan los sabores con TSN; al cotizar basta con que haya.
      if (!pedida.sabores.length) {
        return { ok: false, error: `Elige los sabores de «${p.nombre}».`, noDisponibles: [] }
      }
      if (enVivo) {
        const revisado = await revisarCombo(p, pedida)
        if (!revisado.ok) return revisado
        combo = revisado.combo
      } else {
        combo = { es_combo: true }
      }
    }
    lineas.push({
      ...combo,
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
    // Solo los combos de la categoría "Combos" (no lotes de ampolletas que TSN marca como combo).
    es_combo: !!l.es_combo && productos.get(l.tsn_product_id)?.categoria === 'Combos',
  })), modo)
  return { ok: true, lineas, cotizacion }
}

type RevisionCombo =
  | { ok: true; combo: Pick<LineaValidada, 'es_combo' | 'sabores' | 'incluye'> }
  | { ok: false; error: string; noDisponibles: string[] }

/** Los sabores elegidos deben seguir siendo opciones del combo, con existencia. */
async function revisarCombo(p: TsnProducto, pedida: LineaPedida): Promise<RevisionCombo> {
  const data = await comboTsn(p.id, true)
  if (!data || !data.combo.disponible) return { ok: false, error: `«${p.nombre}» ya no está disponible.`, noDisponibles: [p.id] }
  const { combo } = data
  if (pedida.cantidad < combo.cantidad_minima) {
    return { ok: false, error: `«${p.nombre}» se pide a partir de ${combo.cantidad_minima} piezas.`, noDisponibles: [] }
  }
  const lugares = combo.componentes.filter(c => c.tipo !== 'incluido')
  if (lugares.length !== pedida.sabores.length) {
    return { ok: false, error: `Vuelve a elegir los sabores de «${p.nombre}».`, noDisponibles: [p.id] }
  }
  const sabores: { id: string; nombre: string }[] = []
  for (let i = 0; i < lugares.length; i++) {
    const lugar = lugares[i]
    const opcion = lugar.opciones.find(o => o.id === pedida.sabores[i])
    if (!opcion) return { ok: false, error: `Un sabor de «${p.nombre}» ya no está disponible. Quítalo y elige otro.`, noDisponibles: [p.id] }
    sabores.push({ id: opcion.id, nombre: opcion.nombre })
  }
  const incluye = combo.componentes.flatMap(c => c.tipo === 'incluido' ? [c.texto] : [])
  return { ok: true, combo: { es_combo: true, sabores, incluye } }
}

/** Cotización que sí puede ver el cliente (sin ganancia). */
export function cotizacionPublica(c: CotizacionEnvio) {
  return {
    modo: c.modo,
    subtotal: c.subtotal,
    costo_envio: c.costo_envio,
    envio_gratis: c.envio_gratis,
    envio_combo: c.envio_combo,
    faltan_para_gratis: c.faltan_para_gratis,
    guias: c.guias,
    peso_kg: c.peso_kg,
    total: c.total,
  }
}
