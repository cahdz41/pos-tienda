import assert from 'node:assert/strict'
import test from 'node:test'

import { mensajesDeAcciones, resumirAnuncios, resumirRed, textoCorto } from '../src/lib/metaResumen.ts'
import { mensajeReporte, periodoReporte, sugerencias } from '../src/lib/reporteSemanal.ts'

test('meta: mensajes de WhatsApp desde "actions"', () => {
  assert.equal(mensajesDeAcciones([{ action_type: 'link_click', value: '9' }, { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '4' }]), 4)
  assert.equal(mensajesDeAcciones([{ action_type: 'onsite_conversion.total_messaging_connection', value: 2 }]), 2)
  assert.equal(mensajesDeAcciones(undefined), 0)
})

test('meta: anuncios suman y ordenan campañas con gasto', () => {
  const r = resumirAnuncios(
    { spend: '120.5', reach: '3400', impressions: '5000', clicks: '80', actions: [{ action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '6' }] },
    [{ campaign_name: 'Combos', spend: '20', reach: '900' }, { campaign_name: 'Santa', spend: '100.5', reach: '2500' }, { campaign_name: 'Vieja', spend: '0' }],
  )
  assert.equal(r.gasto, 120.5)
  assert.equal(r.mensajes, 6)
  assert.deepEqual(r.campanas.map(c => c.nombre), ['Santa', 'Combos'])
})

test('meta: red social con publicación que más gustó', () => {
  const r = resumirRed(1500, [{ texto: '\n¡QUERIDO SANTA! ofertas de diciembre con muchos productos', interacciones: 30 }, { texto: 'meme', interacciones: 12 }], 2100)
  assert.equal(r.publicaciones, 2)
  assert.equal(r.interacciones, 42)
  assert.equal(r.alcance, 2100)
  assert.equal(r.mejor?.texto, '¡QUERIDO SANTA! ofertas de diciembre con muchos…')
  assert.equal(textoCorto(''), '(sin texto)')
  assert.equal(resumirRed(10, []).mejor, undefined)
})

const base = () => ({ periodo: periodoReporte(new Date('2026-12-21T15:00:00Z')), visitas: null, google: null, pedidos: null })

test('reporte: sección de Meta completa', () => {
  const t = mensajeReporte({
    ...base(),
    meta: {
      anuncios: { gasto: 200, alcance: 5000, impresiones: 8000, clics: 90, mensajes: 8, campanas: [] },
      facebook: { seguidores: 1500, publicaciones: 3, interacciones: 40, mejor: { texto: 'Santa', interacciones: 30 } },
      instagram: { seguidores: 900, publicaciones: 2, interacciones: 25, alcance: 1200 },
    },
  })
  assert.match(t, /Anuncios: gastaste \$200/)
  assert.match(t, /8 mensajes/)
  assert.match(t, /Cada mensaje te costó \$25/)
  assert.match(t, /Facebook: 1,500 seguidores/)
  assert.match(t, /La que más gustó: "Santa"/)
  assert.match(t, /Instagram: 900 seguidores/)
  assert.match(t, /llegaste a 1,200 personas/)
})

test('reporte: Meta sin conectar, con error, o sin pedir', () => {
  assert.match(mensajeReporte({ ...base(), meta: null }), /falta conectar Meta/)
  assert.match(mensajeReporte({ ...base(), meta: { anuncios: 'token vencido', facebook: null, instagram: null } }), /Anuncios: no se pudieron leer \(token vencido\)/)
  assert.doesNotMatch(mensajeReporte(base()), /Facebook/)
})

test('sugerencias: anuncio sin mensajes y semana sin publicar', () => {
  const s = sugerencias({
    ...base(),
    meta: {
      anuncios: { gasto: 150, alcance: 4000, impresiones: 6000, clics: 50, mensajes: 0, campanas: [] },
      facebook: { seguidores: 1, publicaciones: 0, interacciones: 0 },
      instagram: { seguidores: 1, publicaciones: 0, interacciones: 0 },
    },
  })
  assert.ok(s.some(x => /sin traer mensajes/.test(x)))
  assert.ok(s.some(x => /No publicaste/.test(x)))
})

test('reporte: Facebook sin acceso a publicaciones muestra solo seguidores y no regaña', () => {
  const d = {
    ...base(),
    meta: {
      anuncios: null,
      facebook: { seguidores: 1142, publicaciones: null, interacciones: 0 },
      instagram: { seguidores: 365, publicaciones: 0, interacciones: 0 },
    },
  }
  const t = mensajeReporte(d)
  assert.match(t, /Facebook: 1,142 seguidores/)
  assert.doesNotMatch(t, /null publicaciones/)
  assert.ok(!sugerencias(d).some(x => /No publicaste/.test(x)))
})
