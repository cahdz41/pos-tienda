import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { guardarArchivoNacional } from '@/lib/archivosNacionales'
import { sincronizarConTsn } from '@/lib/sincronizarTsn'
import { TsnApiError } from '@/lib/tsnApi'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

/**
 * POST multipart { id, archivo }: comprobante de tu pago a TSN.
 * Se guarda aquí (bucket comprobantes-nacionales) y, si el pedido ya está en TSN, se le manda.
 * Si todavía no está en TSN, se manda solo al presionar «enviar a TSN».
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response

  const form = await request.formData().catch(() => null)
  const id = form?.get('id')
  if (typeof id !== 'string' || !UUID.test(id)) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })

  const { data: pedido, error } = await db().from('store_national_orders').select('*').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: 'No se pudo leer el pedido' }, { status: 500 })
  if (!pedido) return NextResponse.json({ error: 'El pedido no existe' }, { status: 404 })
  if (pedido.status === 'cancelled') return NextResponse.json({ error: 'El pedido está cancelado' }, { status: 409 })
  if (pedido.tsn_pago_validado_at) return NextResponse.json({ error: 'TSN ya validó el pago de este pedido' }, { status: 409 })

  const guardado = await guardarArchivoNacional(form?.get('archivo'), 'comprobantes', pedido.folio)
  if (!guardado.ok) return NextResponse.json({ error: guardado.error }, { status: 400 })

  const ahora = new Date().toISOString()
  const { data: actual, error: updateError } = await db().from('store_national_orders')
    .update({ comprobante_path: guardado.ruta, comprobante_subido_at: ahora, comprobante_enviado_at: null, updated_at: ahora })
    .eq('id', pedido.id)
    .select('*')
    .single()
  if (updateError) return NextResponse.json({ error: 'No se pudo guardar el comprobante. ¿Ya se ejecutó sql/pedidos_nacionales_tsn_flujo.sql?' }, { status: 500 })

  if (!actual.tsn_reference || !actual.tsn_folio) return NextResponse.json({ pedido: actual })
  try {
    return NextResponse.json({ pedido: (await sincronizarConTsn(actual, { avisar: false })).pedido })
  } catch (tsnError) {
    const mensaje = tsnError instanceof TsnApiError ? tsnError.message : 'No se pudo conectar con TSN'
    return NextResponse.json({ pedido: actual, error: `Comprobante guardado, pero no llegó a TSN: ${mensaje}. Reintenta con «Actualizar TSN».` }, { status: 502 })
  }
}
