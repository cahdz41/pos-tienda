import Link from 'next/link'
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_KG_POR_GUIA, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'


export const metadata: Metadata = {
  title: 'Política de Envíos — Chocholand',
  description: `Envío a todo México: $${ENVIO_COSTO_GUIA} por paquete de hasta ${ENVIO_KG_POR_GUIA} kg, gratis llevando ${ENVIO_GRATIS_PIEZAS} productos participantes. Tiempos y condiciones de envío de Chocholand.`,
  alternates: { canonical: `${SITE_URL}/tienda/envios` },
}

// Mismas cifras que usa el carrito (lib/envioNacional), para que la política nunca diga otra cosa.
const TARIFAS: { titulo: string; texto: string }[] = [
  {
    titulo: '📦 Tarifa estándar',
    texto: `$${ENVIO_COSTO_GUIA} MXN por paquete de hasta ${ENVIO_KG_POR_GUIA} kg, a cualquier parte de México. Si tu pedido pesa más de ${ENVIO_KG_POR_GUIA} kg se envía en varios paquetes y cada uno cuesta $${ENVIO_COSTO_GUIA}.`,
  },
  {
    titulo: '🚚 Promoción de envío gratis',
    texto: `Agrega ${ENVIO_GRATIS_PIEZAS} o más productos con la etiqueta «Participa en envío gratis» al mismo pedido y el envío es gratis. Cuentan las piezas: por ejemplo, ${ENVIO_GRATIS_PIEZAS} piezas del mismo producto participante también aplican. Si tu pedido lleva menos de ${ENVIO_GRATIS_PIEZAS} productos con la etiqueta, se cobra la tarifa estándar.`,
  },
  {
    titulo: `🎁 Combos: envío de $${ENVIO_COMBO_COSTO}`,
    texto: `Si tu pedido lleva al menos un producto de la categoría «Combos», el envío cuesta $${ENVIO_COMBO_COSTO} MXN en lugar de $${ENVIO_COSTO_GUIA}, aunque agregues otros productos. Si además juntas ${ENVIO_GRATIS_PIEZAS} productos participantes, el envío es gratis. Si el pedido pesa más de ${ENVIO_KG_POR_GUIA} kg, el primer paquete cuesta $${ENVIO_COMBO_COSTO} y los demás $${ENVIO_COSTO_GUIA} cada uno.`,
  },
  {
    titulo: `⚖️ Pedidos de más de ${ENVIO_KG_POR_GUIA} kg con envío gratis`,
    texto: `Si tu pedido tiene la promoción pero pesa más de ${ENVIO_KG_POR_GUIA} kg, el primer paquete va gratis y los paquetes adicionales pueden cobrarse a $${ENVIO_COSTO_GUIA} cada uno.`,
  },
  {
    titulo: '📍 Querétaro',
    texto: `Recoge gratis en nuestra tienda del Centro, o te lo llevamos a domicilio por $${ENVIO_LOCAL_COSTO} MXN (gratis llevando ${ENVIO_GRATIS_PIEZAS} productos participantes). Queda listo en unos 2 días después del pago.`,
  },
]

const PARRAFOS = [
  'Chocholand Suplementos realizará siempre el esfuerzo en tratar de que nuestros clientes reciban sus pedidos en tiempo y forma. Por tal motivo tenemos las siguientes directrices:',
  'Los tiempos promedio de tránsito son entre 3 y 5 días hábiles en zonas de reparto local, y en zonas extendidas de 5 a 8 días hábiles. Aun así, los tiempos de entrega pueden cambiar por factores externos y fuera de nuestro control.',
  'En caso de que el domicilio tenga un error o falte algún dato, nos comunicaremos con usted; en este caso el plazo antes mencionado no será válido.',
  'Dado que se entregarán a través de operadores logísticos, este plazo concluye al ocurrir el primer intento de entrega en el domicilio indicado al hacer tu pedido.',
  'Los pedidos se procesan de lunes a viernes, por lo cual, si hiciste una compra en fin de semana, se comenzará su proceso hasta el día lunes. En caso de ser día inhábil, se procesará hasta un día después.',
  'Los envíos se podrán realizar por paquetes separados, desde diferentes almacenes, por lo que podrán llegar en tiempos y fechas diferentes.',
]

export default function EnviosPage() {
  return (
    <main style={{ maxWidth: '760px', margin: '0 auto', padding: '56px 24px 96px' }}>
      <div style={{ marginBottom: '32px' }}>
        <Link href="/tienda" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>
          ← Volver a la tienda
        </Link>
      </div>

      <p style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontSize: '11px', fontWeight: 700,
        letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(200,20,20,0.7)', margin: '0 0 10px',
      }}>
        Nuestra política
      </p>
      <h1 style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800,
        fontSize: 'clamp(30px, 5vw, 48px)', color: '#fff', margin: '0 0 40px',
        lineHeight: 1.05, letterSpacing: '-1.5px',
      }}>
        Política de Envíos
      </h1>

      <h2 style={{ fontSize: '20px', color: '#fff', margin: '0 0 16px', fontWeight: 800 }}>Costos de envío</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
        {TARIFAS.map(t => (
          <div key={t.titulo} style={{
            padding: '16px 20px', borderRadius: '14px',
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
          }}>
            <p style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700, color: '#fff' }}>{t.titulo}</p>
            <p style={{ margin: 0, fontSize: '14.5px', lineHeight: 1.65, color: 'rgba(255,255,255,0.75)' }}>{t.texto}</p>
          </div>
        ))}
      </div>
      <p style={{ fontSize: '14px', lineHeight: 1.6, color: 'rgba(255,255,255,0.6)', margin: '0 0 40px' }}>
        El costo exacto de tu envío aparece en tu carrito antes de confirmar el pedido.
      </p>

      <h2 style={{ fontSize: '20px', color: '#fff', margin: '0 0 16px', fontWeight: 800 }}>Tiempos y condiciones</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {PARRAFOS.map((p, i) => (
          <p key={i} style={{ fontSize: '15px', lineHeight: 1.75, color: 'rgba(255,255,255,0.7)', margin: 0 }}>
            {p}
          </p>
        ))}
      </div>

      <div style={{
        marginTop: '40px', padding: '20px 24px', borderRadius: '14px',
        background: 'rgba(200,20,20,0.06)', border: '1px solid rgba(200,20,20,0.2)',
      }}>
        <p style={{ margin: 0, fontSize: '14px', color: 'rgba(255,255,255,0.75)', lineHeight: 1.6 }}>
          ¿Dudas sobre tu pedido? Escríbenos por WhatsApp al{' '}
          <a href="https://wa.me/524427086715" target="_blank" rel="noopener noreferrer"
            style={{ color: '#ff5050', textDecoration: 'none', fontWeight: 700 }}>
            +52 442 708 6715
          </a>{' '}
          y con gusto te ayudamos.
        </p>
      </div>
    </main>
  )
}
