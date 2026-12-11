import assert from 'node:assert/strict'
import test from 'node:test'

import { procesadorPago, procesadorDelPago } from '../src/lib/pagoEnLinea.ts'
import { aCentavos, estadoDeIntent, formularioStripe, pagoDeIntent, pagoDeSesion } from '../src/lib/pagoStripe.ts'
import { evaluarPago, estadoParaCliente } from '../src/lib/pagoMercadoPago.ts'

const PEDIDO = '3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d'

test('procesador: Stripe por omisión; Mercado Pago solo si se elige; nunca cambia solo al otro', () => {
  assert.equal(procesadorPago({ STRIPE_SECRET_KEY: 'sk_test_x', MP_ACCESS_TOKEN: 'mp' }), 'stripe')
  assert.equal(procesadorPago({ MP_ACCESS_TOKEN: 'mp' }), null)  // Mercado Pago apagado aunque tenga llave
  assert.equal(procesadorPago({ PAGO_EN_LINEA: 'mercadopago', MP_ACCESS_TOKEN: 'mp', STRIPE_SECRET_KEY: 'sk' }), 'mercadopago')
  assert.equal(procesadorPago({ PAGO_EN_LINEA: 'mercadopago', STRIPE_SECRET_KEY: 'sk' }), null)
  assert.equal(procesadorPago({ PAGO_EN_LINEA: 'ninguno', STRIPE_SECRET_KEY: 'sk' }), null)
  assert.equal(procesadorPago({ PAGO_EN_LINEA: ' Stripe ', STRIPE_SECRET_KEY: ' sk ' }), 'stripe')
  assert.equal(procesadorDelPago('stripe:oxxo'), 'stripe')
  assert.equal(procesadorDelPago('visa'), 'mercadopago')
  assert.equal(procesadorDelPago(null), 'mercadopago')
})

const intent = (extra = {}) => ({
  id: 'pi_123', status: 'succeeded', amount: 79900, amount_received: 79900, currency: 'mxn',
  metadata: { pedido_id: PEDIDO }, payment_method: { type: 'card' }, latest_charge: { refunded: false, disputed: false }, ...extra,
})

test('estado del cobro de Stripe al estilo Mercado Pago', () => {
  assert.equal(estadoDeIntent(intent()), 'approved')
  assert.equal(estadoDeIntent(intent({ status: 'requires_action' })), 'pending')
  assert.equal(estadoDeIntent(intent({ status: 'processing' })), 'pending')
  assert.equal(estadoDeIntent(intent({ status: 'canceled' })), 'rejected')
  assert.equal(estadoDeIntent(intent({ latest_charge: { refunded: true } })), 'refunded')
  assert.equal(estadoDeIntent(intent({ latest_charge: { disputed: true } })), 'charged_back')
  assert.equal(estadoDeIntent(intent(), true), 'charged_back')
})

test('pagoDeIntent: monto en pesos, MXN, pedido y método', () => {
  const pago = pagoDeIntent(intent({ payment_method: { type: 'oxxo' } }))
  assert.deepEqual(pago, {
    id: 'pi_123', status: 'approved', status_detail: 'succeeded', transaction_amount: 799,
    currency_id: 'MXN', external_reference: PEDIDO, payment_method_id: 'stripe:oxxo',
  })
  assert.equal(pagoDeIntent(intent({ payment_method: 'pm_1', payment_method_types: ['oxxo'] })).payment_method_id, 'stripe:oxxo')
})

test('pagoDeSesion: nada mientras la sesión no se completa', () => {
  assert.equal(pagoDeSesion({ id: 'cs_1', status: 'open', payment_status: 'unpaid', client_reference_id: PEDIDO, payment_intent: null }), null)
  assert.equal(pagoDeSesion({ id: 'cs_1', status: 'expired', payment_status: 'unpaid', client_reference_id: PEDIDO, payment_intent: null }), null)
  const pago = pagoDeSesion({ id: 'cs_1', status: 'complete', payment_status: 'paid', client_reference_id: PEDIDO, payment_intent: intent({ metadata: {} }) })
  assert.equal(pago.external_reference, PEDIDO)
  assert.equal(pago.status, 'approved')
})

test('flujo OXXO: ficha pendiente → pagada → devuelta, con evaluarPago', () => {
  const ahora = '2026-12-11T10:00:00Z'
  let pedido = { id: PEDIDO, status: 'pending_payment', total: '799.00', mp_payment_id: null, mp_status: null }

  const ficha = pagoDeIntent(intent({ status: 'requires_action', amount_received: 0, payment_method: { type: 'oxxo' } }))
  let r = evaluarPago(pedido, ficha, ahora)
  assert.equal(r.aviso, null)
  assert.equal(r.cambios.mp_status, 'pending')
  pedido = { ...pedido, ...r.cambios }
  assert.equal(estadoParaCliente(pedido.status, pedido.mp_status), 'en_proceso')

  r = evaluarPago(pedido, pagoDeIntent(intent({ payment_method: { type: 'oxxo' } })), ahora)
  assert.equal(r.aviso, 'pagado')
  assert.equal(r.cambios.status, 'paid')
  pedido = { ...pedido, ...r.cambios }

  // El mismo aviso repetido no cambia nada.
  assert.deepEqual(evaluarPago(pedido, pagoDeIntent(intent({ payment_method: { type: 'oxxo' } })), ahora), { cambios: null, aviso: null })

  r = evaluarPago(pedido, pagoDeIntent(intent({ latest_charge: { refunded: true } })), ahora)
  assert.equal(r.aviso, 'reembolso')
})

test('un cobro de Stripe que no cuadra con el total no marca pagado', () => {
  const pedido = { id: PEDIDO, status: 'pending_payment', total: 1099, mp_payment_id: null, mp_status: null }
  const r = evaluarPago(pedido, pagoDeIntent(intent()), 'x')
  assert.equal(r.aviso, 'monto_distinto')
  assert.equal(r.cambios.status, undefined)
})

test('formulario de Stripe y centavos', () => {
  assert.equal(aCentavos('1099.10'), 109910)
  assert.equal(aCentavos(0.29), 29)
  assert.equal(
    formularioStripe({ mode: 'payment', payment_method_types: ['card', 'oxxo'], line_items: [{ quantity: 1, price_data: { unit_amount: 79900 } }], nada: undefined, url: 'https://x/p?s={CHECKOUT_SESSION_ID}' }),
    'mode=payment&payment_method_types%5B0%5D=card&payment_method_types%5B1%5D=oxxo&line_items%5B0%5D%5Bquantity%5D=1&line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=79900&url=https%3A%2F%2Fx%2Fp%3Fs%3D%7BCHECKOUT_SESSION_ID%7D',
  )
})
