'use client'

import { useState } from 'react'
import { METODOS_PROCESADOR, NOMBRE_PROCESADOR, type Procesador } from '@/lib/pagoEnLinea'

const COLOR: Record<Procesador, string> = { stripe: '#635BFF', mercadopago: '#009EE3' }

/** "Pagar en línea": crea el cobro en el procesador activo (Stripe o Mercado Pago) y manda al cliente a pagar. */
export default function BotonPagoEnLinea({ token, procesador, texto = 'Pagar en línea' }: { token: string; procesador: Procesador; texto?: string }) {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nombre = NOMBRE_PROCESADOR[procesador]

  const pagar = async () => {
    setAbriendo(true)
    setError(null)
    try {
      const response = await fetch('/api/store/nacional/pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || typeof data.url !== 'string') {
        setError(data.error || 'No pudimos abrir la página de pago. Intenta de nuevo o paga por WhatsApp.')
        setAbriendo(false)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('No pudimos abrir la página de pago. Revisa tu conexión.')
      setAbriendo(false)
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={pagar}
        disabled={abriendo}
        style={{
          width: '100%', background: COLOR[procesador], color: '#FFFFFF', border: 'none', borderRadius: '12px',
          padding: '15px 20px', fontSize: '15.5px', fontWeight: 800, cursor: abriendo ? 'wait' : 'pointer', opacity: abriendo ? 0.7 : 1,
        }}
      >
        {abriendo ? 'Abriendo la página de pago…' : `💳 ${texto}`}
      </button>
      <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#6B6B6B', textAlign: 'center' }}>
        Paga con {METODOS_PROCESADOR[procesador]}. Pago seguro procesado por {nombre}; nunca vemos los datos de tu tarjeta.
      </p>
      {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: '13px', color: '#B91C1C' }}>{error}</p>}
    </div>
  )
}
