// Next.js 16: el archivo se llama proxy.ts (middleware.ts está deprecado desde v16.0)
// La función se llama proxy() no middleware()
// La protección real de auth ocurre en el client-side layout (AuthContext).
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// La tienda pública vive en chocholand.cloud. Si alguien entra a la tienda por el dominio
// viejo, lo mandamos al bueno (301: Google también se queda con chocholand.cloud).
// El POS (todo lo que no es /tienda) sigue funcionando en el dominio viejo.
const DOMINIO_VIEJO = 'pos-storeonline.duckdns.org'
const DOMINIO_TIENDA = 'chocholand.cloud'
const esPublica = (ruta: string) =>
  ruta === '/tienda' || ruta.startsWith('/tienda/') || ruta.startsWith('/feeds/') || ruta === '/sitemap.xml' || ruta === '/robots.txt'

export function proxy(request: NextRequest) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0].trim().toLowerCase().replace(/:\d+$/, '')
  const { pathname, search } = request.nextUrl
  // www.chocholand.cloud → chocholand.cloud (una sola dirección: Google no ve duplicados).
  if (host === `www.${DOMINIO_TIENDA}`) {
    return NextResponse.redirect(`https://${DOMINIO_TIENDA}${pathname}${search}`, 301)
  }
  // chocholand.cloud sin ruta es la tienda (quien escribe la dirección o viene de redes).
  // El POS se abre en chocholand.cloud/pos (o en el dominio viejo, que sigue igual).
  if (host === DOMINIO_TIENDA && pathname === '/') {
    return NextResponse.redirect(`https://${DOMINIO_TIENDA}/tienda${search}`, 301)
  }
  // Ligas cortas para compartir por WhatsApp: chocholand.cloud/ofertas y /paquetes.
  if (host === DOMINIO_TIENDA && (pathname === '/ofertas' || pathname === '/paquetes')) {
    return NextResponse.redirect(`https://${DOMINIO_TIENDA}/tienda?ver=${pathname.slice(1)}`, 307)
  }
  if (host === DOMINIO_VIEJO && esPublica(pathname)) {
    return NextResponse.redirect(`https://${DOMINIO_TIENDA}${pathname}${search}`, 301)
  }
  const respuesta = NextResponse.next()
  // El POS y el resto del sistema son privados: que Google nunca los muestre.
  if (!esPublica(pathname) && pathname !== '/') respuesta.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return respuesta
}

export const config = {
  matcher: ['/((?!_next|favicon.ico|login).*)'],
}
