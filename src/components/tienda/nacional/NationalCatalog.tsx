'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { cldUrl } from '@/lib/cloudinary'
import { ENVIO_GRATIS_PIEZAS } from '@/lib/envioNacional'
import type { ProductoNacional } from '@/lib/tsnApi'
import { useNationalCart } from '@/contexts/NationalCartContext'

const POR_PAGINA = 24

const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function NationalCatalog({ productos }: { productos: ProductoNacional[] }) {
  const cart = useNationalCart()
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('')
  const [soloGratis, setSoloGratis] = useState(false)
  const [pagina, setPagina] = useState(1)

  const categorias = useMemo(
    () => Array.from(new Set(productos.flatMap(p => p.categoria ? [p.categoria] : []))).sort(),
    [productos],
  )

  const filtrados = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    return productos.filter(p =>
      (!categoria || p.categoria === categoria)
      && (!soloGratis || p.participa_envio_gratis)
      && palabras.every(w => normalizar(p.nombre).includes(w)))
  }, [productos, busqueda, categoria, soloGratis])

  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const actual = Math.min(pagina, paginas)
  const visibles = filtrados.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA)
  const enCarrito = new Map(cart.items.map(i => [i.id, i.cantidad]))
  const faltan = Math.max(0, ENVIO_GRATIS_PIEZAS - cart.piezasParticipantes)

  const irAPagina = (n: number) => {
    setPagina(n)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const inputStyle: React.CSSProperties = {
    background: '#0D0D0D', border: '1px solid #222', borderRadius: '10px', color: '#fff',
    padding: '11px 14px', fontSize: '14px', outline: 'none',
  }

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
        <input
          type="search"
          value={busqueda}
          onChange={e => { setBusqueda(e.target.value); setPagina(1) }}
          placeholder="Buscar producto o marca…"
          aria-label="Buscar producto"
          style={{ ...inputStyle, flex: '1 1 260px' }}
        />
        <select
          value={categoria}
          onChange={e => { setCategoria(e.target.value); setPagina(1) }}
          aria-label="Categoría"
          style={{ ...inputStyle, flex: '0 1 240px' }}
        >
          <option value="">Todas las categorías</option>
          {categorias.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', color: 'rgba(255,255,255,0.8)', cursor: 'pointer' }}>
          <input type="checkbox" checked={soloGratis} onChange={e => { setSoloGratis(e.target.checked); setPagina(1) }} />
          Solo los que participan en envío gratis
        </label>
      </div>

      <p style={{ fontSize: '13px', color: '#666', margin: '0 0 14px' }}>
        {filtrados.length} producto{filtrados.length === 1 ? '' : 's'}
      </p>

      {visibles.length === 0 ? (
        <p style={{ color: 'rgba(255,255,255,0.6)', padding: '40px 0', textAlign: 'center' }}>No encontramos productos con esos filtros.</p>
      ) : (
        <ul style={{
          listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '14px',
          gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
        }}>
          {visibles.map(p => {
            const cantidad = enCarrito.get(p.id) ?? 0
            return (
              <li key={p.id} style={{
                background: '#0D0D0D', border: '1px solid #161616', borderRadius: '16px', overflow: 'hidden',
                display: 'flex', flexDirection: 'column',
              }}>
                <div style={{ aspectRatio: '4/5', background: '#111', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {p.foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cldUrl(p.foto_url, { width: 400 })} alt={p.nombre} loading="lazy" decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '8px' }} />
                  ) : (
                    <span aria-hidden="true" style={{ fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800, fontSize: '64px', color: '#1E1800' }}>
                      {p.nombre.charAt(0)}
                    </span>
                  )}
                  {p.participa_envio_gratis && (
                    <span style={{
                      position: 'absolute', top: '10px', left: '10px', background: 'rgba(22,163,74,0.9)', color: '#fff',
                      borderRadius: '6px', padding: '3px 8px', fontSize: '10px', fontWeight: 800,
                    }}>
                      🚚 Participa en envío gratis
                    </span>
                  )}
                  {p.pocas_piezas && (
                    <span style={{
                      position: 'absolute', bottom: '10px', left: '10px', background: 'rgba(240,180,41,0.15)',
                      border: '1px solid rgba(240,180,41,0.35)', color: '#F0B429', borderRadius: '6px',
                      padding: '3px 8px', fontSize: '10px', fontWeight: 700,
                    }}>
                      Pocas piezas
                    </span>
                  )}
                </div>
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  {p.marca && <span style={{ fontSize: '10px', color: '#777', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{p.marca}</span>}
                  <h2 style={{ fontSize: '13px', fontWeight: 600, color: '#eee', margin: 0, lineHeight: 1.35 }}>{p.nombre}</h2>
                  <p style={{ margin: 'auto 0 0', fontSize: '18px', fontWeight: 800, color: '#fff' }}>{fmt(p.precio)}</p>
                  <button
                    type="button"
                    onClick={() => cart.agregar({ id: p.id, nombre: p.nombre, precio: p.precio, foto_url: p.foto_url, participa_envio_gratis: p.participa_envio_gratis })}
                    aria-label={`Agregar ${p.nombre} al carrito de envío nacional`}
                    style={{
                      background: cantidad ? '#14532d' : '#dc2626', color: '#fff', border: 'none', borderRadius: '10px',
                      padding: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {cantidad ? `✓ En carrito (${cantidad}) · Agregar otro` : 'Agregar'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {paginas > 1 && (
        <nav aria-label="Páginas" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '28px' }}>
          <button type="button" disabled={actual <= 1} onClick={() => irAPagina(actual - 1)} style={{ ...inputStyle, cursor: 'pointer', opacity: actual <= 1 ? 0.4 : 1 }}>← Anterior</button>
          <select value={actual} onChange={e => irAPagina(Number(e.target.value))} aria-label="Página" style={inputStyle}>
            {Array.from({ length: paginas }, (_, i) => <option key={i + 1} value={i + 1}>Página {i + 1} de {paginas}</option>)}
          </select>
          <button type="button" disabled={actual >= paginas} onClick={() => irAPagina(actual + 1)} style={{ ...inputStyle, cursor: 'pointer', opacity: actual >= paginas ? 0.4 : 1 }}>Siguiente →</button>
        </nav>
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
