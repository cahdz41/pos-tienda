'use client'

import { useState } from 'react'

/** "Pagar en línea": crea el cobro en Mercado Pago y manda al cliente a pagar. */
export default function BotonPagoEnLinea({ token, texto = 'Pagar en línea' }: { token: string; texto?: string }) {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
        setError(data.error || 'No pudimos abrir Mercado Pago. Intenta de nuevo o paga por WhatsApp.')
        setAbriendo(false)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('No pudimos abrir Mercado Pago. Revisa tu conexión.')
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
          width: '100%', background: '#009EE3', color: '#FFFFFF', border: 'none', borderRadius: '12px',
          padding: '15px 20px', fontSize: '15.5px', fontWeight: 800, cursor: abriendo ? 'wait' : 'pointer', opacity: abriendo ? 0.7 : 1,
        }}
      >
        {abriendo ? 'Abriendo Mercado Pago…' : `💳 ${texto}`}
      </button>
      <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#6B6B6B', textAlign: 'center' }}>
        Tarjeta de crédito o débito, OXXO, transferencia o saldo de Mercado Pago. Pago seguro por Mercado Pago.
      </p>
      {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: '13px', color: '#B91C1C' }}>{error}</p>}
    </div>
  )
}
