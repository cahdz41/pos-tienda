'use client'

// Carrito de "Envíos a todo México". Separado del carrito de la tienda local
// (StoreCartContext) para que nunca se mezclen productos de recoger y de paquetería.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { medir } from '@/lib/medicion'

export const MAX_PIEZAS_POR_PRODUCTO = 20

export interface SaborElegido {
  id: string
  nombre: string
}

export interface NationalCartItem {
  /** Identifica el renglón: el mismo combo con otros sabores va en otro renglón. */
  clave: string
  id: string
  nombre: string
  precio: number
  foto_url: string | null
  participa_envio_gratis: boolean
  cantidad: number
  /** Solo combos: un sabor por cada lugar del combo, en orden. */
  sabores?: SaborElegido[]
  /** Solo combos: lo que el combo trae sin elegir (regalos, accesorios). */
  incluye?: string[]
  cantidad_minima?: number
}

export type NuevoItem = Omit<NationalCartItem, 'cantidad' | 'clave'>

interface NationalCartContextType {
  items: NationalCartItem[]
  piezas: number
  piezasParticipantes: number
  subtotal: number
  hydrated: boolean
  agregar: (item: NuevoItem, cantidad?: number) => void
  cambiarCantidad: (clave: string, cantidad: number) => void
  quitar: (clave: string) => void
  vaciar: () => void
}

const NationalCartContext = createContext<NationalCartContextType | null>(null)
const CART_KEY = 'store_cart_nacional'

export const claveDe = (item: Pick<NationalCartItem, 'id' | 'sabores'>) =>
  item.sabores?.length ? `${item.id}|${item.sabores.map(s => s.id).join(',')}` : item.id

export function NationalCartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<NationalCartItem[]>([])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_KEY)
      // Carritos guardados antes de los combos no traen "clave".
      if (saved) setItems((JSON.parse(saved) as NationalCartItem[]).map(i => ({ ...i, clave: i.clave ?? claveDe(i) })))
    } catch { /* ignore */ }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated) localStorage.setItem(CART_KEY, JSON.stringify(items))
  }, [items, hydrated])

  const agregar = useCallback((nuevo: NuevoItem, cantidad = 1) => {
    const clave = claveDe(nuevo)
    medir('add_to_cart', [{ id: nuevo.id, nombre: nuevo.nombre, precio: nuevo.precio, cantidad: Math.max(cantidad, nuevo.cantidad_minima ?? 1) }])
    setItems(prev => {
      const existente = prev.find(i => i.clave === clave)
      if (existente) {
        return prev.map(i => i.clave === clave ? { ...i, cantidad: Math.min(MAX_PIEZAS_POR_PRODUCTO, i.cantidad + cantidad) } : i)
      }
      const inicial = Math.max(cantidad, nuevo.cantidad_minima ?? 1)
      return [...prev, { ...nuevo, clave, cantidad: Math.min(MAX_PIEZAS_POR_PRODUCTO, inicial) }]
    })
  }, [])

  const cambiarCantidad = useCallback((clave: string, cantidad: number) => {
    setItems(prev => prev.flatMap(i => {
      if (i.clave !== clave) return [i]
      // Debajo del mínimo (p. ej. combos de 10 piezas) el renglón se quita.
      if (cantidad <= 0 || cantidad < (i.cantidad_minima ?? 1)) return []
      return [{ ...i, cantidad: Math.min(MAX_PIEZAS_POR_PRODUCTO, cantidad) }]
    }))
  }, [])

  const quitar = useCallback((clave: string) => setItems(prev => prev.filter(i => i.clave !== clave)), [])
  const vaciar = useCallback(() => setItems([]), [])

  const value = useMemo(() => ({
    items,
    piezas: items.reduce((s, i) => s + i.cantidad, 0),
    piezasParticipantes: items.reduce((s, i) => s + (i.participa_envio_gratis ? i.cantidad : 0), 0),
    subtotal: items.reduce((s, i) => s + i.precio * i.cantidad, 0),
    hydrated,
    agregar,
    cambiarCantidad,
    quitar,
    vaciar,
  }), [items, hydrated, agregar, cambiarCantidad, quitar, vaciar])

  return <NationalCartContext.Provider value={value}>{children}</NationalCartContext.Provider>
}

export function useNationalCart() {
  const ctx = useContext(NationalCartContext)
  if (!ctx) throw new Error('useNationalCart debe usarse dentro de NationalCartProvider')
  return ctx
}
