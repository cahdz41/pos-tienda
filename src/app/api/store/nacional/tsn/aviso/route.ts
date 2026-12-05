import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { sincronizarConTsn } from '@/lib/sincronizarTsn'
import { tsnConfigurado } from '@/lib/tsnApi'

/**
 * Aviso de TSN cuando cambia uno de nuestros pre-pedidos: { evento, folio, referencia, estado }.
 * No confiamos en lo que trae: con la referencia volvemos a pedirle el pedido a TSN con nuestra
 * llave y eso es lo que se guarda. Novedades → Telegram y alerta roja en el POS.
 */
export async function POST(request: Request) {
  if (!tsnConfigurado()) return NextResponse.json({ ok: true })
  const body = await request.json().catch(() => null)
  const referencia = typeof body?.referencia === 'string' ? body.referencia : ''
  if (!/^chocholand-\d{1,12}$/.test(referencia)) return NextResponse.json({ ok: true })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: pedido } = await (createAdminClient() as any)
    .from('store_national_orders').select('*').eq('tsn_reference', referencia).maybeSingle()
  if (!pedido) return NextResponse.json({ ok: true })

  try {
    await sincronizarConTsn(pedido, { avisar: true })
  } catch (error) {
    console.error('Error procesando aviso de TSN:', referencia, error)
  }
  return NextResponse.json({ ok: true })
}
