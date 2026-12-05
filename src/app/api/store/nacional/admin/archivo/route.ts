import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { ligaArchivoNacional } from '@/lib/archivosNacionales'
import { archivoTsn } from '@/lib/tsnApi'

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

  const local = await ligaArchivoNacional(tipo === 'comprobante' ? pedido.comprobante_path : pedido.tsn_cotizacion_path)
  // Si la copia aún no está aquí, se pide a TSN.
  const url = local ?? (pedido.tsn_reference ? await archivoTsn(pedido.tsn_reference, tipo).catch(() => null) : null)
  if (!url) return NextResponse.json({ error: 'Este pedido no tiene ese archivo' }, { status: 404 })
  return NextResponse.json({ url })
}
