// Qué cambia en un pedido nacional cuando TSN avanza su pre-pedido (cotización, pago, guías).
// Sin red ni base de datos: se prueba en tests/flujoTsn.test.mjs.

export interface GuiaTsn { paqueteria: string; numero: string }

/** Lo que devuelve GET /pedidos/ref:… de la API de socios de TSN (solo lo que se usa aquí). */
export interface PedidoTsnFlujo {
  folio: number
  estado: 'nuevo' | 'cotizado' | 'pagado' | 'enviado' | 'entregado' | 'cancelado'
  cotizacion?: { folio_odoo: string | null; cotizado: string | null; con_archivo: boolean; aprobada: string | null }
  pago?: { comprobante_subido: string | null; validado: string | null }
  guias?: GuiaTsn[]
  paqueteria: string | null
  numero_guia: string | null
  entregado?: string | null
  recogio?: string | null
}

export interface PedidoLocalFlujo {
  folio: number
  status: string
  tsn_status?: string | null
  tsn_folio_odoo?: string | null
  tsn_cotizado_at?: string | null
  tsn_pago_validado_at?: string | null
  tsn_guias?: GuiaTsn[] | null
  tsn_entregado_at?: string | null
  shipping?: { modo_entrega?: string } | null
}

const mismasGuias = (a: GuiaTsn[], b: GuiaTsn[]) =>
  a.length === b.length && a.every((g, i) => g.numero === b[i].numero && g.paqueteria === b[i].paqueteria)

/**
 * Cambios para guardar y novedades para avisarte (Telegram + alerta roja).
 * `status`: enviado/entregado en TSN → 'shipped'; cancelado en TSN → 'cancelled'.
 */
export function cambiosDesdeTsn(local: PedidoLocalFlujo, tsn: PedidoTsnFlujo, ahora: string) {
  const guias = Array.isArray(tsn.guias) && tsn.guias.length
    ? tsn.guias
    : tsn.numero_guia ? [{ paqueteria: tsn.paqueteria ?? '', numero: tsn.numero_guia }] : []
  const folioOdoo = tsn.cotizacion?.folio_odoo ?? null
  const cotizado = tsn.cotizacion?.cotizado ?? null
  const validado = tsn.pago?.validado ?? null
  const entregado = tsn.entregado ?? null
  const local_ = (local.shipping?.modo_entrega ?? 'paqueteria') !== 'paqueteria'

  const cambios: Record<string, unknown> = {
    tsn_folio: tsn.folio,
    tsn_status: tsn.estado,
    tsn_carrier: guias[0]?.paqueteria ?? null,
    tsn_tracking: guias[0]?.numero ?? null,
    tsn_folio_odoo: folioOdoo,
    tsn_cotizado_at: cotizado,
    tsn_cotizacion_aprobada_at: tsn.cotizacion?.aprobada ?? null,
    tsn_pago_validado_at: validado,
    tsn_guias: guias,
    tsn_entregado_at: entregado,
    tsn_recogio: tsn.recogio ?? null,
    tsn_updated_at: ahora,
  }
  if ((tsn.estado === 'enviado' || tsn.estado === 'entregado') && ['paid', 'sent_to_tsn'].includes(local.status)) cambios.status = 'shipped'
  if (tsn.estado === 'cancelado' && local.status !== 'delivered') cambios.status = 'cancelled'

  const n = `N-${local.folio}`
  const novedades: string[] = []
  if (folioOdoo && (folioOdoo !== (local.tsn_folio_odoo ?? null) || cotizado !== (local.tsn_cotizado_at ?? null))) {
    novedades.push(`TSN cotizó ${n} (Odoo ${folioOdoo}). Revisa la cotización y apruébala en Config. Tienda.`)
  }
  if (validado && !local.tsn_pago_validado_at) novedades.push(`TSN validó tu pago de ${n}.`)
  if (guias.length && !mismasGuias(guias, local.tsn_guias ?? [])) {
    novedades.push(`${n} enviado: ${guias.map(g => `${g.paqueteria} ${g.numero}`).join(', ')}.`)
  }
  if (entregado && !local.tsn_entregado_at) {
    novedades.push(local_
      ? `${n} listo: se recogió en TSN${tsn.recogio ? ` (${tsn.recogio})` : ''}. Falta entregarlo al cliente.`
      : `${n} entregado en TSN${tsn.recogio ? ` a ${tsn.recogio}` : ''}.`)
  }
  if (tsn.estado === 'cancelado' && local.tsn_status !== 'cancelado') novedades.push(`TSN canceló ${n}.`)

  return { cambios, novedades }
}

export interface PedidoDueno {
  status: string
  tsn_folio?: number | null
  tsn_status?: string | null
  tsn_folio_odoo?: string | null
  tsn_cotizacion_aprobada_at?: string | null
  comprobante_enviado_at?: string | null
  tsn_pago_validado_at?: string | null
  shipping?: { modo_entrega?: string } | null
}

const esLocal = (p: PedidoDueno) => (p.shipping?.modo_entrega ?? 'paqueteria') !== 'paqueteria'

/** Los pasos del pedido, en orden, y si ya quedaron resueltos (se pintan en verde). */
export function pasosDelPedido(p: PedidoDueno): { titulo: string; hecho: boolean }[] {
  const validado = Boolean(p.tsn_pago_validado_at) || ['pagado', 'enviado', 'entregado'].includes(p.tsn_status ?? '')
  const salio = ['enviado', 'entregado'].includes(p.tsn_status ?? '') || ['shipped', 'delivered'].includes(p.status)
  return [
    { titulo: 'Cliente pagó', hecho: p.status !== 'pending_payment' && p.status !== 'cancelled' },
    { titulo: 'Enviado a TSN', hecho: Boolean(p.tsn_folio) },
    { titulo: 'TSN cotizó', hecho: Boolean(p.tsn_folio_odoo) || validado },
    { titulo: 'Aprobaste cotización', hecho: Boolean(p.tsn_cotizacion_aprobada_at) || validado },
    { titulo: 'Comprobante a TSN', hecho: Boolean(p.comprobante_enviado_at) || validado },
    { titulo: 'TSN validó pago', hecho: validado },
    { titulo: esLocal(p) ? 'Recogido en TSN' : 'Enviado con guía', hecho: salio },
    { titulo: 'Entregado al cliente', hecho: p.status === 'delivered' },
  ]
}

export type Accion = 'confirmar_pago' | 'enviar_a_tsn' | 'aprobar_cotizacion' | 'enviar_comprobante' | 'recoger' | 'entregar'

/**
 * Qué sigue y a quién le toca. quien: 'tu' (el dueño), 'tsn' (esperar a TSN), 'listo' o 'cancelado'.
 * `accion` indica qué recuadro resaltar.
 */
export function siguientePaso(p: PedidoDueno): { texto: string; quien: 'tu' | 'tsn' | 'listo' | 'cancelado'; accion?: Accion } {
  if (p.status === 'cancelled') return { texto: 'Pedido cancelado.', quien: 'cancelado' }
  if (p.status === 'delivered') return { texto: 'Entregado al cliente. Nada pendiente.', quien: 'listo' }
  if (p.status === 'pending_payment') return { texto: 'Cuando el cliente pague, confirma el pago y manda el pedido a TSN.', quien: 'tu', accion: 'confirmar_pago' }
  if (!p.tsn_folio) return { texto: 'Revisa productos y dirección, y manda el pedido a TSN.', quien: 'tu', accion: 'enviar_a_tsn' }
  if (p.tsn_status === 'cancelado') return { texto: 'TSN canceló el pedido.', quien: 'cancelado' }

  const validado = Boolean(p.tsn_pago_validado_at) || ['pagado', 'enviado', 'entregado'].includes(p.tsn_status ?? '')
  if (!validado) {
    if (p.tsn_status === 'cotizado' && p.tsn_folio_odoo && !p.tsn_cotizacion_aprobada_at) {
      return { texto: 'Abre la cotización de TSN, revisa que sea lo que pidió el cliente y apruébala.', quien: 'tu', accion: 'aprobar_cotizacion' }
    }
    if (!p.comprobante_enviado_at) {
      return p.tsn_folio_odoo
        ? { texto: 'Paga a TSN lo de la cotización y envíale tu comprobante.', quien: 'tu', accion: 'enviar_comprobante' }
        : { texto: 'TSN está revisando existencias para hacer la cotización. Si ya le pagaste, puedes enviarle tu comprobante.', quien: 'tsn', accion: 'enviar_comprobante' }
    }
    if (!p.tsn_folio_odoo) return { texto: 'TSN está revisando existencias para hacer la cotización.', quien: 'tsn' }
    return { texto: 'TSN está revisando tu comprobante para validar el pago.', quien: 'tsn' }
  }
  if (p.status !== 'shipped') {
    return esLocal(p)
      ? { texto: 'Pago validado: pasa a recoger el pedido a TSN.', quien: 'tu', accion: 'recoger' }
      : { texto: 'Pago validado: TSN está preparando el envío.', quien: 'tsn' }
  }
  return esLocal(p)
    ? { texto: 'Lleva o entrega el pedido al cliente y márcalo entregado.', quien: 'tu', accion: 'entregar' }
    : { texto: 'En paquetería. Cuando le llegue al cliente, márcalo entregado.', quien: 'tu', accion: 'entregar' }
}
