import { NextResponse } from 'next/server'
import { catalogoTsn, productoPublico, TsnApiError } from '@/lib/tsnApi'

// Catálogo de envío nacional para el navegador: solo precio público, foto y disponibilidad.
export async function GET() {
  try {
    const productos = (await catalogoTsn())
      .filter(p => !p.es_combo)
      .map(productoPublico)
    return NextResponse.json({ productos }, { headers: { 'Cache-Control': 'public, max-age=300' } })
  } catch (error) {
    const status = error instanceof TsnApiError ? error.status : 500
    const mensaje = error instanceof TsnApiError ? error.message : 'No se pudo cargar el catálogo nacional'
    console.error('Error en GET /api/store/nacional/catalogo:', error)
    return NextResponse.json({ error: mensaje }, { status: status >= 500 ? 503 : status })
  }
}
