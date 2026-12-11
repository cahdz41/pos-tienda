import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase-admin'
import { mpConfigurado, procesarPago } from '@/lib/mercadoPago'
import { procesarSesionStripe, stripeConfigurado } from '@/lib/stripe'
import { procesadorPago } from '@/lib/pagoEnLinea'
import { estadoParaCliente } from '@/lib/pagoMercadoPago'
import { fmt } from '@/components/tienda/nacional/formato'
import { WHATSAPP } from '@/components/tienda/nacional/InfoNacional'
import BotonPagoEnLinea from '@/components/tienda/nacional/BotonPagoEnLinea'
import MedirEvento from '@/components/tienda/nacional/MedirEvento'

// Página a la que regresa el cliente después de pagar en Stripe o Mercado Pago (y donde puede volver
// a ver cómo va su pedido). Es privada: solo se entra con la llave del pedido.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Tu pedido — Chocholand', robots: { index: false, follow: false } }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Props = {
  params: Promise<{ token: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const TEXTOS = {
  pagado: { ico: '✅', titulo: '¡Pago recibido!', color: '#15803D', fondo: '#F0FDF4' },
  en_proceso: { ico: '⏳', titulo: 'Tu pago está en proceso', color: '#B45309', fondo: '#FFFBEB' },
  rechazado: { ico: '❌', titulo: 'El pago no se completó', color: '#B91C1C', fondo: '#FEF2F2' },
  sin_pagar: { ico: '🧾', titulo: 'Tu pedido espera el pago', color: '#4A4A4A', fondo: '#F6F4EF' },
  cancelado: { ico: '🚫', titulo: 'Este pedido fue cancelado', color: '#4A4A4A', fondo: '#F6F4EF' },
} as const

export default async function PedidoNacionalPage({ params, searchParams }: Props) {
  const { token } = await params
  if (!UUID.test(token)) notFound()
  const query = await searchParams
  const idPago = typeof query.payment_id === 'string' ? query.payment_id : typeof query.collection_id === 'string' ? query.collection_id : ''

  const sesionStripe = typeof query.stripe_sesion === 'string' ? query.stripe_sesion : ''

  // Al regresar del pago lo revisamos de una vez (el aviso puede tardar unos segundos).
  // Mercado Pago se revisa aunque esté apagado: puede haber pagos viejos por confirmar.
  if (mpConfigurado() && /^\d{1,30}$/.test(idPago)) {
    await procesarPago(idPago).catch(error => console.error('Regreso de Mercado Pago:', idPago, error))
  }
  if (stripeConfigurado() && /^cs_\w{10,200}$/.test(sesionStripe)) {
    await procesarSesionStripe(sesionStripe).catch(error => console.error('Regreso de Stripe:', sesionStripe, error))
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any
  const { data: pedido } = await supabase
    .from('store_national_orders')
    .select('folio, status, total, items, shipping, shipping_cost, free_shipping, mp_status, tsn_carrier, tsn_tracking')
    .eq('public_token', token)
    .maybeSingle()
  if (!pedido) notFound()

  const estado = estadoParaCliente(pedido.status, pedido.mp_status)
  const t = TEXTOS[estado]
  const modo = pedido.shipping?.modo_entrega ?? 'paqueteria'
  const procesador = procesadorPago(process.env)
  const puedePagar = procesador !== null && pedido.status === 'pending_payment' && estado !== 'en_proceso'
  const wa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, tengo una duda sobre mi pedido nacional N-${pedido.folio}.`)}`
  const lineas = (pedido.items ?? []) as { nombre: string; cantidad: number; precio: number; sabores?: { nombre: string }[] }[]

  return (
    <main className="nx-wrap" style={{ maxWidth: '680px', paddingTop: '40px' }}>
      {estado === 'pagado' && (
        <MedirEvento
          tipo="purchase"
          folio={`N-${pedido.folio}`}
          valor={Number(pedido.total)}
          articulos={lineas.map((l, i) => ({ id: (l as { tsn_product_id?: string }).tsn_product_id ?? `linea-${i}`, nombre: l.nombre, precio: Number(l.precio), cantidad: Number(l.cantidad) }))}
        />
      )}
      <section className="nx-tarjeta" style={{ background: t.fondo, borderColor: 'transparent' }} role="status">
        <p style={{ margin: 0, fontSize: '34px' }} aria-hidden="true">{t.ico}</p>
        <h1 className="nx-h-tarjeta" style={{ fontSize: '28px', margin: '6px 0 4px', color: t.color }}>{t.titulo}</h1>
        <p style={{ margin: 0, fontSize: '15px', color: '#4A4A4A', lineHeight: 1.6 }}>
          Pedido <strong>N-{pedido.folio}</strong> · Total {fmt(Number(pedido.total))}
        </p>
        <p style={{ margin: '10px 0 0', fontSize: '14.5px', color: '#4A4A4A', lineHeight: 1.6 }}>
          {estado === 'pagado' && (modo === 'paqueteria'
            ? 'Ya estamos preparando tu pedido. Cuando salga te mandamos por WhatsApp la paquetería y tu número de guía.'
            : modo === 'local_tienda'
              ? 'Te avisamos por WhatsApp cuando esté listo para recoger (unos 2 días).'
              : 'Te lo llevamos a domicilio en unos 2 días. Te avisamos por WhatsApp.')}
          {estado === 'en_proceso' && 'Si pagaste en OXXO o por transferencia, puede tardar un poco en acreditarse. Te avisamos en cuanto se confirme; no necesitas pagar de nuevo.'}
          {estado === 'rechazado' && 'No se hizo ningún cargo. Puedes intentar con otra tarjeta u otro método, o pagar por WhatsApp.'}
          {estado === 'sin_pagar' && 'Puedes pagarlo en línea aquí abajo o escribirnos por WhatsApp.'}
          {estado === 'cancelado' && 'Si crees que es un error, escríbenos por WhatsApp.'}
        </p>
        {pedido.tsn_tracking && (
          <p style={{ margin: '10px 0 0', fontSize: '14.5px' }}>
            📦 {pedido.tsn_carrier ?? 'Paquetería'} · guía <strong>{pedido.tsn_tracking}</strong>
          </p>
        )}
      </section>

      {puedePagar && (
        <div style={{ marginTop: '18px' }}>
          <BotonPagoEnLinea token={token} procesador={procesador ?? 'stripe'} texto={estado === 'rechazado' ? 'Intentar pagar de nuevo' : 'Pagar en línea'} />
        </div>
      )}

      <section className="nx-tarjeta" style={{ marginTop: '18px' }} aria-labelledby="resumen">
        <h2 id="resumen" className="nx-h-tarjeta" style={{ fontSize: '20px' }}>Resumen</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px' }}>
          {lineas.map((l, i) => (
            <li key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
              <span style={{ color: '#141414' }}>
                {l.cantidad} × {l.nombre}
                {l.sabores?.length ? <span style={{ display: 'block', fontSize: '12px', color: '#6B6B6B' }}>{l.sabores.map(s => s.nombre).join(' · ')}</span> : null}
              </span>
              <span style={{ whiteSpace: 'nowrap' }}>{fmt(l.precio * l.cantidad)}</span>
            </li>
          ))}
          <li style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #ECEAE5', paddingTop: '10px', color: '#4A4A4A' }}>
            <span>{modo === 'local_tienda' ? 'Recoger en tienda' : 'Envío'}</span>
            <span>{pedido.free_shipping || Number(pedido.shipping_cost) === 0 ? 'GRATIS' : fmt(Number(pedido.shipping_cost))}</span>
          </li>
          <li style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '17px' }}>
            <span>Total</span><span>{fmt(Number(pedido.total))}</span>
          </li>
        </ul>
      </section>

      <p style={{ marginTop: '20px', fontSize: '14px', color: '#4A4A4A', textAlign: 'center', lineHeight: 1.7 }}>
        ¿Dudas? <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: '#15803D', fontWeight: 700 }}>Escríbenos por WhatsApp</a>
        {' · '}
        <Link href="/tienda/nacional" style={{ color: '#C8102E', fontWeight: 600 }}>Seguir comprando</Link>
      </p>
    </main>
  )
}
