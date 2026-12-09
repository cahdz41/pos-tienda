import assert from 'node:assert/strict'
import test from 'node:test'

import { aplicarPreciosPropios, baseYSabor, conPrecioPropio, revisarPrecio } from '../src/lib/preciosTsn.ts'

const prod = (over = {}) => ({
  id: 'a',
  nombre: 'GAT SPORT. CREATINE CHEWS, 30 SERV. SABOR: FRUIT PUNCH',
  precio_distribuidor: 400,
  precio_publico_sugerido: 600,
  ganancia: 200,
  participa_envio_gratis: true,
  ...over,
})

test('sin precio propio: no cambia nada', () => {
  const p = prod()
  assert.equal(conPrecioPropio(p, undefined), p)
})

test('precio propio válido: cambia precio, ganancia y envío gratis', () => {
  const p = conPrecioPropio(prod(), 499)
  assert.equal(p.precio_publico_sugerido, 499)
  assert.equal(p.ganancia, 99)
  assert.equal(p.participa_envio_gratis, false)
  const alto = conPrecioPropio(prod({ participa_envio_gratis: false, precio_publico_sugerido: 500, ganancia: 100 }), 560)
  assert.equal(alto.participa_envio_gratis, true)
})

test('precio propio menor o igual al de distribuidor (TSN subió): se ignora', () => {
  assert.equal(conPrecioPropio(prod(), 400).precio_publico_sugerido, 600)
  assert.equal(conPrecioPropio(prod({ precio_distribuidor: 520 }), 499).precio_publico_sugerido, 600)
})

test('aplicar a una lista solo cambia los que tienen precio', () => {
  const lista = aplicarPreciosPropios([prod(), prod({ id: 'b' })], new Map([['b', 550]]))
  assert.equal(lista[0].precio_publico_sugerido, 600)
  assert.equal(lista[1].precio_publico_sugerido, 550)
})

test('base y sabor', () => {
  assert.deepEqual(baseYSabor('GAT SPORT. CREATINE CHEWS, 30 SERV. SABOR: FRUIT PUNCH'), { base: 'GAT SPORT. CREATINE CHEWS, 30 SERV.', sabor: 'FRUIT PUNCH' })
  assert.deepEqual(baseYSabor('NF SPORT. CREATINE, 1KG.'), { base: 'NF SPORT. CREATINE, 1KG.', sabor: null })
})

test('revisar precio: error, aviso y envío gratis', () => {
  assert.equal(revisarPrecio(400, 400).ok, false)
  assert.equal(revisarPrecio(0, 400).ok, false)
  const bajo = revisarPrecio(430, 400)
  assert.equal(bajo.ok, true)
  assert.match(bajo.aviso, /Ganancia baja/)
  const bien = revisarPrecio(600, 400)
  assert.equal(bien.aviso, undefined)
  assert.equal(bien.ganancia, 200)
  assert.equal(bien.margen, 33.3)
  assert.equal(bien.participa_envio_gratis, true)
})

test('ganancia neta: descuenta distribuidor, comisión de Mercado Pago y (opcional) un tercio del envío', async () => {
  const { gananciaNeta, TERCIO_ENVIO } = await import('../src/lib/preciosTsn.ts')
  assert.equal(TERCIO_ENVIO, 53.33)
  const sin = gananciaNeta(1000, 700, { comisionPct: 5, tercioEnvio: false })
  assert.equal(sin.comision, 50)
  assert.equal(sin.neta, 250)
  assert.equal(sin.margen, 25)
  const con = gananciaNeta(1000, 700, { comisionPct: 5, tercioEnvio: true })
  assert.equal(con.envio, 53.33)
  assert.equal(con.neta, 196.67)
  const pierde = gananciaNeta(720, 700, { comisionPct: 5, tercioEnvio: true })
  assert.ok(pierde.neta < 0)
})
