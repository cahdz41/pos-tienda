import assert from 'node:assert/strict'
import test from 'node:test'

import { cambiosDesdeTsn, pasosDelPedido, siguientePaso } from '../src/lib/flujoTsn.ts'

const AHORA = '2026-12-05T12:00:00.000Z'
const local = (over = {}) => ({ folio: 7, status: 'sent_to_tsn', tsn_status: 'nuevo', tsn_guias: [], shipping: { modo_entrega: 'paqueteria' }, ...over })
const tsn = (over = {}) => ({
  folio: 15, estado: 'nuevo', paqueteria: null, numero_guia: null,
  cotizacion: { folio_odoo: null, cotizado: null, con_archivo: false, aprobada: null },
  pago: { comprobante_subido: null, validado: null }, guias: [], entregado: null, recogio: null, ...over,
})

test('sin cambios en TSN: no hay novedades', () => {
  const r = cambiosDesdeTsn(local(), tsn(), AHORA)
  assert.deepEqual(r.novedades, [])
  assert.equal(r.cambios.tsn_status, 'nuevo')
  assert.equal('status' in r.cambios, false)
})

test('TSN cotiza: guarda el folio de Odoo y avisa para aprobar', () => {
  const r = cambiosDesdeTsn(local(), tsn({ estado: 'cotizado', cotizacion: { folio_odoo: 'S001', cotizado: AHORA, con_archivo: true, aprobada: null } }), AHORA)
  assert.equal(r.cambios.tsn_folio_odoo, 'S001')
  assert.match(r.novedades[0], /cotizó N-7 \(Odoo S001\)/)
})

test('la misma cotización no vuelve a avisar; una nueva sí', () => {
  const ya = local({ tsn_status: 'cotizado', tsn_folio_odoo: 'S001', tsn_cotizado_at: AHORA })
  const misma = tsn({ estado: 'cotizado', cotizacion: { folio_odoo: 'S001', cotizado: AHORA, con_archivo: false, aprobada: null } })
  assert.deepEqual(cambiosDesdeTsn(ya, misma, AHORA).novedades, [])
  const nueva = tsn({ estado: 'cotizado', cotizacion: { folio_odoo: 'S001', cotizado: '2026-12-06T00:00:00Z', con_archivo: false, aprobada: null } })
  assert.equal(cambiosDesdeTsn(ya, nueva, AHORA).novedades.length, 1)
})

test('pago validado: avisa una vez', () => {
  const r = cambiosDesdeTsn(local(), tsn({ estado: 'pagado', pago: { comprobante_subido: AHORA, validado: AHORA } }), AHORA)
  assert.ok(r.novedades.some(n => /validó tu pago/.test(n)))
  assert.deepEqual(cambiosDesdeTsn(local({ tsn_pago_validado_at: AHORA }), tsn({ estado: 'pagado', pago: { comprobante_subido: AHORA, validado: AHORA } }), AHORA).novedades, [])
})

test('enviado con varias guías: pasa a "shipped" y guarda todas', () => {
  const guias = [{ paqueteria: 'DHL', numero: 'AAA111' }, { paqueteria: 'DHL', numero: 'BBB222' }]
  const r = cambiosDesdeTsn(local(), tsn({ estado: 'enviado', guias, paqueteria: 'DHL', numero_guia: 'AAA111' }), AHORA)
  assert.equal(r.cambios.status, 'shipped')
  assert.deepEqual(r.cambios.tsn_guias, guias)
  assert.equal(r.cambios.tsn_tracking, 'AAA111')
  assert.match(r.novedades[0], /AAA111, DHL BBB222/)
})

test('API vieja sin lista de guías: usa paqueteria y numero_guia', () => {
  const r = cambiosDesdeTsn(local(), tsn({ estado: 'enviado', guias: undefined, paqueteria: 'Estafeta', numero_guia: 'X123456' }), AHORA)
  assert.deepEqual(r.cambios.tsn_guias, [{ paqueteria: 'Estafeta', numero: 'X123456' }])
})

test('entrega local: TSN marca entregado → listo para llevar al cliente', () => {
  const r = cambiosDesdeTsn(local({ shipping: { modo_entrega: 'local_domicilio' } }), tsn({ estado: 'entregado', entregado: AHORA, recogio: 'Juan' }), AHORA)
  assert.equal(r.cambios.status, 'shipped')
  assert.match(r.novedades[0], /recogió en TSN \(Juan\)\. Falta entregarlo/)
})

test('TSN cancela: aquí también; pero no se toca lo ya entregado al cliente', () => {
  assert.equal(cambiosDesdeTsn(local(), tsn({ estado: 'cancelado' }), AHORA).cambios.status, 'cancelled')
  assert.equal('status' in cambiosDesdeTsn(local({ status: 'delivered' }), tsn({ estado: 'cancelado' }), AHORA).cambios, false)
})

test('siguiente paso: recorre todo el flujo en orden', () => {
  const p = { status: 'pending_payment', shipping: { modo_entrega: 'paqueteria' } }
  assert.equal(siguientePaso(p).accion, 'confirmar_pago')
  Object.assign(p, { status: 'paid' })
  assert.equal(siguientePaso(p).accion, 'enviar_a_tsn')
  Object.assign(p, { status: 'sent_to_tsn', tsn_folio: 4, tsn_status: 'nuevo' })
  assert.equal(siguientePaso(p).quien, 'tsn')
  Object.assign(p, { tsn_status: 'cotizado', tsn_folio_odoo: 'OV1' })
  assert.equal(siguientePaso(p).accion, 'aprobar_cotizacion')
  Object.assign(p, { tsn_cotizacion_aprobada_at: AHORA })
  assert.equal(siguientePaso(p).accion, 'enviar_comprobante')
  assert.equal(siguientePaso(p).quien, 'tu')
  Object.assign(p, { comprobante_enviado_at: AHORA })
  assert.match(siguientePaso(p).texto, /revisando tu comprobante/)
  Object.assign(p, { tsn_status: 'pagado', tsn_pago_validado_at: AHORA })
  assert.equal(siguientePaso(p).quien, 'tsn')
  Object.assign(p, { status: 'shipped', tsn_status: 'enviado' })
  assert.equal(siguientePaso(p).accion, 'entregar')
  Object.assign(p, { status: 'delivered' })
  assert.equal(siguientePaso(p).quien, 'listo')
  assert.ok(pasosDelPedido(p).every(x => x.hecho))
})

test('comprobante antes de la cotización: se puede mandar, pero toca esperar a TSN', () => {
  const p = { status: 'sent_to_tsn', tsn_folio: 4, tsn_status: 'nuevo' }
  assert.equal(siguientePaso(p).accion, 'enviar_comprobante')
  assert.equal(siguientePaso(p).quien, 'tsn')
  assert.match(siguientePaso({ ...p, comprobante_enviado_at: AHORA }).texto, /cotización/)
})

test('recoge en TSN: después del pago te toca recogerlo, luego entregarlo', () => {
  const p = { status: 'sent_to_tsn', tsn_folio: 4, tsn_status: 'pagado', tsn_pago_validado_at: AHORA, shipping: { modo_entrega: 'local_tienda' } }
  assert.equal(siguientePaso(p).accion, 'recoger')
  assert.equal(pasosDelPedido(p)[6].titulo, 'Recogido en TSN')
  assert.equal(siguientePaso({ ...p, status: 'shipped', tsn_status: 'entregado' }).accion, 'entregar')
})

test('pasos: lo resuelto queda en verde, lo demás no', () => {
  const pasos = pasosDelPedido({ status: 'sent_to_tsn', tsn_folio: 4, tsn_status: 'cotizado', tsn_folio_odoo: 'OV1' })
  assert.deepEqual(pasos.map(x => x.hecho), [true, true, true, false, false, false, false, false])
  assert.equal(siguientePaso({ status: 'cancelled' }).quien, 'cancelado')
  assert.equal(siguientePaso({ status: 'sent_to_tsn', tsn_folio: 4, tsn_status: 'cancelado' }).quien, 'cancelado')
})
