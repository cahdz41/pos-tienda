import assert from 'node:assert/strict'
import test from 'node:test'

import { currentOfferMonthLabel, offerCampaignTitle } from '../src/lib/socialOfferCampaign.ts'

const septemberUtc = new Date('2026-09-14T18:00:00.000Z')

test('nombra el mes vigente usando la zona horaria de la tienda', () => {
  assert.equal(currentOfferMonthLabel(septemberUtc), 'septiembre de 2026')
})

test('construye un tema mensual para toda la categoría y no para un producto', () => {
  assert.equal(
    offerCampaignTitle('protein-offers', septemberUtc),
    'proteínas en oferta del mes de septiembre de 2026 en CHOCHOLAND',
  )
  assert.equal(
    offerCampaignTitle('all-offers', septemberUtc),
    'ofertas y paquetes del mes de septiembre de 2026 en CHOCHOLAND',
  )
})
