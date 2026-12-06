import type { Metadata } from 'next'
import PaginaLegal from '@/components/tienda/PaginaLegal'
import { PRIVACIDAD } from '@/lib/textosLegales'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: `${PRIVACIDAD.titulo} — Chocholand`,
  description: PRIVACIDAD.descripcion,
  alternates: { canonical: `${SITE_URL}${PRIVACIDAD.ruta}` },
}

export default function Page() {
  return <PaginaLegal texto={PRIVACIDAD} />
}
