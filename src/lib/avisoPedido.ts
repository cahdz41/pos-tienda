// Texto del aviso de Telegram cuando un cliente crea un pedido nacional (aún sin pagar).
// Sirve para escribirle por WhatsApp si no termina de pagar. Función pura (tests/avisoPedido.test.mjs).

import type { ModoEntrega } from './envioNacional.ts'

/** Telegram (Markdown) rompe el mensaje con _ * [ ` sueltos: se les quita el significado. */
export const sinMarkdown = (texto: string) => texto.replace(/([_*[\]`])/g, '\\$1')

const pesos = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export function mensajePedidoNuevo(p: {
  folio: number
  nombre: string
  telefono: string
  total: number
  modo: ModoEntrega
  ciudad?: string | null
  estado?: string | null
  piezas: number
  pagoEnLinea: boolean
}): string {
  const entrega = p.modo === 'local_tienda'
    ? 'recoge en tienda'
    : p.modo === 'local_domicilio'
      ? 'a domicilio en Querétaro'
      : `envío a ${[p.ciudad, p.estado].filter(Boolean).join(', ') || 'otro estado'}`
  const tel = p.telefono.replace(/\D/g, '').slice(-10)
  return [
    `🛒 Pedido nuevo *N-${p.folio}* (${sinMarkdown(p.nombre)}) · ${pesos(p.total)}`,
    `${p.piezas} ${p.piezas === 1 ? 'pieza' : 'piezas'} · ${sinMarkdown(entrega)}`,
    p.pagoEnLinea
      ? 'Esperando pago en línea. Si en un rato no paga, escríbele por WhatsApp para ayudarle.'
      : 'Sin pago en línea: escríbele por WhatsApp para pasarle los datos de pago.',
    tel ? `WhatsApp: https://wa.me/52${tel}` : '',
  ].filter(Boolean).join('\n')
}
