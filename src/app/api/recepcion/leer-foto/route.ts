import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { createAdminClient } from '@/lib/supabase-admin'
import { catalogoParaPrompt, leerFoto, MODELO_VISION, type CatalogoPrompt, type VarianteParaCatalogo } from '@/lib/recepcionVision'

// Recepción de mercancía (solo el dueño). Recibe una foto y devuelve lo que se lee
// en las etiquetas, ya comparado con tu catálogo de Supabase. No modifica nada.

const TIPOS = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 6 * 1024 * 1024
const VIGENCIA = 3 * 60_000

let cache: { catalogo: CatalogoPrompt; en: number } | null = null

/** Todo el catálogo (también lo agotado: es justo lo que se recibe). Se guarda 3 minutos. */
async function catalogo(): Promise<CatalogoPrompt | undefined> {
  if (cache && Date.now() - cache.en < VIGENCIA) return cache.catalogo
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createAdminClient() as any
    const filas: VarianteParaCatalogo[] = []
    for (let p = 0; p < 20; p++) {
      const { data, error } = await db.from('product_variants')
        .select('id, product_id, flavor, products(name, category)').order('id').range(p * 1000, p * 1000 + 999)
      if (error) throw new Error(error.message)
      for (const v of data ?? []) {
        if (v.products?.name) filas.push({ id: String(v.id), product_id: String(v.product_id), name: v.products.name, flavor: v.flavor || null, category: v.products.category ?? null })
      }
      if (!data || data.length < 1000) break
    }
    cache = { catalogo: catalogoParaPrompt(filas), en: Date.now() }
    return cache.catalogo
  } catch (e) {
    console.error('[recepcion/leer-foto] catálogo', e)
    return cache?.catalogo // si falla, la foto se lee igual y la pantalla compara nombres
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'Falta OPENROUTER_API_KEY en el servidor.' }, { status: 503 })

  const foto = await request.formData().then(f => f.get('foto')).catch(() => null)
  if (!(foto instanceof File) || !TIPOS.includes(foto.type) || foto.size === 0 || foto.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Manda una foto JPG, PNG o WebP de hasta 6 MB.' }, { status: 400 })
  }

  try {
    const base64 = Buffer.from(await foto.arrayBuffer()).toString('base64')
    const productos = await leerFoto({ base64, mime: foto.type }, apiKey, process.env.RECEPCION_MODELO_VISION || MODELO_VISION, await catalogo())
    return NextResponse.json({ productos })
  } catch (e) {
    console.error('[recepcion/leer-foto]', e)
    const sinSaldo = e instanceof Error && e.message.includes('saldo')
    return NextResponse.json({ error: sinSaldo ? 'Se acabó el saldo de OpenRouter.' : 'No se pudo leer la foto. Intenta de nuevo.' }, { status: 502 })
  }
}
