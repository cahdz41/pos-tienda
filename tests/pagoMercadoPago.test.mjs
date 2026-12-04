import assert from 'node:assert/strict'
import test from 'node:test'

import { estadoParaCliente, evaluarPago } from '../src/lib/pagoMercadoPago.ts'

const AHORA = '2026-12-04T12:00:00.000Z'
const pedido = (over = {}) => ({ id: 'p-1', status: 'pending_payment', total: '1499.00', mp_payment_id: null, mp_status: null, ...over })
const pago = (over = {}) => ({
  id: 111, status: 'approved', status_detail: 'accredited', transaction_amount: 1499, currency_id: 'MXN',
  external_reference: 'p-1', payment_method_id: 'visa', ...over,
})

test('pago aprobado con el monto correcto: queda pagado y se avisa', () => {
  const r = evaluarPago(pedido(), pago(), AHORA)
  assert.equal(r.aviso, 'pagado')
  assert.equal(r.cambios.status, 'paid')
  assert.equal(r.cambios.paid_at, AHORA)
  assert.equal(r.cambios.mp_payment_id, '111')
  assert.equal(r.cambios.mp_status, 'approved')
})

test('nunca se manda a TSN desde el pago (lo revisa el dueño)', () => {
  const r = evaluarPago(pedido(), pago(), AHORA)
  assert.ok(!('tsn_reference' in r.cambios))
  assert.notEqual(r.cambios.status, 'sent_to_tsn')
})

test('pago de otro pedido: se ignora', () => {
  assert.deepEqual(evaluarPago(pedido(), pago({ external_reference: 'otro' }), AHORA), { cambios: null, aviso: null })
})

test('monto distinto o en otra moneda: no se marca pagado', () => {
  for (const p of [pago({ transaction_amount: 1000 }), pago({ currency_id: 'USD' })]) {
    const r = evaluarPago(pedido(), p, AHORA)
    assert.equal(r.aviso, 'monto_distinto')
    assert.equal(r.cambios.status, undefined)
  }
})

test('el mismo aviso repetido no cambia nada ni vuelve a avisar', () => {
  const r = evaluarPago(pedido({ status: 'paid', mp_payment_id: '111', mp_status: 'approved' }), pago(), AHORA)
  assert.deepEqual(r, { cambios: null, aviso: null })
})

test('pago pendiente (OXXO) y luego aprobado', () => {
  const pendiente = evaluarPago(pedido(), pago({ status: 'pending', status_detail: 'pending_waiting_payment' }), AHORA)
  assert.equal(pendiente.aviso, null)
  assert.equal(pendiente.cambios.mp_status, 'pending')
  assert.equal(pendiente.cambios.status, undefined)

  const aprobado = evaluarPago(pedido({ mp_payment_id: '111', mp_status: 'pending' }), pago(), AHORA)
  assert.equal(aprobado.aviso, 'pagado')
  assert.equal(aprobado.cambios.status, 'paid')
})

test('rechazado y luego otro intento aprobado', () => {
  const rechazado = evaluarPago(pedido(), pago({ status: 'rejected' }), AHORA)
  assert.equal(rechazado.cambios.mp_status, 'rejected')
  const segundo = evaluarPago(pedido({ mp_payment_id: '111', mp_status: 'rejected' }), pago({ id: 222 }), AHORA)
  assert.equal(segundo.aviso, 'pagado')
  assert.equal(segundo.cambios.mp_payment_id, '222')
})

test('después de aprobado, un intento rechazado no borra el pago bueno', () => {
  const r = evaluarPago(pedido({ status: 'paid', mp_payment_id: '111', mp_status: 'approved' }), pago({ id: 222, status: 'rejected' }), AHORA)
  assert.deepEqual(r, { cambios: null, aviso: null })
})

test('pagaron dos veces: se avisa', () => {
  const r = evaluarPago(pedido({ status: 'paid', mp_payment_id: '111', mp_status: 'approved' }), pago({ id: 222 }), AHORA)
  assert.equal(r.aviso, 'pago_doble')
  assert.equal(r.cambios, null)
  // El dueño ya lo había marcado pagado a mano (WhatsApp) y además pagaron en línea.
  const manual = evaluarPago(pedido({ status: 'sent_to_tsn' }), pago(), AHORA)
  assert.equal(manual.aviso, 'pago_doble')
  assert.equal(manual.cambios.status, undefined)
})

test('pagaron un pedido cancelado: no se reactiva, se avisa', () => {
  const r = evaluarPago(pedido({ status: 'cancelled' }), pago(), AHORA)
  assert.equal(r.aviso, 'pagado_cancelado')
  assert.equal(r.cambios.status, undefined)
})

test('devolución o contracargo del pago guardado: se avisa', () => {
  for (const status of ['refunded', 'charged_back']) {
    const r = evaluarPago(pedido({ status: 'paid', mp_payment_id: '111', mp_status: 'approved' }), pago({ status }), AHORA)
    assert.equal(r.aviso, 'reembolso')
    assert.equal(r.cambios.mp_status, status)
  }
})

test('estado que ve el cliente', () => {
  assert.equal(estadoParaCliente('pending_payment', null), 'sin_pagar')
  assert.equal(estadoParaCliente('pending_payment', 'pending'), 'en_proceso')
  assert.equal(estadoParaCliente('pending_payment', 'rejected'), 'rechazado')
  assert.equal(estadoParaCliente('paid', 'approved'), 'pagado')
  assert.equal(estadoParaCliente('sent_to_tsn', null), 'pagado')
  assert.equal(estadoParaCliente('cancelled', 'approved'), 'cancelado')
})
