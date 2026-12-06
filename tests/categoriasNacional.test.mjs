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

test('solo categorías con al menos 3 productos, de mayor a menor', () => {
  const c = categoriasDe(lista)
  assert.deepEqual(c.map(x => [x.nombre, x.cuantos]), [['Proteínas', 6], ['Creatinas', 3]])
})

test('busca por slug y junta nombres que se escriben igual', () => {
  const r = categoriaPorSlug(lista, 'proteinas')
  assert.equal(r.nombre, 'Proteínas')
  assert.equal(r.productos.length, 6)
  assert.equal(categoriaPorSlug(lista, 'snacks'), null)
  assert.equal(categoriaPorSlug(lista, 'no-existe'), null)
})
