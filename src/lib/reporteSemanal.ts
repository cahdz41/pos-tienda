// Reporte semanal por Telegram (lunes 9 am): visitas (Google Analytics), Google
// (Search Console) y pedidos de la semana anterior, de lunes a domingo, hora de México.
// Funciones puras (tests/reporteSemanal.test.mjs); quien junta los datos es
// src/app/api/reportes/semanal/route.ts.

import type { DatosMeta, ResumenRed } from './metaResumen'

/** México centro ya no cambia de horario: siempre UTC-6. */
const DESFASE_MX_HORAS = 6

export interface Rango { inicio: string; fin: string }

export interface Periodo {
  semana: Rango
  previa: Rango
  /** Límites de la semana en UTC, para filtrar created_at en la base. */
  desdeUtc: string
  hastaUtc: string
  /** Search Console tarda 2–3 días en tener datos: se usan los 7 días que terminan hace 3. */
  google: Rango
  googlePrevia: Rango
}

const dia = (d: Date) => d.toISOString().slice(0, 10)
const sumarDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

/** Semana completa anterior (lunes a domingo) respecto a `ahora`, en hora de México. */
export function periodoReporte(ahora: Date): Periodo {
  // "Hoy" en México, como fecha a medianoche UTC para hacer cuentas de días.
  const mx = new Date(ahora.getTime() - DESFASE_MX_HORAS * 3_600_000)
  const hoy = new Date(Date.UTC(mx.getUTCFullYear(), mx.getUTCMonth(), mx.getUTCDate()))
  const diasDesdeLunes = (hoy.getUTCDay() + 6) % 7
  const lunes = sumarDias(hoy, -diasDesdeLunes - 7)
  const domingo = sumarDias(lunes, 6)
  const finGoogle = sumarDias(hoy, -3)
  return {
    semana: { inicio: dia(lunes), fin: dia(domingo) },
    previa: { inicio: dia(sumarDias(lunes, -7)), fin: dia(sumarDias(domingo, -7)) },
    desdeUtc: new Date(lunes.getTime() + DESFASE_MX_HORAS * 3_600_000).toISOString(),
    hastaUtc: new Date(sumarDias(lunes, 7).getTime() + DESFASE_MX_HORAS * 3_600_000).toISOString(),
    google: { inicio: dia(sumarDias(finGoogle, -6)), fin: dia(finGoogle) },
    googlePrevia: { inicio: dia(sumarDias(finGoogle, -13)), fin: dia(sumarDias(finGoogle, -7)) },
  }
}

export type Origen = 'Google' | 'Facebook' | 'Instagram' | 'WhatsApp' | 'TikTok' | 'Directo' | 'Otros'

/** De dónde llegó la visita, a partir de la "fuente" de Google Analytics. */
export function origenDe(fuente: string): Origen {
  const f = fuente.toLowerCase().trim()
  if (f === '(direct)' || f === '(not set)' || f === '') return 'Directo'
  if (/(^|\.)google\.|^google$/.test(f)) return 'Google'
  if (/instagram|^ig$/.test(f)) return 'Instagram'
  if (/facebook|^fb$|^meta$/.test(f)) return 'Facebook'
  if (/whatsapp|wa\.me/.test(f)) return 'WhatsApp'
  if (/tiktok/.test(f)) return 'TikTok'
  return 'Otros'
}

/** Junta las sesiones por origen, de mayor a menor, con su porcentaje. */
export function agruparOrigenes(filas: { fuente: string; sesiones: number }[]) {
  const suma = new Map<Origen, number>()
  for (const f of filas) suma.set(origenDe(f.fuente), (suma.get(origenDe(f.fuente)) ?? 0) + f.sesiones)
  const total = [...suma.values()].reduce((a, b) => a + b, 0)
  return [...suma.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([origen, sesiones]) => ({ origen, sesiones, porcentaje: total ? Math.round((sesiones / total) * 100) : 0 }))
}

/** "+18 %", "−5 %", "igual" o "" si no hay con qué comparar. */
export function cambio(actual: number, previo: number): string {
  if (!previo) return ''
  const p = Math.round(((actual - previo) / previo) * 100)
  if (p === 0) return 'igual que la semana pasada'
  return `${p > 0 ? '+' : '−'}${Math.abs(p)} % vs semana pasada`
}

const num = (n: number) => Math.round(n).toLocaleString('es-MX')
const pesos = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
const fechaCorta = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1]}`
}

export interface DatosVisitas {
  usuarios: number
  usuariosPrevia: number
  sesiones: number
  vistas: number
  origenes: { fuente: string; sesiones: number }[]
  productos: { titulo: string; vistas: number }[]
}

export interface DatosGoogle {
  clics: number
  clicsPrevia: number
  impresiones: number
  impresionesPrevia: number
  posicion: number
  busquedas: { texto: string; clics: number; impresiones: number }[]
}

export interface DatosPedidos {
  creados: number
  pagados: number
  ventas: number
  ventasPrevia: number
  cancelados: number
}

export interface DatosReporte {
  periodo: Periodo
  visitas: DatosVisitas | null | string
  google: DatosGoogle | null | string
  pedidos: DatosPedidos | null | string
  /** Facebook, Instagram y anuncios. Ausente = no se pidió. */
  meta?: DatosMeta | null | string
}

/** Quita la marca del final de los títulos de página ("… | Chocholand"). */
const tituloLimpio = (t: string) => t.replace(/\s*(—|\||-)\s*(Envío a todo México\s*\|\s*)?Chocholand.*$/i, '').trim()

/** Texto del mensaje de Telegram (texto simple, sin Markdown). */
export function mensajeReporte(d: DatosReporte): string {
  const { semana, google } = d.periodo
  const l: string[] = [`📊 Chocholand: semana del ${fechaCorta(semana.inicio)} al ${fechaCorta(semana.fin)}`]

  // Visitas
  l.push('')
  if (typeof d.visitas === 'string') l.push(`👀 Visitas: no se pudieron leer (${d.visitas})`)
  else if (!d.visitas) l.push('👀 Visitas: falta configurar Google Analytics')
  else {
    const v = d.visitas
    const c = cambio(v.usuarios, v.usuariosPrevia)
    l.push(`👀 Visitantes: ${num(v.usuarios)}${c ? ` (${c})` : ''}`)
    l.push(`   ${num(v.sesiones)} visitas · ${num(v.vistas)} páginas vistas`)
    const o = agruparOrigenes(v.origenes).slice(0, 5)
    if (o.length) l.push(`📍 De dónde llegan: ${o.map(x => `${x.origen} ${x.porcentaje} %`).join(' · ')}`)
    if (v.productos.length) {
      l.push('🔥 Productos más vistos:')
      v.productos.slice(0, 5).forEach((p, i) => l.push(`   ${i + 1}. ${tituloLimpio(p.titulo).slice(0, 60)} (${num(p.vistas)})`))
    }
  }

  // Google (Search Console)
  l.push('')
  if (typeof d.google === 'string') l.push(`🔍 Google: no se pudo leer (${d.google})`)
  else if (!d.google) l.push('🔍 Google: falta configurar Search Console')
  else {
    const g = d.google
    l.push(`🔍 Google (${fechaCorta(google.inicio)} al ${fechaCorta(google.fin)}):`)
    const ci = cambio(g.impresiones, g.impresionesPrevia)
    const cc = cambio(g.clics, g.clicsPrevia)
    l.push(`   Te vieron ${num(g.impresiones)} veces${ci ? ` (${ci})` : ''}`)
    l.push(`   ${num(g.clics)} clics a tu página${cc ? ` (${cc})` : ''}`)
    if (g.posicion) l.push(`   Lugar promedio en los resultados: ${g.posicion.toFixed(1)}`)
    if (g.busquedas.length) {
      l.push('   Lo que buscaron:')
      g.busquedas.slice(0, 5).forEach(b => l.push(`   • "${b.texto}" (${num(b.impresiones)} vistas, ${num(b.clics)} clics)`))
    }
  }

  // Pedidos
  l.push('')
  if (typeof d.pedidos === 'string') l.push(`🛒 Pedidos: no se pudieron leer (${d.pedidos})`)
  else if (d.pedidos) {
    const p = d.pedidos
    const cv = cambio(p.ventas, p.ventasPrevia)
    l.push(`🛒 Pedidos en línea: ${p.creados} hechos · ${p.pagados} pagados${p.cancelados ? ` · ${p.cancelados} cancelados` : ''}`)
    l.push(`💰 Ventas pagadas: ${pesos(p.ventas)}${cv ? ` (${cv})` : ''}`)
  }

  // Facebook, Instagram y anuncios
  if (d.meta !== undefined) {
    l.push('')
    if (typeof d.meta === 'string') l.push(`📣 Facebook e Instagram: no se pudieron leer (${d.meta})`)
    else if (!d.meta) l.push('📣 Facebook e Instagram: falta conectar Meta')
    else {
      const m = d.meta
      if (typeof m.anuncios === 'string') l.push(`📣 Anuncios: no se pudieron leer (${m.anuncios})`)
      else if (m.anuncios) {
        const a = m.anuncios
        if (!a.gasto) l.push('📣 Anuncios: no hubo anuncios activos')
        else {
          l.push(`📣 Anuncios: gastaste ${pesos(a.gasto)}`)
          l.push(`   Llegaron a ${num(a.alcance)} personas · ${num(a.clics)} clics · ${num(a.mensajes)} mensajes`)
          if (a.mensajes) l.push(`   Cada mensaje te costó ${pesos(a.gasto / a.mensajes)}`)
          if (a.campanas.length > 1) {
            a.campanas.slice(0, 4).forEach(c => l.push(`   • ${c.nombre.slice(0, 40)}: ${pesos(c.gasto)}, ${num(c.mensajes)} mensajes`))
          }
        }
      }
      lineasRed(l, '📘 Facebook', m.facebook)
      lineasRed(l, '📸 Instagram', m.instagram)
    }
  }

  // Lo que conviene revisar
  const avisos = sugerencias(d)
  if (avisos.length) {
    l.push('')
    l.push('💡 Para revisar:')
    avisos.forEach(a => l.push(`   • ${a}`))
  }
  return l.join('\n')
}

function lineasRed(l: string[], titulo: string, r: ResumenRed | null | string) {
  if (typeof r === 'string') { l.push(`${titulo}: no se pudo leer (${r})`); return }
  if (!r) return
  l.push(`${titulo}: ${num(r.seguidores)} seguidores`)
  if (r.publicaciones === null) return
  const partes = [`${r.publicaciones} publicaciones`, `${num(r.interacciones)} reacciones y comentarios`]
  if (r.alcance) partes.push(`llegaste a ${num(r.alcance)} personas`)
  l.push(`   ${partes.join(' · ')}`)
  if (r.mejor) l.push(`   La que más gustó: "${r.mejor.texto}" (${num(r.mejor.interacciones)})`)
}

/** Reglas sencillas para señalar algo que vale la pena mirar. */
export function sugerencias(d: DatosReporte): string[] {
  const s: string[] = []
  const v = typeof d.visitas === 'object' ? d.visitas : null
  const g = typeof d.google === 'object' ? d.google : null
  const p = typeof d.pedidos === 'object' ? d.pedidos : null
  if (v && p && v.usuarios >= 50 && p.pagados === 0) {
    s.push('Hubo visitas pero ninguna compra pagada: revisa precios, envío o si los pedidos se quedaron sin pagar.')
  }
  if (p && p.creados > p.pagados + p.cancelados) {
    s.push(`${p.creados - p.pagados - p.cancelados} pedido(s) sin pagar: escríbeles por WhatsApp.`)
  }
  if (v && v.usuariosPrevia && v.usuarios < v.usuariosPrevia * 0.7) {
    s.push('Las visitas bajaron más de 30 %: ¿se terminó un anuncio o dejaste de publicar?')
  }
  if (g && g.impresiones >= 200 && g.clics / g.impresiones < 0.01) {
    s.push('Google te muestra, pero casi nadie da clic: conviene mejorar títulos y fotos de los productos más buscados.')
  }
  const a = d.meta && typeof d.meta === 'object' && typeof d.meta.anuncios === 'object' ? d.meta.anuncios : null
  if (a && a.gasto >= 100 && a.mensajes === 0) {
    s.push(`Los anuncios gastaron ${pesos(a.gasto)} sin traer mensajes: cambia la imagen, el texto o la zona.`)
  }
  const fb = d.meta && typeof d.meta === 'object' && typeof d.meta.facebook === 'object' ? d.meta.facebook : null
  const ig = d.meta && typeof d.meta === 'object' && typeof d.meta.instagram === 'object' ? d.meta.instagram : null
  const conocidas = [fb, ig].filter(r => r && r.publicaciones !== null)
  if (conocidas.length && conocidas.every(r => r!.publicaciones === 0) && fb?.publicaciones !== null) {
    s.push('No publicaste nada en Facebook ni Instagram esta semana: con 2 o 3 publicaciones se nota.')
  }
  return s
}
