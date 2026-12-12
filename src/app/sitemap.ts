import { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { SITE_URL } from '@/lib/site'
import { catalogoTsn, tsnConfigurado } from '@/lib/tsnApi'
import { urlProductoNacional } from '@/lib/productoNacionalUrl'
import { categoriasDe, urlCategoriaNacional } from '@/lib/categoriasNacional'


export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )

  // Rutas estáticas de la tienda
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/tienda`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/tienda/nacional`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...['/tienda/terminos', '/tienda/aviso-de-privacidad', '/tienda/devoluciones'].map(ruta => ({
      url: `${SITE_URL}${ruta}`,
      lastModified: new Date('2026-12-06'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
    {
      url: `${SITE_URL}/tienda/envios`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ]

  const nacionales = await productosNacionales()

  // Productos de la tienda local: solo los que de verdad se ven (misma regla que
  // /api/store/products): visibles, de una categoría no oculta y con algún sabor con
  // existencia. Los demás dan "no encontrado" y Google castiga un mapa lleno de 404.
  const [{ data: products, error }, { data: ocultas }] = await Promise.all([
    supabase
      .from('products')
      .select('id, category, updated_at, product_variants ( stock )')
      .eq('store_visible', true)
      .order('updated_at', { ascending: false }),
    supabase.from('store_category_visibility').select('name').eq('visible', false),
  ])

  if (error || !products) {
    return [...staticRoutes, ...nacionales]
  }

  const categoriasOcultas = new Set((ocultas ?? []).map((c: { name: string }) => c.name))
  const visibles = (products as { id: string; category: string | null; updated_at: string | null; product_variants: { stock: number }[] | null }[])
    .filter(p => !categoriasOcultas.has(p.category ?? '') && (p.product_variants ?? []).some(v => Number(v.stock) > 0))

  const productRoutes: MetadataRoute.Sitemap = visibles.map(product => ({
    url: `${SITE_URL}/tienda/productos/${product.id}`,
    lastModified: product.updated_at ? new Date(product.updated_at) : new Date(),
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  return [...staticRoutes, ...productRoutes, ...nacionales]
}

/** Páginas de producto del catálogo nacional (catálogo de TSN, en caché 15 min). */
async function productosNacionales(): Promise<MetadataRoute.Sitemap> {
  if (!tsnConfigurado()) return []
  try {
    const catalogo = await catalogoTsn()
    const categorias = categoriasDe(catalogo).map(c => ({
      url: `${SITE_URL}${urlCategoriaNacional(c.nombre)}`,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 0.8,
    }))
    return [...categorias, ...catalogo.map(p => ({
      url: `${SITE_URL}${urlProductoNacional(p)}`,
      lastModified: p.actualizado ? new Date(p.actualizado) : new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))]
  } catch (error) {
    console.error('sitemap: catálogo nacional', error)
    return []
  }
}
