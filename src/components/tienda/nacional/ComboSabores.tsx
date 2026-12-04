'use client'

import { useEffect, useRef, useState } from 'react'
import { cldUrl } from '@/lib/cloudinary'
import type { ProductoNacional } from '@/lib/tsnApi'
import type { NuevoItem } from '@/contexts/NationalCartContext'

interface Opcion {
  id: string
  nombre: string
  foto_url: string | null
  pocas_piezas: boolean
}

type Componente =
  | { lugar: number; tipo: 'sabor' | 'accesorio'; texto: string; cantidad: number; opciones: Opcion[] }
  | { lugar: number; tipo: 'incluido'; texto: string; cantidad: number; producto: string }

interface ComboData {
  disponible: boolean
  cantidad_minima: number
  componentes: Componente[]
}

const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "1 NANO PHARMA. NANO WHEY…, 57 SERV. (2/3)" → "NANO PHARMA. NANO WHEY…, 57 SERV." */
const tituloLugar = (texto: string) => texto.replace(/^\s*\d+\s*(x\s*)?/i, '').replace(/\s*\(\d+\/\d+\)\s*$/, '').trim()

/**
 * Lo que distingue a cada opción (normalmente el sabor): lo que dice después de "SABOR:" o,
 * si no lo trae, lo que cambia entre las opciones del mismo lugar, p. ej. "(LEMON JOLT)".
 */
function saborDe(nombre: string, todas: Opcion[]) {
  const m = nombre.match(/SABOR\s*:\s*(.+)$/i)
  if (m) return m[1].trim()
  if (todas.length < 2) return nombre
  let comun = todas[0].nombre
  for (const o of todas) while (!o.nombre.startsWith(comun)) comun = comun.slice(0, -1)
  const resto = nombre.slice(comun.length).replace(/^[\s.,:(-]+|[\s)]+$/g, '').trim()
  return resto || nombre
}

export default function ComboSabores({ producto, onAgregar, onCerrar }: {
  producto: ProductoNacional
  onAgregar: (item: NuevoItem, cantidad: number) => void
  onCerrar: () => void
}) {
  const [data, setData] = useState<ComboData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elegidos, setElegidos] = useState<Record<number, Opcion>>({})
  const cerrarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/store/nacional/combo/${producto.id}`, { signal: controller.signal })
      .then(async r => {
        const json = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(json.error || 'No se pudieron cargar los sabores.')
        return json as ComboData
      })
      .then(combo => {
        setData(combo)
        // Donde solo hay una opción (p. ej. creatina sin sabor) se elige sola.
        const solos: Record<number, Opcion> = {}
        for (const c of combo.componentes) {
          if (c.tipo !== 'incluido' && c.opciones.length === 1) solos[c.lugar] = c.opciones[0]
        }
        setElegidos(solos)
      })
      .catch(e => { if ((e as Error).name !== 'AbortError') setError((e as Error).message) })
    return () => controller.abort()
  }, [producto.id])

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

  const lugares = data?.componentes.filter(c => c.tipo !== 'incluido') ?? []
  const incluidos = data?.componentes.filter(c => c.tipo === 'incluido') ?? []
  const faltan = lugares.filter(c => !elegidos[c.lugar]).length
  const listo = Boolean(data?.disponible) && faltan === 0
  const minimo = data?.cantidad_minima ?? 1

  const agregar = () => {
    if (!data || !listo) return
    onAgregar({
      id: producto.id,
      nombre: producto.nombre,
      precio: producto.precio,
      foto_url: producto.foto_url,
      participa_envio_gratis: producto.participa_envio_gratis,
      sabores: lugares.map(c => ({ id: elegidos[c.lugar].id, nombre: elegidos[c.lugar].nombre })),
      incluye: incluidos.map(c => c.texto),
      cantidad_minima: minimo > 1 ? minimo : undefined,
    }, minimo)
    onCerrar()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Elegir sabores: ${producto.nombre}`} onClick={onCerrar} className="nx-modal-fondo">
      <div onClick={e => e.stopPropagation()} className="nx-modal">
        <div style={{ padding: '16px 56px 12px 16px', borderBottom: '1px solid #ECEAE5' }}>
          <p style={{ margin: 0, fontSize: '11px', color: '#C8102E', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Arma tu combo</p>
          <h2 style={{ margin: '4px 0 0', fontSize: '14.5px', lineHeight: 1.35 }}>{producto.nombre}</h2>
          <p style={{ margin: '6px 0 0', fontSize: '19px', fontWeight: 800 }}>
            {fmt(producto.precio)}
            {minimo > 1 && <span style={{ fontSize: '12px', fontWeight: 600, color: '#B45309' }}> c/u · mínimo {minimo} piezas</span>}
          </p>
          <button ref={cerrarRef} type="button" onClick={onCerrar} aria-label="Cerrar" className="nx-cerrar">✕</button>
        </div>

        <div style={{ padding: '14px 16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {error ? (
            <p role="alert" style={{ color: '#B91C1C', margin: 0 }}>{error}</p>
          ) : !data ? (
            <p role="status" style={{ color: '#6B6B6B', margin: 0 }}>Cargando sabores…</p>
          ) : !data.disponible ? (
            <p role="alert" style={{ color: '#B91C1C', margin: 0 }}>Este combo se agotó por ahora.</p>
          ) : (
            <>
              {lugares.map((c, n) => (
                <fieldset key={c.lugar} style={{ border: 'none', margin: 0, padding: 0 }}>
                  <legend style={{ padding: 0, marginBottom: '8px', fontSize: '13px', color: '#4A4A4A', lineHeight: 1.35 }}>
                    <strong style={{ color: elegidos[c.lugar] ? '#15803D' : '#B45309' }}>
                      {elegidos[c.lugar] ? '✓' : `${n + 1}.`} {c.tipo === 'accesorio' ? 'Elige accesorio' : 'Elige sabor'}
                    </strong>
                    {' · '}{tituloLugar(c.texto)}
                  </legend>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {c.opciones.map(o => {
                      const activo = elegidos[c.lugar]?.id === o.id
                      return (
                        <label key={o.id} className="nx-opcion" data-activo={activo}>
                          <input type="radio" name={`lugar-${c.lugar}`} checked={activo}
                            onChange={() => setElegidos(prev => ({ ...prev, [c.lugar]: o }))}
                            style={{ accentColor: '#15803D', width: '18px', height: '18px', flexShrink: 0 }} />
                          <span style={{ width: '44px', height: '44px', flexShrink: 0, background: '#fff', border: '1px solid #F0EEE9', borderRadius: '8px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {o.foto_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={cldUrl(o.foto_url, { width: 88 })} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                            )}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#141414' }}>{saborDe(o.nombre, c.opciones)}</span>
                            <span style={{ display: 'block', fontSize: '11px', color: '#8A8A8A', overflowWrap: 'anywhere' }}>
                              {o.nombre}{o.pocas_piezas ? ' · pocas piezas' : ''}
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
              {incluidos.length > 0 && (
                <div style={{ background: '#F6F4EF', borderRadius: '12px', padding: '12px 14px' }}>
                  <p style={{ margin: '0 0 6px', fontSize: '13px', fontWeight: 700 }}>🎁 Incluye</p>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: '#4A4A4A' }}>
                    {incluidos.map(c => <li key={c.lugar}>{c.texto}</li>)}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        <div style={{ padding: '12px 16px', borderTop: '1px solid #ECEAE5' }}>
          <button type="button" onClick={agregar} disabled={!listo} className="nx-btn nx-btn-grande">
            {!data ? 'Cargando…' : listo
              ? `Agregar combo${minimo > 1 ? ` (${minimo} piezas)` : ''} al carrito`
              : faltan ? `Elige ${faltan} sabor${faltan === 1 ? '' : 'es'} más` : 'No disponible'}
          </button>
        </div>
      </div>
    </div>
  )
}
