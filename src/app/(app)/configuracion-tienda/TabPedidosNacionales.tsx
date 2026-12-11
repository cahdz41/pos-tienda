'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { openWhatsApp } from '@/lib/whatsapp'
import { EVENTO_PEDIDOS_VISTOS } from '@/components/Sidebar'
import { pasosDelPedido, siguientePaso } from '@/lib/flujoTsn'
import { NOMBRE_PROCESADOR, procesadorDelPago } from '@/lib/pagoEnLinea'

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
  // Mercado Pago (sql/pedidos_nacionales_mercadopago.sql)
  mp_payment_id?: string | null
  mp_status?: string | null
  mp_status_detail?: string | null
  mp_payment_method?: string | null
  mp_amount?: number | null
  owner_seen_at?: string | null
  // Flujo con TSN (sql/pedidos_nacionales_tsn_flujo.sql y _comprobante_nota.sql)
  tsn_folio_odoo?: string | null
  tsn_cotizado_at?: string | null
  tsn_cotizacion_path?: string | null
  tsn_cotizacion_aprobada_at?: string | null
  comprobante_path?: string | null
  comprobante_nota?: string | null
  comprobante_subido_at?: string | null
  comprobante_enviado_at?: string | null
  tsn_pago_validado_at?: string | null
  tsn_guias?: { paqueteria: string; numero: string }[] | null
  tsn_entregado_at?: string | null
  tsn_recogio?: string | null
}

const ESTADOS_MP: Record<string, { label: string; color: string }> = {
  approved: { label: 'aprobado', color: '#4ade80' },
  pending: { label: 'pendiente (OXXO o transferencia sin pagar aún)', color: '#F0B429' },
  in_process: { label: 'en revisión', color: '#F0B429' },
  authorized: { label: 'autorizado', color: '#F0B429' },
  rejected: { label: 'rechazado', color: '#FF6B6B' },
  cancelled: { label: 'cancelado', color: '#FF6B6B' },
  refunded: { label: 'DEVUELTO', color: '#FF6B6B' },
  charged_back: { label: 'CONTRACARGO', color: '#FF6B6B' },
}

// Color sólido por estado (etiqueta y franja izquierda de la tarjeta).
const ESTADOS: Record<Estado, { label: string; color: string }> = {
  pending_payment: { label: 'Esperando pago', color: '#d97706' },
  paid:            { label: 'Pagado, falta enviar a TSN', color: '#ea580c' },
  sent_to_tsn:     { label: 'En proceso con TSN', color: '#2563eb' },
  shipped:         { label: 'En camino', color: '#7c3aed' },
  delivered:       { label: 'Entregado', color: '#16a34a' },
  cancelled:       { label: 'Cancelado', color: '#6b7280' },
}

const ESTADOS_TSN: Record<string, string> = {
  nuevo: 'Recibido, falta cotizar',
  cotizado: 'Cotizado',
  pagado: 'Pago validado',
  enviado: 'Enviado',
  entregado: 'Entregado en TSN',
  cancelado: 'Cancelado por TSN',
}

type Filtro = 'te_toca' | 'activos' | Estado | 'todos'
const FILTROS: { key: Filtro; label: string }[] = [
  { key: 'te_toca', label: '👉 Te toca' },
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

const VERDE = '#22c55e'
const AMBAR = '#F0B429'
const AZUL = '#4A9EFF'
const ROJO = '#FF6B6B'

const ACEPTA = 'image/jpeg,image/png,image/webp,application/pdf'
const MAX_BYTES = 4 * 1024 * 1024

const fmt = (n: number) => '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fecha = (iso: string) => new Date(iso).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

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

const boton = (color: string, deshabilitado = false): React.CSSProperties => ({
  padding: '8px 14px', fontSize: 13, fontWeight: 700, borderRadius: 8, cursor: deshabilitado ? 'not-allowed' : 'pointer',
  background: color, color: '#fff', border: 'none', opacity: deshabilitado ? 0.45 : 1,
})
const botonSecundario: React.CSSProperties = {
  padding: '7px 12px', fontSize: 12, fontWeight: 600, borderRadius: 8, cursor: 'pointer',
  background: 'transparent', color: 'var(--text)', border: '1px solid var(--border)',
}

export default function TabPedidosNacionales() {
  const { accessToken } = useAuth()
  const [pedidos, setPedidos] = useState<PedidoNacional[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('activos')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; ok: boolean } | null>(null)
  // Pedidos que no habías visto: se marcan "NUEVO" mientras estés en esta pantalla.
  const [nuevos, setNuevos] = useState<Set<string>>(() => new Set())
  // Tarjetas abiertas o cerradas a mano (si no, se abren solas las que te tocan).
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  // Cotizaciones que ya abriste: hasta entonces no se puede aprobar.
  const [cotizacionesVistas, setCotizacionesVistas] = useState<Set<string>>(() => new Set())
  // Ventana «enviar a TSN» (con comprobante opcional).
  const [enviando, setEnviando] = useState<{ pedido: PedidoNacional; accion: 'pagado' | 'reenviar_tsn' } | null>(null)

  const autorizacion = { Authorization: `Bearer ${accessToken ?? ''}` }

  const cargar = useCallback(async () => {
    if (!accessToken) return
    setError(null)
    try {
      const response = await fetch('/api/store/nacional/admin', { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'No se pudieron cargar los pedidos')
      const lista = data.pedidos as PedidoNacional[]
      setPedidos(lista)
      // Ya los viste: se apaga la alerta roja del menú.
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

  const reemplazar = (pedido: PedidoNacional) => setPedidos(prev => prev?.map(p => p.id === pedido.id ? pedido : p) ?? null)

  const accion = async (pedido: PedidoNacional, nombre: string, extra: Record<string, unknown> = {}, confirmacion?: string): Promise<boolean> => {
    if (confirmacion && !window.confirm(confirmacion)) return false
    setOcupado(pedido.id)
    setAviso(null)
    try {
      const response = await fetch('/api/store/nacional/admin', {
        method: 'PATCH',
        headers: { ...autorizacion, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pedido.id, accion: nombre, ...extra }),
      })
      const data = await response.json().catch(() => ({}))
      if (data.pedido) reemplazar(data.pedido)
      if (!response.ok) {
        setAviso({ texto: `N-${pedido.folio}: ${data.error || 'No se pudo completar la acción'}`, ok: false })
        return false
      }
      const mensajes: Record<string, string> = {
        pagado: `N-${pedido.folio} enviado a TSN (folio ${data.pedido?.tsn_folio}).`,
        reenviar_tsn: `N-${pedido.folio} enviado a TSN (folio ${data.pedido?.tsn_folio}).`,
        aprobar_cotizacion: `N-${pedido.folio}: aprobaste la cotización. TSN ya tiene luz verde.`,
        enviar_comprobante: `N-${pedido.folio}: comprobante enviado a TSN.`,
        actualizar_tsn: `N-${pedido.folio}: actualizado con lo último de TSN.`,
        entregado: `N-${pedido.folio} marcado como entregado.`,
      }
      if (mensajes[nombre]) setAviso({ texto: mensajes[nombre], ok: true })
      return true
    } catch {
      setAviso({ texto: 'No se pudo conectar. Intenta de nuevo.', ok: false })
      return false
    } finally {
      setOcupado(null)
    }
  }

  /** Guarda aquí el comprobante (y su nota). No lo manda a TSN. */
  const adjuntarComprobante = async (pedido: PedidoNacional, original: File, nota: string): Promise<boolean> => {
    if (!ACEPTA.split(',').includes(original.type)) { setAviso({ texto: 'Solo fotos JPG, PNG, WEBP o PDF.', ok: false }); return false }
    setOcupado(pedido.id)
    setAviso(null)
    try {
      const archivo = await prepararArchivo(original)
      if (archivo.size > MAX_BYTES) { setAviso({ texto: 'El archivo pesa más de 4 MB.', ok: false }); return false }
      const form = new FormData()
      form.set('id', pedido.id)
      form.set('archivo', archivo)
      form.set('nota', nota)
      const response = await fetch('/api/store/nacional/admin/comprobante', { method: 'POST', headers: autorizacion, body: form })
      const data = await response.json().catch(() => ({}))
      if (data.pedido) reemplazar(data.pedido)
      if (!response.ok) { setAviso({ texto: `N-${pedido.folio}: ${data.error || 'No se pudo guardar el comprobante'}`, ok: false }); return false }
      return true
    } catch {
      setAviso({ texto: 'No se pudo conectar. Intenta de nuevo.', ok: false })
      return false
    } finally {
      setOcupado(null)
    }
  }

  /** Adjuntar (si eligió archivo) y mandar el comprobante a TSN. */
  const enviarComprobante = async (pedido: PedidoNacional, archivo: File | null, nota: string) => {
    if (archivo && !(await adjuntarComprobante(pedido, archivo, nota))) return false
    return accion(pedido, 'enviar_comprobante', { nota })
  }

  const verArchivo = async (pedido: PedidoNacional, tipo: 'comprobante' | 'cotizacion') => {
    const ventana = window.open('', '_blank')
    try {
      const response = await fetch(`/api/store/nacional/admin/archivo?id=${pedido.id}&tipo=${tipo}`, { headers: autorizacion, cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      // Si no se pudo abrir, «Aprobar» sigue apagado: no se aprueba lo que no se ha visto.
      if (!response.ok || !data.url) throw new Error(`N-${pedido.folio}: no se pudo abrir ${tipo === 'cotizacion' ? 'la cotización' : 'el comprobante'}. ${data.error || ''}`.trim())
      if (ventana) ventana.location.href = data.url
      else window.location.href = data.url
      if (tipo === 'cotizacion') setCotizacionesVistas(prev => new Set(prev).add(pedido.id))
    } catch (e) {
      ventana?.close()
      setAviso({ texto: (e as Error).message, ok: false })
    }
  }

  const confirmarEnvio = async (archivo: File | null, nota: string) => {
    if (!enviando) return
    const { pedido, accion: nombre } = enviando
    setEnviando(null)
    if (archivo && !(await adjuntarComprobante(pedido, archivo, nota))) return
    await accion(pedido, nombre, archivo ? { enviar_comprobante: true } : {})
  }

  const lista = pedidos ?? []
  const teTocan = lista.filter(p => siguientePaso(p).quien === 'tu').length
  const visibles = lista.filter(p =>
    filtro === 'todos' ? true
      : filtro === 'te_toca' ? siguientePaso(p).quien === 'tu'
        : filtro === 'activos' ? !['delivered', 'cancelled'].includes(p.status)
          : p.status === filtro)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
        Pedidos de «Envíos a todo México». Cada pedido muestra en qué paso va (en verde lo que ya quedó) y
        <strong style={{ color: AMBAR }}> qué te toca hacer</strong>.
      </p>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {FILTROS.map(f => (
          <button key={f.key} onClick={() => setFiltro(f.key)} style={{
            padding: '6px 12px', fontSize: 12, borderRadius: 8, cursor: 'pointer', fontWeight: 600,
            background: filtro === f.key ? 'var(--accent)' : 'transparent',
            color: filtro === f.key ? '#000' : f.key === 'te_toca' && teTocan ? AMBAR : 'var(--text-muted)',
            border: `1px solid ${f.key === 'te_toca' && teTocan ? AMBAR : 'var(--border)'}`,
          }}>{f.label}{f.key === 'te_toca' ? ` (${teTocan})` : ''}</button>
        ))}
        <button onClick={() => void cargar()} style={{ ...botonSecundario, marginLeft: 'auto', color: 'var(--text-muted)' }}>Actualizar</button>
      </div>

      {enviando && <VentanaEnviar pedido={enviando.pedido} onCancelar={() => setEnviando(null)} onEnviar={(archivo, nota) => void confirmarEnvio(archivo, nota)} />}

      {aviso && (
        <p role="status" style={{ fontSize: 13, margin: 0, padding: '8px 12px', borderRadius: 8, color: aviso.ok ? VERDE : AMBAR, background: aviso.ok ? 'rgba(34,197,94,.1)' : 'rgba(240,180,41,.1)' }}>
          {aviso.texto}
        </p>
      )}
      {error && <p role="alert" style={{ fontSize: 13, color: ROJO, margin: 0 }}>{error}</p>}
      {pedidos === null && !error && <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Cargando…</p>}
      {pedidos !== null && visibles.length === 0 && !error && (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No hay pedidos en esta vista.</p>
      )}

      {visibles.map(p => {
        const sig = siguientePaso(p)
        const abierto = abiertos[p.id] ?? (sig.quien === 'tu' || nuevos.has(p.id))
        return (
          <TarjetaPedido
            key={p.id}
            p={p}
            nuevo={nuevos.has(p.id)}
            abierto={abierto}
            alternar={() => setAbiertos(prev => ({ ...prev, [p.id]: !abierto }))}
            busy={ocupado === p.id}
            cotizacionVista={cotizacionesVistas.has(p.id)}
            onAccion={(nombre, extra, confirmacion) => accion(p, nombre, extra, confirmacion)}
            onEnviarATsn={nombre => setEnviando({ pedido: p, accion: nombre })}
            onEnviarComprobante={(archivo, nota) => enviarComprobante(p, archivo, nota)}
            onVer={tipo => void verArchivo(p, tipo)}
          />
        )
      })}
    </div>
  )
}

/** Barra de pasos: verde lo resuelto, ámbar el paso en el que va, gris lo que falta. */
function BarraPasos({ p }: { p: PedidoNacional }) {
  const pasos = pasosDelPedido(p)
  const actual = p.status === 'cancelled' ? -1 : pasos.findIndex(x => !x.hecho)
  return (
    <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
      {pasos.map((paso, i) => {
        const esActual = i === actual
        const estilo: React.CSSProperties = paso.hecho
          ? { background: 'rgba(34,197,94,.16)', color: '#4ade80', border: '1px solid rgba(34,197,94,.45)' }
          : esActual
            ? { background: 'rgba(240,180,41,.18)', color: AMBAR, border: `1px solid ${AMBAR}`, fontWeight: 800 }
            : { background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border)', opacity: 0.7 }
        return (
          <li key={paso.titulo} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {i > 0 && <span aria-hidden="true" style={{ width: 8, height: 2, background: paso.hecho ? 'rgba(34,197,94,.6)' : 'var(--border)' }} />}
            <span style={{ ...estilo, fontSize: 11, fontWeight: estilo.fontWeight ?? 600, padding: '3px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>
              {paso.hecho ? '✓ ' : esActual ? '● ' : `${i + 1}. `}{paso.titulo}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function TarjetaPedido({ p, nuevo, abierto, alternar, busy, cotizacionVista, onAccion, onEnviarATsn, onEnviarComprobante, onVer }: {
  p: PedidoNacional
  nuevo: boolean
  abierto: boolean
  alternar: () => void
  busy: boolean
  cotizacionVista: boolean
  onAccion: (nombre: string, extra?: Record<string, unknown>, confirmacion?: string) => Promise<boolean>
  onEnviarATsn: (nombre: 'pagado' | 'reenviar_tsn') => void
  onEnviarComprobante: (archivo: File | null, nota: string) => Promise<boolean>
  onVer: (tipo: 'comprobante' | 'cotizacion') => void
}) {
  const estado = ESTADOS[p.status]
  const s = p.shipping
  const entrega = s.modo_entrega || 'paqueteria'
  const local = entrega !== 'paqueteria'
  const sig = siguientePaso(p)
  const pasos = pasosDelPedido(p)
  const etiqueta = p.status === 'shipped' && local ? 'Recogido en TSN, falta entregar' : estado.label

  const banner = {
    tu: { fondo: 'rgba(240,180,41,.14)', borde: AMBAR, color: AMBAR, prefijo: '👉 Te toca:' },
    tsn: { fondo: 'rgba(74,158,255,.12)', borde: AZUL, color: AZUL, prefijo: '⏳ Le toca a TSN:' },
    listo: { fondo: 'rgba(34,197,94,.12)', borde: VERDE, color: '#4ade80', prefijo: '✅' },
    cancelado: { fondo: 'rgba(255,107,107,.12)', borde: ROJO, color: ROJO, prefijo: '⛔' },
  }[sig.quien]

  // Estado de cada recuadro: hecho (verde), actual (ámbar, lo que sigue), espera (gris).
  const caja = (hecho: boolean, accionDeEsteCuadro?: string[]): 'hecho' | 'actual' | 'espera' =>
    hecho ? 'hecho' : sig.accion && accionDeEsteCuadro?.includes(sig.accion) ? 'actual' : 'espera'

  const guias = p.tsn_guias?.length ? p.tsn_guias : p.tsn_tracking ? [{ paqueteria: p.tsn_carrier ?? '', numero: p.tsn_tracking }] : []
  const pagoAbiertoEnTsn = Boolean(p.tsn_folio) && !p.tsn_pago_validado_at && (p.tsn_status === 'nuevo' || p.tsn_status === 'cotizado')

  return (
    <article style={{
      border: sig.quien === 'tu' ? `2px solid ${AMBAR}` : '1px solid var(--border)',
      borderLeft: `6px solid ${estado.color}`, borderRadius: 12, background: 'var(--bg-card, transparent)', overflow: 'hidden',
    }}>
      {/* Encabezado: siempre visible */}
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {nuevo && <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: '#DC2626', borderRadius: 6, padding: '2px 7px' }}>NUEVO</span>}
            <strong style={{ color: 'var(--text)', fontSize: 17 }}>N-{p.folio}</strong>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: estado.color, borderRadius: 999, padding: '3px 10px', textTransform: 'uppercase', letterSpacing: '.03em' }}>{etiqueta}</span>
            {p.tsn_folio && <span style={{ fontSize: 12, color: AZUL, fontWeight: 700 }}>TSN folio {p.tsn_folio}</span>}
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.customer_name} · {fecha(p.created_at)}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <strong style={{ color: 'var(--text)', fontSize: 16 }}>{fmt(p.total)}</strong>
            {p.estimated_profit !== null && (
              <p style={{ margin: '2px 0 0', fontSize: 12, color: Number(p.estimated_profit) > 0 ? '#4ade80' : ROJO }}>Ganancia estimada {fmt(p.estimated_profit)}</p>
            )}
          </div>
        </div>

        <BarraPasos p={p} />

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 12px', borderRadius: 10, background: banner.fondo, border: `1px solid ${banner.borde}` }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: banner.color }}>{banner.prefijo} <span style={{ color: 'var(--text)' }}>{sig.texto}</span></span>
          <button type="button" onClick={alternar} aria-expanded={abierto} style={{ ...botonSecundario, fontSize: 12 }}>
            {abierto ? 'Ocultar detalle ▲' : 'Ver detalle ▼'}
          </button>
        </div>
      </div>

      {abierto && (
        <div style={{ borderTop: '1px solid var(--border)', padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {/* Izquierda: cliente y pedido */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
            <h4 style={{ margin: 0, fontSize: 13, color: 'var(--text)' }}>Cliente y pedido</h4>
            <p style={{ margin: 0, fontWeight: 700, color: local ? AMBAR : 'var(--text)' }}>{ENTREGAS[entrega] ?? entrega}</p>
            <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text)' }}>{p.customer_name}</strong> · {p.customer_phone} · {p.customer_email}
              {entrega !== 'local_tienda' && <><br />{s.calle} {s.numero_exterior}{s.numero_interior && s.numero_interior !== 'N/A' ? ` int. ${s.numero_interior}` : ''}, {s.colonia}, C.P. {s.codigo_postal}, {s.ciudad}, {s.municipio}, {s.estado}</>}
              {s.referencias ? <><br />Ref.: {s.referencias}</> : null}
              {p.notes ? <><br />Notas: {p.notes}</> : null}
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text)', lineHeight: 1.5 }}>
              {p.items.map((i, n) => (
                <li key={`${i.tsn_product_id}-${n}`}>
                  {i.cantidad} × {i.nombre} — {fmt(i.precio)} <span style={{ color: 'var(--text-muted)' }}>(dist. {fmt(i.precio_distribuidor)})</span>
                  {i.sabores?.length ? (
                    <ul style={{ margin: '2px 0 0', paddingLeft: 16, color: 'var(--text-muted)' }}>
                      {i.sabores.map((sabor, k) => <li key={k}>Sabor: {sabor.nombre}</li>)}
                      {i.incluye?.map((t, k) => <li key={`inc-${k}`}>Incluye: {t}</li>)}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              {local
                ? <>Entrega {p.free_shipping ? 'gratis' : fmt(p.shipping_cost)} · {p.weight_kg} kg · sin guía</>
                : <>Envío {p.free_shipping ? 'gratis' : fmt(p.shipping_cost)} · {p.weight_kg} kg · {p.shipping_labels} guía{p.shipping_labels === 1 ? '' : 's'}</>}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              <button type="button" style={boton('#16a34a')} disabled={busy}
                onClick={() => openWhatsApp(`52${p.customer_phone}`, `Hola ${p.customer_name}, te escribo de Chocholand por tu pedido N-${p.folio} por ${fmt(p.total)}.`)}>
                WhatsApp al cliente
              </button>
              {p.tsn_reference && p.tsn_folio && !['delivered', 'cancelled'].includes(p.status) && (
                <button type="button" style={botonSecundario} disabled={busy} onClick={() => void onAccion('actualizar_tsn')}>↻ Traer lo último de TSN</button>
              )}
              {!p.tsn_folio && !['cancelled', 'delivered'].includes(p.status) && (
                <button type="button" style={{ ...botonSecundario, color: ROJO, borderColor: 'rgba(255,107,107,.5)' }} disabled={busy}
                  onClick={() => void onAccion('cancelar', {}, p.mp_status === 'approved'
                    ? `N-${p.folio} ya se pagó con ${NOMBRE_PROCESADOR[procesadorDelPago(p.mp_payment_method)]}. Si lo cancelas, devuelve el dinero desde tu cuenta de ${NOMBRE_PROCESADOR[procesadorDelPago(p.mp_payment_method)]} (operación ${p.mp_payment_id}). ¿Cancelar?`
                    : `¿Cancelar el pedido N-${p.folio}?`)}>
                  Cancelar pedido
                </button>
              )}
            </div>
          </section>

          {/* Derecha: los pasos */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h4 style={{ margin: 0, fontSize: 13, color: 'var(--text)' }}>Pasos</h4>

            <Paso n={1} titulo="Pago del cliente" estado={caja(pasos[0].hecho, ['confirmar_pago'])}>
              {p.mp_status ? (
                <p style={{ margin: 0, fontWeight: 700, color: (ESTADOS_MP[p.mp_status] ?? { color: 'var(--text)' }).color }}>
                  💳 {NOMBRE_PROCESADOR[procesadorDelPago(p.mp_payment_method)]}: {(ESTADOS_MP[p.mp_status] ?? { label: p.mp_status }).label}
                  {p.mp_payment_method ? ` · ${p.mp_payment_method.replace(/^stripe:/, '')}` : ''}{p.mp_amount != null ? ` · ${fmt(p.mp_amount)}` : ''}
                  {p.mp_payment_id ? <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> · operación {p.mp_payment_id}</span> : null}
                </p>
              ) : pasos[0].hecho ? <p style={{ margin: 0 }}>Pago confirmado.</p> : <p style={{ margin: 0 }}>Todavía no paga.</p>}
              {p.status === 'pending_payment' && (
                <div><button type="button" style={boton('#2563eb', busy)} disabled={busy} onClick={() => onEnviarATsn('pagado')}>Confirmar pago y enviar a TSN</button></div>
              )}
            </Paso>

            <Paso n={2} titulo="Enviar el pedido a TSN" estado={caja(pasos[1].hecho, ['enviar_a_tsn'])}>
              {p.tsn_folio ? (
                <p style={{ margin: 0 }}>TSN lo recibió con el folio <strong>{p.tsn_folio}</strong> · {ESTADOS_TSN[p.tsn_status ?? ''] ?? p.tsn_status}</p>
              ) : p.status === 'paid' ? (
                <div>
                  <button type="button" style={boton('#ea580c', busy)} disabled={busy}
                    onClick={() => p.tsn_reference ? void onAccion('reenviar_tsn') : onEnviarATsn('reenviar_tsn')}>
                    {p.tsn_reference ? 'Reintentar envío a TSN' : 'Revisado: enviar a TSN'}
                  </button>
                </div>
              ) : <p style={{ margin: 0 }}>Primero el cliente debe pagar.</p>}
            </Paso>

            <Paso n={3} titulo="Revisar y aprobar la cotización de TSN" estado={caja(pasos[3].hecho, ['aprobar_cotizacion'])}>
              {p.tsn_folio_odoo ? (
                <>
                  <p style={{ margin: 0 }}>Cotización de Odoo <strong style={{ fontFamily: 'monospace', fontSize: 13 }}>{p.tsn_folio_odoo}</strong>{p.tsn_cotizado_at ? ` · ${fecha(p.tsn_cotizado_at)}` : ''}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <button type="button" style={boton('#475569')} onClick={() => onVer('cotizacion')}>📄 Ver cotización (PDF)</button>
                    {p.tsn_cotizacion_aprobada_at ? (
                      <span style={{ color: '#4ade80', fontWeight: 700 }}>✅ La aprobaste · {fecha(p.tsn_cotizacion_aprobada_at)}</span>
                    ) : p.tsn_status === 'cotizado' && (
                      <button type="button" style={boton('#ca8a04', busy || !cotizacionVista)} disabled={busy || !cotizacionVista}
                        onClick={() => void onAccion('aprobar_cotizacion', {}, `¿La cotización ${p.tsn_folio_odoo} coincide con lo que pidió el cliente? Al aprobarla, TSN tiene luz verde.`)}>
                        Aprobar cotización
                      </button>
                    )}
                  </div>
                  {!p.tsn_cotizacion_aprobada_at && p.tsn_status === 'cotizado' && !cotizacionVista && (
                    <p style={{ margin: 0, color: AMBAR }}>Primero ábrela y revisa productos, cantidades y precios. Luego se activa «Aprobar».</p>
                  )}
                </>
              ) : p.tsn_folio ? (
                <p style={{ margin: 0 }}>TSN está revisando existencias en Odoo. Te llega aviso cuando la tenga.</p>
              ) : <p style={{ margin: 0 }}>Cuando TSN reciba el pedido, aquí verás su cotización.</p>}
            </Paso>

            <Paso n={4} titulo="Tu comprobante de pago a TSN" estado={caja(pasos[4].hecho, ['enviar_comprobante'])}>
              <PasoComprobante p={p} busy={busy} abierto={pagoAbiertoEnTsn} onVer={() => onVer('comprobante')} onEnviar={onEnviarComprobante} />
            </Paso>

            <Paso n={5} titulo="TSN valida tu pago" estado={pasos[5].hecho ? 'hecho' : 'espera'}>
              <p style={{ margin: 0 }}>{p.tsn_pago_validado_at ? `✅ Validado · ${fecha(p.tsn_pago_validado_at)}` : 'TSN revisa que el dinero llegó. Necesita tu aprobación de la cotización y tu comprobante.'}</p>
            </Paso>

            <Paso n={6} titulo={local ? 'Recoger el pedido en TSN' : 'TSN lo envía por paquetería'} estado={caja(pasos[6].hecho, ['recoger'])}>
              {guias.length > 0 && (
                <p style={{ margin: 0 }}>🚚 {guias.map((g, i) => <span key={i}>{i > 0 ? ' · ' : ''}{g.paqueteria} <strong style={{ fontFamily: 'monospace' }}>{g.numero}</strong></span>)}</p>
              )}
              {p.tsn_entregado_at && <p style={{ margin: 0 }}>🏬 Entregado en TSN{p.tsn_recogio ? ` a ${p.tsn_recogio}` : ''} · {fecha(p.tsn_entregado_at)}</p>}
              {!guias.length && !p.tsn_entregado_at && (
                <p style={{ margin: 0 }}>{local ? 'Cuando TSN valide el pago, pasa por él. TSN lo marca entregado al recogerlo.' : 'Cuando TSN lo envíe, aquí aparece la guía.'}</p>
              )}
            </Paso>

            <Paso n={7} titulo="Entregado al cliente" estado={caja(pasos[7].hecho, ['entregar'])}>
              {p.status === 'delivered' ? <p style={{ margin: 0 }}>✅ Entregado.</p> : (
                <>
                  <p style={{ margin: 0 }}>{local ? 'Cuando se lo entregues al cliente, márcalo.' : 'Cuando la paquetería se lo entregue, márcalo.'}</p>
                  {['sent_to_tsn', 'shipped'].includes(p.status) && (
                    <div>
                      <button type="button" style={boton('#15803d', busy)} disabled={busy}
                        onClick={() => void onAccion('entregado', {}, `¿Marcar N-${p.folio} como entregado al cliente?`)}>
                        Marcar entregado
                      </button>
                    </div>
                  )}
                </>
              )}
            </Paso>
          </section>
        </div>
      )}
    </article>
  )
}

function Paso({ n, titulo, estado, children }: { n: number; titulo: string; estado: 'hecho' | 'actual' | 'espera'; children: React.ReactNode }) {
  const estilo = {
    hecho: { borde: 'rgba(34,197,94,.45)', fondo: 'rgba(34,197,94,.07)', icono: '✅', color: '#4ade80' },
    actual: { borde: AMBAR, fondo: 'rgba(240,180,41,.10)', icono: '👉', color: AMBAR },
    espera: { borde: 'var(--border)', fondo: 'transparent', icono: `${n}.`, color: 'var(--text-muted)' },
  }[estado]
  return (
    <div style={{ border: `${estado === 'actual' ? 2 : 1}px solid ${estilo.borde}`, background: estilo.fondo, borderRadius: 10, padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text)' }}>
      <strong style={{ fontSize: 13, color: estilo.color }}>{estilo.icono} {titulo}</strong>
      {children}
    </div>
  )
}

/** Comprobante: adjuntas la foto o PDF, escribes una nota si quieres y lo mandas a TSN con el botón. */
function PasoComprobante({ p, busy, abierto, onVer, onEnviar }: {
  p: PedidoNacional
  busy: boolean
  abierto: boolean
  onVer: () => void
  onEnviar: (archivo: File | null, nota: string) => Promise<boolean>
}) {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [nota, setNota] = useState(p.comprobante_nota ?? '')
  const [cambiando, setCambiando] = useState(false)
  const enviado = Boolean(p.comprobante_enviado_at)
  const guardadoSinEnviar = Boolean(p.comprobante_path) && !enviado

  if (!p.tsn_folio) {
    return <p style={{ margin: 0 }}>{p.comprobante_path ? '📎 Ya lo adjuntaste: se manda junto con el pedido.' : 'Lo puedes adjuntar al mandar el pedido a TSN, o aquí después.'}</p>
  }

  const resumen = p.comprobante_path ? (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <span style={{ fontWeight: 700, color: enviado ? '#4ade80' : AMBAR }}>
        {enviado ? `📎 Enviado a TSN · ${fecha(p.comprobante_enviado_at as string)}` : '📎 Adjuntado, falta enviarlo a TSN'}
      </span>
      <button type="button" style={botonSecundario} onClick={onVer}>Ver</button>
      {abierto && enviado && !cambiando && <button type="button" style={botonSecundario} onClick={() => setCambiando(true)}>Cambiar</button>}
    </div>
  ) : null

  if (enviado && !cambiando) {
    return (
      <>
        {resumen}
        {p.comprobante_nota && <p style={{ margin: 0, color: 'var(--text-muted)' }}>💬 Tu nota: {p.comprobante_nota}</p>}
      </>
    )
  }
  if (!abierto) return resumen ?? <p style={{ margin: 0 }}>—</p>

  const puedeEnviar = Boolean(archivo) || guardadoSinEnviar
  const enviar = async () => {
    if (await onEnviar(archivo, nota)) {
      setArchivo(null)
      setCambiando(false)
    }
  }

  return (
    <>
      {!p.comprobante_path && <p style={{ margin: 0, color: ROJO, fontWeight: 800 }}>🔴 Falta tu comprobante. Sin él TSN no valida el pago.</p>}
      {resumen}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontWeight: 600 }}>{p.comprobante_path ? 'Cambiar por otro archivo (opcional)' : '1. Foto o PDF de tu transferencia a TSN'}</span>
        <input type="file" accept={ACEPTA} onChange={e => setArchivo(e.target.files?.[0] ?? null)} style={{ fontSize: 12, color: 'var(--text)' }} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontWeight: 600 }}>{p.comprobante_path ? 'Nota para TSN (opcional)' : '2. Nota para TSN (opcional)'}</span>
        <textarea rows={2} maxLength={500} value={nota} onChange={e => setNota(e.target.value)}
          placeholder={`Ej. Pagué en 2 transferencias; la referencia es N-${p.folio}.`}
          style={{ fontSize: 12, padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', resize: 'vertical' }} />
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={boton('#2563eb', busy || !puedeEnviar)} disabled={busy || !puedeEnviar} onClick={() => void enviar()}>
          {busy ? 'Enviando…' : p.comprobante_path ? 'Enviar comprobante a TSN' : '3. Enviar comprobante a TSN'}
        </button>
        {cambiando && <button type="button" style={botonSecundario} onClick={() => { setCambiando(false); setArchivo(null) }}>No cambiar</button>}
      </div>
    </>
  )
}

/** Confirmar pago y mandar a TSN, con tu comprobante de pago a TSN y una nota (opcionales). */
function VentanaEnviar({ pedido, onCancelar, onEnviar }: { pedido: PedidoNacional; onCancelar: () => void; onEnviar: (archivo: File | null, nota: string) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [nota, setNota] = useState('')
  const yaPagado = pedido.status !== 'pending_payment'
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-enviar-tsn"
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: 'var(--bg-card, #1a1a1a)', border: '1px solid var(--border)', borderRadius: 14, padding: 18, maxWidth: 460, width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 id="titulo-enviar-tsn" style={{ margin: 0, fontSize: 16, color: 'var(--text)' }}>
          {yaPagado ? `Mandar N-${pedido.folio} a TSN` : `Confirmar pago de N-${pedido.folio} y mandarlo a TSN`}
        </h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {yaPagado ? 'Revisa antes los productos y la dirección.' : <>Confirmas que el cliente ya pagó <strong style={{ color: 'var(--text)' }}>{fmt(pedido.total)}</strong>.</>}{' '}
          TSN recibe el pedido, revisa existencias y te manda la cotización de Odoo para que la apruebes.
        </p>
        <label style={{ fontSize: 13, color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong>Comprobante de tu pago a TSN (opcional)</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Si aún no le pagas a TSN, súbelo después desde el pedido: TSN no valida el pago sin él.</span>
          <input type="file" accept={ACEPTA} onChange={e => setArchivo(e.target.files?.[0] ?? null)} style={{ fontSize: 12 }} />
        </label>
        {archivo && (
          <label style={{ fontSize: 13, color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong>Nota para TSN (opcional)</strong>
            <textarea rows={2} maxLength={500} value={nota} onChange={e => setNota(e.target.value)} placeholder="Ej. Pagué en 2 transferencias."
              style={{ fontSize: 12, padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', resize: 'vertical' }} />
          </label>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={onCancelar} style={{ ...botonSecundario, color: 'var(--text-muted)' }}>Cancelar</button>
          <button type="button" onClick={() => onEnviar(archivo, nota)} style={boton('#2563eb')}>
            {archivo ? 'Enviar a TSN con comprobante' : 'Enviar a TSN (comprobante después)'}
          </button>
        </div>
      </div>
    </div>
  )
}
