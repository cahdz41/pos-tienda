import assert from 'node:assert/strict'
import test from 'node:test'

import { nextStepAfterSocialSelection, planCarouselGroups } from '../src/lib/socialCarouselPlan.ts'

test('omite las pantallas manuales de idea y caption para ofertas automáticas', () => {
  assert.equal(nextStepAfterSocialSelection('manual'), 'idea')
  assert.equal(nextStepAfterSocialSelection('protein-offers'), 'images')
  assert.equal(nextStepAfterSocialSelection('all-offers'), 'images')
})

test('usa una lámina por producto cuando hay diez o menos', () => {
  const groups = planCarouselGroups([1, 2, 3, 4, 5])
  assert.deepEqual(groups, [[1], [2], [3], [4], [5]])
})

test('agrupa de dos en dos entre once y veinte productos', () => {
  const groups = planCarouselGroups(Array.from({ length: 20 }, (_, index) => index + 1))
  assert.equal(groups.length, 10)
  assert.ok(groups.every(group => group.length === 2))
})

test('prefiere grupos pares y nunca excede diez láminas', () => {
  for (const count of [11, 21, 37, 61, 99]) {
    const groups = planCarouselGroups(Array.from({ length: count }, (_, index) => index))
    assert.ok(groups.length <= 10)
    assert.deepEqual(groups.flat(), Array.from({ length: count }, (_, index) => index))
    assert.ok(groups.filter(group => group.length % 2 !== 0).length <= 1)
  }
})
