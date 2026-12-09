import assert from 'node:assert/strict'
import test from 'node:test'

import { cotizarEnvio } from '../src/lib/envioNacional.ts'

const linea = (over = {}) => ({
  cantidad: 1,
  precio_publico: 749,
  precio_distribuidor: 439,
  peso_kg: 0.6,
  participa_envio_gratis: true,
  ...over,
})

test('carrito vacío: sin guías ni costo', () => {
  const c = cotizarEnvio([])
  assert.equal(c.guias, 0)
  assert.equal(c.costo_envio, 0)
  assert.equal(c.total, 0)
})

test('menos de 3 piezas que participan: cobra $169', () => {
  const c = cotizarEnvio([linea({ cantidad: 2 })])
  assert.equal(c.envio_gratis, false)
  assert.equal(c.costo_envio, 169)
  assert.equal(c.faltan_para_gratis, 1)
  assert.equal(c.total, 749 * 2 + 169)
})

test('3 piezas que participan y ligeras: envío gratis', () => {
  const c = cotizarEnvio([linea({ cantidad: 3 })])
  assert.equal(c.envio_gratis, true)
  assert.equal(c.costo_envio, 0)
  assert.equal(c.guias, 1)
  assert.equal(c.faltan_para_gratis, 0)
})

test('piezas que no participan no cuentan para el envío gratis', () => {
  const c = cotizarEnvio([
    linea({ cantidad: 2 }),
    linea({ cantidad: 5, participa_envio_gratis: false, precio_publico: 300, precio_distribuidor: 250 }),
  ])
  assert.equal(c.piezas_participantes, 2)
  assert.equal(c.envio_gratis, false)
  assert.equal(c.costo_envio, 169)
})

test('pasa de 5 kg con ganancia suficiente: sigue gratis aunque sean 2 guías', () => {
  // 3 proteínas de 2.6 kg con $400 de ganancia c/u: 7.8 kg → 2 guías ($320), ganancia 1200.
  const c = cotizarEnvio([linea({ cantidad: 3, peso_kg: 2.6, precio_publico: 1499, precio_distribuidor: 1099 })])
  assert.equal(c.guias, 2)
  assert.equal(c.envio_gratis, true)
  assert.equal(c.costo_envio, 0)
})

test('pasa de 5 kg y la ganancia no alcanza: primera guía gratis, la extra se cobra', () => {
  // 3 piezas de 2.6 kg con $150 de ganancia: 2 guías ($320) y ganancia 450 → quedan 130 < 290.
  const c = cotizarEnvio([linea({ cantidad: 3, peso_kg: 2.6, precio_publico: 900, precio_distribuidor: 750 })])
  assert.equal(c.guias, 2)
  assert.equal(c.envio_gratis, false)
  assert.equal(c.costo_envio, 169)
})

test('sin envío gratis y 11 kg: 3 guías', () => {
  const c = cotizarEnvio([linea({ cantidad: 1, peso_kg: 11, participa_envio_gratis: false })])
  assert.equal(c.guias, 3)
  assert.equal(c.costo_envio, 169 * 3)
})

test('exactamente 5 kg es una sola guía', () => {
  const c = cotizarEnvio([linea({ cantidad: 2, peso_kg: 2.5, participa_envio_gratis: false })])
  assert.equal(c.guias, 1)
})

test('Querétaro a domicilio: $80 con menos de 3 participantes, sin guías', () => {
  const c = cotizarEnvio([linea({ cantidad: 2 })], 'local_domicilio')
  assert.equal(c.modo, 'local_domicilio')
  assert.equal(c.guias, 0)
  assert.equal(c.costo_envio, 80)
  assert.equal(c.faltan_para_gratis, 1)
  assert.equal(c.total, 749 * 2 + 80)
  assert.equal(c.ganancia_neta, (749 - 439) * 2)
})

test('Querétaro a domicilio: gratis con 3 participantes aunque pese mucho', () => {
  const c = cotizarEnvio([linea({ cantidad: 3, peso_kg: 4 })], 'local_domicilio')
  assert.equal(c.envio_gratis, true)
  assert.equal(c.costo_envio, 0)
})

test('Querétaro recoger en tienda: siempre gratis', () => {
  const c = cotizarEnvio([linea({ participa_envio_gratis: false })], 'local_tienda')
  assert.equal(c.costo_envio, 0)
  assert.equal(c.envio_gratis, true)
  assert.equal(c.faltan_para_gratis, 0)
  assert.equal(c.total, 749)
})

test('combo solo: la guía cuesta $100 en lugar de $169', () => {
  const c = cotizarEnvio([linea({ cantidad: 1, peso_kg: 3, participa_envio_gratis: false, es_combo: true })])
  assert.equal(c.envio_combo, true)
  assert.equal(c.envio_gratis, false)
  assert.equal(c.costo_envio, 100)
  assert.equal(c.total, 749 + 100)
})

test('combo más otro producto: sigue siendo $100 el pedido completo', () => {
  const c = cotizarEnvio([
    linea({ cantidad: 1, peso_kg: 2, participa_envio_gratis: false, es_combo: true }),
    linea({ cantidad: 1, peso_kg: 1 }),
  ])
  assert.equal(c.costo_envio, 100)
})

test('combo de más de 5 kg: primera guía $100 y las extra $169', () => {
  const c = cotizarEnvio([linea({ cantidad: 1, peso_kg: 7, participa_envio_gratis: false, es_combo: true })])
  assert.equal(c.guias, 2)
  assert.equal(c.costo_envio, 100 + 169)
})

test('combo con 3 piezas participantes: el envío gratis gana', () => {
  const c = cotizarEnvio([
    linea({ cantidad: 1, peso_kg: 2, participa_envio_gratis: false, es_combo: true }),
    linea({ cantidad: 3, peso_kg: 0.5 }),
  ])
  assert.equal(c.envio_gratis, true)
  assert.equal(c.envio_combo, false)
  assert.equal(c.costo_envio, 0)
})

test('combo en Querétaro: la entrega local no cambia', () => {
  const c = cotizarEnvio([linea({ participa_envio_gratis: false, es_combo: true })], 'local_domicilio')
  assert.equal(c.costo_envio, 80)
  assert.equal(c.envio_combo, false)
})
