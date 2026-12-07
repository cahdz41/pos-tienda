'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { cldUrl } from '@/lib/cloudinary'
import type { SugerenciaTsn } from '@/lib/enlaceTsn'

// Config. Tienda → Fotos TSN: enlaza cada sabor tuyo con el mismo sabor en TSN para usar
// su foto en la tienda local. Tus nombres no cambian. API: /api/store/fotos-tsn

interface Sabor {
  id: string
  sabor: string | null
  existencia: number
  vendidos_90d: number
  foto_propia: string | null
  tsn_id: string | null
  tsn_nombre: string | null
  tsn_foto: string | null
  sin_pareja: boolean
}

interface Producto {
  id: string
  nombre: string
  categoria: string | null
  foto: string | null
  en_tienda: boolean
  sabores: Sabor[]
}

type Vista = 'pendientes' | 'enlazados' | 'sin_pareja' | 'faltantes' | 'todos'

const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'pendientes', texto: 'Por revisar' },
  { id: 'enlazados', texto: 'Con foto de TSN' },
  { id: 'sin_pareja', texto: 'No existen en TSN' },
  { id: 'faltantes', texto: 'Fotos faltantes' },
  { id: 'todos', texto: 'Todos' },
]

const pendiente = (s: Sabor) => !s.tsn_id && !s.sin_pareja
const sinFoto = (p: Producto, s: Sabor) => !s.tsn_foto && !s.foto_propia && !p.foto
const nombreSabor = (s: Sabor) => s.sabor?.trim() || 'Sin sabor'

const caja: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14 }
const boton = (color: string, relleno = false): React.CSSProperties => ({
  padding: '7px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
  border: `1px solid ${color}`, background: relleno ? color : 'transparent', color: relleno ? '#111' : color,
})

function Foto({ url, lado = 72, texto = 'Sin foto' }: { url: string | null; lado?: number; texto?: string }) {
  return (
    <div style={{ width: lado, height: lado, flexShrink: 0, borderRadius: 10, background: '#fff', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)' }}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={cldUrl(url, { width: lado * 2 })} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        : <span style={{ fontSize: 10, color: '#999', textAlign: 'center', padding: 4 }}>{texto}</span>}
    </div>
  )
}

function Puntos({ n }: { n: number }) {
  const [color, texto] = n >= 85 ? ['#4CAF50', 'Muy parecido'] : n >= 60 ? ['#F0B429', 'Revisar'] : ['#999', 'Poco parecido']
  return <span style={{ fontSize: 10, fontWeight: 700, color }}>{texto} · {n}</span>
}

export default function TabFotosTsn() {
  const { accessToken } = useAuth()
  const [productos, setProductos] = useState<Producto[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>('pendientes')
  const [soloTienda, setSoloTienda] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const [sugerencias, setSugerencias] = useState<Record<string, SugerenciaTsn[]> | null>(null)
  const [buscandoSug, setBuscandoSug] = useState(false)
  const [guardando, setGuardando] = useState<string | null>(null)
  const [buscarEn, setBuscarEn] = useState<string | null>(null)
  const [textoTsn, setTextoTsn] = useState('')
  const [resultados, setResultados] = useState<SugerenciaTsn[]>([])

  const headers = useCallback((json = false): HeadersInit => (
    { Authorization: `Bearer ${accessToken ?? ''}`, ...(json ? { 'Content-Type': 'application/json' } : {}) }
  ), [accessToken])

  const cargar = useCallback(async () => {
    if (!accessToken) return
    setCargando(true); setError(null)
    try {
      const r = await fetch('/api/store/fotos-tsn', { headers: headers(), cache: 'no-store' })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || 'No se pudieron cargar los productos.')
      setProductos(body.productos)
      if (!body.tsn_disponible) setError('No se pudo leer el catálogo de TSN en este momento. Intenta en un rato.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar.')
    } finally {
      setCargando(false)
    }
  }, [accessToken, headers])

  useEffect(() => { void cargar() }, [cargar])

  // Sugerencias de TSN para el producto elegido.
  useEffect(() => {
    if (!elegido || !accessToken) return
    let vigente = true
    setSugerencias(null); setBuscandoSug(true); setBuscarEn(null); setResultados([])
    fetch(`/api/store/fotos-tsn?producto=${elegido}`, { headers: headers(), cache: 'no-store' })
      .then(async r => {
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.error || 'No se pudieron traer sugerencias.')
        if (vigente) setSugerencias(body.sugerencias)
      })
      .catch(e => vigente && setError(e instanceof Error ? e.message : 'Error'))
      .finally(() => vigente && setBuscandoSug(false))
    return () => { vigente = false }
  }, [elegido, accessToken, headers])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return productos
      .filter(p => !soloTienda || p.en_tienda)
      .filter(p => !q || p.nombre.toLowerCase().includes(q) || p.sabores.some(s => nombreSabor(s).toLowerCase().includes(q)))
      .filter(p => {
        if (vista === 'pendientes') return p.sabores.some(pendiente)
        if (vista === 'enlazados') return p.sabores.some(s => s.tsn_id)
        if (vista === 'sin_pareja') return p.sabores.some(s => s.sin_pareja)
        if (vista === 'faltantes') return p.sabores.some(s => sinFoto(p, s))
        return true
      })
      // Primero lo que tiene existencia y más se vende.
      .map(p => ({ p, peso: p.sabores.reduce((a, s) => a + s.vendidos_90d, 0) + (p.sabores.some(s => s.existencia > 0) ? 1e6 : 0) }))
      .sort((a, b) => b.peso - a.peso || a.p.nombre.localeCompare(b.p.nombre, 'es'))
      .map(x => x.p)
  }, [productos, soloTienda, busqueda, vista])

  const resumen = useMemo(() => {
    const lista = productos.filter(p => !soloTienda || p.en_tienda)
    const sabores = lista.flatMap(p => p.sabores.map(s => ({ p, s })))
    return {
      total: sabores.length,
      enlazados: sabores.filter(x => x.s.tsn_id).length,
      pendientes: sabores.filter(x => pendiente(x.s)).length,
      sinPareja: sabores.filter(x => x.s.sin_pareja).length,
      faltantes: sabores.filter(x => sinFoto(x.p, x.s)).length,
    }
  }, [productos, soloTienda])

  const producto = productos.find(p => p.id === elegido) ?? null

  async function guardar(sabor: Sabor, cambio: { tsn: SugerenciaTsn } | { sinPareja: true } | { quitar: true }) {
    setGuardando(sabor.id); setError(null)
    try {
      const body = 'tsn' in cambio ? { variant_id: sabor.id, tsn_product_id: cambio.tsn.id }
        : 'sinPareja' in cambio ? { variant_id: sabor.id, sin_pareja: true }
          : { variant_id: sabor.id, tsn_product_id: null }
      const r = await fetch('/api/store/fotos-tsn', { method: 'POST', headers: headers(true), body: JSON.stringify(body) })
      const res = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(res.error || 'No se pudo guardar.')
      const nuevo: Partial<Sabor> = 'tsn' in cambio
        ? { tsn_id: cambio.tsn.id, tsn_nombre: `${cambio.tsn.nombre} SABOR: ${cambio.tsn.sabor}`, tsn_foto: cambio.tsn.foto_url, sin_pareja: false }
        : 'sinPareja' in cambio ? { tsn_id: null, tsn_nombre: null, tsn_foto: null, sin_pareja: true }
          : { tsn_id: null, tsn_nombre: null, tsn_foto: null, sin_pareja: false }
      setProductos(ps => ps.map(p => ({ ...p, sabores: p.sabores.map(s => s.id === sabor.id ? { ...s, ...nuevo } : s) })))
      if (buscarEn === sabor.id) { setBuscarEn(null); setResultados([]) }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
    } finally {
      setGuardando(null)
    }
  }

  async function buscarTsn(e: React.FormEvent) {
    e.preventDefault()
    if (!textoTsn.trim()) return
    const r = await fetch(`/api/store/fotos-tsn?buscar=${encodeURIComponent(textoTsn)}`, { headers: headers(), cache: 'no-store' })
    const body = await r.json().catch(() => ({}))
    setResultados(r.ok ? body.resultados : [])
    if (!r.ok) setError(body.error || 'No se pudo buscar en TSN.')
  }

  const tarjetaTsn = (s: Sabor, t: SugerenciaTsn, mostrarPuntos = true) => (
    <div key={t.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 8, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', minWidth: 0 }}>
      <Foto url={t.foto_url} lado={64} texto="TSN sin foto" />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.3 }}>{t.nombre}</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', margin: '2px 0' }}>{t.sabor || '—'}</div>
        {mostrarPuntos && <Puntos n={t.puntos} />}
      </div>
      <button type="button" disabled={guardando === s.id || !t.foto_url} onClick={() => guardar(s, { tsn: t })}
        title={t.foto_url ? '' : 'Este sabor no tiene foto en TSN'} style={{ ...boton('#4CAF50', true), opacity: t.foto_url ? 1 : 0.4 }}>
        Usar esta
      </button>
    </div>
  )

  if (cargando) return <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Cargando tus productos y el catálogo de TSN…</p>

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ ...caja, padding: 14, display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
        <span><b style={{ color: 'var(--text)', fontSize: 16 }}>{resumen.total}</b> sabores</span>
        <span><b style={{ color: '#4CAF50', fontSize: 16 }}>{resumen.enlazados}</b> con foto de TSN</span>
        <span><b style={{ color: '#F0B429', fontSize: 16 }}>{resumen.pendientes}</b> por revisar</span>
        <span><b style={{ color: 'var(--text)', fontSize: 16 }}>{resumen.sinPareja}</b> no existen en TSN</span>
        <span><b style={{ color: '#FF6B6B', fontSize: 16 }}>{resumen.faltantes}</b> sin ninguna foto</span>
        <label style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
          <input type="checkbox" checked={soloTienda} onChange={e => setSoloTienda(e.target.checked)} />
          Solo productos visibles en la tienda
        </label>
      </div>

      {error && <div style={{ padding: '10px 14px', borderRadius: 10, background: '#2D1010', border: '1px solid #5C2020', color: '#FF8585', fontSize: 12 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {VISTAS.map(v => (
          <button key={v.id} type="button" onClick={() => setVista(v.id)}
            style={{ ...boton(vista === v.id ? 'var(--accent)' : 'var(--border)'), color: vista === v.id ? 'var(--accent)' : 'var(--text-muted)' }}>
            {v.texto}
          </button>
        ))}
      </div>

      {vista === 'faltantes' ? (
        <div style={{ ...caja, padding: 16 }}>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Sabores sin foto en ningún lado, de los que <b>más vendes</b> (últimos 90 días) a los que menos.
            Si el producto existe en TSN, sube la foto en TSN: así se llena aquí, en el catálogo nacional y en Google.
            Si TSN no lo maneja, súbela aquí en tu sistema (Inventario → foto del producto).
            Tip: celular, fondo blanco y buena luz.
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr style={{ color: 'var(--text-muted)', textAlign: 'left' }}>
              <th style={{ padding: 6 }}>Producto</th><th style={{ padding: 6 }}>Sabor</th><th style={{ padding: 6 }}>Vendidos</th><th style={{ padding: 6 }}>Existencia</th><th style={{ padding: 6 }}>Dónde subirla</th>
            </tr></thead>
            <tbody>
              {visibles.flatMap(p => p.sabores.filter(s => sinFoto(p, s)).map(s => ({ p, s })))
                .sort((a, b) => b.s.vendidos_90d - a.s.vendidos_90d || b.s.existencia - a.s.existencia)
                .map(({ p, s }) => (
                  <tr key={s.id} style={{ borderTop: '1px solid var(--border)', color: 'var(--text)' }}>
                    <td style={{ padding: 6 }}>{p.nombre}</td>
                    <td style={{ padding: 6 }}>{nombreSabor(s)}</td>
                    <td style={{ padding: 6 }}>{s.vendidos_90d}</td>
                    <td style={{ padding: 6 }}>{s.existencia}</td>
                    <td style={{ padding: 6, color: 'var(--text-muted)' }}>{s.sin_pareja ? 'En tu sistema' : 'En TSN (primero revisa si existe)'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 320px) 1fr', gap: 14, alignItems: 'start' }}>
          <aside style={{ ...caja, overflow: 'hidden' }}>
            <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
              <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar producto o sabor…"
                style={{ width: '100%', padding: '9px 11px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }} />
            </div>
            <div style={{ maxHeight: 'calc(100vh - 330px)', overflowY: 'auto' }}>
              {visibles.length === 0 && <p style={{ padding: 16, fontSize: 12, color: 'var(--text-muted)' }}>No hay productos en esta vista. 🎉</p>}
              {visibles.map(p => {
                const listos = p.sabores.filter(s => !pendiente(s)).length
                return (
                  <button key={p.id} type="button" onClick={() => setElegido(p.id)} style={{
                    display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', padding: '10px 12px', cursor: 'pointer',
                    background: elegido === p.id ? 'rgba(240,180,41,0.08)' : 'transparent', border: 'none', borderBottom: '1px solid var(--border)', color: 'var(--text)',
                  }}>
                    <Foto url={p.sabores.find(s => s.tsn_foto)?.tsn_foto ?? p.foto} lado={40} texto="—" />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 700, lineHeight: 1.3 }}>{p.nombre}</span>
                      <span style={{ fontSize: 10, color: listos === p.sabores.length ? '#4CAF50' : '#F0B429' }}>
                        {listos}/{p.sabores.length} sabores revisados
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </aside>

          <main style={{ minWidth: 0 }}>
            {!producto ? (
              <div style={{ padding: 40, textAlign: 'center', border: '1px dashed var(--border)', borderRadius: 14, color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6 }}>
                Elige un producto de la lista.<br />
                Para cada sabor verás las fotos de TSN que más se parecen: da clic en <b>“Usar esta”</b> en la correcta,
                o en <b>“No existe en TSN”</b> si TSN no lo maneja (se queda tu foto).
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ ...caja, padding: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
                  <Foto url={producto.foto} lado={56} />
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{producto.nombre}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tu foto general · {producto.categoria ?? 'Sin categoría'} · tu nombre no cambia</div>
                  </div>
                </div>

                {producto.sabores.map(s => {
                  const sug = sugerencias?.[s.id] ?? []
                  return (
                    <section key={s.id} style={{ ...caja, padding: 14 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>{nombreSabor(s)}</div>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>existencia {s.existencia} · vendidos 90 días {s.vendidos_90d}</span>
                        <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, color: s.tsn_id ? '#4CAF50' : s.sin_pareja ? 'var(--text-muted)' : '#F0B429' }}>
                          {s.tsn_id ? '✓ Con foto de TSN' : s.sin_pareja ? 'No existe en TSN' : 'Por revisar'}
                        </span>
                      </div>

                      {s.tsn_id ? (
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                          <Foto url={s.tsn_foto} lado={90} texto="TSN sin foto" />
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', flex: 1, minWidth: 200 }}>{s.tsn_nombre}</div>
                          <button type="button" disabled={guardando === s.id} onClick={() => guardar(s, { quitar: true })} style={boton('#FF6B6B')}>Quitar enlace</button>
                        </div>
                      ) : (
                        <>
                          {s.sin_pareja ? (
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                              <Foto url={s.foto_propia ?? producto.foto} lado={90} />
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', flex: 1 }}>Se muestra tu foto.</span>
                              <button type="button" disabled={guardando === s.id} onClick={() => guardar(s, { quitar: true })} style={boton('var(--text-muted)')}>Volver a revisar</button>
                            </div>
                          ) : (
                            <div style={{ display: 'grid', gap: 8 }}>
                              {buscandoSug && <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>Buscando en TSN…</p>}
                              {!buscandoSug && sug.length === 0 && <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>No encontré nada parecido en TSN.</p>}
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8 }}>
                                {sug.map(t => tarjetaTsn(s, t))}
                              </div>
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                                <button type="button" disabled={guardando === s.id} onClick={() => guardar(s, { sinPareja: true })} style={boton('var(--text-muted)')}>
                                  No existe en TSN
                                </button>
                                <button type="button" onClick={() => { setBuscarEn(buscarEn === s.id ? null : s.id); setResultados([]); setTextoTsn(`${producto.nombre.split(' - ').pop() ?? ''} ${s.sabor ?? ''}`.trim()) }}
                                  style={boton('#8CA8FF')}>
                                  🔍 Buscar otro en TSN
                                </button>
                              </div>
                              {buscarEn === s.id && (
                                <div style={{ display: 'grid', gap: 8, padding: 10, borderRadius: 10, border: '1px dashed var(--border)' }}>
                                  <form onSubmit={buscarTsn} style={{ display: 'flex', gap: 8 }}>
                                    <input value={textoTsn} onChange={e => setTextoTsn(e.target.value)} placeholder="Ej. isophorm hot chocolate"
                                      style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12 }} />
                                    <button type="submit" style={boton('#8CA8FF', true)}>Buscar</button>
                                  </form>
                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8 }}>
                                    {resultados.map(t => tarjetaTsn(s, t, false))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
