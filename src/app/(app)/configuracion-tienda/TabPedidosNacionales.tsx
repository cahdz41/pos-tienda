'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { openWhatsApp } from '@/lib/whatsapp'
import { EVENTO_PEDIDOS_VISTOS } from '@/components/Sidebar'

type Estado = 'pending_payment' | 'paid' | 'sent_to_tsn' | 'shipped' | 'delivered' | 'cancelled'

interface PedidoNacional {
  id: string
  folio: number
  customer_name: string
  customer_phone: string
  customer_email: string
  shipping: Record<string, string>
  items: { tsn_product_id: string; nombre: string; cantidad: number; precio: number; precio_distribuidor: number; sabores?: { nombre: string }[]; incluye?: string[] }[]
  subtotal: number
  shipping_cost: number
  total: number
  weight_kg: number
  shipping_labels: number
  free_shipping: boolean
  estimated_profit: number | null
  status: Estado
  notes: string | null
  tsn_reference: string | null
  tsn_folio: number | null
  tsn_status: string | null
  tsn_carrier: string | null
  tsn_tracking: string | null
  created_at: string
  // Mercado Pago (pueden no venir si aún no se corre sql/pedidos_nacionales_mercadopago.sql)
  mp_payment_id?: string | null
  mp_status?: string | null
  mp_status_detail?: string | null
  mp_payment_method?: string | null
  mp_amount?: number | null
  owner_seen_at?: string | null
}

const ESTADOS_MP: Record<string, { label: string; color: string }> = {
  approved: { label: 'aprobado', color: '#4CAF50' },
  pending: { label: 'pendiente (OXXO o transferencia sin pagar aún)', color: '#F0B429' },
  in_process: { label: 'en revisión por Mercado Pago', color: '#F0B429' },
  authorized: { label: 'autorizado', color: '#F0B429' },
  rejected: { label: 'rechazado', color: '#FF6B6B' },
  cancelled: { label: 'cancelado', color: '#FF6B6B' },
  refunded: { label: 'DEVUELTO', color: '#FF6B6B' },
  charged_back: { label: 'CONTRACARGO', color: '#FF6B6B' },
}

const ESTADOS: Record<Estado, { label: string; color: string }> = {
  pending_payment: { label: 'Esperando pago', color: '#F0B429' },
  paid:            { label: 'Pagado (falta enviar a TSN)', color: '#FF8A4A' },
  sent_to_tsn:     { label: 'Enviado a TSN', color: '#4A9EFF' },
  shipped:         { label: 'En paquetería', color: '#A78BFA' },
  delivered:       { label: 'Entregado', color: '#4CAF50' },
  cancelled:       { label: 'Cancelado', color: '#FF6B6B' },
}

const FILTROS: { key: 'activos' | Estado | 'todos'; label: string }[] = [
  { key: 'activos', label: 'Activos' },
  { key: 'pending_payment', label: 'Esperando pago' },
  { key: 'paid', label: 'Pagados sin enviar' },
  { key: 'sent_to_tsn', label: 'En TSN' },
  { key: 'todos', label: 'Todos' },
]

const ENTREGAS: Record<string, string> = {
  paqueteria: '📦 Paquetería (TSN envía al cliente)',
  local_domicilio: '🏠 Querétaro a domicilio (tú lo recoges en TSN y lo llevas)',
  local_tienda: '🏪 Querétaro, recoge en tienda (tú lo recoges en TSN)',
}

const fmt = (n: number) => '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fecha = (iso: string) => new Date(iso).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function TabPedidosNacionales() {
  const { accessToken } = useAuth()
  const [pedidos, setPedidos] = useState<PedidoNacional[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<typeof FILTROS[number]['key']>('activos')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // Pedidos que no habías visto: se marcan "NUEVO" mientras estés en esta pantalla.
  const [nuevos, setNuevos] = useState<Set<string>>(() => new Set())

  const cargar = useCallback(async () => {
    if (!accessToken) return
    setError(null)
    try {
      const response = await fetch('/api/store/nacional/admin', { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'No se pudieron cargar los pedidos')
      const lista = data.pedidos as PedidoNacional[]
      setPedidos(lista)
      // Ya los viste: se apaga la alerta roja del menú (los cancelados no cuentan).
      const sinVer = lista.filter(p => p.owner_seen_at === null).map(p => p.id)
      if (sinVer.length) {
        setNuevos(prev => new Set([...Array.from(prev), ...sinVer]))
        await fetch('/api/store/nacional/admin', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ accion: 'vistos', ids: sinVer }),
        }).catch(() => null)
        window.dispatchEvent(new Event(EVENTO_PEDIDOS_VISTOS))
      }
    } catch (e) {
      setPedidos([])
      setError((e as Error).message)
    }
  }, [accessToken])

  useEffect(() => { void cargar() }, [cargar])

  const accion = async (pedido: PedidoNacional, accionNombre: string, confirmacion?: string) => {
    if (confirmacion && !window.confirm(confirmacion)) return
    setOcupado(pedido.id)
    setAviso(null)
    try {
      const response = await fetch('/api/store/nacional/admin', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken ?? ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pedido.id, accion: accionNombre }),
      })
      const data = await response.json().catch(() => ({}))
      if (data.pedido) setPedidos(prev => prev?.map(p => p.id === pedido.id ? data.pedido : p) ?? null)
      if (!response.ok) setAviso(`N-${pedido.folio}: ${data.error || 'No se pudo completar la acción'}`)
      else if (accionNombre === 'pagado' || accionNombre === 'reenviar_tsn') setAviso(`N-${pedido.folio} enviado a TSN (folio ${data.pedido.tsn_folio}).`)
    } catch {
      setAviso('No se pudo conectar. Intenta de nuevo.')
    } finally {
      setOcupado(null)
    }
  }

  const visibles = (pedidos ?? []).filter(p =>
    filtro === 'todos' ? true
      : filtro === 'activos' ? !['delivered', 'cancelled'].includes(p.status)
        : p.status === filtro)

  const boton = (color: string): React.CSSProperties => ({
    padding: '7px 12px', fontSize: 12, fontWeight: 700, borderRadius: 8, cursor: 'pointer',
    background: color, color: '#fff', border: 'none',
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          Pedidos de «Envíos a todo México». Cuando confirmes el pago, presiona <strong>«Confirmar pago y enviar a TSN»</strong>:
          el pedido llega a TSN como pre-pedido con la dirección del cliente.
        </p>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {FILTROS.map(f => (
          <button key={f.key} onClick={() => setFiltro(f.key)} style={{
            padding: '6px 12px', fontSize: 12, borderRadius: 8, cursor: 'pointer',
            background: filtro === f.key ? 'var(--accent)' : 'transparent',
            color: filtro === f.key ? '#000' : 'var(--text-muted)', border: '1px solid var(--border)', fontWeight: 600,
          }}>{f.label}</button>
        ))}
        <button onClick={() => void cargar()} style={{ marginLeft: 'auto', padding: '6px 12px', fontSize: 12, borderRadius: 8, cursor: 'pointer', background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
          Actualizar
        </button>
      </div>

      {aviso && <p role="status" style={{ fontSize: 13, color: '#F0B429', margin: 0 }}>{aviso}</p>}
      {error && <p role="alert" style={{ fontSize: 13, color: '#FF6B6B', margin: 0 }}>{error}</p>}
      {pedidos === null && !error && <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Cargando…</p>}
      {pedidos !== null && visibles.length === 0 && !error && (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No hay pedidos en esta vista.</p>
      )}

      {visibles.map(p => {
        const estado = ESTADOS[p.status]
        const busy = ocupado === p.id
        const s = p.shipping
        const entrega = s.modo_entrega || 'paqueteria'
        const local = entrega !== 'paqueteria'
        return (
          <article key={p.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--bg-card, transparent)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
              <div>
                {nuevos.has(p.id) && (
                  <span style={{ marginRight: 8, fontSize: 11, fontWeight: 800, color: '#fff', background: '#DC2626', borderRadius: 6, padding: '2px 7px' }}>NUEVO</span>
                )}
                <strong style={{ color: 'var(--text)', fontSize: 15 }}>N-{p.folio}</strong>
                <span style={{ marginLeft: 8, fontSize: 12, color: estado.color, fontWeight: 700 }}>{estado.label}</span>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{fecha(p.created_at)}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ color: 'var(--text)' }}>{fmt(p.total)}</strong>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  {local
                    ? <>Entrega {p.free_shipping ? 'gratis' : fmt(p.shipping_cost)} · {p.weight_kg} kg · sin guía</>
                    : <>Envío {p.free_shipping ? 'gratis' : fmt(p.shipping_cost)} · {p.weight_kg} kg · {p.shipping_labels} guía{p.shipping_labels === 1 ? '' : 's'}</>}
                </p>
                {p.estimated_profit !== null && (
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: Number(p.estimated_profit) > 0 ? '#4CAF50' : '#FF6B6B' }}>
                    Ganancia estimada {fmt(p.estimated_profit)}
                  </p>
                )}
              </div>
            </div>

            <ul style={{ margin: '0 0 8px', paddingLeft: 18, fontSize: 12, color: 'var(--text)' }}>
              {p.items.map((i, n) => (
                <li key={`${i.tsn_product_id}-${n}`}>
                  {i.cantidad} × {i.nombre} — {fmt(i.precio)} <span style={{ color: 'var(--text-muted)' }}>(dist. {fmt(i.precio_distribuidor)})</span>
                  {i.sabores?.length ? (
                    <ul style={{ margin: '2px 0 0', paddingLeft: 16, color: 'var(--text-muted)' }}>
                      {i.sabores.map((s, k) => <li key={k}>Sabor: {s.nombre}</li>)}
                      {i.incluye?.map((t, k) => <li key={`inc-${k}`}>Incluye: {t}</li>)}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>

            <p style={{ margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: local ? '#F0B429' : 'var(--text)' }}>{ENTREGAS[entrega] ?? entrega}</p>
            <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text)' }}>{p.customer_name}</strong> · {p.customer_phone} · {p.customer_email}
              {entrega !== 'local_tienda' && <><br />{s.calle} {s.numero_exterior}{s.numero_interior && s.numero_interior !== 'N/A' ? ` int. ${s.numero_interior}` : ''}, {s.colonia}, C.P. {s.codigo_postal}, {s.ciudad}, {s.municipio}, {s.estado}</>}
              {s.referencias ? <><br />Ref.: {s.referencias}</> : null}
              {p.notes ? <><br />Notas: {p.notes}</> : null}
            </p>

            {p.tsn_folio && (
              <p style={{ margin: '0 0 8px', fontSize: 12, color: '#4A9EFF' }}>
                TSN folio {p.tsn_folio} · estado: {p.tsn_status ?? '—'}
                {p.tsn_tracking ? ` · guía ${p.tsn_carrier ?? ''} ${p.tsn_tracking}` : ''}
              </p>
            )}

            {p.mp_status && (
              <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: (ESTADOS_MP[p.mp_status] ?? { color: 'var(--text)' }).color }}>
                💳 Mercado Pago: {(ESTADOS_MP[p.mp_status] ?? { label: p.mp_status }).label}
                {p.mp_payment_method ? ` · ${p.mp_payment_method}` : ''}
                {p.mp_amount != null ? ` · ${fmt(p.mp_amount)}` : ''}
                {p.mp_payment_id ? <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> · operación {p.mp_payment_id}</span> : null}
              </p>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button type="button" style={boton('#16a34a')} disabled={busy}
                onClick={() => openWhatsApp(`52${p.customer_phone}`, `Hola ${p.customer_name}, te escribo de Chocholand por tu pedido N-${p.folio} por ${fmt(p.total)}.`)}>
                WhatsApp al cliente
              </button>
              {p.status === 'pending_payment' && (
                <button type="button" style={boton('#2563eb')} disabled={busy}
                  onClick={() => accion(p, 'pagado', `¿Confirmas que N-${p.folio} ya está pagado (${fmt(p.total)})? Se mandará a TSN como pre-pedido.`)}>
                  {busy ? 'Enviando…' : 'Confirmar pago y enviar a TSN'}
                </button>
              )}
              {p.status === 'paid' && !p.tsn_folio && (
                <button type="button" style={boton('#ea580c')} disabled={busy}
                  onClick={() => accion(p, 'reenviar_tsn', p.tsn_reference ? undefined : `¿Mandar N-${p.folio} a TSN como pre-pedido? Revisa antes los productos y la dirección.`)}>
                  {busy ? 'Enviando…' : p.tsn_reference ? 'Reintentar envío a TSN' : 'Revisado: enviar a TSN'}
                </button>
              )}
              {p.tsn_reference && ['sent_to_tsn', 'shipped'].includes(p.status) && (
                <button type="button" style={boton('#475569')} disabled={busy} onClick={() => accion(p, 'actualizar_tsn')}>
                  Ver estado y guía en TSN
                </button>
              )}
              {['sent_to_tsn', 'shipped'].includes(p.status) && (
                <button type="button" style={boton('#15803d')} disabled={busy}
                  onClick={() => accion(p, 'entregado', `¿Marcar N-${p.folio} como entregado?`)}>
                  Marcar entregado
                </button>
              )}
              {!p.tsn_folio && !['cancelled', 'delivered'].includes(p.status) && (
                <button type="button" style={boton('#7f1d1d')} disabled={busy}
                  onClick={() => accion(p, 'cancelar', p.mp_status === 'approved'
                    ? `N-${p.folio} ya se pagó con Mercado Pago. Si lo cancelas, devuelve el dinero desde tu cuenta de Mercado Pago (operación ${p.mp_payment_id}). ¿Cancelar?`
                    : `¿Cancelar el pedido N-${p.folio}?`)}>
                  Cancelar
                </button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
