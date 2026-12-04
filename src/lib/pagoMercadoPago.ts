// Decide qué hacer con un pedido nacional cuando Mercado Pago nos dice cómo va un pago.
// Sin red ni base de datos (se prueba en tests/pagoMercadoPago.test.mjs).
// Regla del dueño: un pago aprobado deja el pedido como "pagado"; el dueño lo revisa y
// él lo manda a TSN. Nunca se manda a TSN desde aquí.

export interface PedidoParaPago {
  id: string
  status: string
  total: number | string
  mp_payment_id: string | null
  mp_status: string | null
}

export interface PagoMercadoPago {
  id: number | string
  status: string
  status_detail?: string | null
  transaction_amount: number
  currency_id: string
  external_reference?: string | null
  payment_method_id?: string | null
}

/** Para avisarle al dueño (Telegram). null = no hace falta avisar. */
export type AvisoPago =
  | 'pagado'            // pago aprobado: revisa el pedido y mándalo a TSN
  | 'monto_distinto'    // aprobado, pero no cuadra con el total: no se marca pagado
  | 'pagado_cancelado'  // pagaron un pedido que ya estaba cancelado: hay que devolver
  | 'pago_doble'        // el pedido ya estaba pagado y llegó otro pago aprobado
  | 'reembolso'         // el pago se devolvió o hubo contracargo
  | null

const APROBADO = 'approved'

export function montoCuadra(pedido: Pick<PedidoParaPago, 'total'>, pago: Pick<PagoMercadoPago, 'transaction_amount' | 'currency_id'>) {
  return pago.currency_id === 'MXN' && Math.abs(Number(pago.transaction_amount) - Number(pedido.total)) < 0.01
}

export function evaluarPago(
  pedido: PedidoParaPago,
  pago: PagoMercadoPago,
  ahora: string,
): { cambios: Record<string, unknown> | null; aviso: AvisoPago } {
  if (String(pago.external_reference ?? '') !== pedido.id) return { cambios: null, aviso: null }

  const idPago = String(pago.id)
  const mismoPago = pedido.mp_payment_id === idPago
  const yaAprobado = pedido.mp_status === APROBADO

  // Ya hay un pago aprobado y llega otro intento distinto.
  if (yaAprobado && !mismoPago) {
    return { cambios: null, aviso: pago.status === APROBADO ? 'pago_doble' : null }
  }
  // El mismo aviso repetido (Mercado Pago reintenta): nada que cambiar.
  if (mismoPago && pedido.mp_status === pago.status) return { cambios: null, aviso: null }

  const cambios: Record<string, unknown> = {
    mp_payment_id: idPago,
    mp_status: pago.status,
    mp_status_detail: pago.status_detail ?? null,
    mp_payment_method: pago.payment_method_id ?? null,
    mp_amount: Number(pago.transaction_amount),
    mp_updated_at: ahora,
  }

  if (pago.status === APROBADO) {
    if (!montoCuadra(pedido, pago)) return { cambios, aviso: 'monto_distinto' }
    if (pedido.status === 'pending_payment') return { cambios: { ...cambios, status: 'paid', paid_at: ahora }, aviso: 'pagado' }
    if (pedido.status === 'cancelled') return { cambios, aviso: 'pagado_cancelado' }
    // El dueño ya lo había marcado pagado (por WhatsApp) y además pagaron en línea.
    return { cambios, aviso: 'pago_doble' }
  }

  if ((pago.status === 'refunded' || pago.status === 'charged_back') && mismoPago) {
    return { cambios, aviso: 'reembolso' }
  }
  return { cambios, aviso: null }
}

/** Texto para el cliente según el estado del pago en Mercado Pago. */
export function estadoParaCliente(pedidoStatus: string, mpStatus: string | null) {
  if (pedidoStatus === 'cancelled') return 'cancelado' as const
  if (mpStatus === APROBADO || ['paid', 'sent_to_tsn', 'shipped', 'delivered'].includes(pedidoStatus)) return 'pagado' as const
  if (mpStatus === 'pending' || mpStatus === 'in_process' || mpStatus === 'authorized') return 'en_proceso' as const
  if (mpStatus === 'rejected' || mpStatus === 'cancelled') return 'rechazado' as const
  return 'sin_pagar' as const
}
