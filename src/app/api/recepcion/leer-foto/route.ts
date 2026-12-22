import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/ownerApiAuth'
import { leerFoto, MODELO_VISION } from '@/lib/recepcionVision'

// Recepción de mercancía (solo el dueño). Recibe una foto y devuelve lo que se lee
// en las etiquetas. La comparación con tu catálogo se hace en la pantalla
// (recepcionMatch), medida contra el catálogo real. No modifica nada.

const TIPOS = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 6 * 1024 * 1024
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
    const productos = await leerFoto({ base64, mime: foto.type }, apiKey, process.env.RECEPCION_MODELO_VISION || MODELO_VISION)
    return NextResponse.json({ productos })
  } catch (e) {
    console.error('[recepcion/leer-foto]', e)
    const sinSaldo = e instanceof Error && e.message.includes('saldo')
    return NextResponse.json({ error: sinSaldo ? 'Se acabó el saldo de OpenRouter.' : 'No se pudo leer la foto. Intenta de nuevo.' }, { status: 502 })
  }
}
