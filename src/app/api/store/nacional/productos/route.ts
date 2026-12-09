import { NextResponse } from 'next/server'
import { catalogoTsn, productoPublico, tsnConfigurado } from '@/lib/tsnApi'

// Catálogo nacional completo para el navegador (solo datos públicos). La página principal
// manda solo los primeros productos en el HTML (carga rápida) y pide el resto aquí.
// Se guarda 15 minutos, igual que el catálogo; Precios TSN la refresca al guardar.
export const revalidate = 900

export async function GET() {
  if (!tsnConfigurado()) return NextResponse.json({ productos: [] })
  try {
    return NextResponse.json({ productos: (await catalogoTsn()).map(productoPublico) })
  } catch (error) {
    console.error('Error en GET /api/store/nacional/productos:', error)
    return NextResponse.json({ error: 'No se pudo cargar el catálogo.' }, { status: 503 })
  }
}
