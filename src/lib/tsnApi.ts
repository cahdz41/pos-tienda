import 'server-only'

import type { PedidoTsnFlujo } from './flujoTsn'
import { conCategoriaChocholand, permitidoEnTienda } from './categoriasChocholand'
import { aplicarPreciosPropios, conPrecioPropio } from './preciosTsn'
import { createAdminClient } from './supabase-admin'

// Cliente de la API de socios de TSN (catálogo de envío nacional / dropshipping).
// La llave (TSN_API_KEY) solo vive en el servidor: el precio de distribuidor nunca
// debe llegar al navegador.
//
// Variables de entorno:
//   TSN_API_URL  p. ej. https://sistemadeinventariomayoristas.vercel.app/api/v1
//                (en desarrollo: http://localhost:3000/api/v1)
//   TSN_API_KEY  llave del socio creada en el panel de TSN (Socios → Llaves de API)

export interface TsnProducto {
  id: string
  nombre: string
  marca: string | null
  categoria: string | null
  en_oferta: boolean
  es_combo: boolean
  restringido: boolean
  foto_url: string | null
  precio_distribuidor: number
  precio_publico_sugerido: number
  ganancia: number
  participa_envio_gratis: boolean
  disponibilidad: 'disponible' | 'pocas_piezas' | 'agotado'
  peso_kg: number
  peso_fuente: string
  actualizado: string | null
}

export interface TsnDatosEnvio {
  nombre: string
  email: string
  calle: string
  numero_exterior: string
  numero_interior: string
  colonia: string
  codigo_postal: string
  ciudad: string
  municipio: string
  estado: string
  telefono: string
  referencias: string
}

export interface TsnOpcionCombo {
  id: string
  nombre: string
  foto_url: string | null
  disponibilidad: 'disponible' | 'pocas_piezas' | 'agotado'
}

export type TsnComponenteCombo =
  | { lugar: number; tipo: 'sabor' | 'accesorio'; texto: string; cantidad: number; opciones: TsnOpcionCombo[] }
  | { lugar: number; tipo: 'incluido'; texto: string; cantidad: number; producto: string }

export interface TsnCombo {
  disponible: boolean
  cantidad_minima: number
  componentes: TsnComponenteCombo[]
}

export interface TsnPedido extends PedidoTsnFlujo {
  referencia: string | null
  total_distribuidor: number
  total_publico_sugerido: number
  peso_kg: number | null
  creado: string
}

export class TsnApiError extends Error {
  constructor(message: string, readonly status: number, readonly codigo: string, readonly campos?: Record<string, string>) {
    super(message)
  }
}

/** Minutos que se reutiliza el catálogo antes de volver a pedirlo a TSN. */
const CATALOGO_REVALIDAR_S = 15 * 60

export function tsnConfigurado(): boolean {
  return Boolean(process.env.TSN_API_URL && process.env.TSN_API_KEY)
}

async function llamar<T>(ruta: string, init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {}): Promise<T> {
  const base = process.env.TSN_API_URL?.replace(/\/+$/, '')
  const llave = process.env.TSN_API_KEY
  if (!base || !llave) throw new TsnApiError('El catálogo nacional no está configurado (faltan TSN_API_URL / TSN_API_KEY).', 503, 'sin_configurar')

  let response: Response
  try {
    response = await fetch(`${base}${ruta}`, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${llave}`, Accept: 'application/json' },
      signal: init.signal ?? AbortSignal.timeout(20_000),
    })
  } catch {
    throw new TsnApiError('No se pudo conectar con el catálogo nacional. Intenta en un momento.', 503, 'sin_conexion')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error ?? {}
    throw new TsnApiError(error.mensaje || `Error ${response.status} del catálogo nacional`, response.status, error.codigo || 'error', error.campos)
  }
  return data as T
}

/**
 * Catálogo completo (todas las páginas), sin agotados. SIN fármacos ni CBD/Delta 8.
 * La categoría ya viene cambiada a las 18 de chocholand (ver categoriasChocholand.ts).
 */
export async function catalogoTsn(): Promise<TsnProducto[]> {
  const [productos, precios] = await Promise.all([catalogoTsnCrudo(), preciosPropios()])
  return aplicarPreciosPropios(productos, precios)
}

/**
 * Precios propios del dueño (Config. Tienda → Precios TSN). Se leen siempre al momento
 * (tabla pequeña). Si algo falla (p. ej. falta correr sql/precios_tsn.sql), regresa
 * vacío y se usan los precios de TSN: nunca rompe el catálogo.
 */
export async function preciosPropios(): Promise<Map<string, number>> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (createAdminClient() as any).from('tsn_precios').select('tsn_product_id, precio')
    if (error || !data) return new Map()
    return new Map((data as { tsn_product_id: string; precio: number }[]).map(r => [r.tsn_product_id, Number(r.precio)]))
  } catch {
    return new Map()
  }
}

/** Catálogo sin agotados y SIN precios propios (los de TSN): para el panel de precios. */
export async function catalogoTsnCrudo(): Promise<TsnProducto[]> {
  const productos: TsnProducto[] = []
  for (let pagina = 1; pagina <= 20; pagina++) {
    const data = await llamar<{ paginas: number; productos: TsnProducto[] }>(
      `/catalogo?pagina=${pagina}&por_pagina=500&disponibles=1`,
      { next: { revalidate: CATALOGO_REVALIDAR_S, tags: ['tsn-catalogo'] } },
    )
    productos.push(...data.productos.map(conCategoriaChocholand))
    if (pagina >= data.paginas) break
  }
  // Sin fármacos ni CBD/Delta 8: Mercado Pago los prohíbe (ver permitidoEnTienda).
  return productos.filter(permitidoEnTienda)
}

/**
 * Catálogo completo INCLUYENDO agotados (para fotos: un sabor agotado en TSN puede
 * tener existencia en la tienda local). Misma caché de 15 minutos.
 */
export async function catalogoTsnConAgotados(): Promise<TsnProducto[]> {
  const productos: TsnProducto[] = []
  for (let pagina = 1; pagina <= 20; pagina++) {
    const data = await llamar<{ paginas: number; productos: TsnProducto[] }>(
      `/catalogo?pagina=${pagina}&por_pagina=500`,
      { next: { revalidate: CATALOGO_REVALIDAR_S, tags: ['tsn-catalogo'] } },
    )
    productos.push(...data.productos)
    if (pagina >= data.paginas) break
  }
  return productos
}

/** Un producto al momento (sin caché): para validar precios y stock antes de guardar un pedido. */
export async function productoTsn(id: string): Promise<TsnProducto | null> {
  const [producto, precios] = await Promise.all([productoTsnCrudo(id), preciosPropios()])
  return producto && conPrecioPropio(producto, precios.get(producto.id))
}

/** Un producto al momento con el precio de TSN (sin precio propio). */
export async function productoTsnCrudo(id: string): Promise<TsnProducto | null> {
  try {
    const data = await llamar<{ producto: TsnProducto }>(`/catalogo/${encodeURIComponent(id)}`, { cache: 'no-store' })
    // Un fármaco o CBD no existe para la tienda: no se puede pedir ni ponerle precio.
    return permitidoEnTienda(data.producto) ? conCategoriaChocholand(data.producto) : null
  } catch (error) {
    if (error instanceof TsnApiError && error.status === 404) return null
    throw error
  }
}

/**
 * Sabores que se pueden elegir en un combo. `fresco`: sin caché (al guardar un pedido);
 * si no, se reutiliza 5 minutos (mientras el cliente elige).
 */
export async function comboTsn(id: string, fresco = false): Promise<{ producto: TsnProducto; combo: TsnCombo } | null> {
  try {
    const data = await llamar<{ producto: TsnProducto; combo: TsnCombo }>(
      `/catalogo/${encodeURIComponent(id)}/combo`,
      fresco ? { cache: 'no-store' } : { next: { revalidate: 300, tags: ['tsn-catalogo'] } },
    )
    return permitidoEnTienda(data.producto) ? data : null
  } catch (error) {
    if (error instanceof TsnApiError && (error.status === 404 || error.status === 400)) return null
    throw error
  }
}

export async function crearPedidoTsn(pedido: {
  referencia: string
  vendedor: string
  envio: TsnDatosEnvio
  /** En combos, `componentes` lleva un sabor elegido (id) por cada lugar del combo, en orden. */
  lineas: { producto_id: string; cantidad: number; componentes?: { producto: string; cantidad: number }[] }[]
}): Promise<{ repetido: boolean; pedido: TsnPedido }> {
  return llamar('/pedidos', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pedido),
  })
}

export async function pedidoTsn(referencia: string): Promise<TsnPedido | null> {
  try {
    const data = await llamar<{ pedido: TsnPedido }>(`/pedidos/ref:${encodeURIComponent(referencia)}`, { cache: 'no-store' })
    return data.pedido
  } catch (error) {
    if (error instanceof TsnApiError && error.status === 404) return null
    throw error
  }
}

const rutaPedido = (referencia: string) => `/pedidos/ref:${encodeURIComponent(referencia)}`

/** Aprueba la cotización de Odoo que hizo TSN: TSN ya puede validar el pago y enviar. */
export async function aprobarCotizacionTsn(referencia: string): Promise<TsnPedido> {
  const data = await llamar<{ pedido: TsnPedido }>(`${rutaPedido(referencia)}/aprobar-cotizacion`, { method: 'POST', cache: 'no-store' })
  return data.pedido
}

/** Manda a TSN el comprobante de tu pago (JPG, PNG, WEBP o PDF, máx. 4 MB). */
export async function subirComprobanteTsn(referencia: string, archivo: Blob, nombre: string, nota?: string | null): Promise<TsnPedido> {
  const form = new FormData()
  form.set('archivo', archivo, nombre)
  if (nota) form.set('nota', nota)
  const data = await llamar<{ pedido: TsnPedido }>(`${rutaPedido(referencia)}/comprobante`, {
    method: 'POST',
    cache: 'no-store',
    body: form,
    signal: AbortSignal.timeout(40_000),
  })
  return data.pedido
}

/** Liga temporal (10 min) de TSN para descargar la cotización o el comprobante. Si no hay, TsnApiError con el motivo. */
export async function archivoTsn(referencia: string, tipo: 'cotizacion' | 'comprobante'): Promise<string> {
  const data = await llamar<{ url: string }>(`${rutaPedido(referencia)}/archivo?tipo=${tipo}`, { cache: 'no-store' })
  return data.url
}

/** Lo que sí puede ver el cliente: sin precio de distribuidor ni ganancia. */
export function productoPublico(p: TsnProducto) {
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    categoria: p.categoria,
    en_oferta: p.en_oferta,
    es_combo: p.es_combo,
    foto_url: p.foto_url,
    precio: p.precio_publico_sugerido,
    participa_envio_gratis: p.participa_envio_gratis,
    pocas_piezas: p.disponibilidad === 'pocas_piezas',
    peso_kg: p.peso_kg,
  }
}

export type ProductoNacional = ReturnType<typeof productoPublico>
