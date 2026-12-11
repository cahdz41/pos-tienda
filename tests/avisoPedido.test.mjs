import assert from 'node:assert/strict'
import test from 'node:test'

import { mensajePedidoNuevo, sinMarkdown } from '../src/lib/avisoPedido.ts'

const base = { folio: 7, nombre: 'Juan Pérez', telefono: '442 708 6715', total: 1099, modo: 'paqueteria', ciudad: 'Monterrey', estado: 'Nuevo León', piezas: 2, pagoEnLinea: true }

test('aviso de pedido nuevo: folio, total, destino y WhatsApp', () => {
  const m = mensajePedidoNuevo(base)
  assert.match(m, /Pedido nuevo \*N-7\* \(Juan Pérez\) · \$1,099/)
  assert.match(m, /2 piezas · envío a Monterrey, Nuevo León/)
  assert.match(m, /Esperando pago en línea/)
  assert.match(m, /https:\/\/wa\.me\/524427086715/)
})

test('aviso: recoger en tienda, domicilio, sin pago en línea', () => {
  assert.match(mensajePedidoNuevo({ ...base, modo: 'local_tienda', piezas: 1 }), /1 pieza · recoge en tienda/)
  assert.match(mensajePedidoNuevo({ ...base, modo: 'local_domicilio' }), /a domicilio en Querétaro/)
  assert.match(mensajePedidoNuevo({ ...base, pagoEnLinea: false }), /Sin pago en línea/)
})

test('nombres con _ o * no rompen el mensaje de Telegram', () => {
  assert.equal(sinMarkdown('ana_luz *gym*'), 'ana\\_luz \\*gym\\*')
  assert.match(mensajePedidoNuevo({ ...base, nombre: 'ana_luz' }), /\(ana\\_luz\)/)
})
