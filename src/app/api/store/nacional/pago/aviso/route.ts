import { NextResponse } from 'next/server'
import { MercadoPagoError, mpConfigurado, procesarPago } from '@/lib/mercadoPago'

/**
 * Aviso de Mercado Pago (notification_url de cada cobro). Llega como
 *   POST ?data.id=123&type=payment  con cuerpo { type: 'payment', data: { id } }
 *   o al estilo viejo: ?topic=payment&id=123
 * No confiamos en lo que trae el aviso: con el id volvemos a pedir el pago a Mercado Pago
 * con nuestra llave, y eso es lo que se guarda. Otros avisos (merchant_order…) se ignoran.
 */
async function recibir(request: Request) {
  if (!mpConfigurado()) return NextResponse.json({ ok: true })
  const url = new URL(request.url)
  const body = request.method === 'POST' ? await request.json().catch(() => null) : null
  const tipo = body?.type ?? url.searchParams.get('type') ?? url.searchParams.get('topic')
  const id = String(body?.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id') ?? '')
  if (tipo !== 'payment' || !/^\d{1,30}$/.test(id)) return NextResponse.json({ ok: true })

  try {
    await procesarPago(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    // Un pago que Mercado Pago no conoce (p. ej. el aviso de prueba del panel): no reintentar.
    if (error instanceof MercadoPagoError && error.status === 404) return NextResponse.json({ ok: true })
    console.error('Error en aviso de Mercado Pago:', id, error)
    // 500 → Mercado Pago vuelve a intentar más tarde.
    return NextResponse.json({ error: 'reintentar' }, { status: 500 })
  }
}

export const POST = recibir
export const GET = recibir
