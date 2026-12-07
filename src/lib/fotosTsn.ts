import 'server-only'

import { createAdminClient } from '@/lib/supabase-admin'
import { catalogoTsnConAgotados, tsnConfigurado } from '@/lib/tsnApi'
import { ponerFotosTsn } from '@/lib/enlaceTsn'

// Fotos de TSN en la tienda local (ver sql/fotos_tsn.sql y Config. Tienda → Fotos TSN).
// Si TSN no responde o aún no se corre el SQL, la tienda sigue igual con tus fotos.

/** id de TSN → foto (catálogo con agotados, caché de 15 min). */
export async function fotosTsnPorId(): Promise<Map<string, string>> {
  if (!tsnConfigurado()) return new Map()
  try {
    const productos = await catalogoTsnConAgotados()
    return new Map(productos.filter(p => p.foto_url).map(p => [p.id, p.foto_url as string]))
  } catch (error) {
    console.error('Fotos TSN: no se pudo leer el catálogo de TSN', error)
    return new Map()
  }
}

/** sabor local → id de TSN, solo de los sabores indicados. */
async function enlacesDe(variantIds: string[]): Promise<Map<string, string>> {
  const enlaces = new Map<string, string>()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any
  for (let i = 0; i < variantIds.length; i += 300) {
    const { data, error } = await db
      .from('product_variants')
      .select('id, tsn_product_id')
      .in('id', variantIds.slice(i, i + 300))
      .not('tsn_product_id', 'is', null)
    if (error) return new Map() // p. ej. aún no existe la columna: se queda todo igual
    for (const r of data ?? []) enlaces.set(r.id, r.tsn_product_id)
  }
  return enlaces
}

/** Cambia las fotos de los sabores enlazados por la foto de TSN (solo lo que se muestra). */
export async function aplicarFotosTsn<P extends { image_url: string | null; product_variants: { id: string; image_url: string | null }[] }>(
  productos: P[],
): Promise<P[]> {
  const ids = productos.flatMap(p => p.product_variants.map(v => v.id))
  if (!ids.length) return productos
  try {
    const enlaces = await enlacesDe(ids)
    if (!enlaces.size) return productos
    return ponerFotosTsn(productos, enlaces, await fotosTsnPorId())
  } catch (error) {
    console.error('Fotos TSN: se muestran las fotos propias', error)
    return productos
  }
}
