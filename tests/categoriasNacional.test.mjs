import assert from 'node:assert/strict'
import test from 'node:test'

import { categoriaPorSlug, categoriasDe, slugCategoria, urlCategoriaNacional } from '../src/lib/categoriasNacional.ts'

const p = (categoria) => ({ categoria })
const lista = [
  ...Array(5).fill(p('Proteínas')), ...Array(3).fill(p('Creatinas')), ...Array(2).fill(p('Snacks')),
  p(null), p('  '), p('Proteinas'),
]

test('slug legible y sin acentos', () => {
  assert.equal(slugCategoria('Proteínas y Ganadores'), 'proteinas-y-ganadores')
  assert.equal(urlCategoriaNacional('Pre-entrenos'), '/tienda/nacional/c/pre-entrenos')
})

test('cuenta todas las categorías con productos; desconocidas de mayor a menor', () => {
  const c = categoriasDe(lista)
  assert.deepEqual(c.map(x => [x.nombre, x.cuantos]), [['Proteínas', 6], ['Creatinas', 3], ['Snacks', 2]])
})

test('las categorías de chocholand van en su orden fijo, no por tamaño', () => {
  const c = categoriasDe([
    ...Array(9).fill(p('Vitaminas y Salud')), p('Creatina'), p('Proteína Suero de Leche'), ...Array(3).fill(p('Otra Rara')),
  ])
  assert.deepEqual(c.map(x => x.nombre), ['Proteína Suero de Leche', 'Creatina', 'Vitaminas y Salud', 'Otra Rara'])
})

test('busca por slug y junta nombres que se escriben igual', () => {
  const r = categoriaPorSlug(lista, 'proteinas')
  assert.equal(r.nombre, 'Proteínas')
  assert.equal(r.productos.length, 6)
  assert.equal(categoriaPorSlug(lista, 'snacks').productos.length, 2)
  assert.equal(categoriaPorSlug(lista, 'no-existe'), null)
})
