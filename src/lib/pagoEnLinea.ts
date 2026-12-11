// Qué procesador cobra los pedidos nacionales en línea, y qué texto se muestra al cliente.
// Funciones puras (se prueban en tests/pagoEnLinea.test.mjs).
//
// Se elige en el servidor con PAGO_EN_LINEA en /var/www/pos-v2/.env.production:
//   PAGO_EN_LINEA=stripe        (predeterminado) cobra con Stripe si STRIPE_SECRET_KEY existe
//   PAGO_EN_LINEA=mercadopago   cobra con Mercado Pago si MP_ACCESS_TOKEN existe
//   PAGO_EN_LINEA=ninguno       sin pago en línea: solo WhatsApp
// Si el elegido no tiene su llave, no hay pago en línea (nunca se cambia solo al otro):
// así Mercado Pago queda listo pero apagado mientras su cuenta esté restringida (dic 2026).

export type Procesador = 'stripe' | 'mercadopago'

type Env = Record<string, string | undefined>

export function procesadorPago(env: Env): Procesador | null {
  const elegido = (env.PAGO_EN_LINEA ?? '').trim().toLowerCase() || 'stripe'
  if (elegido === 'stripe') return env.STRIPE_SECRET_KEY?.trim() ? 'stripe' : null
  if (elegido === 'mercadopago') return env.MP_ACCESS_TOKEN?.trim() ? 'mercadopago' : null
  return null
}

export const NOMBRE_PROCESADOR: Record<Procesador, string> = {
  stripe: 'Stripe',
  mercadopago: 'Mercado Pago',
}

/** Formas de pago que ofrece cada procesador, para los textos de la tienda. */
export const METODOS_PROCESADOR: Record<Procesador, string> = {
  stripe: 'tarjeta de crédito o débito, u OXXO',
  mercadopago: 'tarjeta, OXXO, transferencia o saldo de Mercado Pago',
}

/** El procesador de un pago ya guardado (mp_payment_method = 'stripe:card' para Stripe). */
export function procesadorDelPago(metodo: string | null | undefined): Procesador {
  return metodo?.startsWith('stripe') ? 'stripe' : 'mercadopago'
}
