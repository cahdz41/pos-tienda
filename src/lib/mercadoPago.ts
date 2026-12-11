import 'server-only'
import { SITE_URL } from '@/lib/site'
import type { PagoMercadoPago } from '@/lib/pagoMercadoPago'
import { aplicarPago } from '@/lib/pagoPedido'

// Mercado Pago (Checkout Pro) para los pedidos nacionales.
// La llave (MP_ACCESS_TOKEN) vive solo en el servidor: /var/www/pos-v2/.env.production.

const API = 'https://api.mercadopago.com'
const token = () => process.env.MP_ACCESS_TOKEN?.trim() || ''

/** Hay llave de Mercado Pago (aunque esté apagado: ver pagoEnLinea.ts). */
export const mpConfigurado = () => token().length > 0

export class MercadoPagoError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function llamar<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${ruta}`, {
    ...init,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    console.error('Mercado Pago', ruta, response.status, data?.message ?? data)
    throw new MercadoPagoError(data?.message || `Error ${response.status} de Mercado Pago`, response.status)
  }
  return data as T
}

export interface PedidoParaCobrar {
  id: string
  folio: number
  total: number | string
  public_token: string
  customer_name: string
  customer_email: string
  customer_phone: string
}

/** Crea el cobro en Mercado Pago y regresa la liga a donde mandamos al cliente. */
export async function crearPreferencia(pedido: PedidoParaCobrar) {
  const regreso = `${SITE_URL}/tienda/nacional/pedido/${pedido.public_token}`
  const telefono = pedido.customer_phone.replace(/\D/g, '').slice(-10)
  const data = await llamar<{ id: string; init_point: string }>('/checkout/preferences', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': `${pedido.id}-${Date.now()}` },
    body: JSON.stringify({
      items: [{
        id: `N-${pedido.folio}`,
        title: `Pedido N-${pedido.folio} · Chocholand Suplementos`,
        quantity: 1,
        currency_id: 'MXN',
        unit_price: Number(pedido.total),
      }],
      payer: {
        name: pedido.customer_name,
        email: pedido.customer_email,
        ...(telefono ? { phone: { area_code: '52', number: telefono } } : {}),
      },
      external_reference: pedido.id,
      notification_url: `${SITE_URL}/api/store/nacional/pago/aviso`,
      back_urls: { success: regreso, pending: regreso, failure: regreso },
      auto_return: 'approved',
      statement_descriptor: 'CHOCHOLAND',
      metadata: { folio: pedido.folio },
    }),
  })
  return { preferenceId: data.id, url: data.init_point }
}

export async function leerPago(id: string) {
  return llamar<PagoMercadoPago>(`/v1/payments/${encodeURIComponent(id)}`)
}

/**
 * Lee el pago en Mercado Pago (la única fuente confiable) y actualiza el pedido.
 * Se usa desde el aviso de Mercado Pago y desde la página de regreso.
 */
export async function procesarPago(idPago: string) {
  return aplicarPago(await leerPago(idPago), 'mercadopago')
}
