'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { cldUrl } from '@/lib/cloudinary'
import { COMISION_MP_PCT, GANANCIA_ENVIO_GRATIS, TERCIO_ENVIO, gananciaNeta, revisarPrecio, type OpcionesNeta } from '@/lib/preciosTsn'

// Config. Tienda → Precios TSN: cambia el precio al cliente de productos del catálogo
// nacional. TSN siempre te cobra el precio de distribuidor. API: /api/store/precios-tsn

interface Sabor {
  id: string
  nombre: string
  sabor: string | null
  foto_url: string | null
  agotado: boolean
  distribuidor: number
  precio_tsn: number
  precio_propio: number | null
  precio_propio_ignorado: boolean
  actualizado_at: string | null
}

interface Grupo {
  base: string
  marca: string | null
  foto_url: string | null
  sabores: Sabor[]
}

const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const caja: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14 }
const boton = (color: string, relleno = false): React.CSSProperties => ({
  padding: '7px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
  border: `1px solid ${color}`, background: relleno ? color : 'transparent', color: relleno ? '#111' : color,
})
const entrada: React.CSSProperties = {
  width: 110, padding: '7px 9px', borderRadius: 8, border: '1px solid var(--border)',
  background: 'var(--bg, #0A0A0A)', color: 'var(--text, #fff)', fontSize: 13,
}

/** Precio que la tienda está usando hoy para ese sabor. */
const precioActual = (s: Sabor) => (s.precio_propio !== null && !s.precio_propio_ignorado ? s.precio_propio : s.precio_tsn)

function Foto({ url }: { url: string | null }) {
  return (
    <div style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 10, background: '#fff', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)' }}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={cldUrl(url, { width: 128 })} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        : <span style={{ fontSize: 10, color: '#999' }}>Sin foto</span>}
    </div>
  )
}

export default function TabPreciosTsn() {
  const { accessToken } = useAuth()
  const [vista, setVista] = useState<'buscar' | 'cambiados'>('buscar')
  const [texto, setTexto] = useState('')
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [yaNoEstan, setYaNoEstan] = useState<string[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [opciones, setOpciones] = useState<OpcionesNeta>({ comisionPct: COMISION_MP_PCT, tercioEnvio: true })

  // Las opciones del cálculo se recuerdan en este navegador.
  useEffect(() => {
    try {
      const guardadas = JSON.parse(localStorage.getItem('precios_tsn_opciones') ?? 'null')
      if (guardadas && typeof guardadas.comisionPct === 'number') {
        setOpciones({ comisionPct: guardadas.comisionPct, tercioEnvio: !!guardadas.tercioEnvio })
      }
    } catch { /* sin opciones guardadas */ }
  }, [])
  const cambiarOpciones = (o: OpcionesNeta) => {
    setOpciones(o)
    try { localStorage.setItem('precios_tsn_opciones', JSON.stringify(o)) } catch { /* nada */ }
  }

  const cargar = useCallback(async () => {
    if (!accessToken) return
    if (vista === 'buscar' && texto.trim().length < 2) { setGrupos([]); return }
    setCargando(true)
    setError(null)
    try {
      const q = vista === 'cambiados' ? 'cambiados=1' : `buscar=${encodeURIComponent(texto.trim())}`
      const res = await fetch(`/api/store/precios-tsn?${q}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'No se pudo cargar.')
      setGrupos(data.grupos ?? [])
      setYaNoEstan(data.ya_no_estan ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.')
    } finally {
      setCargando(false)
    }
  }, [accessToken, vista, texto])

  // La búsqueda espera a que dejes de escribir.
  useEffect(() => {
    const t = window.setTimeout(() => { void cargar() }, vista === 'buscar' ? 400 : 0)
    return () => window.clearTimeout(t)
  }, [cargar, vista])

  const guardar = async (cambios: { id: string; precio: number | null }[]) => {
    if (!accessToken || !cambios.length) return false
    setError(null)
    setAviso(null)
    try {
      const res = await fetch('/api/store/precios-tsn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ cambios }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'No se pudo guardar.')
      setAviso(data.guardados
        ? `✅ Listo: ${data.guardados} precio${data.guardados === 1 ? '' : 's'} guardado${data.guardados === 1 ? '' : 's'}. Ya se ve en la tienda.`
        : '✅ Listo: volvió al precio de TSN.')
      await cargar()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      return false
    }
  }

  const rojos = grupos.flatMap(g => g.sabores).filter(s => s.precio_propio_ignorado).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...caja, padding: 16 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--text-muted, #aaa)' }}>
          Cambia el precio que paga el cliente en el <b>catálogo nacional</b>. TSN siempre te cobra el precio de distribuidor.
          No se puede poner un precio igual o menor a lo que le pagas a TSN. Si la ganancia queda debajo de ${GANANCIA_ENVIO_GRATIS},
          el producto deja de participar en envío gratis.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button type="button" style={boton('#F0B429', vista === 'buscar')} onClick={() => { setVista('buscar'); setGrupos([]) }}>🔍 Buscar producto</button>
          <button type="button" style={boton('#F0B429', vista === 'cambiados')} onClick={() => { setVista('cambiados'); setGrupos([]) }}>📋 Mis precios cambiados</button>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginTop: 12, padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.04)', fontSize: 13 }}>
          <span style={{ fontWeight: 700 }}>Para calcular lo que te queda:</span>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            Comisión de Mercado Pago
            <input
              type="number" min={0} max={50} step="0.1" inputMode="decimal"
              value={opciones.comisionPct}
              onChange={e => cambiarOpciones({ ...opciones, comisionPct: Number(e.target.value) })}
              style={{ ...entrada, width: 70 }}
            />
            %
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={opciones.tercioEnvio} onChange={e => cambiarOpciones({ ...opciones, tercioEnvio: e.target.checked })} />
            Descontar ⅓ del envío ({fmt(TERCIO_ENVIO)}), por si junta envío gratis con otros 2 productos
          </label>
        </div>
        {vista === 'buscar' && (
          <input
            type="search"
            autoFocus
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Escribe marca, producto o sabor… (ej. gat chews, creatina dark lab, ghost)"
            style={{ ...entrada, width: '100%', marginTop: 12, padding: '11px 14px', fontSize: 15, boxSizing: 'border-box' }}
          />
        )}
      </div>

      {error && <div role="alert" style={{ ...caja, padding: 12, borderColor: '#E53935', color: '#FF8A80', fontSize: 13 }}>{error}</div>}
      {aviso && <div role="status" style={{ ...caja, padding: 12, borderColor: '#4CAF50', color: '#81C784', fontSize: 13 }}>{aviso}</div>}
      {rojos > 0 && (
        <div style={{ ...caja, padding: 12, borderColor: '#E53935', color: '#FF8A80', fontSize: 13 }}>
          🔴 {rojos} precio{rojos === 1 ? '' : 's'} tuyo{rojos === 1 ? '' : 's'} quedó por debajo de lo que ahora cobra TSN. La tienda está usando el precio de TSN en esos; revísalos abajo.
        </div>
      )}
      {vista === 'cambiados' && yaNoEstan.length > 0 && (
        <div style={{ ...caja, padding: 12, fontSize: 13, color: 'var(--text-muted, #aaa)' }}>
          {yaNoEstan.length} precio{yaNoEstan.length === 1 ? '' : 's'} guardado{yaNoEstan.length === 1 ? '' : 's'} de productos que TSN ya no tiene.{' '}
          <button type="button" style={boton('#999')} onClick={() => guardar(yaNoEstan.map(id => ({ id, precio: null })))}>Borrarlos</button>
        </div>
      )}

      {cargando && <p style={{ color: 'var(--text-muted, #aaa)', fontSize: 13 }}>Cargando…</p>}
      {!cargando && grupos.length === 0 && (vista === 'cambiados' || texto.trim().length >= 2) && !error && (
        <p style={{ color: 'var(--text-muted, #aaa)', fontSize: 13 }}>
          {vista === 'cambiados' ? 'Todavía no has cambiado ningún precio.' : 'No encontramos productos con esa búsqueda.'}
        </p>
      )}

      {grupos.map(g => <TarjetaGrupo key={g.base} grupo={g} opciones={opciones} onGuardar={guardar} />)}
    </div>
  )
}

function TarjetaGrupo({ grupo, opciones, onGuardar }: { grupo: Grupo; opciones: OpcionesNeta; onGuardar: (c: { id: string; precio: number | null }[]) => Promise<boolean> }) {
  const [borradores, setBorradores] = useState<Record<string, string>>({})
  const [todos, setTodos] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cambios = Object.entries(borradores)
    .filter(([id, v]) => v.trim() !== '' && Number(v) !== precioActual(grupo.sabores.find(s => s.id === id)!))
    .map(([id, v]) => ({ id, precio: Number(v) }))
  const conError = cambios.some(c => !revisarPrecio(c.precio, grupo.sabores.find(s => s.id === c.id)!.distribuidor).ok)

  const ponerATodos = () => {
    if (!todos.trim()) return
    setBorradores(Object.fromEntries(grupo.sabores.map(s => [s.id, todos.trim()])))
  }

  const ejecutar = async (lista: { id: string; precio: number | null }[]) => {
    setGuardando(true)
    const ok = await onGuardar(lista)
    setGuardando(false)
    if (ok) { setBorradores({}); setTodos('') }
  }

  const variosSabores = grupo.sabores.length > 1
  const conPropio = grupo.sabores.filter(s => s.precio_propio !== null)

  return (
    <div style={{ ...caja, padding: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Foto url={grupo.foto_url} />
        <div style={{ minWidth: 0 }}>
          {grupo.marca && <p style={{ margin: 0, fontSize: 11, color: '#999', letterSpacing: '0.08em' }}>{grupo.marca}</p>}
          <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 700 }}>{grupo.base}</p>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#999' }}>{grupo.sabores.length} sabor{grupo.sabores.length === 1 ? '' : 'es'}</p>
        </div>
      </div>

      {variosSabores && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12, padding: 10, borderRadius: 10, background: 'rgba(240,180,41,0.08)' }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Mismo precio para todos los sabores:</span>
          <input type="number" min={0} step="1" inputMode="decimal" value={todos} onChange={e => setTodos(e.target.value)} placeholder="$" style={entrada} aria-label="Precio para todos los sabores" />
          <button type="button" style={boton('#F0B429')} onClick={ponerATodos} disabled={!todos.trim()}>Poner en todos ↓</button>
        </div>
      )}

      <div style={{ overflowX: 'auto', marginTop: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: '#999', fontSize: 11, textTransform: 'uppercase' }}>
              <th style={{ padding: '6px 8px' }}>Sabor</th>
              <th style={{ padding: '6px 8px' }}>Le pagas a TSN</th>
              <th style={{ padding: '6px 8px' }}>Precio TSN</th>
              <th style={{ padding: '6px 8px' }}>Tu precio</th>
              <th style={{ padding: '6px 8px' }}>Te queda</th>
              <th style={{ padding: '6px 8px' }}>Envío gratis</th>
              <th style={{ padding: '6px 8px' }} />
            </tr>
          </thead>
          <tbody>
            {grupo.sabores.map(s => {
              const borrador = borradores[s.id]
              const precio = borrador !== undefined && borrador.trim() !== '' ? Number(borrador) : precioActual(s)
              const r = revisarPrecio(precio, s.distribuidor)
              const n = gananciaNeta(precio, s.distribuidor, opciones)
              const editado = borrador !== undefined && borrador.trim() !== '' && precio !== precioActual(s)
              return (
                <tr key={s.id} style={{ borderTop: '1px solid var(--border)', background: s.precio_propio_ignorado ? 'rgba(229,57,53,0.1)' : editado ? 'rgba(240,180,41,0.06)' : undefined }}>
                  <td style={{ padding: '8px' }}>
                    {s.sabor ?? 'Único'}
                    {s.agotado && <span style={{ marginLeft: 6, fontSize: 10, color: '#999' }}>(agotado)</span>}
                    {s.precio_propio_ignorado && (
                      <div style={{ fontSize: 11, color: '#FF8A80', marginTop: 2 }}>
                        🔴 TSN subió su precio: tu ${s.precio_propio} ya no deja ganancia. Se está usando el de TSN.
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '8px' }}>{fmt(s.distribuidor)}</td>
                  <td style={{ padding: '8px', color: '#999' }}>{fmt(s.precio_tsn)}</td>
                  <td style={{ padding: '8px' }}>
                    <input
                      type="number" min={0} step="1" inputMode="decimal"
                      value={borrador ?? String(precioActual(s))}
                      onChange={e => setBorradores(b => ({ ...b, [s.id]: e.target.value }))}
                      style={{ ...entrada, borderColor: !r.ok ? '#E53935' : editado ? '#F0B429' : 'var(--border)' }}
                      aria-label={`Tu precio para ${s.sabor ?? grupo.base}`}
                    />
                    {s.precio_propio !== null && !s.precio_propio_ignorado && !editado && (
                      <div style={{ fontSize: 10, color: '#F0B429', marginTop: 2 }}>Precio tuyo</div>
                    )}
                    {!r.ok && <div style={{ fontSize: 11, color: '#FF8A80', marginTop: 2 }}>{r.error}</div>}
                    {r.ok && r.aviso && <div style={{ fontSize: 11, color: '#F0B429', marginTop: 2 }}>⚠️ {r.aviso}</div>}
                  </td>
                  <td style={{ padding: '8px' }}>
                    <div style={{ fontWeight: 800, fontSize: 14, color: n.neta > 0 ? '#81C784' : '#FF8A80' }}>
                      {fmt(n.neta)} <span style={{ fontWeight: 400, fontSize: 12, color: '#999' }}>({n.margen}%)</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: '#999', marginTop: 2, whiteSpace: 'nowrap' }}>
                      {fmt(precio)} − TSN {fmt(s.distribuidor)} − MP {fmt(n.comision)}{n.envio ? ` − envío ${fmt(n.envio)}` : ''}
                    </div>
                    {r.ok && n.neta <= 0 && <div style={{ fontSize: 11, color: '#FF8A80', marginTop: 2 }}>⚠️ Con comisión{n.envio ? ' y envío' : ''} pierdes dinero.</div>}
                  </td>
                  <td style={{ padding: '8px' }}>{r.participa_envio_gratis ? '🚚 Sí' : <span style={{ color: '#999' }}>No</span>}</td>
                  <td style={{ padding: '8px' }}>
                    {s.precio_propio !== null && (
                      <button type="button" style={boton('#999')} disabled={guardando} onClick={() => ejecutar([{ id: s.id, precio: null }])}>
                        Volver al de TSN
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          style={{ ...boton('#4CAF50', true), opacity: !cambios.length || conError || guardando ? 0.4 : 1 }}
          disabled={!cambios.length || conError || guardando}
          onClick={() => ejecutar(cambios)}
        >
          {guardando ? 'Guardando…' : `Guardar ${cambios.length || ''} cambio${cambios.length === 1 ? '' : 's'}`}
        </button>
        {cambios.length > 0 && <button type="button" style={boton('#999')} onClick={() => setBorradores({})} disabled={guardando}>Deshacer</button>}
        {variosSabores && conPropio.length > 1 && (
          <button type="button" style={boton('#999')} disabled={guardando} onClick={() => ejecutar(conPropio.map(s => ({ id: s.id, precio: null })))}>
            Todos los sabores al precio de TSN
          </button>
        )}
        {conError && <span style={{ fontSize: 12, color: '#FF8A80' }}>Corrige los precios en rojo para guardar.</span>}
      </div>
    </div>
  )
}
