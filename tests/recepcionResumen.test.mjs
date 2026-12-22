import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { filasDeFoto } from '../src/lib/recepcionBorrador.ts'
import { nombreCorto, resumenParaVoz } from '../src/lib/recepcionResumen.ts'

const real = JSON.parse(readFileSync(new URL('./fixtures-recepcion.json', import.meta.url))).map(v => ({ ...v, stock: 0 }))
const l = (marca, producto, tamano, sabor, completo = true) => ({ marca, producto, tamano, sabor, saborLegible: !!sabor, completo, piezas: 1 })
test('lo que se dice al oído con la foto real', () => {
  const { filas, cortados } = filasDeFoto([
    l('BUM', 'ESSENTIAL PRE-WORKOUT', null, 'CHAMOY MANGO'), l('BUM', 'ESSENTIAL PRE-WORKOUT', null, 'LYCHEE'),
    l('NANO PHARMA', 'NANOWHEY performance', null, 'VANILLA CAKE'), l('MUTANT', 'WHEY', '5 LB', null), l(null, null, null, null, false),
  ], 0, real, [], () => Math.random().toString(36))
  assert.equal(resumenParaVoz(filas, cortados, real),
    'Listos: Cbum Essential Chamoy Mango, Cbum Essential Lyche, Nano Whey Vainilla Cake. Falta el sabor de Mutant Whey. Un producto salió cortado.')
  assert.equal(nombreCorto('Mutant - Mutant Whey 5lbs'), 'Mutant Whey')
  assert.match(resumenParaVoz([], 0, real), /No reconocí/)
})
