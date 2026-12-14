import { redirect } from 'next/navigation'

// /tienda/ofertas abre la sección en la tienda (antes daba 404).
export default function Seccion() {
  redirect('/tienda?ver=ofertas')
}
