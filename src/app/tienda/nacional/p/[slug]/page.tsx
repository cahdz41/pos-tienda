import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { catalogoTsn, productoPublico, tsnConfigurado, type ProductoNacional } from '@/lib/tsnApi'
import { cldUrl } from '@/lib/cloudinary'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'
import { SITE_URL } from '@/lib/site'
import { idDeSlug, urlProductoNacional } from '@/lib/productoNacionalUrl'
import { fmt } from '@/components/tienda/nacional/formato'
import AgregarFicha from '@/components/tienda/nacional/AgregarFicha'
import MedirEvento from '@/components/tienda/nacional/MedirEvento'
import RedesConfianza from '@/components/tienda/nacional/RedesConfianza'
import { Contacto, JsonLd, SellosConfianza } from '@/components/tienda/nacional/InfoNacional'
import { METODOS_PROCESADOR, NOMBRE_PROCESADOR, procesadorPago } from '@/lib/pagoEnLinea'
import { devolucionesGoogle, envioNacionalGoogle } from '@/lib/datosGoogle'

// Ficha de un producto del catálogo nacional. Sale del mismo catálogo en caché (15 min),
// así que no hace llamadas extra a TSN por cada producto.
export const revalidate = 900
// Sin esto Next arma la ficha en cada visita (lento). Lista vacía = se arma la primera
// vez que alguien la abre y se guarda 15 minutos.
export async function generateStaticParams() { return [] }

type Props = { params: Promise<{ slug: string }> }

const buscar = cache(async (slug: string) => {
  const id = idDeSlug(slug)
  if (!id || !tsnConfigurado()) return null
  const todos = (await catalogoTsn()).map(productoPublico)
  const producto = todos.find(p => p.id === id)
  if (!producto) return null
  const parecidos = todos
    .filter(p => p.id !== producto.id && p.categoria && p.categoria === producto.categoria && p.foto_url)
    .slice(0, 4)
  return { producto, parecidos }
})

const descripcionDe = (p: ProductoNacional) =>
  `${p.nombre}${p.marca ? ` de ${p.marca}` : ''} a ${fmt(p.precio)}. Envío a todo México`
  + (p.participa_envio_gratis ? `; participa en envío gratis llevando ${ENVIO_GRATIS_PIEZAS} productos.` : '.')
  + ' Entrega local en Querétaro.'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const datos = await buscar(slug).catch(() => null)
  if (!datos) return { title: 'Producto no disponible — Chocholand', robots: { index: false } }
  const p = datos.producto
  const url = `${SITE_URL}${urlProductoNacional(p)}`
  const titulo = `${p.nombre} — Envío a todo México | Chocholand`
  const foto = p.foto_url ? cldUrl(p.foto_url, { width: 1200 }) : `${SITE_URL}/og-tienda.png`
  return {
    title: titulo,
    description: descripcionDe(p),
    alternates: { canonical: url },
    openGraph: { type: 'website', url, siteName: 'Chocholand', title: titulo, description: descripcionDe(p), images: [{ url: foto, alt: p.nombre }], locale: 'es_MX' },
    twitter: { card: 'summary_large_image', title: titulo, description: descripcionDe(p), images: [foto] },
  }
}

export default async function FichaNacional({ params }: Props) {
  const { slug } = await params
  const datos = await buscar(slug)
  if (!datos) notFound()
  const { producto: p, parecidos } = datos

  // Si el nombre cambió, mandamos a la dirección buena (Google conserva una sola).
  const canonica = urlProductoNacional(p)
  if (`/tienda/nacional/p/${slug}` !== canonica) permanentRedirect(canonica)

  const url = `${SITE_URL}${canonica}`
  const jsonProducto = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.nombre,
    description: descripcionDe(p),
    sku: p.id,
    url,
    ...(p.foto_url ? { image: [cldUrl(p.foto_url, { width: 1200 })] } : {}),
    ...(p.marca ? { brand: { '@type': 'Brand', name: p.marca } } : {}),
    ...(p.categoria ? { category: p.categoria } : {}),
    offers: {
      '@type': 'Offer',
      url,
      price: p.precio.toFixed(2),
      priceCurrency: 'MXN',
      availability: p.pocas_piezas ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: 'Chocholand Suplementos' },
      shippingDetails: envioNacionalGoogle(p.categoria === 'Combos'),
      hasMerchantReturnPolicy: devolucionesGoogle(`${SITE_URL}/tienda/devoluciones`),
    },
  }
  const migas = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tienda', item: `${SITE_URL}/tienda` },
      { '@type': 'ListItem', position: 2, name: 'Envíos a todo México', item: `${SITE_URL}/tienda/nacional` },
      { '@type': 'ListItem', position: 3, name: p.nombre, item: url },
    ],
  }

  return (
    <main className="nx-wrap" style={{ paddingTop: '28px' }}>
      <JsonLd data={jsonProducto} />
      <JsonLd data={migas} />
      <MedirEvento tipo="view_item" articulos={[{ id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, categoria: p.categoria, marca: p.marca }]} />

      <nav aria-label="Ruta" className="nx-migas">
        <Link href="/tienda">Tienda</Link><span aria-hidden="true">/</span>
        <Link href="/tienda/nacional">Envíos a todo México</Link><span aria-hidden="true">/</span>
        <span style={{ overflowWrap: 'anywhere' }}>{p.nombre}</span>
      </nav>

      <div className="nx-ficha">
        <div className="nx-ficha-foto">
          {p.foto_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cldUrl(p.foto_url, { width: 900 })} alt={p.nombre} />
          ) : (
            <span className="nx-inicial" aria-hidden="true">{p.nombre.charAt(0)}</span>
          )}
        </div>

        <div>
          {p.marca && <p className="nx-marca" style={{ margin: 0 }}>{p.marca}</p>}
          <h1 className="nx-ficha-h1">{p.nombre}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
            {p.participa_envio_gratis && <span className="nx-badge nx-badge-gratis" style={{ position: 'static' }}>🚚 Participa en envío gratis</span>}
            {p.es_combo && <span className="nx-badge nx-badge-combo" style={{ position: 'static' }}>{p.categoria === 'Combos' ? `🎁 Combo · Envío $${ENVIO_COMBO_COSTO} · eliges los sabores` : '🎁 Eliges los sabores'}</span>}
            {p.pocas_piezas && <span className="nx-badge nx-badge-pocas" style={{ position: 'static' }}>Pocas piezas</span>}
          </div>
          <p className="nx-ficha-precio">{fmt(p.precio)}</p>
          <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6B6B6B' }}>Precio en pesos mexicanos.</p>

          <AgregarFicha producto={p} />

          <ul className="nx-ficha-lista">
            <li><span aria-hidden="true">🚚</span><span><b>Envío a todo México:</b> {p.categoria === 'Combos' ? <>solo ${ENVIO_COMBO_COSTO} por ser combo (en lugar de ${ENVIO_COSTO_GUIA}), o gratis llevando {ENVIO_GRATIS_PIEZAS} productos participantes</> : <>${ENVIO_COSTO_GUIA}, o gratis llevando {ENVIO_GRATIS_PIEZAS} productos participantes</>}. Llega en 3 a 8 días hábiles con número de guía.</span></li>
            <li><span aria-hidden="true">📍</span><span><b>Querétaro:</b> recógelo gratis en tienda o te lo llevamos por ${ENVIO_LOCAL_COSTO}. Listo en 2 días.</span></li>
            <li><span aria-hidden="true">💬</span><span>{procesadorPago(process.env) ? <><b>Pago seguro:</b> en línea con {NOMBRE_PROCESADOR[procesadorPago(process.env)!]} ({METODOS_PROCESADOR[procesadorPago(process.env)!]}) o por WhatsApp.</> : <><b>Atención por WhatsApp:</b> revisamos tu pedido contigo antes de que pagues.</>}</span></li>
          </ul>
          <RedesConfianza compacto />
          <p style={{ margin: '16px 0 0', fontSize: '13px' }}>
            <Link href="/tienda/envios" style={{ color: '#C8102E', fontWeight: 600 }}>Política de envíos</Link>
            {' · '}
            <Link href="/tienda/nacional#preguntas" style={{ color: '#C8102E', fontWeight: 600 }}>Preguntas frecuentes</Link>
          </p>
        </div>
      </div>

      <div style={{ marginTop: '40px' }}><SellosConfianza /></div>

      {parecidos.length > 0 && (
        <section className="nx-seccion" aria-labelledby="parecidos">
          <h2 id="parecidos" className="nx-h2">También te puede interesar</h2>
          <ul className="nx-grid">
            {parecidos.map(o => (
              <li key={o.id} className="nx-card">
                <Link href={urlProductoNacional(o)} style={{ color: 'inherit', textDecoration: 'none', display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div className="nx-card-foto">
                    <span className="nx-foto">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={cldUrl(o.foto_url!, { width: 400 })} alt={o.nombre} loading="lazy" decoding="async" />
                    </span>
                  </div>
                  <div className="nx-card-info">
                    {o.marca && <span className="nx-marca">{o.marca}</span>}
                    <h3 className="nx-nombre">{o.nombre}</h3>
                    <p className="nx-precio">{fmt(o.precio)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Contacto />
    </main>
  )
}
