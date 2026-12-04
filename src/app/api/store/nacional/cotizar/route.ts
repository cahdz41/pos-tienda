import { NextResponse } from 'next/server'
import { cotizacionPublica, leerLineas, validarCarrito } from '@/lib/pedidoNacional'
import { TsnApiError } from '@/lib/tsnApi'
import { esModoEntrega } from '@/lib/envioNacional'

// POST { items: [{ id, cantidad }], modo? } → subtotal, envío y total (con catálogo en caché).
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const pedidas = leerLineas(body?.items)
    if (!pedidas) return NextResponse.json({ error: 'El carrito no es válido.' }, { status: 400 })

    const modo = esModoEntrega(body?.modo) ? body.modo : 'paqueteria'
    const resultado = await validarCarrito(pedidas, false, modo)
    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.error, no_disponibles: resultado.noDisponibles }, { status: 409 })
    }
    return NextResponse.json({ cotizacion: cotizacionPublica(resultado.cotizacion) })
  } catch (error) {
    console.error('Error en POST /api/store/nacional/cotizar:', error)
    const mensaje = error instanceof TsnApiError ? error.message : 'No se pudo calcular el envío'
    return NextResponse.json({ error: mensaje }, { status: 503 })
  }
}
