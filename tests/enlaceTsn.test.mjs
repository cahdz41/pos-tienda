import assert from 'node:assert/strict'
import test from 'node:test'

import { buscarEnTsn, normalizar, partesLocal, partesTsn, prepararTsn, sugerenciasTsn } from '../src/lib/enlaceTsn.ts'

let n = 0
const t = (nombre, marca) => ({ id: `t${++n}`, nombre, marca, foto_url: `https://res.cloudinary.com/x/image/upload/t${n}.webp` })
const TSN = prepararTsn([
  t('INSANE LABZ. PSYCHOTIC GOLD, 35 SERV., 190-204 GR. SABOR: GRAPE', 'INSANE LABZ'),
  t('INSANE LABZ. PSYCHOTIC GOLD, 35 SERV., 190-204 GR. SABOR: FRUIT PUNCH', 'INSANE LABZ'),
  t('INSANE LABZ. PSYCHOTIC, 35 SERV., 217 GR. SABOR: GRAPE', 'INSANE LABZ'),
  t('INSANE LABZ. PSYCHOTIC, 35 SERV., 217 GR. SABOR: WATERMELON', 'INSANE LABZ'),
  t('DRAGON PHARMA. ISOPHORM, 52 SERV., 3.7LB SABOR: WHITE CHOCOLATE PEANUT BUTTER', 'DRAGON PHARMA'),
  t('DRAGON PHARMA. ISOPHORM, 52 SERV., 3.7LB SABOR: HOT CHOCOLATE', 'DRAGON PHARMA'),
  t('NANO PHARMA. NANO WHEY PERFORMANCE, 57 SERV., 4.4LB SABOR: MOCHA CAPPUCCINO', 'NANO PHARMA'),
  t('NANO PHARMA. NANO WHEY PERFORMANCE, 57 SERV., 4.4LB SABOR: COOKIES CRUNCH', 'NANO PHARMA'),
  t('OPTIMUM NUTRITION. GOLD STANDARD, 74 SERV., 5LB SABOR: DOUBLE RICH CHOCOLATE', 'OPTIMUM NUTRITION'),
  t('OPTIMUM NUTRITION. GOLD STANDARD, 74 SERV., 5LB SABOR: COOKIES & CREAM', 'OPTIMUM NUTRITION'),
  t('DYMATIZE. ISO 100, 43 SERV., 3LB SABOR: FRUITY PEBBLES', 'DYMATIZE'),
  t('NUTREX RESEARCH. OUTRAGE PRE-WORKOUT, ULTA STIM, 201-220 GR., 30 SERV. SABOR: FRUIT PUNCH', 'NUTREX RESEARCH'),
  t('NUTREX RESEARCH. OUTRAGE PRE-WORKOUT, ULTA STIM, 201-220 GR., 30 SERV. SABOR: BLUE RASPBERRY', 'NUTREX RESEARCH'),
  t('NUTREX RESEARCH. 100 % WHEY PROTEIN, 128-134 SERV., 10LB SABOR: CHOCOLATE', 'NUTREX RESEARCH'),
  t('GAT SPORT. TESTROL GOLD, 60 TABS.', 'GAT SPORT'),
])

const primera = (nombre, flavor, marca = null) =>
  sugerenciasTsn({ nombre, marca, sabores: [{ id: 'v', flavor }] }, TSN).v[0]

test('separa marca, producto y sabor', () => {
  assert.deepEqual(partesTsn('INSANE LABZ. PSYCHOTIC GOLD, 35 SERV. SABOR: GRAPE', null),
    { marca: 'INSANE LABZ', producto: 'PSYCHOTIC GOLD, 35 SERV.', sabor: 'GRAPE' })
  assert.deepEqual(partesLocal('Insane Labz - Psychotic Gold 35serv', null), { marca: 'Insane Labz', producto: 'Psychotic Gold 35serv' })
  assert.deepEqual(partesLocal('Psychotic Gold', 'Insane Labz'), { marca: 'Insane Labz', producto: 'Psychotic Gold' })
  assert.equal(normalizar('Fresa-Kiwi & Crema 4.4LBS.'), 'fresa kiwi and crema 4.4lbs')
})

test('traduce sabores en español: Uva → GRAPE', () => {
  const s = primera('Insane Labz - Psychotic Gold 35serv', 'Uva')
  assert.equal(s.nombre, 'INSANE LABZ. PSYCHOTIC GOLD, 35 SERV., 190-204 GR.')
  assert.equal(s.sabor, 'GRAPE')
  assert.ok(s.puntos >= 85)
})

test('distingue Psychotic de Psychotic Gold', () => {
  assert.equal(primera('Insane Labz - Psychotic Rojo 35serv', 'Sandia').sabor, 'WATERMELON')
  assert.ok(primera('Insane Labz - Psychotic Rojo 35serv', 'Uva').nombre.startsWith('INSANE LABZ. PSYCHOTIC, 35'))
})

test('tolera faltas y palabras separadas: "Dragaon" y "Iso Phorm"', () => {
  const s = primera('Dragaon Pharma - Dragon Iso Phorm - 52 Serv', 'white chocolate peanut butter')
  assert.equal(s.sabor, 'WHITE CHOCOLATE PEANUT BUTTER')
  assert.equal(primera('Dymatize - Iso 100 3 Lbs', 'frutty  pebbles').sabor, 'FRUITY PEBBLES')
})

test('Moka Capuchino = MOCHA CAPPUCCINO; ponche y mora azul', () => {
  assert.equal(primera('Nano Pharma - Nano Whey 4.4lbs', 'Moka Capuchino').sabor, 'MOCHA CAPPUCCINO')
  assert.equal(primera('Nutrex - Outrage Ultra Stim Pre', 'ponche').sabor, 'FRUIT PUNCH')
  assert.equal(primera('Nutrex - Outrage Ultra Stim Pre', 'Mora Azul').sabor, 'BLUE RASPBERRY')
})

test('marcas escritas distinto: ON = Optimum Nutrition', () => {
  const s = primera('ON - Gold Standar 100% Whey 5 LBS', 'Double Rich Chocolate')
  assert.equal(s.nombre, 'OPTIMUM NUTRITION. GOLD STANDARD, 74 SERV., 5LB')
  assert.equal(s.sabor, 'DOUBLE RICH CHOCOLATE')
})

test('producto sin sabor', () => {
  const s = primera('Gat Sport - Testrol Gold 60 Tabs', null)
  assert.equal(s.nombre, 'GAT SPORT. TESTROL GOLD, 60 TABS.')
})

test('producto que TSN no maneja: sin sugerencia o con puntaje bajo', () => {
  const s = sugerenciasTsn({ nombre: 'Ryse - RYSE Loaded Pre 30Servings', marca: null, sabores: [{ id: 'v', flavor: 'Tropical Punch' }] }, TSN).v
  assert.equal(s.length, 0)
  const otraMarca = primera('Ghost - Ghost Whey Protein 5lbs', 'chocolate Chip')
  assert.ok(!otraMarca || otraMarca.puntos < 70)
})

test('hasta 3 sugerencias por sabor, de mejor a peor', () => {
  const r = sugerenciasTsn({ nombre: 'Insane Labz - Psychotic Gold 35serv', marca: null, sabores: [{ id: 'a', flavor: 'Fruit Punch' }, { id: 'b', flavor: 'Uva' }] }, TSN)
  assert.ok(r.a.length <= 3 && r.b.length <= 3)
  assert.equal(r.a[0].sabor, 'FRUIT PUNCH')
  assert.ok(r.a[0].puntos >= r.a[1].puntos)
  assert.equal(r.b[0].sabor, 'GRAPE')
})

test('búsqueda libre en TSN', () => {
  const r = buscarEnTsn('isophorm hot chocolate', TSN)
  assert.equal(r[0].sabor, 'HOT CHOCOLATE')
  assert.deepEqual(buscarEnTsn('', TSN), [])
})

test('foto en la tienda: TSN si está enlazado; si no, la tuya', async () => {
  const { ponerFotosTsn } = await import('../src/lib/enlaceTsn.ts')
  const productos = [
    { id: 'p1', image_url: 'mia.jpg', product_variants: [{ id: 'v1', image_url: null }, { id: 'v2', image_url: null }, { id: 'v3', image_url: 'mia-v3.jpg' }] },
    { id: 'p2', image_url: 'mia2.jpg', product_variants: [{ id: 'v4', image_url: null }] },
    { id: 'p3', image_url: null, product_variants: [{ id: 'v5', image_url: null }] },
  ]
  const enlaces = new Map([['v2', 't-uva'], ['v3', 't-sin-foto'], ['v4', 't-borrado']])
  const fotos = new Map([['t-uva', 'tsn-uva.webp'], ['t-sin-foto', '']])
  const r = ponerFotosTsn(productos, enlaces, fotos)
  assert.equal(r[0].image_url, 'tsn-uva.webp')
  assert.deepEqual(r[0].product_variants.map(v => v.image_url), [null, 'tsn-uva.webp', 'mia-v3.jpg'])
  assert.equal(r[1].image_url, 'mia2.jpg')
  assert.equal(r[1].product_variants[0].image_url, null)
  assert.equal(r[2].image_url, null)
  assert.equal(productos[0].image_url, 'mia.jpg')
})
