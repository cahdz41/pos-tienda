import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { catalogoTsnConAgotados, productoTsnCrudo, tsnConfigurado, type TsnProducto } from '@/lib/tsnApi'
import { buscarEnTsn, prepararTsn } from '@/lib/enlaceTsn'
import { baseYSabor, precioValido } from '@/lib/preciosTsn'
import { permitidoEnTienda } from '@/lib/categoriasChocholand'

// Config. Tienda → Precios TSN (solo el dueño). Cambia el precio al cliente de productos de
// TSN. TSN no se entera: siempre cobra el precio de distribuidor.
// GET ?buscar=<texto>   → productos encontrados, agrupados con todos sus sabores
// GET ?cambiados=1      → todos los precios que el dueño cambió
// POST { cambios: [{ id, precio }] }  → guarda (precio null = volver al precio de TSN)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SIN_SQL = 'Falta preparar la base: corre sql/precios_tsn.sql en Supabase.'
const MAX_CAMBIOS = 60
const MAX_GRUPOS = 8

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any

interface PrecioGuardado { tsn_product_id: string; precio: number; actualizado_at: string }

async function guardados(): Promise<Map<string, PrecioGuardado>> {
  const { data, error } = await db().from('tsn_precios').select('tsn_product_id, precio, actualizado_at')
  if (error) throw new Error(/tsn_precios/.test(error.message ?? '') ? SIN_SQL : 'No se pudieron leer tus precios.')
  return new Map((data as PrecioGuardado[]).map(r => [r.tsn_product_id, { ...r, precio: Number(r.precio) }]))
}

function sabor(p: TsnProducto, propios: Map<string, PrecioGuardado>) {
  const propio = propios.get(p.id)
  return {
    id: p.id,
    nombre: p.nombre,
    sabor: baseYSabor(p.nombre).sabor,
    foto_url: p.foto_url,
    agotado: p.disponibilidad === 'agotado',
    distribuidor: p.precio_distribuidor,
    precio_tsn: p.precio_publico_sugerido,
    precio_propio: propio?.precio ?? null,
    // TSN subió su precio y el tuyo quedó abajo: la tienda está usando el de TSN.
    precio_propio_ignorado: propio ? !precioValido(propio.precio, p.precio_distribuidor) : false,
    actualizado_at: propio?.actualizado_at ?? null,
  }
}

function agrupar(productos: TsnProducto[], propios: Map<string, PrecioGuardado>) {
  const grupos = new Map<string, TsnProducto[]>()
  for (const p of productos) {
    const base = baseYSabor(p.nombre).base
    grupos.set(base, [...(grupos.get(base) ?? []), p])
  }
  return [...grupos].map(([base, lista]) => ({
    base,
    marca: lista[0].marca,
    foto_url: lista.find(p => p.foto_url)?.foto_url ?? null,
    sabores: lista
      .map(p => sabor(p, propios))
      .sort((a, b) => Number(a.agotado) - Number(b.agotado) || (a.sabor ?? '').localeCompare(b.sabor ?? '')),
  }))
}

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  if (!tsnConfigurado()) return NextResponse.json({ error: 'El catálogo de TSN no está configurado en este servidor.' }, { status: 503 })

  try {
    const [catalogo, propios] = await Promise.all([catalogoTsnConAgotados().then(l => l.filter(permitidoEnTienda)), guardados()])
    const params = request.nextUrl.searchParams

    if (params.get('cambiados')) {
      const porId = new Map(catalogo.map(p => [p.id, p]))
      const enTsn = catalogo.filter(p => propios.has(p.id))
      const yaNoEstan = [...propios.keys()].filter(id => !porId.has(id))
      return NextResponse.json({ grupos: agrupar(enTsn, propios), ya_no_estan: yaNoEstan })
    }

    const texto = (params.get('buscar') ?? '').trim().slice(0, 120)
    if (!texto) return NextResponse.json({ grupos: [] })
    // Busca sabor por sabor y luego junta cada producto con TODOS sus sabores.
    const hallados = buscarEnTsn(texto, prepararTsn(catalogo), 60)
    const bases: string[] = []
    for (const h of hallados) {
      const base = baseYSabor(h.nombre).base
      if (!bases.includes(base)) bases.push(base)
      if (bases.length >= MAX_GRUPOS) break
    }
    const grupos = agrupar(catalogo.filter(p => bases.includes(baseYSabor(p.nombre).base)), propios)
    grupos.sort((a, b) => bases.indexOf(a.base) - bases.indexOf(b.base))
    return NextResponse.json({ grupos })
  } catch (error) {
    console.error('Error en GET /api/store/precios-tsn:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Error al leer TSN.' }, { status: 502 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response
  if (!tsnConfigurado()) return NextResponse.json({ error: 'El catálogo de TSN no está configurado en este servidor.' }, { status: 503 })

  const body = await request.json().catch(() => null)
  const cambios = Array.isArray(body?.cambios) ? body.cambios : null
  if (!cambios?.length || cambios.length > MAX_CAMBIOS) return NextResponse.json({ error: 'No hay cambios que guardar.' }, { status: 400 })
  for (const c of cambios) {
    if (typeof c?.id !== 'string' || !UUID.test(c.id)) return NextResponse.json({ error: 'Producto inválido.' }, { status: 400 })
    if (c.precio !== null && !(typeof c.precio === 'number' && Number.isFinite(c.precio) && c.precio > 0 && c.precio < 1_000_000)) {
      return NextResponse.json({ error: 'Precio inválido.' }, { status: 400 })
    }
  }

  try {
    // El precio de distribuidor se revisa al momento con TSN (no con el catálogo en caché).
    const quitar = cambios.filter((c: { precio: number | null }) => c.precio === null).map((c: { id: string }) => c.id)
    const poner = cambios.filter((c: { precio: number | null }) => c.precio !== null) as { id: string; precio: number }[]
    const productos = await Promise.all(poner.map(c => productoTsnCrudo(c.id)))
    const filas = []
    for (let i = 0; i < poner.length; i++) {
      const p = productos[i]
      if (!p) return NextResponse.json({ error: 'Un producto ya no existe en TSN. Vuelve a buscarlo.' }, { status: 409 })
      const precio = Math.round(poner[i].precio * 100) / 100
      if (!precioValido(precio, p.precio_distribuidor)) {
        return NextResponse.json({ error: `«${p.nombre}»: el precio tiene que ser mayor a lo que le pagas a TSN ($${p.precio_distribuidor}).` }, { status: 400 })
      }
      filas.push({
        tsn_product_id: p.id,
        precio,
        precio_distribuidor_al_guardar: p.precio_distribuidor,
        precio_tsn_al_guardar: p.precio_publico_sugerido,
        actualizado_at: new Date().toISOString(),
      })
    }

    if (filas.length) {
      const { error } = await db().from('tsn_precios').upsert(filas, { onConflict: 'tsn_product_id' })
      if (error) throw new Error(/tsn_precios/.test(error.message ?? '') ? SIN_SQL : 'No se pudieron guardar los precios.')
    }
    if (quitar.length) {
      const { error } = await db().from('tsn_precios').delete().in('tsn_product_id', quitar)
      if (error) throw new Error(/tsn_precios/.test(error.message ?? '') ? SIN_SQL : 'No se pudieron quitar los precios.')
    }

    // Que el catálogo, las fichas y el feed de Google muestren el precio nuevo ya.
    revalidatePath('/tienda/nacional', 'layout')
    revalidatePath('/feeds/google-shopping.xml')
    revalidatePath('/api/store/nacional/productos')
    return NextResponse.json({ ok: true, guardados: filas.length, quitados: quitar.length })
  } catch (error) {
    console.error('Error en POST /api/store/precios-tsn:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Error al guardar.' }, { status: 500 })
  }
}
