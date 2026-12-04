import type { Metadata } from 'next'
import Link from 'next/link'
import { catalogoTsn, productoPublico, tsnConfigurado, type ProductoNacional } from '@/lib/tsnApi'
import { ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'
import NationalCatalog from '@/components/tienda/nacional/NationalCatalog'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://chocholand.cloud'

export const metadata: Metadata = {
  title: 'Envíos a todo México — Chocholand',
  description: 'Suplementos con envío a domicilio a toda la República Mexicana y entrega local en Querétaro. Envío gratis llevando 3 productos participantes.',
  alternates: { canonical: `${SITE_URL}/tienda/nacional` },
}

// El catálogo se pide a TSN en el servidor (con caché de 15 min en lib/tsnApi).
export const revalidate = 900

export default async function NacionalPage() {
  let productos: ProductoNacional[] = []
  let error: string | null = null
  if (tsnConfigurado()) {
    try {
      productos = (await catalogoTsn()).filter(p => !p.es_combo).map(productoPublico)
    } catch (e) {
      console.error('Catálogo nacional:', e)
      error = 'No pudimos cargar el catálogo en este momento. Intenta de nuevo en unos minutos.'
    }
  } else {
    error = 'Muy pronto podrás pedir aquí con envío a todo México.'
  }

  return (
    <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '32px 20px 120px' }}>
      <div style={{ marginBottom: '20px' }}>
        <Link href="/tienda" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>← Volver a la tienda</Link>
      </div>
      <p style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontSize: '11px', fontWeight: 700,
        letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(200,20,20,0.8)', margin: '0 0 8px',
      }}>
        Catálogo para envíos nacionales
      </p>
      <h1 style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800,
        fontSize: 'clamp(32px, 5vw, 52px)', color: '#fff', margin: '0 0 12px', lineHeight: 1.05, letterSpacing: '-1.5px',
      }}>
        Envíos a todo México
      </h1>
      <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '15px', lineHeight: 1.6, margin: '0 0 8px', maxWidth: '720px' }}>
        🚚 <strong style={{ color: '#fff' }}>Envío gratis</strong> llevando {ENVIO_GRATIS_PIEZAS} productos con la etiqueta
        «Participa en envío gratis». Si no, el envío cuesta ${ENVIO_COSTO_GUIA}. Llega en 3 a 8 días hábiles.
      </p>
      <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: '14px', lineHeight: 1.5, margin: '0 0 28px' }}>
        📍 ¿Estás en Querétaro? Recógelo en tienda gratis o te lo llevamos a domicilio por ${ENVIO_LOCAL_COSTO}{' '}
        (gratis con {ENVIO_GRATIS_PIEZAS} participantes). Listo en 2 días.{' '}
        <Link href="/tienda/envios" style={{ color: '#ff5050', textDecoration: 'none' }}>Política de envíos</Link>
      </p>

      {error ? (
        <div role="status" style={{
          padding: '24px', borderRadius: '14px', background: 'rgba(255,255,255,0.03)',
          border: '1px solid #1E1E1E', color: 'rgba(255,255,255,0.75)', fontSize: '15px',
        }}>
          {error}
        </div>
      ) : (
        <NationalCatalog productos={productos} />
      )}
    </main>
  )
}
