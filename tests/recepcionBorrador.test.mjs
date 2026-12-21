import assert from 'node:assert/strict'
import test from 'node:test'
import { codigosRepetidos, elegirProducto, elegirVariante, faltante, filasDeFoto, filaVacia, itemsParaConfirmar } from '../src/lib/recepcionBorrador.ts'
import { interpretarRespuesta } from '../src/lib/recepcionVision.ts'

const v = (id, product_id, name, flavor) => ({ id, product_id, name, flavor, barcode: id, stock: 1 })
const cat = [
  v('w1', 'w', 'Applied Nutrition - Critical Whey 2kg', 'Chocolate Milkshake'), v('w2', 'w', 'Applied Nutrition - Critical Whey 2kg', 'Vanilla'),
  v('x1', 'x', 'Applied Nutrition - Critical Whey 900g', 'Chocolate Milkshake'),
  v('p1', 'p', 'Insane Labz - Psychotic', 'Hawaiian Orange'), v('p2', 'p', 'Insane Labz - Psychotic', 'Gummy Candy'),
]
const l = (marca, producto, tamano, sabor, extra = {}) => ({ marca, producto, tamano, sabor, saborLegible: !!sabor, completo: true, piezas: 1, ...extra })
let n = 0; const key = () => `k${n++}`

test('respuesta del modelo: tolera markdown y valores raros, rechaza basura', () => {
  const r = interpretarRespuesta('```json\n{"productos":[{"marca":null,"producto":"X","sabor":null,"saborLegible":true,"piezas":"muchas"}]}\n```')
  assert.deepEqual(r[0], { marca: '', producto: 'X', tamano: null, sabor: null, saborLegible: false, completo: true, piezas: 1, productId: null, variantId: null })
  assert.throws(() => interpretarRespuesta('no veo nada'))
})
test('foto: listo, sabor por preguntar, nuevo y cortado', () => {
  const { filas, cortados } = filasDeFoto([l('Applied Nutrition', 'Critical Whey', '2kg', 'Chocolate Milkshake', { piezas: 3 }), l('Insane Labz', 'Psychotic', null, null), l('Nutrex', 'Lipo 6', null, 'Berry'), l('AN', 'Whey', null, null, { completo: false })], 0, cat, [], key)
  assert.deepEqual(filas.map(f => f.estado), ['listo', 'sabor', 'pendiente']); assert.equal(cortados, 1)
  assert.equal(filas[0].cantidad, '3'); assert.equal(filas[2].nuevo.marca, 'Nutrex')
  assert.equal(itemsParaConfirmar(filas).length, 1)
})
test('el mismo producto en dos fotos no se suma solo', () => {
  const a = filasDeFoto([l('Applied Nutrition', 'Critical Whey', '2kg', 'Vanilla')], 0, cat, [], key).filas
  const b = filasDeFoto([l('Applied Nutrition', 'Critical Whey', '2kg', 'Vanilla')], 1, cat, a, key).filas
  assert.equal(b[0].estado, 'repetido'); assert.equal(itemsParaConfirmar([...a, ...b]).length, 1)
})
test('dos presentaciones: al elegir producto se conserva el sabor leído', () => {
  const [f] = filasDeFoto([l('Applied Nutrition', 'Critical Whey', null, 'Chocolate Milkshake')], 0, cat, [], key).filas
  assert.equal(f.estado, 'producto')
  assert.equal(elegirProducto(f, 'x', cat, [f]).variantId, 'x1')
})
test('elegir sabor deja el renglón listo', () => {
  const [f] = filasDeFoto([l('Insane Labz', 'Psychotic', null, null)], 0, cat, [], key).filas
  const g = elegirVariante(f, cat[3], [f])
  assert.equal(faltante(g), null); assert.equal(itemsParaConfirmar([g])[0].variant_id, 'p1')
  assert.equal(faltante({ ...g, cantidad: '0' }), 'Pon la cantidad'); assert.equal(faltante({ ...g, cantidad: '1.5' }), 'Pon la cantidad')
})
test('producto nuevo exige código, categoría, costo y venta', () => {
  let f = filaVacia('z', 0, l('Nutrex', 'Lipo 6', '60caps', 'Berry'))
  assert.equal(faltante(f), 'Escanea el código de barras')
  f = { ...f, nuevo: { ...f.nuevo, barcode: '123' } }; assert.equal(faltante(f), 'Elige la categoría')
  f = { ...f, nuevo: { ...f.nuevo, categoria: 'QUEMADORES' } }; assert.equal(faltante(f), 'Pon el costo')
  f = { ...f, costo: '300' }; assert.equal(faltante(f), 'Pon el precio de venta')
  f = { ...f, nuevo: { ...f.nuevo, venta: '499' } }; assert.equal(faltante(f), null)
  assert.equal(itemsParaConfirmar([f])[0].nombre, 'Nutrex - Lipo 6 60caps')
  assert.deepEqual(codigosRepetidos([f, { ...f, key: 'y' }]), ['123'])
})

import { catalogoParaPrompt } from '../src/lib/recepcionVision.ts'
test('la IA elige del catálogo: códigos válidos se respetan, inventados se descartan', () => {
  const vc = [
    { id: 'n1', product_id: 'n', name: 'Nano Pharma - Proteína Nanowhey 4 libras', flavor: 'Pastel de Vainilla' },
    { id: 'n2', product_id: 'n', name: 'Nano Pharma - Proteína Nanowhey 4 libras', flavor: 'Chocolate' },
    { id: 'm1', product_id: 'm', name: 'Mutant - Whey 5lbs', flavor: 'Triple Chocolate' },
    { id: 'm2', product_id: 'm', name: 'Mutant - Whey 5lbs', flavor: 'Fresa' },
  ]
  const c = catalogoParaPrompt(vc)
  assert.match(c.texto, /P2 Nano Pharma - Proteína Nanowhey 4 libras: P2\.1 Pastel de Vainilla; P2\.2 Chocolate/)
  const r = interpretarRespuesta(JSON.stringify({ productos: [
    { marca: 'Nano Pharma', producto: 'NanoWhey Performance', sabor: 'Vanilla Cake', saborLegible: true, piezas: 1, codigo: 'P2', sabor_codigo: 'P2.1' },
    { marca: 'Mutant', producto: 'Whey', tamano: '5lbs', sabor: null, saborLegible: false, piezas: 2, codigo: 'p1', sabor_codigo: null },
    { marca: 'X', producto: 'Y', sabor: 'Z', saborLegible: true, piezas: 1, codigo: 'P99', sabor_codigo: 'P1.1' },
  ] }), c)
  assert.deepEqual([r[0].productId, r[0].variantId, r[1].productId, r[1].variantId, r[2].productId, r[2].variantId], ['n', 'n1', 'm', null, null, null])
  const cat = vc.map(v => ({ ...v, barcode: v.id, stock: 0 }))
  const { filas } = filasDeFoto(r, 0, cat, [], () => Math.random().toString())
  assert.deepEqual(filas.map(f => [f.estado, f.variantId ?? f.productId]), [['listo', 'n1'], ['sabor', 'm'], ['pendiente', null]])
})

test('dos botes del mismo producto: se suman solo si son el mismo sabor', () => {
  const cat = [
    { id: 'o', product_id: 'c', name: 'Raw - Cbum Essential Pre-Workout 30serv', flavor: 'Orange Mango', barcode: '1', stock: 0 },
    { id: 'y', product_id: 'c', name: 'Raw - Cbum Essential Pre-Workout 30serv', flavor: 'Lyche', barcode: '2', stock: 0 },
  ]
  const bote = sabor => ({ marca: 'Raw', producto: 'Cbum Essential Pre-Workout', tamano: null, sabor, saborLegible: true, completo: true, piezas: 1 })
  const { filas } = filasDeFoto([bote('Orange Mango'), bote('Lychee'), bote('Orange Mango')], 0, cat, [], () => Math.random().toString())
  assert.deepEqual(filas.map(f => [f.variantId, f.cantidad]), [['o', '2'], ['y', '1']])
  assert.equal(interpretarRespuesta('{"productos":[{"producto":"X","piezas":7}]}')[0].piezas, 1)
})
