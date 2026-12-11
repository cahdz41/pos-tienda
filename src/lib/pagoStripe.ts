// Traduce un cobro de Stripe al mismo formato que usamos con Mercado Pago, para reusar
// evaluarPago() (pagoMercadoPago.ts) y las columnas mp_* del pedido.
// Sin red ni base de datos (se prueba en tests/pagoStripe.test.mjs).
//
// En las columnas mp_*: mp_payment_id = id del PaymentIntent (pi_…),
// mp_payment_method = 'stripe:card' / 'stripe:oxxo'. Así el panel sabe que fue Stripe.

import type { PagoMercadoPago } from './pagoMercadoPago.ts'

/** Lo que leemos de un PaymentIntent de Stripe (con payment_method y latest_charge expandidos). */
export interface IntentStripe {
  id: string
  status: string
  amount: number
  amount_received?: number | null
  currency: string
  metadata?: Record<string, string> | null
  payment_method?: { type?: string | null } | string | null
  payment_method_types?: string[] | null
  latest_charge?: { refunded?: boolean | null; disputed?: boolean | null } | string | null
}

/** Lo que leemos de una Checkout Session de Stripe (con payment_intent expandido). */
export interface SesionStripe {
  id: string
  status: string | null          // open | complete | expired
  payment_status: string         // paid | unpaid | no_payment_required
  client_reference_id?: string | null
  payment_intent?: IntentStripe | string | null
}

/** Estado al estilo Mercado Pago, que es lo que entienden evaluarPago y estadoParaCliente. */
export function estadoDeIntent(pi: IntentStripe, disputa = false): string {
  const cargo = typeof pi.latest_charge === 'object' ? pi.latest_charge : null
  if (disputa || cargo?.disputed) return 'charged_back'
  if (cargo?.refunded) return 'refunded'
  switch (pi.status) {
    case 'succeeded': return 'approved'
    case 'processing':
    case 'requires_action': return 'pending'          // p. ej. ficha de OXXO aún sin pagar
    case 'requires_capture': return 'authorized'
    case 'canceled':
    case 'requires_payment_method': return 'rejected'
    default: return 'pending'
  }
}

/** Un PaymentIntent como pago al estilo Mercado Pago. pedidoId sale de su metadata. */
export function pagoDeIntent(pi: IntentStripe, opciones: { pedidoId?: string | null; disputa?: boolean } = {}): PagoMercadoPago {
  const tipo = typeof pi.payment_method === 'object' && pi.payment_method?.type
    ? pi.payment_method.type
    : pi.payment_method_types?.[0] ?? 'card'
  const centavos = pi.status === 'succeeded' && pi.amount_received ? pi.amount_received : pi.amount
  return {
    id: pi.id,
    status: estadoDeIntent(pi, opciones.disputa),
    status_detail: pi.status,
    transaction_amount: Math.round(centavos) / 100,
    currency_id: pi.currency.toUpperCase(),
    external_reference: opciones.pedidoId ?? pi.metadata?.pedido_id ?? null,
    payment_method_id: `stripe:${tipo}`,
  }
}

/**
 * Una Checkout Session como pago. null mientras el cliente no termina (sesión abierta o
 * vencida sin pagar): no hay nada que guardar.
 */
export function pagoDeSesion(sesion: SesionStripe): PagoMercadoPago | null {
  if (sesion.status !== 'complete') return null
  const pi = typeof sesion.payment_intent === 'object' ? sesion.payment_intent : null
  if (!pi) return null
  return pagoDeIntent(pi, { pedidoId: sesion.client_reference_id ?? pi.metadata?.pedido_id })
}

/** OXXO solo acepta de $10 a $10,000 MXN por ficha. */
export const OXXO_MAXIMO = 10_000

/** Pesos a centavos para Stripe (sin errores de punto flotante). */
export const aCentavos = (pesos: number | string) => Math.round(Number(pesos) * 100)

/**
 * Convierte un objeto a formulario de Stripe: { a: { b: [1] } } → "a[b][0]=1".
 * Stripe no recibe JSON en su API.
 */
export function formularioStripe(datos: Record<string, unknown>): string {
  const partes: string[] = []
  const agregar = (clave: string, valor: unknown) => {
    if (valor === undefined || valor === null) return
    if (Array.isArray(valor)) valor.forEach((v, i) => agregar(`${clave}[${i}]`, v))
    else if (typeof valor === 'object') for (const [k, v] of Object.entries(valor)) agregar(`${clave}[${k}]`, v)
    else partes.push(`${encodeURIComponent(clave)}=${encodeURIComponent(String(valor))}`)
  }
  for (const [k, v] of Object.entries(datos)) agregar(k, v)
  return partes.join('&')
}
