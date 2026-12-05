import 'server-only'
import { createAdminClient } from '@/lib/supabase-admin'
import { sendBotAlert } from '@/lib/telegram'
import { SITE_URL } from '@/lib/site'
import { evaluarPago, type AvisoPago, type PagoMercadoPago, type PedidoParaPago } from '@/lib/pagoMercadoPago'

// Mercado Pago (Checkout Pro) para los pedidos nacionales.
// La llave (MP_ACCESS_TOKEN) vive solo en el servidor: /var/www/pos-v2/.env.production.

const API = 'https://api.mercadopago.com'
const token = () => process.env.MP_ACCESS_TOKEN?.trim() || ''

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

const COLUMNAS = 'id, folio, status, total, mp_payment_id, mp_status, customer_name'

const MENSAJES: Record<Exclude<AvisoPago, null>, string> = {
  pagado: '✅ Pagado con Mercado Pago. Revísalo en Configuración tienda → Pedidos nacionales y mándalo a TSN.',
  monto_distinto: '❗ Llegó un pago aprobado que NO coincide con el total. No se marcó como pagado: revísalo en Mercado Pago.',
  pagado_cancelado: '❗ Pagaron un pedido que estaba CANCELADO. Hay que devolver el dinero desde Mercado Pago o reactivarlo.',
  pago_doble: '❗ Este pedido ya estaba pagado y llegó OTRO pago aprobado. Revisa en Mercado Pago y devuelve uno.',
  reembolso: '❗ El pago se devolvió o el cliente lo desconoció (contracargo). Revisa antes de enviar.',
}

/**
 * Lee el pago en Mercado Pago (la única fuente confiable) y actualiza el pedido.
 * Se usa desde el aviso de Mercado Pago y desde la página de regreso.
 */
export async function procesarPago(idPago: string) {
  const pago = await leerPago(idPago)
  const pedidoId = String(pago.external_reference ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return null

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any
  const { data: pedido, error } = await supabase.from('store_national_orders').select(COLUMNAS).eq('id', pedidoId).maybeSingle()
  if (error) throw error
  if (!pedido) return null

  const { cambios, aviso } = evaluarPago(pedido as PedidoParaPago, pago, new Date().toISOString())
  if (cambios) {
    let consulta = supabase.from('store_national_orders')
      // Con aviso (pagado, pago doble…) se vuelve a prender la alerta roja del POS.
      .update({ ...cambios, ...(aviso ? { owner_seen_at: null } : {}), updated_at: new Date().toISOString() })
      .eq('id', pedido.id)
    // Si dos avisos llegan juntos, solo uno pasa el pedido a "pagado" (y solo uno avisa).
    if (cambios.status === 'paid') consulta = consulta.eq('status', 'pending_payment')
    const { data: actualizado, error: updateError } = await consulta.select('id')
    if (updateError) throw updateError
    if (aviso && actualizado?.length) {
      await sendBotAlert(`Pedido nacional *N-${pedido.folio}* (${pedido.customer_name}) · $${Number(pago.transaction_amount).toFixed(2)}\n${MENSAJES[aviso]}`)
    }
  } else if (aviso) {
    await sendBotAlert(`Pedido nacional *N-${pedido.folio}* (${pedido.customer_name}) · $${Number(pago.transaction_amount).toFixed(2)}\n${MENSAJES[aviso]}`)
  }
  return { pedidoId: pedido.id as string, status: pago.status }
}
