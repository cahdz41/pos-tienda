// Lectura de anuncios, página de Facebook e Instagram con la API de Meta (solo lectura).
// El acceso está en un archivo que escribe scripts/meta-conectar.mjs:
//   { "token": "…", "cuenta_anuncios_id": "act_…", "pagina_id": "…", "instagram_id": "…" }
// Ruta: META_CREDENCIALES_ARCHIVO o, si no está, /etc/chocholand/meta-reporte.json.
// Si el archivo no existe, el reporte dice que falta conectar Facebook.

import { readFile } from 'node:fs/promises'
import { resumirAnuncios, resumirRed, type DatosMeta, type FilaInsights } from './metaResumen'

const VERSION = 'v23.0'

interface CredMeta { token: string; cuenta_anuncios_id?: string; pagina_id?: string; instagram_id?: string }

const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160)

async function credencial(): Promise<CredMeta | null> {
  const ruta = process.env.META_CREDENCIALES_ARCHIVO?.trim() || '/etc/chocholand/meta-reporte.json'
  let texto: string
  try { texto = await readFile(ruta, 'utf8') } catch { return null }
  const j = JSON.parse(texto) as Partial<CredMeta>
  if (!j.token) throw new Error('el archivo de Meta no tiene token; vuelve a correr meta-conectar')
  return j as CredMeta
}

async function graph<T>(token: string, ruta: string, params: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`https://graph.facebook.com/${VERSION}/${ruta}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  const j = await r.json() as T & { error?: { message?: string; code?: number } }
  if (!r.ok || j.error) {
    if (j.error?.code === 190) throw new Error('el acceso a Meta venció o se quitó; vuelve a correr meta-conectar')
    throw new Error(j.error?.message?.slice(0, 160) || `error ${r.status}`)
  }
  return j
}

/** Rango de la semana: fechas (para anuncios) y segundos unix (para publicaciones). */
export interface RangoMeta { inicio: string; fin: string; desdeUtc: string; hastaUtc: string }

async function anuncios(c: CredMeta, s: RangoMeta) {
  if (!c.cuenta_anuncios_id) return null
  const cuenta = c.cuenta_anuncios_id.startsWith('act_') ? c.cuenta_anuncios_id : `act_${c.cuenta_anuncios_id}`
  const time_range = JSON.stringify({ since: s.inicio, until: s.fin })
  const [total, campanas] = await Promise.all([
    graph<{ data?: FilaInsights[] }>(c.token, `${cuenta}/insights`, { fields: 'spend,reach,impressions,clicks,actions', time_range, level: 'account' }),
    graph<{ data?: FilaInsights[] }>(c.token, `${cuenta}/insights`, { fields: 'campaign_name,spend,reach,actions', time_range, level: 'campaign', limit: '50' }),
  ])
  return resumirAnuncios(total.data?.[0], campanas.data ?? [])
}

const unix = (iso: string) => String(Math.floor(new Date(iso).getTime() / 1000))

async function facebook(c: CredMeta, s: RangoMeta) {
  if (!c.pagina_id) return null
  // Las publicaciones de la página se leen con el token de la propia página.
  const pagina = await graph<{ access_token?: string; followers_count?: number; fan_count?: number }>(
    c.token, c.pagina_id, { fields: 'access_token,followers_count,fan_count' },
  )
  const seguidores = pagina.followers_count ?? pagina.fan_count ?? 0
  const tokenPagina = pagina.access_token || c.token
  type Post = { message?: string; shares?: { count?: number }; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } } }
  const params = {
    fields: 'message,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)',
    since: unix(s.desdeUtc), until: unix(s.hastaUtc), limit: '50',
  }
  // "published_posts" solo trae lo que publicó la página; "/posts" también puede pedir el permiso
  // pages_read_user_content. Si ninguno se deja, se reportan solo los seguidores.
  const posts = await graph<{ data?: Post[] }>(tokenPagina, `${c.pagina_id}/published_posts`, params)
    .catch(() => graph<{ data?: Post[] }>(tokenPagina, `${c.pagina_id}/posts`, params))
    .catch(() => null)
  if (!posts) return { ...resumirRed(seguidores, []), publicaciones: null }
  return resumirRed(
    seguidores,
    (posts.data ?? []).map(p => ({
      texto: p.message,
      interacciones: (p.reactions?.summary?.total_count ?? 0) + (p.comments?.summary?.total_count ?? 0) + (p.shares?.count ?? 0),
    })),
  )
}

async function instagram(c: CredMeta, s: RangoMeta) {
  if (!c.instagram_id) return null
  type Media = { caption?: string; timestamp?: string; like_count?: number; comments_count?: number }
  const [perfil, medios, alcance] = await Promise.all([
    graph<{ followers_count?: number }>(c.token, c.instagram_id, { fields: 'followers_count' }),
    graph<{ data?: Media[] }>(c.token, `${c.instagram_id}/media`, { fields: 'caption,timestamp,like_count,comments_count', limit: '50' }),
    graph<{ data?: { total_value?: { value?: number } }[] }>(c.token, `${c.instagram_id}/insights`, {
      metric: 'reach', period: 'day', metric_type: 'total_value', since: unix(s.desdeUtc), until: unix(s.hastaUtc),
    }).then(j => j.data?.[0]?.total_value?.value, () => undefined),
  ])
  const desde = new Date(s.desdeUtc).getTime(), hasta = new Date(s.hastaUtc).getTime()
  const semana = (medios.data ?? []).filter(m => {
    const t = new Date(m.timestamp ?? 0).getTime()
    return t >= desde && t < hasta
  })
  return resumirRed(
    perfil.followers_count ?? 0,
    semana.map(m => ({ texto: m.caption, interacciones: (m.like_count ?? 0) + (m.comments_count ?? 0) })),
    alcance,
  )
}

/** null si Meta no está conectado. Cada parte falla por separado (queda el motivo como texto). */
export async function leerMeta(s: RangoMeta): Promise<DatosMeta | null> {
  const c = await credencial()
  if (!c) return null
  const [a, f, i] = await Promise.all([
    anuncios(c, s).catch(motivo),
    facebook(c, s).catch(motivo),
    instagram(c, s).catch(motivo),
  ])
  return { anuncios: a, facebook: f, instagram: i }
}
