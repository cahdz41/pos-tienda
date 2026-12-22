import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase-admin'
import type { VarianteCatalogo } from '@/lib/recepcionMatch'

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')
export const nuevoToken = () => `lentes_${randomBytes(32).toString('base64url')}`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = () => createAdminClient() as any

let cache: { catalogo: VarianteCatalogo[]; en: number } | null = null

/** Catálogo para armar el resumen hablado (también lo agotado). Se guarda 3 minutos. */
export async function catalogoRecepcion(): Promise<VarianteCatalogo[]> {
  if (cache && Date.now() - cache.en < 180_000) return cache.catalogo
  const filas: VarianteCatalogo[] = []
  for (let p = 0; p < 20; p++) {
    const { data, error } = await db().from('product_variants')
      .select('id, product_id, barcode, flavor, stock, products(name)').order('id').range(p * 1000, p * 1000 + 999)
    if (error) throw new Error(error.message)
    for (const v of data ?? []) {
      if (v.products?.name) filas.push({ id: String(v.id), product_id: String(v.product_id), name: v.products.name, flavor: v.flavor || null, barcode: String(v.barcode ?? ''), stock: Number(v.stock ?? 0) })
    }
    if (!data || data.length < 1000) break
  }
  cache = { catalogo: filas, en: Date.now() }
  return filas
}
