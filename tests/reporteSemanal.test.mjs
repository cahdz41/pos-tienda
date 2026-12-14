import assert from 'node:assert/strict'
import test from 'node:test'

import { agruparOrigenes, cambio, mensajeReporte, origenDe, periodoReporte, sugerencias } from '../src/lib/reporteSemanal.ts'

test('periodo: lunes 14 dic 9am MX → semana 7–13 dic; Google 5–11 dic', () => {
  const p = periodoReporte(new Date('2026-12-14T15:00:00Z'))
  assert.deepEqual(p.semana, { inicio: '2026-12-07', fin: '2026-12-13' })
  assert.deepEqual(p.previa, { inicio: '2026-11-30', fin: '2026-12-06' })
  assert.equal(p.desdeUtc, '2026-12-07T06:00:00.000Z')
  assert.equal(p.hastaUtc, '2026-12-14T06:00:00.000Z')
  assert.deepEqual(p.google, { inicio: '2026-12-05', fin: '2026-12-11' })
})

test('periodo: domingo en la noche en México sigue siendo esa semana', () => {
  // Domingo 13 dic 23:00 MX = lunes 14 dic 05:00 UTC → la semana completa anterior es 30 nov–6 dic
  const p = periodoReporte(new Date('2026-12-14T05:00:00Z'))
  assert.deepEqual(p.semana, { inicio: '2026-11-30', fin: '2026-12-06' })
})

test('origen de la visita', () => {
  assert.equal(origenDe('google'), 'Google')
  assert.equal(origenDe('l.facebook.com'), 'Facebook')
  assert.equal(origenDe('m.facebook.com'), 'Facebook')
  assert.equal(origenDe('l.instagram.com'), 'Instagram')
  assert.equal(origenDe('ig'), 'Instagram')
  assert.equal(origenDe('(direct)'), 'Directo')
  assert.equal(origenDe('bing'), 'Otros')
})

test('agrupar orígenes con porcentaje', () => {
  const g = agruparOrigenes([
    { fuente: 'google', sesiones: 50 }, { fuente: 'l.facebook.com', sesiones: 20 },
    { fuente: 'm.facebook.com', sesiones: 10 }, { fuente: '(direct)', sesiones: 20 },
  ])
  assert.deepEqual(g.map(x => [x.origen, x.porcentaje]), [['Google', 50], ['Facebook', 30], ['Directo', 20]])
})

test('cambio vs semana pasada', () => {
  assert.equal(cambio(118, 100), '+18 % vs semana pasada')
  assert.equal(cambio(95, 100), '−5 % vs semana pasada')
  assert.equal(cambio(5, 0), '')
})

test('mensaje con datos y sin Google configurado', () => {
  const periodo = periodoReporte(new Date('2026-12-14T15:00:00Z'))
  const texto = mensajeReporte({
    periodo,
    visitas: { usuarios: 120, usuariosPrevia: 100, sesiones: 150, vistas: 600,
      origenes: [{ fuente: 'google', sesiones: 100 }, { fuente: 'l.facebook.com', sesiones: 50 }],
      productos: [{ titulo: 'Combo After Dark — Envío a todo México | Chocholand', vistas: 40 }] },
    google: null,
    pedidos: { creados: 3, pagados: 2, cancelados: 0, ventas: 1798, ventasPrevia: 899 },
  })
  assert.match(texto, /semana del 7 dic al 13 dic/)
  assert.match(texto, /Visitantes: 120 \(\+20 % vs semana pasada\)/)
  assert.match(texto, /Google 67 % · Facebook 33 %/)
  assert.match(texto, /1\. Combo After Dark \(40\)/)
  assert.match(texto, /falta configurar Search Console/)
  assert.match(texto, /3 hechos · 2 pagados/)
  assert.match(texto, /1 pedido\(s\) sin pagar/)
})

test('sugerencia: visitas sin compras', () => {
  const periodo = periodoReporte(new Date('2026-12-14T15:00:00Z'))
  const s = sugerencias({ periodo, google: null,
    visitas: { usuarios: 80, usuariosPrevia: 0, sesiones: 90, vistas: 200, origenes: [], productos: [] },
    pedidos: { creados: 0, pagados: 0, cancelados: 0, ventas: 0, ventasPrevia: 0 } })
  assert.equal(s.length, 1)
  assert.match(s[0], /ninguna compra pagada/)
})
