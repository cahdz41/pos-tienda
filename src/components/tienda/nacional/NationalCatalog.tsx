'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cldUrl } from '@/lib/cloudinary'
import { ENVIO_COMBO_COSTO, ENVIO_GRATIS_PIEZAS } from '@/lib/envioNacional'
import type { ProductoNacional } from '@/lib/tsnApi'
import { urlProductoNacional } from '@/lib/productoNacionalUrl'
import { ordenCategoria } from '@/lib/categoriasChocholand'
import { useNationalCart } from '@/contexts/NationalCartContext'
import ComboSabores from '@/components/tienda/nacional/ComboSabores'
import { fmt } from '@/components/tienda/nacional/formato'

const POR_PAGINA = 24

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Letra para la barra A–Z: A–Z (Ñ cuenta como N); números y símbolos van en "#". */
const letraDe = (nombre: string) => {
  const c = normalizar(nombre.trim()).charAt(0).toUpperCase()
  return c >= 'A' && c <= 'Z' ? c : '#'
}

/**
 * `completo` = false: llegaron solo los primeros productos en el HTML (para que la página
 * cargue rápido) y el resto se pide a /api/store/nacional/productos al abrir.
 * `total` y `categoriasTodas` vienen del servidor para mostrarlos bien desde el inicio.
 */
export default function NationalCatalog({ productos: iniciales, completo = true, total, categoriasTodas }: {
  productos: ProductoNacional[]
  completo?: boolean
  total?: number
  categoriasTodas?: string[]
}) {
  const [todos, setTodos] = useState<ProductoNacional[] | null>(completo ? iniciales : null)
  const productos = todos ?? iniciales
  const cargandoResto = !todos

  useEffect(() => {
    if (completo) return
    let vivo = true
    fetch('/api/store/nacional/productos')
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (vivo && Array.isArray(data?.productos) && data.productos.length) setTodos(data.productos) })
      .catch(() => { /* se queda con los primeros; la página sigue funcionando */ })
    return () => { vivo = false }
  }, [completo])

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
  const inicioRef = useRef<HTMLDivElement>(null)

  const categorias = useMemo(
    () => Array.from(new Set([...(categoriasTodas ?? []), ...productos.flatMap(p => p.categoria ? [p.categoria] : [])]))
      .sort((a, b) => ordenCategoria(a) - ordenCategoria(b) || a.localeCompare(b, 'es')),
    [productos, categoriasTodas],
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
    inicioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

  const letras = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

  return (
    <>
      <div ref={inicioRef} style={{ scrollMarginTop: '80px' }} />
      <div className="nx-filtros">
        <input
          type="search"
          className="nx-input"
          value={busqueda}
          onChange={e => { setBusqueda(e.target.value); setPagina(1) }}
          placeholder="🔍 Buscar producto o marca…"
          aria-label="Buscar producto"
          style={{ flex: '1 1 260px' }}
        />
        <select
          className="nx-input"
          value={categoria}
          onChange={e => { setCategoria(e.target.value); setPagina(1) }}
          aria-label="Categoría"
          style={{ flex: '1 1 220px' }}
        >
          <option value="">Todas las categorías</option>
          {categorias.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="nx-check">
          <input type="checkbox" checked={soloGratis} onChange={e => { setSoloGratis(e.target.checked); setPagina(1) }} />
          Solo los que participan en envío gratis
        </label>
      </div>

      <div className="nx-letras" role="group" aria-label="Buscar por letra">
        <button type="button" className="nx-letra" aria-pressed={!letra} onClick={() => { setLetra(''); setPagina(1) }}>Todas</button>
        {letras.map(l => (
          <button
            key={l}
            type="button"
            className="nx-letra"
            aria-pressed={letra === l}
            aria-label={l === '#' ? 'Productos que empiezan con número' : `Productos que empiezan con ${l}`}
            disabled={!letrasConProductos.has(l) && letra !== l}
            onClick={() => { setLetra(letra === l ? '' : l); setPagina(1) }}
          >
            {l}
          </button>
        ))}
      </div>

      <p className="nx-conteo">
        {cargandoResto
          ? <>{total ?? filtrados.length} productos · <span style={{ color: '#8A8A8A' }}>cargando el catálogo completo…</span></>
          : <>{filtrados.length} producto{filtrados.length === 1 ? '' : 's'}{letra ? ` con la letra ${letra}` : ''}</>}
      </p>

      {visibles.length === 0 ? (
        <p style={{ color: '#6B6B6B', padding: '40px 0', textAlign: 'center' }}>No encontramos productos con esos filtros.</p>
      ) : (
        <ul className="nx-grid">
          {visibles.map(p => {
            const cantidad = enCarrito.get(p.id) ?? 0
            return (
              <li key={p.id} className="nx-card">
                <div className="nx-card-foto">
                  <button type="button" className="nx-foto" onClick={() => setAmpliado(p)} aria-label={`Ver en grande: ${p.nombre}`}>
                    {p.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cldUrl(p.foto_url, { width: 400 })} alt={p.nombre} loading="lazy" decoding="async" />
                    ) : (
                      <span aria-hidden="true" className="nx-inicial">{p.nombre.charAt(0)}</span>
                    )}
                  </button>
                  <span aria-hidden="true" className="nx-lupa">🔍</span>
                  {p.participa_envio_gratis && <span className="nx-badge nx-badge-gratis">🚚 Participa en envío gratis</span>}
                  {p.categoria === 'Combos' && <span className="nx-badge nx-badge-combo">🎁 Combo · Envío ${ENVIO_COMBO_COSTO}</span>}
                  {p.pocas_piezas && <span className="nx-badge nx-badge-pocas">Pocas piezas</span>}
                </div>
                <div className="nx-card-info">
                  {p.marca && <span className="nx-marca">{p.marca}</span>}
                  <h2 className="nx-nombre"><Link href={urlProductoNacional(p)} prefetch={false}>{p.nombre}</Link></h2>
                  <p className="nx-precio">{fmt(p.precio)}</p>
                  <BotonAgregar producto={p} cantidad={cantidad} onClick={() => agregar(p)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {paginas > 1 && (
        <nav aria-label="Páginas" className="nx-paginas">
          <button type="button" className="nx-input" disabled={actual <= 1} onClick={() => irAPagina(actual - 1)} style={{ cursor: 'pointer', opacity: actual <= 1 ? 0.4 : 1 }}>← Anterior</button>
          <select className="nx-input" value={actual} onChange={e => irAPagina(Number(e.target.value))} aria-label="Página">
            {Array.from({ length: paginas }, (_, i) => <option key={i + 1} value={i + 1}>Página {i + 1} de {paginas}</option>)}
          </select>
          <button type="button" className="nx-input" disabled={actual >= paginas} onClick={() => irAPagina(actual + 1)} style={{ cursor: 'pointer', opacity: actual >= paginas ? 0.4 : 1 }}>Siguiente →</button>
        </nav>
      )}

      {comboAbierto && <ComboSabores producto={comboAbierto} onAgregar={cart.agregar} onCerrar={cerrarCombo} />}

      {ampliado && (
        <FotoAmpliada
          producto={ampliado}
          cantidad={enCarrito.get(ampliado.id) ?? 0}
          onAgregar={() => agregar(ampliado)}
          onCerrar={cerrarFoto}
        />
      )}

      <BarraCarrito piezas={cart.hydrated ? cart.piezas : 0} subtotal={cart.subtotal} faltan={faltan} />
    </>
  )
}

/** Texto del botón según si es combo y si ya está en el carrito. */
export function textoAgregar(p: Pick<ProductoNacional, 'es_combo'>, cantidad: number, largo = false) {
  if (p.es_combo) return cantidad ? `✓ En carrito (${cantidad}) · otro` : 'Elegir sabores'
  if (cantidad) return `✓ En carrito (${cantidad}) · +1`
  return largo ? 'Agregar al carrito' : 'Agregar'
}

export function BotonAgregar({ producto, cantidad, onClick, largo = false }: {
  producto: ProductoNacional
  cantidad: number
  onClick: () => void
  largo?: boolean
}) {
  return (
    <button
      type="button"
      className={`nx-btn${largo ? ' nx-btn-grande' : ''}`}
      data-en-carrito={cantidad > 0}
      onClick={onClick}
      aria-label={producto.es_combo ? `Elegir sabores de ${producto.nombre}` : `Agregar ${producto.nombre} al carrito`}
    >
      {textoAgregar(producto, cantidad, largo)}
    </button>
  )
}

export function BarraCarrito({ piezas, subtotal, faltan }: { piezas: number; subtotal: number; faltan: number }) {
  if (piezas <= 0) return null
  return (
    // bottom 84px: deja libre el botón flotante del asistente (esquina inferior derecha).
    <div className="nx-barra">
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
          {piezas} producto{piezas === 1 ? '' : 's'} · {fmt(subtotal)}
        </p>
        <p style={{ margin: '2px 0 0', fontSize: '12px', color: faltan ? '#FCD34D' : '#86EFAC' }}>
          {faltan
            ? `Agrega ${faltan} producto${faltan === 1 ? '' : 's'} participante${faltan === 1 ? '' : 's'} para envío gratis`
            : '🚚 ¡Tu pedido ya califica para envío gratis!'}
        </p>
      </div>
      <Link href="/tienda/nacional/carrito">Ver carrito →</Link>
    </div>
  )
}

function FotoAmpliada({ producto, cantidad, onAgregar, onCerrar }: {
  producto: ProductoNacional
  cantidad: number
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
    <div role="dialog" aria-modal="true" aria-label={producto.nombre} onClick={onCerrar} className="nx-modal-fondo">
      <div onClick={e => e.stopPropagation()} className="nx-modal" style={{ maxWidth: '560px', padding: '16px', overflowY: 'auto' }}>
        <button ref={cerrarRef} type="button" onClick={onCerrar} aria-label="Cerrar" className="nx-cerrar">✕</button>
        <div style={{ background: '#fff', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '240px' }}>
          {producto.foto_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cldUrl(producto.foto_url, { width: 1000 })} alt={producto.nombre}
              style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain' }} />
          ) : (
            <span style={{ color: '#8A8A8A', padding: '40px' }}>Sin foto</span>
          )}
        </div>
        {producto.marca && <p className="nx-marca" style={{ margin: '14px 0 0' }}>{producto.marca}</p>}
        <h2 style={{ margin: '4px 0 0', fontSize: '16px', lineHeight: 1.35 }}>{producto.nombre}</h2>
        {producto.participa_envio_gratis && (
          <p style={{ margin: '8px 0 0', fontSize: '12.5px', color: '#15803D', fontWeight: 700 }}>🚚 Participa en envío gratis</p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '14px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '22px', fontWeight: 800 }}>{fmt(producto.precio)}</span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link href={urlProductoNacional(producto)} className="nx-btn nx-btn-borde" style={{ textDecoration: 'none', padding: '12px 16px' }}>Ver detalles</Link>
            <BotonAgregar producto={producto} cantidad={cantidad} onClick={onAgregar} largo />
          </div>
        </div>
      </div>
    </div>
  )
}
