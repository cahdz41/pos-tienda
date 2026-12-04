'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cldUrl } from '@/lib/cloudinary'
import { ENVIO_GRATIS_PIEZAS } from '@/lib/envioNacional'
import type { ProductoNacional } from '@/lib/tsnApi'
import { useNationalCart } from '@/contexts/NationalCartContext'
import ComboSabores from '@/components/tienda/nacional/ComboSabores'

const POR_PAGINA = 24

const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Letra para la barra A–Z: A–Z (Ñ cuenta como N); números y símbolos van en "#". */
const letraDe = (nombre: string) => {
  const c = normalizar(nombre.trim()).charAt(0).toUpperCase()
  return c >= 'A' && c <= 'Z' ? c : '#'
}

// Estilos que necesitan media queries o ::placeholder (no se pueden en style={}).
const CSS = `
.nc-input { box-sizing: border-box; min-width: 0; max-width: 100%; background: #1A1A1A; border: 1px solid #3A3A3A; border-radius: 10px; color: #fff; padding: 12px 14px; font-size: 15px; outline: none; color-scheme: dark; }
.nc-input::placeholder { color: #9A9A9A; }
.nc-input:focus { border-color: #dc2626; box-shadow: 0 0 0 3px rgba(220,38,38,0.2); }
.nc-grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 640px) { .nc-grid { gap: 14px; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); } }
.nc-letras { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 14px; }
.nc-letra { flex: 0 0 auto; min-width: 30px; height: 32px; padding: 0 6px; border-radius: 8px; border: 1px solid #333; background: #151515; color: #ddd; font-size: 13px; font-weight: 700; cursor: pointer; }
.nc-letra[aria-pressed="true"] { background: #dc2626; border-color: #dc2626; color: #fff; }
.nc-letra:disabled { opacity: 0.3; cursor: default; }
.nc-foto { all: unset; box-sizing: border-box; cursor: zoom-in; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.nc-foto:focus-visible { outline: 2px solid #dc2626; outline-offset: -2px; }
`

export default function NationalCatalog({ productos }: { productos: ProductoNacional[] }) {
  const cart = useNationalCart()
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('')
  const [letra, setLetra] = useState('')
  const [soloGratis, setSoloGratis] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [ampliado, setAmpliado] = useState<ProductoNacional | null>(null)
  const cerrarFoto = useCallback(() => setAmpliado(null), [])
  const [comboAbierto, setComboAbierto] = useState<ProductoNacional | null>(null)
  const cerrarCombo = useCallback(() => setComboAbierto(null), [])

  const categorias = useMemo(
    () => Array.from(new Set(productos.flatMap(p => p.categoria ? [p.categoria] : []))).sort(),
    [productos],
  )

  // Todo menos la letra: así la barra solo apaga letras que no tienen productos con los demás filtros.
  const sinLetra = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    return productos.filter(p =>
      (!categoria || p.categoria === categoria)
      && (!soloGratis || p.participa_envio_gratis)
      && palabras.every(w => normalizar(p.nombre).includes(w)))
  }, [productos, busqueda, categoria, soloGratis])

  const letrasConProductos = useMemo(() => new Set(sinLetra.map(p => letraDe(p.nombre))), [sinLetra])
  const filtrados = useMemo(() => letra ? sinLetra.filter(p => letraDe(p.nombre) === letra) : sinLetra, [sinLetra, letra])

  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const actual = Math.min(pagina, paginas)
  const visibles = filtrados.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA)
  const enCarrito = new Map<string, number>()
  for (const i of cart.items) enCarrito.set(i.id, (enCarrito.get(i.id) ?? 0) + i.cantidad)
  const faltan = Math.max(0, ENVIO_GRATIS_PIEZAS - cart.piezasParticipantes)

  const irAPagina = (n: number) => {
    setPagina(n)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Los combos abren la ventana para elegir sabores antes de ir al carrito.
  const agregar = (p: ProductoNacional) => {
    if (p.es_combo) {
      setAmpliado(null)
      setComboAbierto(p)
      return
    }
    cart.agregar({ id: p.id, nombre: p.nombre, precio: p.precio, foto_url: p.foto_url, participa_envio_gratis: p.participa_envio_gratis })
  }
  const textoBoton = (p: ProductoNacional, cantidad: number, largo = false) => p.es_combo
    ? (cantidad ? `✓ En carrito (${cantidad}) · otro` : 'Elegir sabores')
    : (cantidad ? `✓ En carrito (${cantidad}) · +1` : largo ? 'Agregar al carrito' : 'Agregar')

  const letras = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

  return (
    <>
      <style>{CSS}</style>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <input
          type="search"
          className="nc-input"
          value={busqueda}
          onChange={e => { setBusqueda(e.target.value); setPagina(1) }}
          placeholder="🔍 Buscar producto o marca…"
          aria-label="Buscar producto"
          style={{ flex: '1 1 260px' }}
        />
        <select
          className="nc-input"
          value={categoria}
          onChange={e => { setCategoria(e.target.value); setPagina(1) }}
          aria-label="Categoría"
          style={{ flex: '1 1 220px' }}
        >
          <option value="">Todas las categorías</option>
          {categorias.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', color: 'rgba(255,255,255,0.85)', cursor: 'pointer' }}>
          <input type="checkbox" checked={soloGratis} onChange={e => { setSoloGratis(e.target.checked); setPagina(1) }} style={{ width: '18px', height: '18px', accentColor: '#16a34a' }} />
          Solo los que participan en envío gratis
        </label>
      </div>

      <div className="nc-letras" role="group" aria-label="Buscar por letra">
        <button type="button" className="nc-letra" aria-pressed={!letra} onClick={() => { setLetra(''); setPagina(1) }}>Todas</button>
        {letras.map(l => (
          <button
            key={l}
            type="button"
            className="nc-letra"
            aria-pressed={letra === l}
            aria-label={l === '#' ? 'Productos que empiezan con número' : `Productos que empiezan con ${l}`}
            disabled={!letrasConProductos.has(l) && letra !== l}
            onClick={() => { setLetra(letra === l ? '' : l); setPagina(1) }}
          >
            {l}
          </button>
        ))}
      </div>

      <p style={{ fontSize: '13px', color: '#888', margin: '0 0 14px' }}>
        {filtrados.length} producto{filtrados.length === 1 ? '' : 's'}{letra ? ` con la letra ${letra}` : ''}
      </p>

      {visibles.length === 0 ? (
        <p style={{ color: 'rgba(255,255,255,0.6)', padding: '40px 0', textAlign: 'center' }}>No encontramos productos con esos filtros.</p>
      ) : (
        <ul className="nc-grid">
          {visibles.map(p => {
            const cantidad = enCarrito.get(p.id) ?? 0
            return (
              <li key={p.id} style={{
                background: '#0D0D0D', border: '1px solid #1E1E1E', borderRadius: '14px', overflow: 'hidden',
                display: 'flex', flexDirection: 'column', minWidth: 0,
              }}>
                <div style={{ aspectRatio: '4/5', background: '#111', position: 'relative' }}>
                  <button type="button" className="nc-foto" onClick={() => setAmpliado(p)} aria-label={`Ver en grande: ${p.nombre}`}>
                    {p.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cldUrl(p.foto_url, { width: 400 })} alt="" loading="lazy" decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '8px', boxSizing: 'border-box' }} />
                    ) : (
                      <span aria-hidden="true" style={{ fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800, fontSize: '64px', color: '#1E1800' }}>
                        {p.nombre.charAt(0)}
                      </span>
                    )}
                  </button>
                  <span aria-hidden="true" style={{
                    position: 'absolute', top: '8px', right: '8px', width: '28px', height: '28px', borderRadius: '50%',
                    background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', pointerEvents: 'none',
                  }}>
                    🔍
                  </span>
                  {p.participa_envio_gratis && (
                    <span style={{
                      position: 'absolute', top: '8px', left: '8px', right: '42px', background: 'rgba(22,163,74,0.92)', color: '#fff',
                      borderRadius: '6px', padding: '3px 6px', fontSize: '10px', fontWeight: 800, lineHeight: 1.25, width: 'fit-content', pointerEvents: 'none',
                    }}>
                      🚚 Participa en envío gratis
                    </span>
                  )}
                  {p.es_combo && (
                    <span style={{
                      position: 'absolute', bottom: '8px', right: '8px', background: 'rgba(240,180,41,0.92)', color: '#000',
                      borderRadius: '6px', padding: '3px 8px', fontSize: '10px', fontWeight: 800, pointerEvents: 'none',
                    }}>
                      🎁 Combo
                    </span>
                  )}
                  {p.pocas_piezas && (
                    <span style={{
                      position: 'absolute', bottom: '8px', left: '8px', background: 'rgba(240,180,41,0.15)',
                      border: '1px solid rgba(240,180,41,0.35)', color: '#F0B429', borderRadius: '6px',
                      padding: '3px 8px', fontSize: '10px', fontWeight: 700, pointerEvents: 'none',
                    }}>
                      Pocas piezas
                    </span>
                  )}
                </div>
                <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                  {p.marca && <span style={{ fontSize: '10px', color: '#888', letterSpacing: '0.06em', textTransform: 'uppercase', overflowWrap: 'anywhere' }}>{p.marca}</span>}
                  <h2 style={{ fontSize: '12.5px', fontWeight: 600, color: '#eee', margin: 0, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{p.nombre}</h2>
                  <p style={{ margin: 'auto 0 0', fontSize: '17px', fontWeight: 800, color: '#fff' }}>{fmt(p.precio)}</p>
                  <button
                    type="button"
                    onClick={() => agregar(p)}
                    aria-label={p.es_combo ? `Elegir sabores de ${p.nombre}` : `Agregar ${p.nombre} al carrito`}
                    style={{
                      background: cantidad ? '#14532d' : '#dc2626', color: '#fff', border: 'none', borderRadius: '10px',
                      padding: '10px 6px', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {textoBoton(p, cantidad)}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {paginas > 1 && (
        <nav aria-label="Páginas" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '28px', flexWrap: 'wrap' }}>
          <button type="button" className="nc-input" disabled={actual <= 1} onClick={() => irAPagina(actual - 1)} style={{ cursor: 'pointer', opacity: actual <= 1 ? 0.4 : 1 }}>← Anterior</button>
          <select className="nc-input" value={actual} onChange={e => irAPagina(Number(e.target.value))} aria-label="Página">
            {Array.from({ length: paginas }, (_, i) => <option key={i + 1} value={i + 1}>Página {i + 1} de {paginas}</option>)}
          </select>
          <button type="button" className="nc-input" disabled={actual >= paginas} onClick={() => irAPagina(actual + 1)} style={{ cursor: 'pointer', opacity: actual >= paginas ? 0.4 : 1 }}>Siguiente →</button>
        </nav>
      )}

      {comboAbierto && (
        <ComboSabores producto={comboAbierto} onAgregar={cart.agregar} onCerrar={cerrarCombo} />
      )}

      {ampliado && (
        <FotoAmpliada
          producto={ampliado}
          textoBoton={textoBoton(ampliado, enCarrito.get(ampliado.id) ?? 0, true)}
          cantidad={enCarrito.get(ampliado.id) ?? 0}
          onAgregar={() => agregar(ampliado)}
          onCerrar={cerrarFoto}
        />
      )}

      {cart.hydrated && cart.piezas > 0 && (
        <div style={{
          // bottom 84px: deja libre el botón flotante del asistente (esquina inferior derecha).
          position: 'fixed', left: '16px', right: '16px', bottom: '84px', zIndex: 40, maxWidth: '720px', margin: '0 auto',
          background: '#111', border: '1px solid #2a2a2a', borderRadius: '16px', padding: '12px 16px',
          display: 'flex', alignItems: 'center', gap: '12px', boxShadow: '0 10px 30px rgba(0,0,0,0.6)',
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#fff' }}>
              {cart.piezas} producto{cart.piezas === 1 ? '' : 's'} · {fmt(cart.subtotal)}
            </p>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: faltan ? '#F0B429' : '#4ade80' }}>
              {faltan
                ? `Agrega ${faltan} producto${faltan === 1 ? '' : 's'} participante${faltan === 1 ? '' : 's'} para envío gratis`
                : '🚚 ¡Tu pedido ya califica para envío gratis!'}
            </p>
          </div>
          <Link href="/tienda/nacional/carrito" style={{
            background: '#16a34a', color: '#fff', borderRadius: '12px', padding: '12px 18px',
            fontSize: '14px', fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap',
          }}>
            Ver carrito →
          </Link>
        </div>
      )}
    </>
  )
}

function FotoAmpliada({ producto, cantidad, textoBoton, onAgregar, onCerrar }: {
  producto: ProductoNacional
  cantidad: number
  textoBoton: string
  onAgregar: () => void
  onCerrar: () => void
}) {
  const cerrarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    cerrarRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      anterior?.focus()
    }
  }, [onCerrar])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={producto.nombre}
      onClick={onCerrar}
      style={{
        position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.88)', boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'relative', boxSizing: 'border-box', width: '100%', maxWidth: '560px', maxHeight: '100%', overflowY: 'auto',
          background: '#0D0D0D', border: '1px solid #2a2a2a', borderRadius: '18px', padding: '16px',
        }}
      >
        <button
          ref={cerrarRef}
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          style={{
            position: 'absolute', top: '10px', right: '10px', width: '40px', height: '40px', borderRadius: '50%',
            border: '1px solid #333', background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: '20px', cursor: 'pointer', zIndex: 1,
          }}
        >
          ✕
        </button>
        <div style={{ background: '#fff', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '240px' }}>
          {producto.foto_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cldUrl(producto.foto_url, { width: 1000 })} alt={producto.nombre}
              style={{ width: '100%', maxHeight: '62vh', objectFit: 'contain', borderRadius: '12px' }} />
          ) : (
            <span style={{ color: '#666', padding: '40px' }}>Sin foto</span>
          )}
        </div>
        {producto.marca && <p style={{ margin: '14px 0 0', fontSize: '11px', color: '#888', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{producto.marca}</p>}
        <h2 style={{ margin: '4px 0 0', fontSize: '16px', color: '#fff', lineHeight: 1.35 }}>{producto.nombre}</h2>
        {producto.participa_envio_gratis && (
          <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#4ade80', fontWeight: 700 }}>🚚 Participa en envío gratis</p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '14px' }}>
          <span style={{ fontSize: '22px', fontWeight: 800, color: '#fff' }}>{fmt(producto.precio)}</span>
          <button
            type="button"
            onClick={onAgregar}
            style={{
              background: cantidad ? '#14532d' : '#dc2626', color: '#fff', border: 'none', borderRadius: '12px',
              padding: '12px 18px', fontSize: '14px', fontWeight: 800, cursor: 'pointer',
            }}
          >
            {textoBoton}
          </button>
        </div>
      </div>
    </div>
  )
}
