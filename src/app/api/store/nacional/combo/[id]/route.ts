import { NextResponse } from 'next/server'
import { comboTsn, TsnApiError } from '@/lib/tsnApi'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// GET → sabores que se pueden elegir en un combo del catálogo nacional (sin precios de TSN).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Combo inválido' }, { status: 400 })
  try {
    const data = await comboTsn(id)
    if (!data) return NextResponse.json({ error: 'Este combo ya no está disponible.' }, { status: 404 })
    const { combo } = data
    return NextResponse.json({
      disponible: combo.disponible,
      cantidad_minima: combo.cantidad_minima,
      componentes: combo.componentes.map(c => c.tipo === 'incluido'
        ? { lugar: c.lugar, tipo: c.tipo, texto: c.texto, cantidad: c.cantidad, producto: c.producto }
        : {
          lugar: c.lugar, tipo: c.tipo, texto: c.texto, cantidad: c.cantidad,
          opciones: c.opciones.map(o => ({ id: o.id, nombre: o.nombre, foto_url: o.foto_url, pocas_piezas: o.disponibilidad === 'pocas_piezas' })),
        }),
    })
  } catch (error) {
    console.error('Error en GET /api/store/nacional/combo:', error)
    const mensaje = error instanceof TsnApiError ? error.message : 'No se pudieron cargar los sabores.'
    return NextResponse.json({ error: mensaje }, { status: 503 })
  }
}
