'use client'

import { useCallback, useState } from 'react'
import { ENVIO_GRATIS_PIEZAS } from '@/lib/envioNacional'
import type { ProductoNacional } from '@/lib/tsnApi'
import { useNationalCart } from '@/contexts/NationalCartContext'
import ComboSabores from '@/components/tienda/nacional/ComboSabores'
import { BarraCarrito, BotonAgregar } from '@/components/tienda/nacional/NationalCatalog'

/** Botón "Agregar al carrito" de la ficha de un producto (los combos abren la ventana de sabores). */
export default function AgregarFicha({ producto }: { producto: ProductoNacional }) {
  const cart = useNationalCart()
  const [comboAbierto, setComboAbierto] = useState(false)
  const cerrar = useCallback(() => setComboAbierto(false), [])
  const cantidad = cart.items.filter(i => i.id === producto.id).reduce((s, i) => s + i.cantidad, 0)
  const faltan = Math.max(0, ENVIO_GRATIS_PIEZAS - cart.piezasParticipantes)

  const agregar = () => {
    if (producto.es_combo) { setComboAbierto(true); return }
    cart.agregar({
      id: producto.id, nombre: producto.nombre, precio: producto.precio,
      foto_url: producto.foto_url, participa_envio_gratis: producto.participa_envio_gratis,
    })
  }

  return (
    <>
      <BotonAgregar producto={producto} cantidad={cantidad} onClick={agregar} largo />
      {comboAbierto && <ComboSabores producto={producto} onAgregar={cart.agregar} onCerrar={cerrar} />}
      <BarraCarrito piezas={cart.hydrated ? cart.piezas : 0} subtotal={cart.subtotal} faltan={faltan} />
    </>
  )
}
