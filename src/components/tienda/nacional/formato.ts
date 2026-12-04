/** Precio en pesos: 1234.5 -> "$1,234.50". Sin 'use client' para usarlo también en el servidor. */
export const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
