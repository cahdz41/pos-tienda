import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'

/**
 * GET → { nuevos }: pedidos nacionales que el dueño aún no ve (nuevos o recién pagados).
 * Prende la alerta roja de "Config. Tienda" en el menú del POS. Solo dueño.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any
  const { count, error } = await supabase
    .from('store_national_orders')
    .select('id', { count: 'exact', head: true })
    .is('owner_seen_at', null)
    .neq('status', 'cancelled')
  // Si aún no se corre sql/pedidos_nacionales_alerta.sql, simplemente no hay alerta.
  if (error) return NextResponse.json({ nuevos: 0 })
  return NextResponse.json({ nuevos: count ?? 0 })
}
