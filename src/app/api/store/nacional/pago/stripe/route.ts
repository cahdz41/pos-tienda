import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { leerDisputaStripe, procesarIntentStripe, procesarSesionStripe, StripeError, stripeConfigurado } from '@/lib/stripe'

/**
 * Aviso de Stripe (webhook). Se da de alta en Stripe → Desarrolladores → Webhooks con la URL
 *   https://chocholand.cloud/api/store/nacional/pago/stripe
 * y estos eventos:
 *   checkout.session.completed, checkout.session.async_payment_succeeded,
 *   checkout.session.async_payment_failed, charge.refunded, charge.dispute.created
 *
 * No confiamos en lo que trae el aviso: con el id volvemos a pedir el cobro a Stripe con
 * nuestra llave, y eso es lo que se guarda. Si existe STRIPE_WEBHOOK_SECRET (whsec_…),
 * además se revisa la firma del aviso.
 */

const TOLERANCIA_S = 5 * 60

function firmaValida(cuerpo: string, encabezado: string | null, secreto: string) {
  if (!encabezado) return false
  const partes = encabezado.split(',').map(p => p.split('=') as [string, string])
  const t = partes.find(([k]) => k === 't')?.[1]
  const firmas = partes.filter(([k]) => k === 'v1').map(([, v]) => v)
  if (!t || !firmas.length || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCIA_S) return false
  const esperada = Buffer.from(createHmac('sha256', secreto).update(`${t}.${cuerpo}`).digest('hex'))
  return firmas.some(f => {
    const recibida = Buffer.from(f)
    return recibida.length === esperada.length && timingSafeEqual(recibida, esperada)
  })
}

export async function POST(request: Request) {
  if (!stripeConfigurado()) return NextResponse.json({ ok: true })
  const cuerpo = await request.text()
  const secreto = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  if (secreto && !firmaValida(cuerpo, request.headers.get('stripe-signature'), secreto)) {
    return NextResponse.json({ error: 'firma inválida' }, { status: 400 })
  }

  let evento: { type?: string; data?: { object?: { id?: string; payment_intent?: string | null } } } | null = null
  try { evento = JSON.parse(cuerpo) } catch { return NextResponse.json({ ok: true }) }
  const tipo = evento?.type ?? ''
  const objeto = evento?.data?.object ?? {}
  const id = typeof objeto.id === 'string' ? objeto.id : ''

  try {
    if (tipo.startsWith('checkout.session.') && /^cs_\w+$/.test(id)) {
      await procesarSesionStripe(id)
    } else if (tipo === 'charge.refunded' && typeof objeto.payment_intent === 'string') {
      await procesarIntentStripe(objeto.payment_intent)
    } else if (tipo === 'charge.dispute.created' && /^d[pu]_\w+$/.test(id)) {
      const disputa = await leerDisputaStripe(id)
      if (disputa.payment_intent) await procesarIntentStripe(disputa.payment_intent, { disputa: true })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    // Algo que Stripe no conoce (p. ej. un aviso de prueba del panel): no reintentar.
    if (error instanceof StripeError && error.status === 404) return NextResponse.json({ ok: true })
    console.error('Error en aviso de Stripe:', tipo, id, error)
    // 500 → Stripe vuelve a intentar más tarde.
    return NextResponse.json({ error: 'reintentar' }, { status: 500 })
  }
}
