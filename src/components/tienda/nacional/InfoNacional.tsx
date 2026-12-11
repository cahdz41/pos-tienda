import Link from 'next/link'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_KG_POR_GUIA, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'
import { SITE_URL } from '@/lib/site'
import { FACEBOOK, INSTAGRAM, TIKTOK } from '@/lib/redes'
import { IconoFacebook, IconoInstagram, IconoTikTok } from '@/components/tienda/IconosRedes'
import { METODOS_PROCESADOR, NOMBRE_PROCESADOR, procesadorPago } from '@/lib/pagoEnLinea'

// Contenido que da confianza en el catálogo nacional: sellos, cómo comprar, preguntas
// frecuentes y contacto. Las preguntas también van a Google como datos estructurados (FAQ).
// Todo lo que dice aquí debe ser cierto: si cambia una regla, cámbiala también aquí.

// Solo en el servidor: el procesador de pago en línea activo (Stripe o Mercado Pago), o null.
const PROCESADOR = procesadorPago(process.env)
const PAGO_EN_LINEA = PROCESADOR
  ? `en línea con ${NOMBRE_PROCESADOR[PROCESADOR]} (${METODOS_PROCESADOR[PROCESADOR]})`
  : null
export const WHATSAPP =process.env.NEXT_PUBLIC_STORE_WHATSAPP || '524427086715'
export const DIRECCION = { calle: '15 de Mayo 5B', colonia: 'Centro', ciudad: 'Querétaro', estado: 'Qro.', pais: 'MX' }
const WA_LINK = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola, tengo una duda sobre un pedido con envío nacional.')}`
const MAPS = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${DIRECCION.calle}, ${DIRECCION.colonia}, ${DIRECCION.ciudad}, ${DIRECCION.estado}`)

export const PREGUNTAS: { pregunta: string; respuesta: string }[] = [
  {
    pregunta: '¿Cuánto cuesta el envío?',
    respuesta: `El envío por paquetería cuesta $${ENVIO_COSTO_GUIA} por paquete de hasta ${ENVIO_KG_POR_GUIA} kg. Es gratis si tu pedido lleva ${ENVIO_GRATIS_PIEZAS} productos con la etiqueta «Participa en envío gratis». Si tu pedido lleva un combo, el envío cuesta solo $${ENVIO_COMBO_COSTO}. Si tu pedido califica pero pesa más de ${ENVIO_KG_POR_GUIA} kg y va en varios paquetes, el primero va gratis y los demás cuestan $${ENVIO_COSTO_GUIA} cada uno. El total exacto lo ves en tu carrito antes de pedir.`,
  },
  {
    pregunta: '¿Cuánto tarda en llegar mi pedido?',
    respuesta: 'Por paquetería, normalmente de 3 a 5 días hábiles en zonas de reparto local y de 5 a 8 días hábiles en zonas extendidas, contando desde que confirmamos tu pago. Los pedidos se procesan de lunes a viernes.',
  },
  {
    pregunta: '¿Cómo pago mi pedido?',
    respuesta: PAGO_EN_LINEA
      ? `Al terminar tu pedido puedes pagarlo ${PAGO_EN_LINEA} o escribirnos por WhatsApp con tu número de folio. Preparamos y enviamos tu pedido al confirmar tu pago.`
      : 'Al terminar tu pedido te damos un número de folio. Escríbenos por WhatsApp con ese folio y te pasamos los datos de pago. Preparamos y enviamos tu pedido hasta confirmar tu pago.',
  },
  {
    pregunta: '¿Puedo rastrear mi paquete?',
    respuesta: 'Sí. Cuando tu paquete sale te mandamos por WhatsApp la paquetería y el número de guía para que lo sigas.',
  },
  {
    pregunta: 'Estoy en Querétaro, ¿puedo recogerlo?',
    respuesta: `Sí. Puedes recogerlo gratis en nuestra tienda (${DIRECCION.calle}, ${DIRECCION.colonia}, ${DIRECCION.ciudad}) o te lo llevamos a domicilio en Querétaro por $${ENVIO_LOCAL_COSTO}, gratis llevando ${ENVIO_GRATIS_PIEZAS} productos participantes. Está listo en unos 2 días después del pago.`,
  },
  {
    pregunta: '¿Qué pasa si mi dirección tiene un error?',
    respuesta: 'Te contactamos por WhatsApp para corregirla antes de enviar. Revisa bien tu código postal y número exterior al hacer tu pedido.',
  },
  {
    pregunta: '¿Puedo cambiar o devolver un producto?',
    respuesta: 'Si recibes un producto que no pediste, dañado o con defecto, avísanos dentro de las 24 horas hábiles siguientes a recibirlo, con un video de cuando abriste el paquete, y lo resolvemos sin costo para ti. Los suplementos no tienen cambio por sabor, consistencia o tamaño de la pastilla. Puedes cancelar sin costo mientras tu pedido no haya sido enviado. Detalles en nuestra política de cambios y devoluciones (chocholand.cloud/tienda/devoluciones).',
  },
  {
    pregunta: '¿Cómo funcionan los combos?',
    respuesta: 'En los combos eliges el sabor de cada producto. Solo te mostramos sabores con existencia, y en tu pedido aparece exactamente lo que elegiste.',
  },
]

export function SellosConfianza() {
  const sellos = [
    { ico: '🚚', titulo: 'Envío a todo México', texto: 'Con número de guía para rastrear tu paquete' },
    { ico: '💬', titulo: 'Atención por WhatsApp', texto: 'Te ayudamos antes y después de tu compra' },
    { ico: '🏪', titulo: 'Tienda física en Querétaro', texto: `${DIRECCION.calle}, ${DIRECCION.colonia}` },
    { ico: '🎁', titulo: 'Envío gratis', texto: `Llevando ${ENVIO_GRATIS_PIEZAS} productos participantes` },
  ]
  return (
    <ul className="nx-confianza">
      {sellos.map(s => (
        <li key={s.titulo} className="nx-sello">
          <span className="nx-sello-ico" aria-hidden="true">{s.ico}</span>
          <span><b>{s.titulo}</b><span>{s.texto}</span></span>
        </li>
      ))}
    </ul>
  )
}

export function ComoComprar() {
  const pasos = [
    { titulo: 'Arma tu pedido', texto: 'Elige tus productos y cómo quieres recibirlos. El costo de envío se calcula al momento en tu carrito.' },
    { titulo: 'Paga seguro', texto: PAGO_EN_LINEA ? `Paga ${PAGO_EN_LINEA} o por WhatsApp con tu número de folio.` : 'Te damos un folio. Escríbenos por WhatsApp, revisamos tu pedido contigo y te pasamos los datos de pago.' },
    { titulo: 'Recíbelo en casa', texto: 'Enviamos tu pedido y te mandamos tu número de guía. En Querétaro también puedes recogerlo en tienda.' },
  ]
  return (
    <section className="nx-seccion" aria-labelledby="como-comprar">
      <h2 id="como-comprar" className="nx-h2">Cómo comprar</h2>
      <ol className="nx-pasos">
        {pasos.map((p, i) => (
          <li key={p.titulo} className="nx-paso">
            <span className="nx-paso-num" aria-hidden="true">{i + 1}</span>
            <h3>{p.titulo}</h3>
            <p>{p.texto}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function PreguntasFrecuentes() {
  return (
    <section className="nx-seccion" aria-labelledby="preguntas">
      <h2 id="preguntas" className="nx-h2">Preguntas frecuentes</h2>
      <div className="nx-faq">
        {PREGUNTAS.map(p => (
          <details key={p.pregunta}>
            <summary>{p.pregunta}</summary>
            <p>{p.respuesta}</p>
          </details>
        ))}
      </div>
      <p style={{ fontSize: '14px', color: '#6B6B6B', margin: '16px 0 0' }}>
        Consulta también nuestra <Link href="/tienda/envios" style={{ color: '#C8102E', fontWeight: 600 }}>política de envíos</Link>.
      </p>
    </section>
  )
}

export function Contacto() {
  return (
    <section className="nx-contacto" aria-label="Contacto">
      <div>
        <strong>¿Tienes dudas antes de comprar?</strong>
        <p>
          Escríbenos y te ayudamos a elegir. También puedes visitarnos en{' '}
          <a href={MAPS} target="_blank" rel="noopener noreferrer" style={{ color: '#fff' }}>
            {DIRECCION.calle}, {DIRECCION.colonia}, {DIRECCION.ciudad}
          </a>.
        </p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <a href={WA_LINK} target="_blank" rel="noopener noreferrer" className="nx-wa">💬 Escríbenos por WhatsApp</a>
        <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-ig"><IconoInstagram /> Instagram</a>
        <a href={FACEBOOK} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-fb"><IconoFacebook /> Facebook</a>
        <a href={TIKTOK} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-tt"><IconoTikTok /> TikTok</a>
      </div>
    </section>
  )
}

/** Datos estructurados de la tienda (Google): quiénes somos y dónde estamos. */
export function jsonLdTienda() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    '@id': `${SITE_URL}/#tienda`,
    name: 'Chocholand Suplementos',
    url: `${SITE_URL}/tienda`,
    telephone: `+${WHATSAPP}`,
    image: `${SITE_URL}/og-tienda.png`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: DIRECCION.calle,
      addressLocality: DIRECCION.ciudad,
      addressRegion: 'Querétaro',
      addressCountry: DIRECCION.pais,
    },
    areaServed: { '@type': 'Country', name: 'México' },
    sameAs: [INSTAGRAM, FACEBOOK, TIKTOK],
  }
}

export function jsonLdPreguntas() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: PREGUNTAS.map(p => ({
      '@type': 'Question',
      name: p.pregunta,
      acceptedAnswer: { '@type': 'Answer', text: p.respuesta },
    })),
  }
}

/** <script type="application/ld+json"> seguro (escapa "<" para que no cierre la etiqueta). */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
