import 'server-only'
import { SITE_URL } from '@/lib/site'
import { aplicarPago } from '@/lib/pagoPedido'
import { aCentavos, formularioStripe, OXXO_MAXIMO, pagoDeIntent, pagoDeSesion, type IntentStripe, type SesionStripe } from '@/lib/pagoStripe'
import type { PedidoParaCobrar } from '@/lib/mercadoPago'

// Stripe (Checkout) para los pedidos nacionales: tarjeta de crédito/débito y OXXO.
// La llave (STRIPE_SECRET_KEY) vive solo en el servidor: /var/www/pos-v2/.env.production.
// Primero se prueba con la llave de prueba (sk_test_…) y luego se cambia por la real (sk_live_…).

const API = 'https://api.stripe.com/v1'
const llave = () => process.env.STRIPE_SECRET_KEY?.trim() || ''

export const stripeConfigurado = () => llave().length > 0

export class StripeError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function llamar<T>(ruta: string, init: { method?: string; datos?: Record<string, unknown>; idempotencia?: string } = {}): Promise<T> {
  const response = await fetch(`${API}${ruta}`, {
    method: init.method ?? 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${llave()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(init.idempotencia ? { 'Idempotency-Key': init.idempotencia } : {}),
    },
    body: init.datos ? formularioStripe(init.datos) : undefined,
    signal: AbortSignal.timeout(20_000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    console.error('Stripe', ruta, response.status, data?.error?.message ?? data)
    throw new StripeError(data?.error?.message || `Error ${response.status} de Stripe`, response.status)
  }
  return data as T
}

/** Crea el cobro en Stripe Checkout y regresa la liga a donde mandamos al cliente. */
export async function crearSesionStripe(pedido: PedidoParaCobrar) {
  const regreso = `${SITE_URL}/tienda/nacional/pedido/${pedido.public_token}`
  const total = Number(pedido.total)
  const metodos = total <= OXXO_MAXIMO ? ['card', 'oxxo'] : ['card']
  const data = await llamar<{ id: string; url: string }>('/checkout/sessions', {
    method: 'POST',
    idempotencia: `${pedido.id}-${Date.now()}`,
    datos: {
      mode: 'payment',
      locale: 'es-419',
      payment_method_types: metodos,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'mxn',
          unit_amount: aCentavos(total),
          product_data: { name: `Pedido N-${pedido.folio} · Chocholand Suplementos` },
        },
      }],
      customer_email: pedido.customer_email || undefined,
      client_reference_id: pedido.id,
      metadata: { pedido_id: pedido.id, folio: pedido.folio },
      payment_intent_data: { metadata: { pedido_id: pedido.id, folio: pedido.folio } },
      payment_method_options: total <= OXXO_MAXIMO ? { oxxo: { expires_after_days: 2 } } : undefined,
      success_url: `${regreso}?stripe_sesion={CHECKOUT_SESSION_ID}`,
      cancel_url: regreso,
    },
  })
  return { sesionId: data.id, url: data.url }
}

const EXPANDIR_INTENT = ['payment_method', 'latest_charge']

/** Lee la sesión en Stripe (la única fuente confiable) y actualiza el pedido. */
export async function procesarSesionStripe(sesionId: string) {
  const expandir = EXPANDIR_INTENT.map(e => `expand[]=payment_intent.${e}`).join('&')
  const sesion = await llamar<SesionStripe>(`/checkout/sessions/${encodeURIComponent(sesionId)}?${expandir}`)
  const pago = pagoDeSesion(sesion)
  return pago ? aplicarPago(pago, 'stripe') : null
}

/** Lee un PaymentIntent (devoluciones y contracargos) y actualiza el pedido. */
export async function procesarIntentStripe(intentId: string, opciones: { disputa?: boolean } = {}) {
  const expandir = EXPANDIR_INTENT.map(e => `expand[]=${e}`).join('&')
  const pi = await llamar<IntentStripe>(`/payment_intents/${encodeURIComponent(intentId)}?${expandir}`)
  if (!pi.metadata?.pedido_id) return null   // un cobro que no es de la tienda nacional
  return aplicarPago(pagoDeIntent(pi, opciones), 'stripe')
}

/** Confirma que una disputa (contracargo) existe de verdad en nuestra cuenta. */
export async function leerDisputaStripe(disputaId: string) {
  return llamar<{ id: string; payment_intent: string | null; status: string }>(`/disputes/${encodeURIComponent(disputaId)}`)
}
