import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'


export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/tienda', '/tienda/productos', '/tienda/nacional', '/feeds/'],
      disallow: ['/tienda/carrito', '/tienda/cuenta', '/tienda/auth', '/tienda/nacional/carrito', '/tienda/nacional/pedido/', '/api/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
