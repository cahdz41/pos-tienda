import 'server-only'

import { createAdminClient } from '@/lib/supabase-admin'
import { sendBotAlert } from '@/lib/telegram'
import { archivoTsn, pedidoTsn, subirComprobanteTsn, TsnApiError, type TsnPedido } from '@/lib/tsnApi'
import { cambiosDesdeTsn } from '@/lib/flujoTsn'
import { copiarDesdeUrl, leerArchivoNacional } from '@/lib/archivosNacionales'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fila = Record<string, any> & { id: string; folio: number; status: string; tsn_reference: string | null }

/** Manda a TSN el comprobante guardado aquí, si TSN todavía lo acepta. Devuelve el pedido de TSN o null. */
export async function reenviarComprobante(pedido: Fila): Promise<TsnPedido | null> {
  if (!pedido.tsn_reference || !pedido.comprobante_path) return null
  const archivo = await leerArchivoNacional(pedido.comprobante_path)
  if (!archivo) throw new TsnApiError('No se encontró el comprobante guardado.', 404, 'sin_archivo')
  const nombre = pedido.comprobante_path.split('/').pop() ?? 'comprobante'
  return subirComprobanteTsn(pedido.tsn_reference, archivo, nombre)
}

/**
 * Trae de TSN cómo va el pedido y lo guarda aquí: cotización (copia el PDF), pago validado,
 * guías, entrega. Si hay un comprobante guardado que TSN aún no tiene, se lo manda.
 * `avisar`: novedades → Telegram y alerta roja en el POS (para los avisos que llegan solos).
 */
export async function sincronizarConTsn(pedido: Fila, { avisar }: { avisar: boolean }): Promise<{ pedido: Fila; novedades: string[] }> {
  if (!pedido.tsn_reference) return { pedido, novedades: [] }
  let enTsn = await pedidoTsn(pedido.tsn_reference)
  if (!enTsn) throw new TsnApiError('TSN no encuentra este pedido', 404, 'no_encontrado')

  const extra: Record<string, unknown> = {}
  // Comprobante guardado aquí que TSN no tiene (se subió antes de mandar el pedido, o falló el envío).
  if (pedido.comprobante_path && !enTsn.pago?.comprobante_subido && (enTsn.estado === 'nuevo' || enTsn.estado === 'cotizado')) {
    try {
      enTsn = (await reenviarComprobante(pedido)) ?? enTsn
      extra.comprobante_enviado_at = new Date().toISOString()
    } catch (error) {
      console.error(`No se pudo mandar el comprobante de N-${pedido.folio} a TSN:`, error)
    }
  } else if (pedido.comprobante_path && enTsn.pago?.comprobante_subido && !pedido.comprobante_enviado_at) {
    extra.comprobante_enviado_at = enTsn.pago.comprobante_subido
  }

  const ahora = new Date().toISOString()
  const { cambios, novedades } = cambiosDesdeTsn(pedido, enTsn, ahora)

  // Copia de la cotización de Odoo, cada vez que TSN la cambia.
  const cotizacionNueva = enTsn.cotizacion?.cotizado && enTsn.cotizacion.cotizado !== pedido.tsn_cotizado_at
  if (enTsn.cotizacion?.con_archivo && (cotizacionNueva || !pedido.tsn_cotizacion_path)) {
    const url = await archivoTsn(pedido.tsn_reference, 'cotizacion').catch(() => null)
    const ruta = url ? await copiarDesdeUrl(url, pedido.folio) : null
    if (ruta) extra.tsn_cotizacion_path = ruta
  } else if (enTsn.cotizacion && !enTsn.cotizacion.con_archivo) {
    extra.tsn_cotizacion_path = null
  }

  const { data, error } = await db()
    .from('store_national_orders')
    .update({ ...cambios, ...extra, ...(avisar && novedades.length ? { owner_seen_at: null } : {}), updated_at: ahora })
    .eq('id', pedido.id)
    .select('*')
    .single()
  if (error) throw error

  if (avisar && novedades.length) await sendBotAlert(`📦 TSN · ${novedades.join('\n')}`)
  return { pedido: data as Fila, novedades }
}
