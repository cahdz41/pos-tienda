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

/** Lo que le toca hacer al dueño con un pedido que ya está en TSN (null: nada). */
export function pendienteDelDueno(p: {
  status: string
  tsn_status?: string | null
  tsn_folio_odoo?: string | null
  tsn_cotizacion_aprobada_at?: string | null
  comprobante_path?: string | null
  comprobante_enviado_at?: string | null
  tsn_pago_validado_at?: string | null
}): 'aprobar_cotizacion' | 'subir_comprobante' | 'reenviar_comprobante' | null {
  if (p.status !== 'sent_to_tsn' || p.tsn_pago_validado_at) return null
  if (p.tsn_status !== 'nuevo' && p.tsn_status !== 'cotizado') return null
  if (p.tsn_status === 'cotizado' && p.tsn_folio_odoo && !p.tsn_cotizacion_aprobada_at) return 'aprobar_cotizacion'
  if (!p.comprobante_path) return 'subir_comprobante'
  if (!p.comprobante_enviado_at) return 'reenviar_comprobante'
  return null
}
