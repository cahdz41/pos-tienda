import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { catalogoTsnConAgotados, tsnConfigurado, type TsnProducto } from '@/lib/tsnApi'
import { buscarEnTsn, prepararTsn, sugerenciasTsn } from '@/lib/enlaceTsn'

// Config. Tienda → Fotos TSN (solo el dueño). Enlaza cada sabor local con un sabor de TSN
// para usar su foto. Nunca cambia nombres ni fotos guardadas: solo product_variants.tsn_*.
// GET                      → todos tus productos con sus sabores y su estado
// GET ?producto=<id>       → sugerencias de TSN para cada sabor de ese producto
// GET ?buscar=<texto>      → búsqueda libre en TSN
// POST { variant_id, tsn_product_id }   → enlaza (o null para quitar el enlace)
// POST { variant_id, sin_pareja: true } → "No existe en TSN"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SIN_SQL = 'Falta preparar la base: corre sql/fotos_tsn.sql en Supabase.'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

async function catalogo(): Promise<TsnProducto[]> {
  if (!tsnConfigurado()) throw new Error('El catálogo de TSN no está configurado en este servidor.')
  return catalogoTsnConAgotados()
}

/** Ventas por sabor en los últimos 90 días (para ordenar las fotos faltantes). */
async function vendidos(): Promise<Map<string, number>> {
  const desde = new Date(Date.now() - 90 * 86_400_000).toISOString()
  const cuenta = new Map<string, number>()
  for (let pagina = 0; pagina < 30; pagina++) {
    const { data, error } = await db()
      .from('sale_items')
      .select('variant_id, quantity, sales!inner(created_at)')
      .gte('sales.created_at', desde)
      .range(pagina * 1000, pagina * 1000 + 999)
    if (error || !data?.length) break
    for (const r of data) cuenta.set(r.variant_id, (cuenta.get(r.variant_id) ?? 0) + Number(r.quantity ?? 0))
    if (data.length < 1000) break
  }
  return cuenta
}

/** Todos tus productos con sus sabores (Supabase entrega máximo 1000 por consulta). */
async function todosLosProductos(): Promise<{ data: unknown[]; error: { message?: string } | null }> {
  const filas: unknown[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const { data, error } = await db()
      .from('products')
      .select('id, name, brand, category, image_url, store_visible, product_variants(id, flavor, stock, image_url, tsn_product_id, tsn_sin_pareja)')
      .order('name')
      .order('id')
      .range(pagina * 1000, pagina * 1000 + 999)
    if (error) return { data: [], error }
    filas.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return { data: filas, error: null }
}

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  const params = request.nextUrl.searchParams

  try {
    const buscar = params.get('buscar')
    if (buscar !== null) {
      return NextResponse.json({ resultados: buscarEnTsn(buscar.slice(0, 120), prepararTsn(await catalogo())) })
    }

    const productoId = params.get('producto')
    if (productoId !== null) {
      if (!UUID.test(productoId)) return NextResponse.json({ error: 'Producto inválido' }, { status: 400 })
      const { data: p, error } = await db()
        .from('products')
        .select('id, name, brand, product_variants(id, flavor)')
        .eq('id', productoId)
        .single()
      if (error || !p) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 })
      const sugerencias = sugerenciasTsn(
        { nombre: p.name, marca: p.brand ?? null, sabores: p.product_variants ?? [] },
        prepararTsn(await catalogo()),
      )
      return NextResponse.json({ sugerencias })
    }

    const [{ data, error }, tsn, ventas] = await Promise.all([
      todosLosProductos(),
      catalogo().catch(() => [] as TsnProducto[]),
      vendidos(),
    ])
    if (error) {
      console.error('GET /api/store/fotos-tsn', error)
      return NextResponse.json({ error: /tsn_/.test(error.message ?? '') ? SIN_SQL : 'No se pudieron cargar los productos.' }, { status: 500 })
    }
    const porId = new Map(tsn.map(t => [t.id, t]))
    const productos = (data as never[]).map((p: {
      id: string; name: string; brand: string | null; category: string | null; image_url: string | null; store_visible: boolean
      product_variants: { id: string; flavor: string | null; stock: number; image_url: string | null; tsn_product_id: string | null; tsn_sin_pareja: boolean }[]
    }) => ({
      id: p.id,
      nombre: p.name,
      categoria: p.category,
      foto: p.image_url,
      en_tienda: p.store_visible,
      sabores: (p.product_variants ?? [])
        .map(v => {
          const t = v.tsn_product_id ? porId.get(v.tsn_product_id) : undefined
          return {
            id: v.id,
            sabor: v.flavor,
            existencia: v.stock,
            vendidos_90d: ventas.get(v.id) ?? 0,
            foto_propia: v.image_url,
            tsn_id: v.tsn_product_id,
            tsn_nombre: t?.nombre ?? null,
            tsn_foto: t?.foto_url ?? null,
            sin_pareja: v.tsn_sin_pareja,
          }
        })
        .sort((a, b) => (a.sabor ?? '').localeCompare(b.sabor ?? '', 'es')),
    }))
    return NextResponse.json({ productos, tsn_disponible: tsn.length > 0 })
  } catch (error) {
    console.error('GET /api/store/fotos-tsn', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Error al leer TSN.' }, { status: 502 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  const body = await request.json().catch(() => null)
  const variantId = body?.variant_id
  if (typeof variantId !== 'string' || !UUID.test(variantId)) return NextResponse.json({ error: 'Sabor inválido' }, { status: 400 })

  let cambios: Record<string, unknown>
  if (body.sin_pareja === true) {
    cambios = { tsn_product_id: null, tsn_sin_pareja: true }
  } else if (body.tsn_product_id === null) {
    cambios = { tsn_product_id: null, tsn_sin_pareja: false }
  } else if (typeof body.tsn_product_id === 'string' && UUID.test(body.tsn_product_id)) {
    // Solo ids que existen en TSN.
    const existe = (await catalogo()).some(t => t.id === body.tsn_product_id)
    if (!existe) return NextResponse.json({ error: 'Ese producto ya no está en TSN.' }, { status: 404 })
    cambios = { tsn_product_id: body.tsn_product_id, tsn_sin_pareja: false }
  } else {
    return NextResponse.json({ error: 'Falta el producto de TSN' }, { status: 400 })
  }

  const { data, error } = await db()
    .from('product_variants')
    .update({ ...cambios, tsn_revisado_at: cambios.tsn_product_id || cambios.tsn_sin_pareja ? new Date().toISOString() : null })
    .eq('id', variantId)
    .select('id, tsn_product_id, tsn_sin_pareja')
    .single()
  if (error) {
    console.error('POST /api/store/fotos-tsn', error)
    return NextResponse.json({ error: /tsn_/.test(error.message ?? '') ? SIN_SQL : 'No se pudo guardar.' }, { status: 500 })
  }
  return NextResponse.json({ sabor: data })
}
