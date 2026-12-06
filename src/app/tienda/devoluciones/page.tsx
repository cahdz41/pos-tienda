import type { Metadata } from 'next'
import PaginaLegal from '@/components/tienda/PaginaLegal'
import { DEVOLUCIONES } from '@/lib/textosLegales'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: `${DEVOLUCIONES.titulo} — Chocholand`,
  description: DEVOLUCIONES.descripcion,
  alternates: { canonical: `${SITE_URL}${DEVOLUCIONES.ruta}` },
}

export default function Page() {
  return <PaginaLegal texto={DEVOLUCIONES} />
}
