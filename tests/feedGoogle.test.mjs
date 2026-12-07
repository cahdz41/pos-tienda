import assert from 'node:assert/strict'
import test from 'node:test'

import { entraEnFeed, feedGoogle } from '../src/lib/feedGoogle.ts'

const prod = (over = {}) => ({
  id: '11111111-2222-3333-4444-555555555555', nombre: 'Creatina Monohidratada 300 g', marca: 'GAT',
  categoria: 'Creatinas', restringido: false, foto_url: 'https://res.cloudinary.com/x/image/upload/v1/a.jpg',
  precio_publico_sugerido: 499, disponibilidad: 'disponible', peso_kg: 0.4, participa_envio_gratis: true, ...over,
})
const opciones = { sitio: 'https://chocholand.cloud', foto: u => u, piezasGratis: 3 }

test('entran productos normales con foto y existencia', () => {
  assert.equal(entraEnFeed(prod()), true)
  assert.equal(entraEnFeed(prod({ disponibilidad: 'pocas_piezas' })), true)
})

test('nunca entran CBD, Delta 8, fármacos ni restringidos', () => {
  assert.equal(entraEnFeed(prod({ restringido: true })), false)
  assert.equal(entraEnFeed(prod({ nombre: 'Gomitas CBD 1000mg' })), false)
  assert.equal(entraEnFeed(prod({ nombre: 'Vape Delta-8 Mango' })), false)
  assert.equal(entraEnFeed(prod({ nombre: 'Delta 8 gomitas' })), false)
  assert.equal(entraEnFeed(prod({ categoria: 'Cannabis' })), false)
  assert.equal(entraEnFeed(prod({ nombre: 'Clenbuterol' })), false)
})

test('no entran suplementos que Google no aprueba', () => {
  for (const nombre of ['GOT7. YOHIMBINE + CAFFEINE, 100 CAPS.', 'PURE NUTRITION. DHEA, 500 MG.', 'NUTRICOST. MELATONIN GUMMIES 3MG.',
    'H&L PHARMA. SLEEP, GABA (100 MG.) + MELATONINA (2.5 MG.)', 'PURE NUTRITION. SYNEPHRINE, 10 MG.']) {
    assert.equal(entraEnFeed(prod({ nombre })), false, nombre)
  }
  assert.equal(entraEnFeed(prod({ nombre: 'NUTRICOST. KSM-66 ASHWAGANDHA, 600 MG.' })), true)
})

test('no entran sin foto, agotados o sin precio', () => {
  assert.equal(entraEnFeed(prod({ foto_url: null })), false)
  assert.equal(entraEnFeed(prod({ disponibilidad: 'agotado' })), false)
  assert.equal(entraEnFeed(prod({ precio_publico_sugerido: 0 })), false)
})

test('el XML lleva los campos que pide Google y escapa caracteres', () => {
  const { xml, incluidos, excluidos } = feedGoogle([prod({ nombre: 'Whey "Gold" & <Pro>' }), prod({ restringido: true })], opciones)
  assert.equal(incluidos, 1)
  assert.equal(excluidos, 1)
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.match(xml, /xmlns:g="http:\/\/base.google.com\/ns\/1.0"/)
  assert.match(xml, /<g:title>Whey &quot;Gold&quot; &amp; &lt;Pro&gt;<\/g:title>/)
  assert.match(xml, /<g:price>499.00 MXN<\/g:price>/)
  assert.match(xml, /<g:availability>in_stock<\/g:availability>/)
  assert.match(xml, /<g:condition>new<\/g:condition>/)
  assert.match(xml, /<g:brand>GAT<\/g:brand>/)
  assert.match(xml, /<g:link>https:\/\/chocholand.cloud\/tienda\/nacional\/p\/whey-gold-pro-11111111-2222-3333-4444-555555555555<\/g:link>/)
  assert.doesNotMatch(xml, /<Pro>/)
})

test('títulos largos se recortan a 150 caracteres', () => {
  const { xml } = feedGoogle([prod({ nombre: 'A'.repeat(200) })], opciones)
  const titulo = xml.match(/<g:title>(.*)<\/g:title>/)[1]
  assert.equal(titulo.length, 150)
})
