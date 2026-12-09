'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Fila deslizable con flechas ‹ › (avanzan lo que se ve en pantalla). Las tarjetas vienen del servidor. */
export default function CarruselCombos({ children }: { children: React.ReactNode }) {
  const fila = useRef<HTMLUListElement>(null)
  const [puedeAtras, setPuedeAtras] = useState(false)
  const [puedeAdelante, setPuedeAdelante] = useState(true)

  const revisar = useCallback(() => {
    const el = fila.current
    if (!el) return
    setPuedeAtras(el.scrollLeft > 4)
    setPuedeAdelante(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    revisar()
    window.addEventListener('resize', revisar)
    return () => window.removeEventListener('resize', revisar)
  }, [revisar])

  const mover = (dir: 1 | -1) => {
    const el = fila.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(200, el.clientWidth * 0.9), behavior: 'smooth' })
  }

  return (
    <div className="nx-carrusel">
      <button type="button" className="nx-flecha nx-flecha-izq" onClick={() => mover(-1)} disabled={!puedeAtras} aria-label="Combos anteriores">‹</button>
      <ul ref={fila} className="nx-combos-fila" onScroll={revisar}>{children}</ul>
      <button type="button" className="nx-flecha nx-flecha-der" onClick={() => mover(1)} disabled={!puedeAdelante} aria-label="Más combos">›</button>
    </div>
  )
}
