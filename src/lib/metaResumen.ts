// Resumen de Facebook, Instagram y anuncios de Meta para el reporte semanal.
// Funciones puras (tests/metaResumen.test.mjs); quien pide los datos es src/lib/metaDatos.ts.

export interface ResumenAnuncios {
  gasto: number
  alcance: number
  impresiones: number
  clics: number
  /** Conversaciones de WhatsApp/Messenger iniciadas por los anuncios. */
  mensajes: number
  campanas: { nombre: string; gasto: number; alcance: number; mensajes: number }[]
}

export interface Publicacion { texto: string; interacciones: number }

export interface ResumenRed {
  seguidores: number
  /** null = Meta no dejó leer las publicaciones (solo se conocen los seguidores). */
  publicaciones: number | null
  interacciones: number
  /** Personas alcanzadas en la semana (solo si Meta lo da). */
  alcance?: number
  mejor?: Publicacion
}

export interface DatosMeta {
  anuncios: ResumenAnuncios | null | string
  facebook: ResumenRed | null | string
  instagram: ResumenRed | null | string
}

interface Accion { action_type?: string; value?: string | number }
export interface FilaInsights {
  campaign_name?: string
  spend?: string | number
  reach?: string | number
  impressions?: string | number
  clicks?: string | number
  actions?: Accion[]
}

const n = (v: unknown) => Number(v) || 0

const TIPOS_MENSAJE = [
  'onsite_conversion.messaging_conversation_started_7d',
  'onsite_conversion.total_messaging_connection',
]

/** Conversaciones iniciadas, según la lista "actions" de Meta. */
export function mensajesDeAcciones(acciones: Accion[] | undefined): number {
  for (const tipo of TIPOS_MENSAJE) {
    const a = acciones?.find(x => x.action_type === tipo)
    if (a) return n(a.value)
  }
  return 0
}

export function resumirAnuncios(total: FilaInsights | undefined, campanas: FilaInsights[]): ResumenAnuncios {
  return {
    gasto: n(total?.spend),
    alcance: n(total?.reach),
    impresiones: n(total?.impressions),
    clics: n(total?.clicks),
    mensajes: mensajesDeAcciones(total?.actions),
    campanas: campanas
      .map(c => ({ nombre: (c.campaign_name ?? '').trim() || 'Sin nombre', gasto: n(c.spend), alcance: n(c.reach), mensajes: mensajesDeAcciones(c.actions) }))
      .filter(c => c.gasto > 0)
      .sort((a, b) => b.gasto - a.gasto),
  }
}

/** Primera línea del texto de una publicación, corta, para identificarla. */
export function textoCorto(t: string | undefined, max = 50): string {
  const linea = (t ?? '').split('\n').map(s => s.trim()).find(Boolean) ?? ''
  if (!linea) return '(sin texto)'
  if (linea.length <= max) return linea
  const corte = linea.slice(0, max - 1)
  const espacio = corte.lastIndexOf(' ')
  return (espacio > max * 0.6 ? corte.slice(0, espacio) : corte).trimEnd() + '…'
}

export function resumirRed(seguidores: number, posts: { texto?: string; interacciones: number }[], alcance?: number): ResumenRed {
  const ordenadas = [...posts].sort((a, b) => b.interacciones - a.interacciones)
  const r: ResumenRed = {
    seguidores,
    publicaciones: posts.length,
    interacciones: posts.reduce((s, p) => s + p.interacciones, 0),
  }
  if (alcance !== undefined) r.alcance = alcance
  if (ordenadas[0] && ordenadas[0].interacciones > 0) r.mejor = { texto: textoCorto(ordenadas[0].texto), interacciones: ordenadas[0].interacciones }
  return r
}
