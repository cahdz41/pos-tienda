import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { ligaArchivoNacional } from '@/lib/archivosNacionales'
import { archivoTsn, TsnApiError } from '@/lib/tsnApi'
import { copiarCotizacion } from '@/lib/sincronizarTsn'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** GET ?id=&tipo=comprobante|cotizacion → { url }: liga de 10 minutos para ver el archivo. */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  const id = request.nextUrl.searchParams.get('id') ?? ''
  const tipo = request.nextUrl.searchParams.get('tipo')
  if (!UUID.test(id) || (tipo !== 'comprobante' && tipo !== 'cotizacion')) {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 })
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: pedido } = await (createAdminClient() as any).from('store_national_orders').select('*').eq('id', id).maybeSingle()
  if (!pedido) return NextResponse.json({ error: 'El pedido no existe' }, { status: 404 })

  let local = await ligaArchivoNacional(tipo === 'comprobante' ? pedido.comprobante_path : pedido.tsn_cotizacion_path)
  // La cotización todavía no está aquí: se copia de TSN ahora (para que quede en los dos sistemas).
  if (!local && tipo === 'cotizacion' && pedido.tsn_reference) {
    const ruta = await copiarCotizacion(pedido)
    if (ruta) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (createAdminClient() as any).from('store_national_orders').update({ tsn_cotizacion_path: ruta }).eq('id', pedido.id)
      local = await ligaArchivoNacional(ruta)
    }
  }
  if (local) return NextResponse.json({ url: local })
  if (!pedido.tsn_reference) return NextResponse.json({ error: 'Este pedido no tiene ese archivo' }, { status: 404 })
  // Si no se pudo copiar, se abre directo la de TSN (y si TSN tampoco puede, se dice por qué).
  try {
    return NextResponse.json({ url: await archivoTsn(pedido.tsn_reference, tipo) })
  } catch (error) {
    const motivo = error instanceof TsnApiError ? error.message : 'No se pudo conectar con TSN'
    console.error(`N-${pedido.folio}: no se pudo abrir ${tipo} de TSN:`, motivo)
    return NextResponse.json({ error: `TSN respondió: ${motivo}` }, { status: 502 })
  }
}
