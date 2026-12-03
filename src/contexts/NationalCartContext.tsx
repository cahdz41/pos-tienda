'use client'

// Carrito de "Envíos a todo México". Separado del carrito de la tienda local
// (StoreCartContext) para que nunca se mezclen productos de recoger y de paquetería.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export const MAX_PIEZAS_POR_PRODUCTO = 20

export interface NationalCartItem {
  id: string
  nombre: string
  precio: number
  foto_url: string | null
  participa_envio_gratis: boolean
  cantidad: number
}

interface NationalCartContextType {
  items: NationalCartItem[]
  piezas: number
  piezasParticipantes: number
  subtotal: number
  hydrated: boolean
  agregar: (item: Omit<NationalCartItem, 'cantidad'>) => void
  cambiarCantidad: (id: string, cantidad: number) => void
  quitar: (id: string) => void
  vaciar: () => void
}

const NationalCartContext = createContext<NationalCartContextType | null>(null)
const CART_KEY = 'store_cart_nacional'

export function NationalCartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<NationalCartItem[]>([])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_KEY)
      if (saved) setItems(JSON.parse(saved))
    } catch { /* ignore */ }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated) localStorage.setItem(CART_KEY, JSON.stringify(items))
  }, [items, hydrated])

  const agregar = useCallback((nuevo: Omit<NationalCartItem, 'cantidad'>) => {
    setItems(prev => {
      const existente = prev.find(i => i.id === nuevo.id)
      if (existente) {
        return prev.map(i => i.id === nuevo.id ? { ...i, cantidad: Math.min(MAX_PIEZAS_POR_PRODUCTO, i.cantidad + 1) } : i)
      }
      return [...prev, { ...nuevo, cantidad: 1 }]
    })
  }, [])

  const cambiarCantidad = useCallback((id: string, cantidad: number) => {
    setItems(prev => cantidad <= 0
      ? prev.filter(i => i.id !== id)
      : prev.map(i => i.id === id ? { ...i, cantidad: Math.min(MAX_PIEZAS_POR_PRODUCTO, cantidad) } : i))
  }, [])

  const quitar = useCallback((id: string) => setItems(prev => prev.filter(i => i.id !== id)), [])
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
