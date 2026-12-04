// Dirección pública de la tienda. Google usa esta URL como la oficial (canonical, sitemap,
// Open Graph), así que todas las páginas deben tomarla de aquí.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://chocholand.cloud').replace(/\/+$/, '')
