import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { aprobarCotizacionTsn, crearPedidoTsn, TsnApiError } from '@/lib/tsnApi'
import { enviarComprobante, sincronizarConTsn } from '@/lib/sincronizarTsn'
import { envioParaTsn } from '@/lib/datosEnvio'

// Panel del dueño para pedidos nacionales (solo rol owner).
// GET            → últimos 200 pedidos
// PATCH { id, accion }
//   'pagado'          marca pagado y lo manda a TSN como pre-pedido
//   'reenviar_tsn'    reintenta el envío a TSN (mismo número de referencia: no se duplica)
//   'actualizar_tsn'  trae de TSN cotización, pago, guías y entrega (y le manda el comprobante si le falta)
//   'aprobar_cotizacion' apruebas la cotización de Odoo que hizo TSN
//   'enviar_comprobante' { nota? } manda a TSN el comprobante que adjuntaste
// En 'pagado' / 'reenviar_tsn', { enviar_comprobante: true } manda también el comprobante adjunto.
//   'entregado'       marca entregado
//   'cancelar'        cancela (solo si aún no se mandó a TSN)
// PATCH { accion: 'vistos', ids } → apaga la alerta roja de esos pedidos
// Alerta del menú: /api/store/nacional/admin/alerta
// Comprobante: POST /api/store/nacional/admin/comprobante · Archivos: GET /api/store/nacional/admin/archivo
// Avisos de TSN: POST /api/store/nacional/tsn/aviso

// '*': incluye las columnas de Mercado Pago si ya existen (sql/pedidos_nacionales_mercadopago.sql).
const COLUMNAS = '*'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VENDEDOR = 'Chocholand'
// Para entregas locales TSN contacta a la tienda (últimos 10 dígitos del WhatsApp).
const TELEFONO_TIENDA = (process.env.NEXT_PUBLIC_STORE_WHATSAPP || '524427086715').replace(/\D/g, '').slice(-10)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  const { data, error } = await db()
    .from('store_national_orders')
    .select(COLUMNAS)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) {
    console.error('Error en GET /api/store/nacional/admin:', error)
    return NextResponse.json({ error: 'No se pudieron cargar los pedidos nacionales. ¿Ya se ejecutó sql/pedidos_nacionales.sql?' }, { status: 500 })
  }
  return NextResponse.json({ pedidos: data ?? [] })
}

export async function PATCH(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)

  // { accion: 'vistos', ids: [...] }: el dueño ya vio estos pedidos → se apaga la alerta roja.
  if (body?.accion === 'vistos') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown) => typeof id === 'string' && UUID.test(id)).slice(0, 200) : []
    if (ids.length) {
      const { error } = await db().from('store_national_orders')
        .update({ owner_seen_at: new Date().toISOString() })
        .in('id', ids)
        .is('owner_seen_at', null)
      if (error) return NextResponse.json({ error: 'No se pudo marcar como visto' }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  if (typeof body?.id !== 'string' || !UUID.test(body.id)) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })

  const supabase = db()
  const { data: pedido, error } = await supabase.from('store_national_orders').select(COLUMNAS).eq('id', body.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'No se pudo leer el pedido' }, { status: 500 })
  if (!pedido) return NextResponse.json({ error: 'El pedido no existe' }, { status: 404 })

  const actualizar = async (cambios: Record<string, unknown>) => {
    const { data, error: updateError } = await supabase
      .from('store_national_orders')
      .update({ ...cambios, updated_at: new Date().toISOString() })
      .eq('id', pedido.id)
      .select(COLUMNAS)
      .single()
    if (updateError) throw updateError
    return data
  }

  try {
    switch (body.accion) {
      case 'pagado':
      case 'reenviar_tsn': {
        if (pedido.status === 'cancelled') return NextResponse.json({ error: 'El pedido está cancelado' }, { status: 409 })
        if (pedido.tsn_folio) return NextResponse.json({ error: 'Este pedido ya se mandó a TSN' }, { status: 409 })
        // La referencia se guarda ANTES de llamar a TSN: si algo falla a medias, el reintento
        // usa la misma y TSN no duplica el pedido.
        const referencia = pedido.tsn_reference ?? `chocholand-${pedido.folio}`
        let actual = await actualizar({
          status: 'paid',
          paid_at: pedido.paid_at ?? new Date().toISOString(),
          tsn_reference: referencia,
        })
        try {
          const { pedido: enTsn } = await crearPedidoTsn({
            referencia,
            vendedor: VENDEDOR,
            envio: envioParaTsn(pedido.shipping ?? {}, { folio: pedido.folio, telefonoTienda: TELEFONO_TIENDA }),
            lineas: (pedido.items as { tsn_product_id: string; cantidad: number; sabores?: { id: string }[] }[])
              .map(l => ({
                producto_id: l.tsn_product_id,
                cantidad: l.cantidad,
                // Combos: un sabor (id) por cada lugar del combo; TSN calcula las piezas.
                ...(l.sabores?.length ? { componentes: l.sabores.map(s => ({ producto: s.id, cantidad: 1 })) } : {}),
              })),
          })
          actual = await actualizar({
            status: 'sent_to_tsn',
            sent_to_tsn_at: new Date().toISOString(),
            tsn_folio: enTsn.folio,
            tsn_status: enTsn.estado,
          })
          // Adjuntaste el comprobante en la ventana de envío: se le manda a TSN junto con el pedido.
          if (body.enviar_comprobante === true && actual.comprobante_path) {
            try {
              actual = await enviarComprobante(actual)
            } catch (comprobanteError) {
              const mensaje = comprobanteError instanceof TsnApiError ? comprobanteError.message : 'No se pudo conectar con TSN'
              return NextResponse.json({ pedido: actual, error: `Pedido enviado a TSN, pero el comprobante no llegó: ${mensaje}. Usa «Enviar comprobante a TSN».` }, { status: 502 })
            }
          }
          return NextResponse.json({ pedido: actual })
        } catch (tsnError) {
          const mensaje = tsnError instanceof TsnApiError ? tsnError.message : 'No se pudo conectar con TSN'
          // Queda como "pagado" para reintentar con el mismo botón.
          return NextResponse.json({ pedido: actual, error: `Pago registrado, pero TSN no recibió el pedido: ${mensaje}` }, { status: 502 })
        }
      }
      case 'actualizar_tsn': {
        if (!pedido.tsn_reference) return NextResponse.json({ error: 'Este pedido aún no se manda a TSN' }, { status: 409 })
        return NextResponse.json({ pedido: (await sincronizarConTsn(pedido, { avisar: false })).pedido })
      }
      case 'enviar_comprobante': {
        if (pedido.tsn_pago_validado_at) return NextResponse.json({ error: 'TSN ya validó el pago de este pedido' }, { status: 409 })
        let actual = pedido
        if (typeof body.nota === 'string') {
          actual = await actualizar({ comprobante_nota: body.nota.trim().slice(0, 500) || null })
        }
        return NextResponse.json({ pedido: await enviarComprobante(actual) })
      }
      case 'aprobar_cotizacion': {
        if (!pedido.tsn_reference) return NextResponse.json({ error: 'Este pedido aún no se manda a TSN' }, { status: 409 })
        await aprobarCotizacionTsn(pedido.tsn_reference)
        return NextResponse.json({ pedido: (await sincronizarConTsn(pedido, { avisar: false })).pedido })
      }
      case 'entregado':
        return NextResponse.json({ pedido: await actualizar({ status: 'delivered' }) })
      case 'cancelar':
        if (pedido.tsn_folio) {
          return NextResponse.json({ error: 'Ya se mandó a TSN: cancélalo primero con ellos.' }, { status: 409 })
        }
        return NextResponse.json({ pedido: await actualizar({ status: 'cancelled' }) })
      default:
        return NextResponse.json({ error: 'Acción no válida' }, { status: 400 })
    }
  } catch (err) {
    console.error('Error en PATCH /api/store/nacional/admin:', err)
    const mensaje = err instanceof TsnApiError ? err.message : 'No se pudo actualizar el pedido'
    return NextResponse.json({ error: mensaje }, { status: 500 })
  }
}
