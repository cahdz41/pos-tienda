'use client'

import { useEffect, useState } from 'react'
import { cldUrl } from '@/lib/cloudinary'

// Foto grande de la ficha que cambia al elegir otro sabor (fotos por sabor de TSN).
// Los selectores de sabor avisan con elegirFotoSabor(); sin aviso se queda la foto inicial.

const EVENTO = 'tienda:foto-sabor'

export function elegirFotoSabor(productId: string, imageUrl: string | null | undefined) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { productId, imageUrl: imageUrl ?? null } }))
}

export default function ImagenSabor({ productId, inicial, alt }: { productId: string; inicial: string | null; alt: string }) {
  const [url, setUrl] = useState(inicial)

  useEffect(() => {
    const cambiar = (e: Event) => {
      const { productId: id, imageUrl } = (e as CustomEvent<{ productId: string; imageUrl: string | null }>).detail
      if (id === productId && imageUrl) setUrl(imageUrl)
    }
    window.addEventListener(EVENTO, cambiar)
    return () => window.removeEventListener(EVENTO, cambiar)
  }, [productId])

  if (!url) {
    return (
      <span style={{ fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800, fontSize: '120px', color: '#1A1A1A', userSelect: 'none' }}>
        {alt.charAt(0).toUpperCase()}
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={cldUrl(url, { width: 700 })} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '16px' }} />
  )
}
