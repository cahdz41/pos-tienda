import type { Metadata } from 'next'
import PaginaLegal from '@/components/tienda/PaginaLegal'
import { TERMINOS } from '@/lib/textosLegales'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: `${TERMINOS.titulo} — Chocholand`,
  description: TERMINOS.descripcion,
  alternates: { canonical: `${SITE_URL}${TERMINOS.ruta}` },
}

export default function Page() {
  return <PaginaLegal texto={TERMINOS} />
}
