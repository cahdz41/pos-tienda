// Reporte semanal por Telegram: visitas (Google Analytics), Google (Search Console),
// Facebook/Instagram/anuncios (Meta) y pedidos en línea de la semana anterior. Lo llama el cron del servidor los lunes a las 9 am:
//   curl -s -X POST -H "Authorization: Bearer $REPORTE_SECRETO" https://chocholand.cloud/api/reportes/semanal
// GET con la misma llave devuelve el texto sin enviarlo (para revisar).
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { mensajeReporte, periodoReporte, type DatosPedidos, type DatosReporte } from '@/lib/reporteSemanal'
import { analyticsConfigurado, googleConfigurado, leerGoogle, leerVisitas } from '@/lib/googleDatos'
import { leerMeta } from '@/lib/metaDatos'
import { enviarTextoTelegram } from '@/lib/telegram'

export const dynamic = 'force-dynamic'

function autorizado(req: NextRequest): boolean {
  const secreto = process.env.REPORTE_SECRETO?.trim()
  if (!secreto || secreto.length < 20) return false
  const dado = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const a = Buffer.from(dado), b = Buffer.from(secreto)
  return a.length === b.length && timingSafeEqual(a, b)
}

const PAGADOS = ['paid', 'sent_to_tsn', 'shipped', 'delivered']

async function leerPedidos(desde: string, hasta: string, desdePrevia: string): Promise<DatosPedidos> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase
    .from('store_national_orders')
    .select('status, total, created_at')
    .gte('created_at', desdePrevia)
    .lt('created_at', hasta)
  if (error) throw new Error(error.message)
  const filas = (data ?? []) as { status: string; total: number; created_at: string }[]
  const semana = filas.filter(f => f.created_at >= desde)
  const previa = filas.filter(f => f.created_at < desde)
  const ventas = (fs: typeof filas) => fs.filter(f => PAGADOS.includes(f.status)).reduce((s, f) => s + Number(f.total), 0)
  return {
    creados: semana.length,
    pagados: semana.filter(f => PAGADOS.includes(f.status)).length,
    cancelados: semana.filter(f => f.status === 'cancelled').length,
    ventas: ventas(semana),
    ventasPrevia: ventas(previa),
  }
}

const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160)

async function armar(): Promise<string> {
  const periodo = periodoReporte(new Date())
  const desdePrevia = new Date(new Date(periodo.desdeUtc).getTime() - 7 * 86_400_000).toISOString()
  const [visitas, google, pedidos, meta] = await Promise.all([
    analyticsConfigurado() ? leerVisitas(periodo.semana, periodo.previa).catch(motivo) : Promise.resolve(null),
    googleConfigurado() ? leerGoogle(periodo.google, periodo.googlePrevia).catch(motivo) : Promise.resolve(null),
    leerPedidos(periodo.desdeUtc, periodo.hastaUtc, desdePrevia).catch(motivo),
    leerMeta({ ...periodo.semana, desdeUtc: periodo.desdeUtc, hastaUtc: periodo.hastaUtc }).catch(motivo),
  ])
  const datos: DatosReporte = { periodo, visitas, google, pedidos, meta }
  return mensajeReporte(datos)
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  return new NextResponse(await armar(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const texto = await armar()
  const enviado = await enviarTextoTelegram(texto)
  return NextResponse.json({ enviado }, { status: enviado ? 200 : 502 })
}
