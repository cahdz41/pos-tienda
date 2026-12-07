// Páginas por categoría del catálogo nacional: /tienda/nacional/c/<slug>.
// Funciones puras: se prueban en tests/categoriasNacional.test.mjs.

import { slugProducto } from './productoNacionalUrl.ts'
import { ordenCategoria } from './categoriasChocholand.ts'

export const slugCategoria = (categoria: string) => slugProducto(categoria)
export const urlCategoriaNacional = (categoria: string) => `/tienda/nacional/c/${slugCategoria(categoria)}`

/**
 * Mínimo de productos para que una categoría tenga su propia página.
 * Las categorías ya son las 18 fijas de chocholand, así que basta con que tenga uno.
 */
export const MIN_PRODUCTOS_CATEGORIA = 1

/** Categorías con su número de productos, en el orden fijo de chocholand (agrupadas por slug). */
export function categoriasDe(productos: { categoria: string | null }[]): { nombre: string; slug: string; cuantos: number }[] {
  const grupos = new Map<string, Map<string, number>>()
  for (const p of productos) {
    const c = p.categoria?.trim()
    const slug = c ? slugCategoria(c) : ''
    if (!slug) continue
    const nombres = grupos.get(slug) ?? new Map<string, number>()
    nombres.set(c!, (nombres.get(c!) ?? 0) + 1)
    grupos.set(slug, nombres)
  }
  return [...grupos]
    .map(([slug, nombres]) => ({ slug, nombre: masRepetido(nombres), cuantos: [...nombres.values()].reduce((a, b) => a + b, 0) }))
    .filter(c => c.cuantos >= MIN_PRODUCTOS_CATEGORIA)
    .sort((a, b) => ordenCategoria(a.nombre) - ordenCategoria(b.nombre) || b.cuantos - a.cuantos || a.nombre.localeCompare(b.nombre, 'es'))
}

const masRepetido = (veces: Map<string, number>) => [...veces].sort((a, b) => b[1] - a[1])[0][0]

/** Busca la categoría que corresponde a un slug (si dos se escriben igual, se juntan). */
export function categoriaPorSlug<T extends { categoria: string | null }>(productos: T[], slug: string): { nombre: string; productos: T[] } | null {
  const dentro = productos.filter(p => p.categoria && slugCategoria(p.categoria.trim()) === slug)
  if (dentro.length < MIN_PRODUCTOS_CATEGORIA) return null
  // El nombre que más se repite es el que mostramos.
  const veces = new Map<string, number>()
  for (const p of dentro) veces.set(p.categoria!.trim(), (veces.get(p.categoria!.trim()) ?? 0) + 1)
  return { nombre: masRepetido(veces), productos: dentro }
}
