import 'server-only'

import { createAdminClient } from '@/lib/supabase-admin'
import { sendBotAlert } from '@/lib/telegram'
import { archivoTsn, pedidoTsn, subirComprobanteTsn, TsnApiError } from '@/lib/tsnApi'
import { cambiosDesdeTsn } from '@/lib/flujoTsn'
import { copiarDesdeUrl, leerArchivoNacional } from '@/lib/archivosNacionales'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fila = Record<string, any> & { id: string; folio: number; status: string; tsn_reference: string | null }

/**
 * Manda a TSN el comprobante guardado aquí (con su nota) y luego trae cómo va el pedido.
 * Solo cuando el dueño lo pide: nunca se manda solo.
 */
export async function enviarComprobante(pedido: Fila): Promise<Fila> {
  if (!pedido.tsn_reference || !pedido.tsn_folio) throw new TsnApiError('Primero manda el pedido a TSN.', 409, 'sin_tsn')
  if (!pedido.comprobante_path) throw new TsnApiError('Primero adjunta el comprobante.', 409, 'sin_comprobante')
  const archivo = await leerArchivoNacional(pedido.comprobante_path)
  if (!archivo) throw new TsnApiError('No se encontró el comprobante guardado. Vuelve a adjuntarlo.', 404, 'sin_archivo')
  const nombre = pedido.comprobante_path.split('/').pop() ?? 'comprobante'
  await subirComprobanteTsn(pedido.tsn_reference, archivo, nombre, pedido.comprobante_nota)
  const ahora = new Date().toISOString()
  const { data, error } = await db().from('store_national_orders')
    .update({ comprobante_enviado_at: ahora, updated_at: ahora })
    .eq('id', pedido.id).select('*').single()
  if (error) throw error
  return (await sincronizarConTsn(data as Fila, { avisar: false })).pedido
}

/**
 * Trae de TSN cómo va el pedido y lo guarda aquí: cotización (copia el PDF), pago validado,
 * guías, entrega. No manda el comprobante: eso solo con enviarComprobante().
 * `avisar`: novedades → Telegram y alerta roja en el POS (para los avisos que llegan solos).
 */
export async function sincronizarConTsn(pedido: Fila, { avisar }: { avisar: boolean }): Promise<{ pedido: Fila; novedades: string[] }> {
  if (!pedido.tsn_reference) return { pedido, novedades: [] }
  const enTsn = await pedidoTsn(pedido.tsn_reference)
  if (!enTsn) throw new TsnApiError('TSN no encuentra este pedido', 404, 'no_encontrado')

  const extra: Record<string, unknown> = {}

  const ahora = new Date().toISOString()
  const { cambios, novedades } = cambiosDesdeTsn(pedido, enTsn, ahora)

  // Copia de la cotización de Odoo, cada vez que TSN la cambia.
  const cotizacionNueva = enTsn.cotizacion?.cotizado && enTsn.cotizacion.cotizado !== pedido.tsn_cotizado_at
  if (enTsn.cotizacion?.con_archivo && (cotizacionNueva || !pedido.tsn_cotizacion_path)) {
    const ruta = await copiarCotizacion(pedido)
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

/** Copia aquí el PDF de la cotización de TSN. Devuelve la ruta o null (y deja el motivo en el log). */
export async function copiarCotizacion(pedido: Fila): Promise<string | null> {
  if (!pedido.tsn_reference) return null
  try {
    const url = await archivoTsn(pedido.tsn_reference, 'cotizacion')
    if (!url) return null
    const ruta = await copiarDesdeUrl(url, pedido.folio)
    if (!ruta) console.error(`N-${pedido.folio}: no se pudo copiar la cotización de TSN`)
    return ruta
  } catch (error) {
    console.error(`N-${pedido.folio}: error al pedir la cotización a TSN:`, error)
    return null
  }
}
