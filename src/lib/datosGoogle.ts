// Datos estructurados (schema.org) de envío y devoluciones para los productos.
// Google los pide en "Fichas de comerciante" (shippingDetails y hasMerchantReturnPolicy)
// para mostrar el costo de envío y la política en los resultados con precio.
// Todo lo que dice aquí debe coincidir con /tienda/envios y /tienda/devoluciones.
// Funciones puras (tests/datosGoogle.test.mjs).

import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA } from './envioNacional.ts'

/** Envío por paquetería a todo México: $169 por paquete de hasta 5 kg ($100 en combos). */
export function envioNacionalGoogle(esCombo: boolean) {
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: esCombo ? ENVIO_COMBO_COSTO : ENVIO_COSTO_GUIA, currency: 'MXN' },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'MX' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      // Se prepara de lunes a viernes en 1–3 días hábiles; la paquetería tarda de 3 a 8 días hábiles.
      handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 3, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: 3, maxValue: 8, unitCode: 'DAY' },
    },
  }
}

/**
 * Política de devoluciones (ver textosLegales.ts → DEVOLUCIONES): hay que avisar dentro de
 * las 24 horas hábiles siguientes a recibir el pedido; el envío de la devolución lo paga el
 * cliente, salvo producto equivocado, dañado o con defecto.
 */
export function devolucionesGoogle(urlPolitica: string) {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'MX',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 1,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
    merchantReturnLink: urlPolitica,
  }
}
