import { catalogoTsn, tsnConfigurado } from '@/lib/tsnApi'
import { feedGoogle } from '@/lib/feedGoogle'
import { ENVIO_GRATIS_PIEZAS } from '@/lib/envioNacional'
import { SITE_URL } from '@/lib/site'

// Lista de productos para Google Merchant Center: https://chocholand.cloud/feeds/google-shopping.xml
// Sale del mismo catálogo de TSN en caché (15 min). Google la vuelve a leer una vez al día.
export const revalidate = 900

/** Foto en JPG de 1200 px: Google pide un formato fijo, no el automático de Cloudinary. */
function fotoParaGoogle(url: string): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url
  return url.replace('/upload/', '/upload/f_jpg,q_auto,w_1200,c_limit/')
}

export async function GET() {
  if (!tsnConfigurado()) return new Response('Catálogo no configurado', { status: 503 })
  try {
    const { xml, incluidos, excluidos } = feedGoogle(await catalogoTsn(), {
      sitio: SITE_URL,
      foto: fotoParaGoogle,
      piezasGratis: ENVIO_GRATIS_PIEZAS,
    })
    return new Response(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'X-Productos-Incluidos': String(incluidos),
        'X-Productos-Excluidos': String(excluidos),
      },
    })
  } catch (error) {
    console.error('Feed de Google Shopping:', error)
    return new Response('No se pudo cargar el catálogo', { status: 502 })
  }
}
