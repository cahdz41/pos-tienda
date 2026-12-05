'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { openWhatsApp } from '@/lib/whatsapp'
import { EVENTO_PEDIDOS_VISTOS } from '@/components/Sidebar'
import { pendienteDelDueno } from '@/lib/flujoTsn'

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
  // Flujo con TSN (sql/pedidos_nacionales_tsn_flujo.sql)
  tsn_folio_odoo?: string | null
  tsn_cotizado_at?: string | null
  tsn_cotizacion_path?: string | null
  tsn_cotizacion_aprobada_at?: string | null
  comprobante_path?: string | null
  comprobante_subido_at?: string | null
  comprobante_enviado_at?: string | null
  tsn_pago_validado_at?: string | null
  tsn_guias?: { paqueteria: string; numero: string }[] | null
  tsn_entregado_at?: string | null
  tsn_recogio?: string | null
}

const ESTADOS_TSN: Record<string, { label: string; color: string }> = {
  nuevo: { label: 'Recibido, falta cotizar', color: '#4A9EFF' },
  cotizado: { label: 'Cotizado', color: '#F0B429' },
  pagado: { label: 'Pago validado', color: '#4CAF50' },
  enviado: { label: 'Enviado', color: '#A78BFA' },
  entregado: { label: 'Entregado en TSN', color: '#2DD4BF' },
  cancelado: { label: 'Cancelado por TSN', color: '#FF6B6B' },
}

const ACEPTA = 'image/jpeg,image/png,image/webp,application/pdf'
const MAX_BYTES = 4 * 1024 * 1024

/** Fotos grandes del celular: se reducen a JPG de máx. 2000 px antes de subir. PDF tal cual. */
async function prepararArchivo(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/') || archivo.size <= 1_500_000) return archivo
  try {
    const bitmap = await createImageBitmap(archivo)
    const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * escala)
    canvas.height = Math.round(bitmap.height * escala)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob && blob.size < archivo.size ? new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : archivo
  } catch {
    return archivo
  }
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
  // Ventana «enviar a TSN» (con comprobante opcional).
  const [enviando, setEnviando] = useState<{ pedido: PedidoNacional; accion: 'pagado' | 'reenviar_tsn' } | null>(null)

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

  const reemplazar = (pedido: PedidoNacional) => setPedidos(prev => prev?.map(p => p.id === pedido.id ? pedido : p) ?? null)

  /** Guarda el comprobante aquí y, si el pedido ya está en TSN, se lo manda. */
  const subirComprobante = async (pedido: PedidoNacional, original: File): Promise<boolean> => {
    if (!ACEPTA.split(',').includes(original.type)) { setAviso('Solo fotos JPG, PNG, WEBP o PDF.'); return false }
    setOcupado(pedido.id)
    setAviso(null)
    try {
      const archivo = await prepararArchivo(original)
      if (archivo.size > MAX_BYTES) { setAviso('El archivo pesa más de 4 MB.'); return false }
      const form = new FormData()
      form.set('id', pedido.id)
      form.set('archivo', archivo)
      const response = await fetch('/api/store/nacional/admin/comprobante', {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken ?? ''}` }, body: form,
      })
      const data = await response.json().catch(() => ({}))
      if (data.pedido) reemplazar(data.pedido)
      if (!response.ok) { setAviso(`N-${pedido.folio}: ${data.error || 'No se pudo subir el comprobante'}`); return Boolean(data.pedido) }
      setAviso(data.pedido?.comprobante_enviado_at ? `N-${pedido.folio}: comprobante guardado y enviado a TSN.` : `N-${pedido.folio}: comprobante guardado.`)
      return true
    } catch {
      setAviso('No se pudo conectar. Intenta de nuevo.')
      return false
    } finally {
      setOcupado(null)
    }
  }

  const verArchivo = async (pedido: PedidoNacional, tipo: 'comprobante' | 'cotizacion') => {
    const ventana = window.open('', '_blank')
    try {
      const response = await fetch(`/api/store/nacional/admin/archivo?id=${pedido.id}&tipo=${tipo}`, { headers: { Authorization: `Bearer ${accessToken ?? ''}` }, cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.url) throw new Error(data.error || 'No se pudo abrir el archivo')
      if (ventana) ventana.location.href = data.url
      else window.location.href = data.url
    } catch (e) {
      ventana?.close()
      setAviso((e as Error).message)
    }
  }

  const confirmarEnvio = async (archivo: File | null) => {
    if (!enviando) return
    const { pedido, accion: nombre } = enviando
    setEnviando(null)
    if (archivo && !(await subirComprobante(pedido, archivo))) return
    await accion(pedido, nombre)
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

      {enviando && <VentanaEnviar pedido={enviando.pedido} onCancelar={() => setEnviando(null)} onEnviar={archivo => void confirmarEnvio(archivo)} />}

      {aviso && <p role="status" style={{ fontSize: 13, color: '#F0B429', margin: 0 }}>{aviso}</p>}
      {error && <p role="alert" style={{ fontSize: 13, color: '#FF6B6B', margin: 0 }}>{error}</p>}
      {pedidos === null && !error && <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Cargando…</p>}
      {pedidos !== null && visibles.length === 0 && !error && (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No hay pedidos en esta vista.</p>
      )}

      {visibles.map(p => {
        const busy = ocupado === p.id
        const s = p.shipping
        const entrega = s.modo_entrega || 'paqueteria'
        const local = entrega !== 'paqueteria'
        const estado = p.status === 'shipped' && local ? { label: 'Recogido en TSN (falta entregar al cliente)', color: '#A78BFA' } : ESTADOS[p.status]
        const pendiente = pendienteDelDueno(p)
        return (
          <article key={p.id} style={{ border: pendiente ? '2px solid #F0B429' : '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--bg-card, transparent)' }}>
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
              <SeccionTsn
                p={p}
                busy={busy}
                pendiente={pendiente}
                onAprobar={() => accion(p, 'aprobar_cotizacion', `¿La cotización de TSN (Odoo ${p.tsn_folio_odoo}) coincide con lo que pidió el cliente? Al aprobarla, TSN tiene luz verde.`)}
                onComprobante={archivo => subirComprobante(p, archivo)}
                onVer={tipo => verArchivo(p, tipo)}
              />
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
                  onClick={() => setEnviando({ pedido: p, accion: 'pagado' })}>
                  {busy ? 'Enviando…' : 'Confirmar pago y enviar a TSN'}
                </button>
              )}
              {p.status === 'paid' && !p.tsn_folio && (
                <button type="button" style={boton('#ea580c')} disabled={busy}
                  onClick={() => p.tsn_reference ? accion(p, 'reenviar_tsn') : setEnviando({ pedido: p, accion: 'reenviar_tsn' })}>
                  {busy ? 'Enviando…' : p.tsn_reference ? 'Reintentar envío a TSN' : 'Revisado: enviar a TSN'}
                </button>
              )}
              {p.tsn_reference && ['sent_to_tsn', 'shipped'].includes(p.status) && (
                <button type="button" style={boton('#475569')} disabled={busy} onClick={() => accion(p, 'actualizar_tsn')}>
                  Actualizar TSN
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

const caja: React.CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, padding: 10, margin: '0 0 8px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }
const botonChico = (color: string): React.CSSProperties => ({
  padding: '5px 10px', fontSize: 12, fontWeight: 700, borderRadius: 8, cursor: 'pointer', background: color, color: '#fff', border: 'none',
})

/** Elegir archivo con un botón (input escondido). */
function BotonArchivo({ texto, color, disabled, onArchivo }: { texto: string; color: string; disabled?: boolean; onArchivo: (f: File) => void }) {
  return (
    <label style={{ ...botonChico(color), display: 'inline-block', opacity: disabled ? 0.5 : 1 }}>
      <input type="file" accept={ACEPTA} disabled={disabled} style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onArchivo(f) }} />
      {texto}
    </label>
  )
}

function SeccionTsn({ p, busy, pendiente, onAprobar, onComprobante, onVer }: {
  p: PedidoNacional
  busy: boolean
  pendiente: ReturnType<typeof pendienteDelDueno>
  onAprobar: () => void
  onComprobante: (f: File) => void
  onVer: (tipo: 'comprobante' | 'cotizacion') => void
}) {
  const est = ESTADOS_TSN[p.tsn_status ?? ''] ?? { label: p.tsn_status ?? '—', color: 'var(--text)' }
  const pagoAbierto = !p.tsn_pago_validado_at && (p.tsn_status === 'nuevo' || p.tsn_status === 'cotizado')
  const guias = p.tsn_guias?.length ? p.tsn_guias : p.tsn_tracking ? [{ paqueteria: p.tsn_carrier ?? '', numero: p.tsn_tracking }] : []
  return (
    <div style={caja}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <strong style={{ color: '#4A9EFF' }}>TSN folio {p.tsn_folio}</strong>
        <span style={{ fontWeight: 700, color: est.color }}>{est.label}</span>
      </div>

      {/* Cotización de Odoo */}
      {p.tsn_folio_odoo ? (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ color: 'var(--text)' }}>Cotización Odoo <strong>{p.tsn_folio_odoo}</strong></span>
          {p.tsn_cotizacion_path && (
            <button type="button" style={botonChico('#475569')} onClick={() => onVer('cotizacion')}>Ver cotización</button>
          )}
          {p.tsn_cotizacion_aprobada_at
            ? <span style={{ color: '#4CAF50', fontWeight: 700 }}>✅ Aprobada</span>
            : p.tsn_status === 'cotizado' && (
              <button type="button" style={botonChico('#ca8a04')} disabled={busy} onClick={onAprobar}>Aprobar cotización</button>
            )}
        </div>
      ) : p.tsn_status === 'nuevo' ? (
        <span style={{ color: 'var(--text-muted)' }}>⏳ TSN está revisando existencias para hacer la cotización.</span>
      ) : null}
      {pendiente === 'aprobar_cotizacion' && (
        <span style={{ color: '#F0B429', fontWeight: 700 }}>👉 Revisa que la cotización coincida con lo que pidió el cliente y apruébala.</span>
      )}

      {/* Comprobante de tu pago a TSN */}
      {(pagoAbierto || p.comprobante_path) && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {p.comprobante_path ? (
            <>
              <span style={{ color: p.comprobante_enviado_at ? '#4CAF50' : '#F0B429', fontWeight: 700 }}>
                {p.comprobante_enviado_at ? '📎 Comprobante enviado a TSN' : '📎 Comprobante guardado, falta que llegue a TSN'}
              </span>
              <button type="button" style={botonChico('#475569')} onClick={() => onVer('comprobante')}>Ver</button>
              {pagoAbierto && <BotonArchivo texto="Cambiar" color="#64748b" disabled={busy} onArchivo={onComprobante} />}
            </>
          ) : (
            <>
              <span style={{ color: '#FF6B6B', fontWeight: 800 }}>🔴 Falta comprobante de pago a TSN</span>
              <BotonArchivo texto="Subir comprobante" color="#dc2626" disabled={busy} onArchivo={onComprobante} />
            </>
          )}
        </div>
      )}

      {p.tsn_pago_validado_at && <span style={{ color: '#4CAF50', fontWeight: 700 }}>✅ TSN validó tu pago</span>}

      {guias.length > 0 && (
        <div style={{ color: 'var(--text)' }}>
          🚚 {guias.map((g, i) => <span key={i}>{i > 0 ? ' · ' : ''}{g.paqueteria} <strong style={{ fontFamily: 'monospace' }}>{g.numero}</strong></span>)}
        </div>
      )}
      {p.tsn_entregado_at && (
        <span style={{ color: '#2DD4BF', fontWeight: 700 }}>🏬 Entregado en TSN{p.tsn_recogio ? ` a ${p.tsn_recogio}` : ''} · {fecha(p.tsn_entregado_at)}</span>
      )}
    </div>
  )
}

/** Confirmar pago y mandar a TSN, con el comprobante de tu pago a TSN (opcional: se puede subir después). */
function VentanaEnviar({ pedido, onCancelar, onEnviar }: { pedido: PedidoNacional; onCancelar: () => void; onEnviar: (archivo: File | null) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null)
  const yaPagado = pedido.status !== 'pending_payment'
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-enviar-tsn"
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: 'var(--bg-card, #1a1a1a)', border: '1px solid var(--border)', borderRadius: 14, padding: 18, maxWidth: 440, width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 id="titulo-enviar-tsn" style={{ margin: 0, fontSize: 16, color: 'var(--text)' }}>
          {yaPagado ? `Mandar N-${pedido.folio} a TSN` : `Confirmar pago de N-${pedido.folio} y mandarlo a TSN`}
        </h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {yaPagado ? 'Revisa antes los productos y la dirección.' : <>Confirmas que el cliente ya pagó <strong style={{ color: 'var(--text)' }}>{fmt(pedido.total)}</strong>.</>}{' '}
          TSN recibe el pedido, revisa existencias y te manda la cotización de Odoo para que la apruebes.
        </p>
        <label style={{ fontSize: 13, color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong>Comprobante de tu pago a TSN (opcional)</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Foto o PDF de tu transferencia a TSN. Si aún no pagas, súbelo después: TSN no valida el pago sin él.</span>
          <input type="file" accept={ACEPTA} onChange={e => setArchivo(e.target.files?.[0] ?? null)} style={{ fontSize: 12 }} />
        </label>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={onCancelar} style={{ padding: '8px 14px', fontSize: 13, borderRadius: 8, cursor: 'pointer', background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>Cancelar</button>
          <button type="button" onClick={() => onEnviar(archivo)} style={{ padding: '8px 14px', fontSize: 13, fontWeight: 700, borderRadius: 8, cursor: 'pointer', background: '#2563eb', color: '#fff', border: 'none' }}>
            {archivo ? 'Enviar a TSN con comprobante' : 'Enviar a TSN (comprobante después)'}
          </button>
        </div>
      </div>
    </div>
  )
}
