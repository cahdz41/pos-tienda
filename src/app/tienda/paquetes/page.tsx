import { redirect } from 'next/navigation'

// /tienda/paquetes abre la sección en la tienda (antes daba 404).
export default function Seccion() {
  redirect('/tienda?ver=paquetes')
}
