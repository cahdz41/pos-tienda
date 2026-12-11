import 'server-only'
import { createAdminClient } from '@/lib/supabase-admin'
import { sendBotAlert } from '@/lib/telegram'
import { evaluarPago, type AvisoPago, type PagoMercadoPago, type PedidoParaPago } from '@/lib/pagoMercadoPago'
import { NOMBRE_PROCESADOR, type Procesador } from '@/lib/pagoEnLinea'

// Guarda en el pedido nacional lo que dice el procesador de pagos (Stripe o Mercado Pago).
// El pago llega ya leído del procesador con nuestra llave (nunca del aviso tal cual).

const COLUMNAS = 'id, folio, status, total, mp_payment_id, mp_status, customer_name'

function mensaje(aviso: Exclude<AvisoPago, null>, procesador: Procesador) {
  const nombre = NOMBRE_PROCESADOR[procesador]
  switch (aviso) {
    case 'pagado': return `✅ Pagado con ${nombre}. Revísalo en Configuración tienda → Pedidos nacionales y mándalo a TSN.`
    case 'monto_distinto': return `❗ Llegó un pago aprobado que NO coincide con el total. No se marcó como pagado: revísalo en ${nombre}.`
    case 'pagado_cancelado': return `❗ Pagaron un pedido que estaba CANCELADO. Hay que devolver el dinero desde ${nombre} o reactivarlo.`
    case 'pago_doble': return `❗ Este pedido ya estaba pagado y llegó OTRO pago aprobado. Revisa en ${nombre} y devuelve uno.`
    case 'reembolso': return `❗ El pago se devolvió o el cliente lo desconoció (contracargo) en ${nombre}. Revisa antes de enviar.`
  }
}

export async function aplicarPago(pago: PagoMercadoPago, procesador: Procesador) {
  const pedidoId = String(pago.external_reference ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return null

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any
  const { data: pedido, error } = await supabase.from('store_national_orders').select(COLUMNAS).eq('id', pedidoId).maybeSingle()
  if (error) throw error
  if (!pedido) return null

  const avisar = (aviso: Exclude<AvisoPago, null>) => sendBotAlert(
    `Pedido nacional *N-${pedido.folio}* (${pedido.customer_name}) · $${Number(pago.transaction_amount).toFixed(2)}\n${mensaje(aviso, procesador)}`,
  )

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
    if (aviso && actualizado?.length) await avisar(aviso)
  } else if (aviso) {
    await avisar(aviso)
  }
  return { pedidoId: pedido.id as string, status: pago.status }
}
