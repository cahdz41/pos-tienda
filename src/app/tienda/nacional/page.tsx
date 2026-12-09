import type { Metadata } from 'next'
import Link from 'next/link'
import { catalogoTsn, productoPublico, tsnConfigurado, type ProductoNacional } from '@/lib/tsnApi'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'
import { SITE_URL } from '@/lib/site'
import { urlProductoNacional } from '@/lib/productoNacionalUrl'
import NationalCatalog from '@/components/tienda/nacional/NationalCatalog'
import FranjaCombos from '@/components/tienda/nacional/FranjaCombos'
import CategoriasNav from '@/components/tienda/nacional/CategoriasNav'
import RedesConfianza from '@/components/tienda/nacional/RedesConfianza'
import { categoriasDe } from '@/lib/categoriasNacional'
import {
  ComoComprar, Contacto, JsonLd, PreguntasFrecuentes, SellosConfianza, jsonLdPreguntas, jsonLdTienda,
} from '@/components/tienda/nacional/InfoNacional'

const TITULO = 'Suplementos con envío a todo México — Chocholand'
const DESCRIPCION = `Proteínas, creatinas, pre-entrenos, vitaminas y combos con envío a domicilio a toda la República. Envío gratis llevando ${ENVIO_GRATIS_PIEZAS} productos participantes. Entrega local en Querétaro.`
const URL_PAGINA = `${SITE_URL}/tienda/nacional`
const OG = `${SITE_URL}/og-tienda.png`

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: URL_PAGINA },
  openGraph: {
    type: 'website',
    url: URL_PAGINA,
    siteName: 'Chocholand',
    title: TITULO,
    description: DESCRIPCION,
    images: [{ url: OG, width: 1200, height: 630, alt: 'Chocholand Suplementos' }],
    locale: 'es_MX',
  },
  twitter: { card: 'summary_large_image', title: TITULO, description: DESCRIPCION, images: [OG] },
}

// El catálogo se pide a TSN en el servidor (con caché de 15 min en lib/tsnApi).
export const revalidate = 900

export default async function NacionalPage() {
  let productos: ProductoNacional[] = []
  let error: string | null = null
  if (tsnConfigurado()) {
    try {
      productos = (await catalogoTsn()).map(productoPublico)
    } catch (e) {
      console.error('Catálogo nacional:', e)
      error = 'No pudimos cargar el catálogo en este momento. Intenta de nuevo en unos minutos.'
    }
  } else {
    error = 'Muy pronto podrás pedir aquí con envío a todo México.'
  }

  const migas = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tienda', item: `${SITE_URL}/tienda` },
      { '@type': 'ListItem', position: 2, name: 'Envíos a todo México', item: URL_PAGINA },
    ],
  }
  // Los primeros productos como lista, para que Google entienda que es un catálogo.
  const lista = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: productos.slice(0, 30).map((p, i) => ({
      '@type': 'ListItem', position: i + 1, name: p.nombre, url: `${SITE_URL}${urlProductoNacional(p)}`,
    })),
  }
  const cuantos = productos.length >= 100 ? `Más de ${Math.floor(productos.length / 100) * 100} productos` : 'Suplementos'

  return (
    <>
      <JsonLd data={jsonLdTienda()} />
      <JsonLd data={migas} />
      <JsonLd data={jsonLdPreguntas()} />
      {productos.length > 0 && <JsonLd data={lista} />}

      <header className="nx-hero">
        <div className="nx-hero-in">
          <nav aria-label="Ruta" className="nx-migas">
            <Link href="/tienda">Tienda</Link><span aria-hidden="true"> / </span><span>Envíos a todo México</span>
          </nav>
          <p className="nx-eyebrow">Catálogo para envíos nacionales</p>
          <h1 className="nx-h1">Suplementos con envío a todo México</h1>
          <p className="nx-lead">
            {cuantos} directo a tu domicilio. <strong>Envío gratis</strong> llevando {ENVIO_GRATIS_PIEZAS} productos con la
            etiqueta «Participa en envío gratis»; si no, el envío cuesta ${ENVIO_COSTO_GUIA}. <strong>Combos con envío de ${ENVIO_COMBO_COSTO}.</strong>
            Llega en 3 a 8 días hábiles.
          </p>
          <CategoriasNav categorias={categoriasDe(productos)} />
          <SellosConfianza />
          <RedesConfianza />
          <p className="nx-aviso">
            📍 <strong>¿Estás en Querétaro?</strong> Recógelo gratis en tienda o te lo llevamos a domicilio por ${ENVIO_LOCAL_COSTO}{' '}
            (gratis con {ENVIO_GRATIS_PIEZAS} participantes). Listo en 2 días. <Link href="/tienda/envios">Política de envíos</Link>
          </p>
        </div>
      </header>

      <main className="nx-wrap">
        {error ? (
          <div role="status" style={{ padding: '24px', borderRadius: '14px', background: '#F6F4EF', color: '#4A4A4A', fontSize: '15px' }}>
            {error}
          </div>
        ) : (
          <>
            <FranjaCombos productos={productos} />
            {/* Solo los primeros 24 van en el HTML (página ligera); el resto se carga después. */}
            <NationalCatalog
              productos={productos.slice(0, 24)}
              completo={productos.length <= 24}
              total={productos.length}
              categoriasTodas={categoriasDe(productos).map(c => c.nombre)}
            />
          </>
        )}

        <ComoComprar />
        <PreguntasFrecuentes />
        <Contacto />
      </main>
    </>
  )
}
