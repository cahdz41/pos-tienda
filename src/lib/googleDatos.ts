// Lectura de Google Analytics 4 y Search Console (solo lectura). Sin SDK: se usan las APIs REST.
// El acceso sale de un archivo de credenciales que puede ser de dos tipos (ver googleCredencial.ts):
//   • la cuenta de Google del dueño, conectada con scripts/google-conectar.mjs (recomendado), o
//   • una cuenta de servicio (robot), con el token firmado aquí (JWT RS256).
//
// Variables de entorno (solo en el servidor):
//   GOOGLE_CREDENCIALES_ARCHIVO  ruta al .json de credenciales (p. ej. /etc/chocholand/google-reporte.json)
//   GA4_PROPERTY_ID              número de la propiedad de Analytics (no el "G-…")
//   SEARCH_CONSOLE_SITIO         opcional; por defecto "sc-domain:chocholand.cloud"

import { createSign } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { leerCredencial, type Credencial } from './googleCredencial'
import type { DatosGoogle, DatosVisitas, Rango } from './reporteSemanal'

const ALCANCES = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'https://www.googleapis.com/auth/webmasters.readonly',
].join(' ')

export const googleConfigurado = () => Boolean(process.env.GOOGLE_CREDENCIALES_ARCHIVO?.trim())
export const analyticsConfigurado = () => googleConfigurado() && Boolean(process.env.GA4_PROPERTY_ID?.trim())

async function credencial(): Promise<Credencial> {
  const ruta = process.env.GOOGLE_CREDENCIALES_ARCHIVO!.trim()
  return leerCredencial(JSON.parse(await readFile(ruta, 'utf8')))
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url')

let tokenGuardado: { valor: string; vence: number } | null = null

function cuerpoToken(c: Credencial): URLSearchParams {
  if (c.tipo === 'cuenta') {
    return new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: c.client_id,
      client_secret: c.client_secret,
      refresh_token: c.refresh_token,
    })
  }
  const ahora = Math.floor(Date.now() / 1000)
  const cuerpo = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({
    iss: c.client_email, scope: ALCANCES, aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600,
  }))}`
  const firma = createSign('RSA-SHA256').update(cuerpo).sign(c.private_key)
  return new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: `${cuerpo}.${b64url(firma)}`,
  })
}

async function token(): Promise<string> {
  if (tokenGuardado && tokenGuardado.vence > Date.now() + 60_000) return tokenGuardado.valor
  const c = await credencial()
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cuerpoToken(c),
    cache: 'no-store',
  })
  const j = await r.json() as { access_token?: string; expires_in?: number; error_description?: string; error?: string }
  if (!r.ok || !j.access_token) {
    const vencido = c.tipo === 'cuenta' && j.error === 'invalid_grant'
    throw new Error(vencido
      ? 'la conexión con tu cuenta de Google venció o se quitó; vuelve a correr google-conectar'
      : `Google no dio acceso: ${j.error_description || j.error || r.status}`)
  }
  tokenGuardado = { valor: j.access_token, vence: Date.now() + (j.expires_in ?? 3600) * 1000 }
  return j.access_token
}

async function pedir<T>(url: string, cuerpo: unknown): Promise<T> {
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    cache: 'no-store',
  })
  const j = await r.json() as T & { error?: { message?: string } }
  if (!r.ok) throw new Error(j.error?.message?.slice(0, 160) || `error ${r.status}`)
  return j
}

// ── Google Analytics 4 ─────────────────────────────────────────────────────

interface FilaGa { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }

async function reporteGa(rango: Rango, dimensiones: string[], metricas: string[], limite = 50) {
  const id = process.env.GA4_PROPERTY_ID!.trim()
  const j = await pedir<{ rows?: FilaGa[] }>(`https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`, {
    dateRanges: [{ startDate: rango.inicio, endDate: rango.fin }],
    dimensions: dimensiones.map(name => ({ name })),
    metrics: metricas.map(name => ({ name })),
    orderBys: [{ metric: { metricName: metricas[0] }, desc: true }],
    limit: limite,
  })
  return (j.rows ?? []).map(f => ({
    d: (f.dimensionValues ?? []).map(x => x.value),
    m: (f.metricValues ?? []).map(x => Number(x.value) || 0),
  }))
}

export async function leerVisitas(semana: Rango, previa: Rango): Promise<DatosVisitas> {
  const [totales, totalesPrevia, origenes, paginas] = await Promise.all([
    reporteGa(semana, [], ['totalUsers', 'sessions', 'screenPageViews']),
    reporteGa(previa, [], ['totalUsers']),
    reporteGa(semana, ['sessionSource'], ['sessions']),
    reporteGa(semana, ['pagePath', 'pageTitle'], ['screenPageViews'], 100),
  ])
  const productos = paginas
    .filter(p => /^\/tienda\/(nacional\/p|productos)\//.test(p.d[0]))
    .map(p => ({ titulo: p.d[1], vistas: p.m[0] }))
  return {
    usuarios: totales[0]?.m[0] ?? 0,
    sesiones: totales[0]?.m[1] ?? 0,
    vistas: totales[0]?.m[2] ?? 0,
    usuariosPrevia: totalesPrevia[0]?.m[0] ?? 0,
    origenes: origenes.map(o => ({ fuente: o.d[0], sesiones: o.m[0] })),
    productos,
  }
}

// ── Search Console ─────────────────────────────────────────────────────────

interface FilaSc { keys?: string[]; clicks: number; impressions: number; position: number }

async function consultaSc(rango: Rango, dimensiones: string[], filas = 10) {
  const sitio = process.env.SEARCH_CONSOLE_SITIO?.trim() || 'sc-domain:chocholand.cloud'
  const j = await pedir<{ rows?: FilaSc[] }>(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sitio)}/searchAnalytics/query`,
    { startDate: rango.inicio, endDate: rango.fin, dimensions: dimensiones, rowLimit: filas },
  )
  return j.rows ?? []
}

export async function leerGoogle(rango: Rango, previa: Rango): Promise<DatosGoogle> {
  const [total, totalPrevia, busquedas] = await Promise.all([
    consultaSc(rango, []),
    consultaSc(previa, []),
    consultaSc(rango, ['query'], 25),
  ])
  return {
    clics: total[0]?.clicks ?? 0,
    impresiones: total[0]?.impressions ?? 0,
    posicion: total[0]?.position ?? 0,
    clicsPrevia: totalPrevia[0]?.clicks ?? 0,
    impresionesPrevia: totalPrevia[0]?.impressions ?? 0,
    busquedas: busquedas
      .sort((a, b) => b.impressions - a.impressions)
      .map(b => ({ texto: b.keys?.[0] ?? '', clics: b.clicks, impresiones: b.impressions })),
  }
}
