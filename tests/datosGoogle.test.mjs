import assert from 'node:assert/strict'
import test from 'node:test'

import { devolucionesGoogle, envioNacionalGoogle } from '../src/lib/datosGoogle.ts'

test('envío para Google: $169 normal, $100 en combos, a todo México', () => {
  assert.equal(envioNacionalGoogle(false).shippingRate.value, 169)
  assert.equal(envioNacionalGoogle(true).shippingRate.value, 100)
  assert.equal(envioNacionalGoogle(false).shippingRate.currency, 'MXN')
  assert.equal(envioNacionalGoogle(false).shippingDestination.addressCountry, 'MX')
  assert.equal(envioNacionalGoogle(false).deliveryTime.transitTime.maxValue, 8)
})

test('devoluciones para Google: 1 día, por paquetería, con liga a la política', () => {
  const d = devolucionesGoogle('https://chocholand.cloud/tienda/devoluciones')
  assert.equal(d.merchantReturnDays, 1)
  assert.equal(d.applicableCountry, 'MX')
  assert.equal(d.merchantReturnLink, 'https://chocholand.cloud/tienda/devoluciones')
})
