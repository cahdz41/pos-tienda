'use client'

// Detalle de una compra, abierto desde el Estado de cuenta del cliente (encima de esa
// ventana, sin salir de ella). Mismos datos que el panel de detalle de Ventas.

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

interface Linea {
  id: string
  nombre: string
  sabor: string | null
  cantidad: number
  precio: number
  subtotal: number
}

interface Compra {
  id: string
  total: number
  payment_method: string
  status: string
  created_at: string
  cajero: string
  notas: string | null
  lineas: Linea[]
}

const METODO: Record<string, string> = {
  credit: 'Crédito', cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Mixto',
}

function fmt(n: number) {
  return '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fecha(iso: string) {
  return new Date(iso).toLocaleString('es-MX', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

interface Props {
  saleId: string
  onClose: () => void
}

export default function DetalleCompraModal({ saleId, onClose }: Props) {
  const [compra, setCompra] = useState<Compra | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    ;(async () => {
      const supabase = createClient()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = supabase as any
      const [{ data: venta, error: e1 }, { data: items, error: e2 }] = await Promise.all([
        db.from('sales')
          .select('id, total, payment_method, status, created_at, cashier_id, notes')
          .eq('id', saleId).single(),
        db.from('sale_items')
          .select('id, quantity, unit_price, subtotal, product_variants(flavor, products(name))')
          .eq('sale_id', saleId),
      ])
      if (cancelado) return
      if (e1 || !venta) { setError('No se pudo abrir esta compra.'); return }
      if (e2) { setError('No se pudieron leer los productos de esta compra.'); return }
      const { data: perfil } = venta.cashier_id
        ? await db.from('profiles').select('name').eq('id', venta.cashier_id).maybeSingle()
        : { data: null }
      if (cancelado) return
      setCompra({
        id: venta.id,
        total: venta.total,
        payment_method: venta.payment_method,
        status: venta.status,
        created_at: venta.created_at,
        cajero: perfil?.name ?? 'Desconocido',
        notas: venta.notes ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        lineas: (items ?? []).map((i: any) => ({
          id: i.id,
          nombre: i.product_variants?.products?.name ?? 'Sin nombre',
          sabor: i.product_variants?.flavor ?? null,
          cantidad: i.quantity,
          precio: i.unit_price,
          subtotal: i.subtotal,
        })),
      })
    })()
    return () => { cancelado = true }
  }, [saleId])

  // Esc cierra solo esta ventana (el estado de cuenta queda abierto debajo).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', alTeclear, true)
    return () => window.removeEventListener('keydown', alTeclear, true)
  }, [onClose])

  const piezas = compra?.lineas.reduce((n, l) => n + Number(l.cantidad), 0) ?? 0

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md rounded-2xl flex flex-col"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', maxHeight: '85vh' }}>

        <div className="flex items-center justify-between px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <p className="text-base font-bold" style={{ color: 'var(--text)' }}>
              Compra · Ticket #{saleId.slice(-6).toUpperCase()}
            </p>
            {compra && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {fecha(compra.created_at)} · {compra.cajero}
              </p>
            )}
          </div>
          <button onClick={onClose} style={{ color: 'var(--text-muted)', fontSize: '20px', lineHeight: 1 }}>×</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {error ? (
            <p className="text-sm text-center py-8" style={{ color: '#FF6B6B' }}>{error}</p>
          ) : !compra ? (
            <div className="flex items-center justify-center py-10">
              <div className="w-6 h-6 rounded-full border-2 animate-spin"
                style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }} />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-1 rounded-full font-semibold"
                  style={{
                    background: compra.status === 'completed' ? '#052e16' : '#2D1010',
                    color: compra.status === 'completed' ? '#4ade80' : '#FF6B6B',
                  }}>
                  {compra.status === 'completed' ? 'Completada' : 'Anulada'}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {METODO[compra.payment_method] ?? compra.payment_method} · {piezas} pieza{piezas === 1 ? '' : 's'}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {compra.lineas.length === 0 && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Esta compra no tiene productos registrados.</p>
                )}
                {compra.lineas.map(l => (
                  <div key={l.id} className="flex items-center justify-between py-2 px-3 rounded-lg"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium" style={{ color: 'var(--text)' }}>
                        {l.nombre}{l.sabor ? ` — ${l.sabor}` : ''}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {l.cantidad} × {fmt(l.precio)}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold ml-2 shrink-0" style={{ color: 'var(--text)' }}>
                      {fmt(l.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              {compra.notas && (
                <div className="rounded-xl p-3" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>Notas</p>
                  <p className="text-xs" style={{ color: 'var(--text)', fontStyle: 'italic' }}>{compra.notas}</p>
                </div>
              )}

              <div className="flex justify-between text-sm rounded-xl p-3"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <span className="font-bold" style={{ color: 'var(--text)' }}>Total</span>
                <span className="font-black font-mono" style={{ color: 'var(--accent)' }}>{fmt(compra.total)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
