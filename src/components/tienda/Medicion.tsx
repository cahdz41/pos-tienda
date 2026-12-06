'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { GA_ID, META_PIXEL_ID } from '@/lib/medicion'

/**
 * Carga Google Analytics 4 y el píxel de Meta solo en la tienda (nunca en el POS).
 * Sin las variables NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_META_PIXEL_ID no carga nada.
 */
export default function Medicion() {
  const ruta = usePathname()
  const primera = useRef(true)

  // El píxel de Meta no cuenta solo los cambios de página dentro de la tienda: lo avisamos aquí.
  // (Google Analytics sí los cuenta solo.)
  useEffect(() => {
    if (primera.current) { primera.current = false; return }
    const fbq = (window as Window & { fbq?: (...a: unknown[]) => void }).fbq
    fbq?.('track', 'PageView')
  }, [ruta])

  return (
    <>
      {GA_ID && /^G-[A-Z0-9]+$/.test(GA_ID) && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${GA_ID}');`}
          </Script>
        </>
      )}
      {META_PIXEL_ID && /^\d{5,20}$/.test(META_PIXEL_ID) && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${META_PIXEL_ID}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  )
}
