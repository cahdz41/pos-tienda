'use client'

import { useEffect } from 'react'
import { medir, medirCompraUnaVez, type ArticuloMedido } from '@/lib/medicion'

/** Avisa a Analytics/Meta que alguien vio un producto o que se pagó un pedido (desde páginas del servidor). */
export default function MedirEvento({ tipo, articulos, valor, folio }: {
  tipo: 'view_item' | 'purchase'
  articulos: ArticuloMedido[]
  valor?: number
  folio?: string
}) {
  const clave = `${tipo}|${folio ?? ''}|${articulos.map(a => a.id).join(',')}`
  useEffect(() => {
    // Espera un momento a que carguen los scripts de medición.
    const t = window.setTimeout(() => {
      if (tipo === 'purchase' && folio) medirCompraUnaVez(folio, articulos, valor ?? 0)
      else medir(tipo, articulos, { valor })
    }, 1500)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return null
}
