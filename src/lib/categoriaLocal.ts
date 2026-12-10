// Nombre que ve el cliente para una categoría de la tienda local.
// En el POS algunas categorías tienen nombres que suenan a medicamento ("PRE-HORMONALES")
// aunque sean suplementos naturales legales; Mercado Pago revisa la página y los toma
// como productos prohibidos. Aquí solo cambia lo que se muestra: el POS no cambia.
const RENOMBRADAS: Record<string, string> = {
  'PRE-HORMONALES': 'Precursores',
}

export function categoriaVisible(categoria: string | null | undefined): string | null {
  if (!categoria) return null
  return RENOMBRADAS[categoria.trim().toUpperCase()] ?? categoria
}
