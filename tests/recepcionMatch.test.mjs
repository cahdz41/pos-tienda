import assert from 'node:assert/strict'
import test from 'node:test'
import { resolverConCatalogo, resolverLectura, resolverSaborDicho } from '../src/lib/recepcionMatch.ts'

const v = (id, product_id, name, flavor) => ({ id, product_id, name, flavor, barcode: id, stock: 1 })
const cat = [
  v('w1', 'w', 'Applied Nutrition - Critical Whey 2kg', 'Chocolate Milkshake'),
  v('w2', 'w', 'Applied Nutrition - Critical Whey 2kg', 'Vanilla Milkshake'),
  v('w3', 'w', 'Applied Nutrition - Critical Whey 2kg', 'White Chocolate'),
  v('x1', 'x', 'Applied Nutrition - Critical Whey 900g', 'Chocolate Milkshake'),
  v('n1', 'n', 'Dragon Pharma - Venom Essential 30 serv', 'Sour Gummy'),
  v('n2', 'n', 'Dragon Pharma - Venom Essential 30 serv', 'Fruit Punch'),
  v('p1', 'p', 'Insane Labz - Psychotic 35 serv', 'Hawaiian Orange'),
  v('p2', 'p', 'Insane Labz - Psychotic 35 serv', 'Gummy Candy'),
  v('c1', 'c', 'Giant Sports - Collagen Plus', 'Fruit Punch'),
  v('k1', 'k', 'Mutant - Creatina 300g', null),
]
const l = (marca, producto, tamano, sabor, saborLegible = true) => ({ marca, producto, tamano, sabor, saborLegible })

test('las 4 fotos de prueba', () => {
  assert.equal(resolverLectura(l('Applied Nutrition', 'Critical Whey', '2kg', 'Chocolate Milkshake'), cat).variante?.id, 'w1')
  assert.equal(resolverLectura(l('Giant Sports', 'Collagen Plus', null, 'Fruit Punch'), cat).variante?.id, 'c1')
  assert.equal(resolverLectura(l('Dragon Pharma', 'Venom Essential', null, 'Sour Gummy'), cat).variante?.id, 'n1')
  const p = resolverLectura(l('Insane Labz', 'Psychotic', null, 'Hawaiian Orange', false), cat)
  assert.equal(p.estado, 'preguntar_sabor'); assert.equal(p.sugerida?.id, 'p1'); assert.equal(p.opciones.length, 2)
})
test('sin tamaño visible y dos presentaciones: pregunta, no adivina', () => {
  assert.equal(resolverLectura(l('Applied Nutrition', 'Critical Whey', null, 'Chocolate Milkshake'), cat).estado, 'elegir_producto')
})
test('sabor dicho en español', () => {
  assert.equal(resolverSaborDicho('naranja hawaiana', 'p', cat).variante?.id, 'p1')
  assert.equal(resolverSaborDicho('es vainilla', 'w', cat).variante?.id, 'w2')
  assert.equal(resolverSaborDicho('ponche de frutas', 'n', cat).variante?.id, 'n2')
})
test('sabor ambiguo o inexistente va a pendientes', () => {
  assert.equal(resolverSaborDicho('chocolate', 'w', cat).estado, 'pendiente')
  assert.equal(resolverSaborDicho('sandía', 'p', cat).estado, 'pendiente')
  assert.equal(resolverLectura(l('Dragon Pharma', 'Venom Essential', null, 'Watermelon'), cat).estado, 'preguntar_sabor')
})
test('producto nuevo va a pendientes; tamaño distinto no se confunde', () => {
  assert.equal(resolverLectura(l('Nutrex', 'Lipo 6 Black', null, null), cat).motivo, 'producto_no_encontrado')
  assert.equal(resolverLectura(l('Applied Nutrition', 'Critical Whey', '450g', 'Chocolate Milkshake'), cat).estado, 'pendiente')
})
test('producto sin sabor queda listo', () => {
  assert.equal(resolverLectura(l('Mutant', 'Creatina', '300g', null), cat).variante?.id, 'k1')
})

const cat2 = [
  v('a1', 'a', 'Nano Pharma - Nanowhey 4lbs', 'Vanilla Cake'), v('a2', 'a', 'Nano Pharma - Nanowhey 4lbs', 'Chocolate'),
  v('b1', 'b', 'Nano Pharma - Nanowhey Isolate 2lbs', 'Chocolate'),
  v('m1', 'm', 'Mutant - Whey 5lbs', 'Triple Chocolate'), v('m2', 'm', 'Mutant - Whey 5lbs', 'Cookies & Cream'),
  v('m3', 'mm', 'Mutant - Mass 5lbs', 'Triple Chocolate'),
  v('r1', 'r', 'RUM - Essential Pre-Workout 30 serv', 'Orange Mango'),
]
test('nombre con palabras de más y el sabor decide el producto', () => {
  assert.equal(resolverLectura(l('Nano Pharma', 'NanoWhey Performance', null, 'Vanilla Cake'), cat2).variante?.id, 'a1')
})
test('Mutant Whey 5lbs sin sabor: pregunta el sabor, no el producto', () => {
  const r = resolverLectura(l('Mutant', 'Whey', '5lbs', null, false), cat2)
  assert.equal(r.estado, 'preguntar_sabor'); assert.equal(r.productId, 'm')
})
test('RUM con nombre corto', () => {
  assert.equal(resolverLectura(l('RUM', 'Essential Pre-Workout', null, 'Orange Mango'), cat2).variante?.id, 'r1')
})

const cat3 = [
  v('c1', 'c', 'Raw - Cbum Essential Pre-Workout 30serv', 'Orange Mango'), v('c2', 'c', 'Raw - Cbum Essential Pre-Workout 30serv', 'Pink Lemonade'),
  v('d1', 'd', 'RAW - CBUM Essential 30 serv', 'Lychee'),
  v('e1', 'e', 'Raw - Cbum Thavage Pre 40serv', 'Lychee'),
]
test('sabor escrito distinto o en un registro gemelo del producto', () => {
  assert.equal(resolverLectura(l('Raw', 'Cbum Essential Pre-Workout', null, 'Lychee'), cat3).variante?.id, 'd1')
  assert.equal(resolverConCatalogo({ ...l('Bum', 'Essential Pre-workout', null, 'Lychee'), productId: 'c', variantId: null }, cat3).variante?.id, 'd1')
  const lichi = [v('f1', 'f', 'Raw - Cbum Essential', 'Lichi'), v('f2', 'f', 'Raw - Cbum Essential', 'Orange Mango')]
  assert.equal(resolverLectura(l('Raw', 'Cbum Essential', null, 'Lychee'), lichi).variante?.id, 'f1')
  assert.equal(resolverLectura(l('Raw', 'Cbum Essential', null, 'Lychee Splash'), lichi).variante?.id, 'f1')
})
test('si el sabor no está en ningún lado, pregunta con las opciones en vez de darlo por nuevo', () => {
  const r = resolverConCatalogo({ ...l('Raw', 'Cbum Essential', null, 'Watermelon'), productId: 'c', variantId: null }, cat3)
  assert.equal(r.estado, 'preguntar_sabor'); assert.equal(r.opciones.length, 2)
})

test('caso real: "Lychee" en la etiqueta contra "Lyche" en el catálogo, entre 24 sabores', () => {
  const sabores = ['Sour tropical Punch', 'Charged Citrus Grapefruit', 'Lyche', 'Orange Mango', 'Pink Lemonade', 'Blue Raspberry', 'Watermelon', 'Cherry Bomb']
  const real = sabores.map((f, i) => v(`r${i}`, 'raw', 'Raw - Cbum Essential Pre-Workout 30serv', f))
  assert.equal(resolverLectura(l('Bum', 'Essential Pre-workout', null, 'Lychee'), real).variante?.flavor, 'Lyche')
  assert.equal(resolverConCatalogo({ ...l('Bum', 'Essential Pre-workout', null, 'Lychee'), productId: 'raw', variantId: null }, real).variante?.flavor, 'Lyche')
  assert.equal(resolverSaborDicho('lichi', 'raw', real).variante?.flavor, 'Lyche')
})

// Nombres y sabores reales del catálogo (sin precios ni existencias), exportados el 21/12/2026.
import { readFileSync } from 'node:fs'
const real = JSON.parse(readFileSync(new URL('./fixtures-recepcion.json', import.meta.url))).map(v => ({ ...v, stock: 0 }))
const esp = r => r.variante ? `${r.variante.name} - ${r.variante.flavor}` : r.estado
test('catálogo real: la foto de 4 productos (Bum Chamoy Mango, Bum Lychee, NanoWhey, Mutant Whey)', () => {
  assert.equal(esp(resolverLectura(l('Bum', 'Essential Pre-Workout', null, 'Chamoy Mango'), real)), 'Raw - Cbum Essential Pre-Workout 30serv - Chamoy Mango')
  assert.equal(esp(resolverLectura(l('Raw', 'Bum Essential Pre-Workout', null, 'Lychee'), real)), 'Raw - Cbum Essential Pre-Workout 30serv - Lyche')
  assert.equal(esp(resolverLectura(l('Nano Pharma', 'NanoWhey Performance', null, 'Vanilla Cake'), real)), 'Nano Pharma - Nano Whey 4.4lbs - Vainilla Cake')
  assert.equal(esp(resolverLectura(l('Mutant', 'Whey', '5lbs', 'Triple Chocolate'), real)), 'Mutant - Mutant Whey 5lbs - Triple Chocolate')
  const m = resolverLectura(l('Mutant', 'Mutant Whey', '5 lb (2.27 kg)', null, false), real)
  assert.equal(m.estado, 'preguntar_sabor'); assert.equal(m.nombre, 'Mutant - Mutant Whey 5lbs')
})
test('catálogo real: sabores repetidos dentro del producto preguntan, no saltan a otro producto', () => {
  assert.notEqual(resolverLectura(l('Nano Gold', 'Clembu Nox 300grs', null, 'Cereza'), real).variante?.name, 'Nano Gold - Clembu Nox Test 300grs')
  assert.notEqual(resolverLectura(l('Gat Sport', 'NItraflex 300grs', null, 'Uva'), real).variante?.name, 'Gat Sport - Nitraflex Xtreme Sport 20serv')
  assert.notEqual(resolverLectura(l('Raw', 'My Cookie Dealer', null, 'Milk Cookies'), real).variante?.name, 'Raw - My Cookie Dealer Bite Sized Cookies Bag')
})
test('catálogo real: un lema leído como marca nunca da "listo" con otro producto (Mutant "Born Different")', () => {
  const r = resolverLectura(l('BORN DIFFERENT BORN HARDCORE', 'WHEY', '5 LB', 'TRIPLE CHOCOLATE'), real)
  assert.equal(r.estado, 'elegir_producto'); assert.equal(r.opciones[0].nombre, 'Mutant - Mutant Whey 5lbs')
})
