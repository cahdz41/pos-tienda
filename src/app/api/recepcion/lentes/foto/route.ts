import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { leerFoto, MODELO_VISION } from '@/lib/recepcionVision'
import { filasDeFoto } from '@/lib/recepcionBorrador'
import { resumenParaVoz } from '@/lib/recepcionResumen'
import { catalogoRecepcion, db, hashToken } from '@/lib/recepcionLentesServidor'

// Foto desde los lentes: se lee, se guarda para la Recepción de la PC y se devuelve
// qué decir al oído. No toca el stock.
const MAX_BYTES = 6 * 1024 * 1024

export async function POST(request: NextRequest) {
  const auth = request.headers.get('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token.startsWith('lentes_')) return NextResponse.json({ error: 'Vincula este celular desde la PC.' }, { status: 401 })
  const hash = hashToken(token)
  const { data: vigente } = await db().rpc('recepcion_dispositivo_vigente', { p_token_hash: hash })
  if (vigente !== true) return NextResponse.json({ error: 'Este celular ya no está vinculado.' }, { status: 401 })

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'Falta OPENROUTER_API_KEY en el servidor.' }, { status: 503 })

  const form = await request.formData().catch(() => null)
  const foto = form?.get('foto'), mini = form?.get('miniatura')
  if (!(foto instanceof File) || foto.type !== 'image/jpeg' || foto.size === 0 || foto.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Foto inválida.' }, { status: 400 })
  }
  const miniatura = mini instanceof File && mini.type === 'image/jpeg' && mini.size < 150_000
    ? `data:image/jpeg;base64,${Buffer.from(await mini.arrayBuffer()).toString('base64')}` : null

  try {
    const base64 = Buffer.from(await foto.arrayBuffer()).toString('base64')
    const productos = await leerFoto({ base64, mime: 'image/jpeg' }, apiKey, process.env.RECEPCION_MODELO_VISION || MODELO_VISION)
    const { error } = await db().rpc('recepcion_guardar_captura', { p_token_hash: hash, p_miniatura: miniatura, p_productos: productos })
    if (error) throw new Error(error.message)
    let decir = 'Foto recibida en la PC.'
    try {
      const catalogo = await catalogoRecepcion()
      const { filas, cortados } = filasDeFoto(productos, 0, catalogo, [], () => Math.random().toString(36))
      decir = resumenParaVoz(filas, cortados, catalogo)
    } catch (e) { console.error('[recepcion/lentes] resumen', e) }
    return NextResponse.json({ decir, productos: productos.length })
  } catch (e) {
    console.error('[recepcion/lentes/foto]', e)
    const sinSaldo = e instanceof Error && e.message.includes('saldo')
    return NextResponse.json({ error: sinSaldo ? 'Se acabó el saldo de OpenRouter.' : 'No se pudo leer la foto. Intenta de nuevo.' }, { status: 502 })
  }
}
