import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { crearPreferencia } from '@/lib/mercadoPago'
import { crearSesionStripe } from '@/lib/stripe'
import { NOMBRE_PROCESADOR, procesadorPago } from '@/lib/pagoEnLinea'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * POST { token } → { url }: crea el cobro de un pedido nacional en el procesador activo
 * (Stripe o Mercado Pago, ver pagoEnLinea.ts) y regresa la liga de pago. token = public_token del pedido (solo lo conoce quien hizo el pedido).
 */
export async function POST(request: Request) {
  const procesador = procesadorPago(process.env)
  if (!procesador) return NextResponse.json({ error: 'El pago en línea no está disponible por ahora. Paga por WhatsApp.' }, { status: 503 })
  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!UUID.test(token)) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createAdminClient() as any
    const { data: pedido, error } = await supabase
      .from('store_national_orders')
      .select('id, folio, total, status, public_token, customer_name, customer_email, customer_phone')
      .eq('public_token', token)
      .maybeSingle()
    if (error) throw error
    if (!pedido) return NextResponse.json({ error: 'No encontramos tu pedido' }, { status: 404 })
    if (pedido.status === 'cancelled') return NextResponse.json({ error: 'Este pedido está cancelado.' }, { status: 409 })
    if (pedido.status !== 'pending_payment') return NextResponse.json({ error: 'Este pedido ya está pagado.' }, { status: 409 })

    if (procesador === 'stripe') {
      const { url } = await crearSesionStripe(pedido)
      return NextResponse.json({ url })
    }
    const { preferenceId, url } = await crearPreferencia(pedido)
    await supabase.from('store_national_orders')
      .update({ mp_preference_id: preferenceId, updated_at: new Date().toISOString() })
      .eq('id', pedido.id)
    return NextResponse.json({ url })
  } catch (error) {
    console.error('Error en POST /api/store/nacional/pago:', error)
    return NextResponse.json({ error: `No pudimos abrir ${NOMBRE_PROCESADOR[procesador]}. Intenta de nuevo o paga por WhatsApp.` }, { status: 502 })
  }
}
