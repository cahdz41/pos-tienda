'use client'

import { useMemo, useState } from 'react'
import { rankVoiceProductMatches } from '@/lib/voiceProductMatch'
import { faltante, type DatosNuevos, type FilaRecepcion, type VarianteRecepcion } from '@/lib/recepcionBorrador'

interface Props {
  fila: FilaRecepcion
  foto: string | null
  catalogo: VarianteRecepcion[]
  categorias: string[]
  bloqueado: boolean
  onCambio: (cambios: Partial<FilaRecepcion>) => void
  onVariante: (v: VarianteRecepcion) => void
  onProducto: (productId: string) => void
  onQuitar: () => void
}

const COLOR = {
  listo:   { texto: '#4CAF50', borde: '#2D4A2D' },
  duda:    { texto: '#F0B429', borde: '#5A4300' },
  falta:   { texto: '#FF6B6B', borde: '#4A2020' },
}

function Campo({ label, value, onChange, type = 'text', ancho = 'w-full', ...resto }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; ancho?: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'>) {
  return (
    <label className={`block ${ancho}`}>
      <span className="text-xs mb-1 block" style={{ color: 'var(--text-muted)' }}>{label}</span>
      <input
        type={type} value={value} onChange={e => onChange(e.target.value)} {...resto}
        className="w-full rounded-lg px-3 py-2 text-sm"
        style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
      />
    </label>
  )
}

function Opcion({ children, onClick, activa = false, disabled }: { children: React.ReactNode; onClick: () => void; activa?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="px-3 py-2 rounded-lg text-sm font-medium text-left disabled:opacity-50"
      style={{ background: 'var(--bg)', border: `1px solid ${activa ? 'var(--accent)' : 'var(--border)'}`, color: activa ? 'var(--accent)' : 'var(--text)' }}>
      {children}
    </button>
  )
}

export default function Renglon({ fila, foto, catalogo, categorias, bloqueado, onCambio, onVariante, onProducto, onQuitar }: Props) {
  const [buscar, setBuscar] = useState('')
  const variante = fila.variantId ? catalogo.find(v => v.id === fila.variantId) : undefined
  const delProducto = useMemo(() => catalogo.filter(v => v.product_id === fila.productId), [catalogo, fila.productId])
  const nombreProducto = delProducto[0]?.name
  const problema = faltante(fila)
  const color = !problema ? COLOR.listo : fila.estado === 'pendiente' ? COLOR.falta : COLOR.duda
  const n = fila.nuevo
  const cambiarNuevo = (c: Partial<DatosNuevos>) => onCambio({ nuevo: { ...n, ...c } })

  // Un código que ya existe resuelve el renglón al instante, sin dar nada de alta.
  function cambiarCodigo(barcode: string) {
    const existente = barcode.trim() ? catalogo.find(v => v.barcode === barcode.trim()) : undefined
    if (existente) onVariante(existente)
    else cambiarNuevo({ barcode })
  }

  const resultados = useMemo(() => {
    if (buscar.trim().length < 2) return []
    const unicos = [...new Map(catalogo.map(v => [v.product_id, v])).values()]
    return rankVoiceProductMatches(buscar, unicos.map(v => ({ ...v, id: v.product_id, flavor: null, stock: 0 })), 5).map(m => m.item)
  }, [buscar, catalogo])

  function esSaborDe(productId: string) {
    const hermano = catalogo.find(v => v.product_id === productId)
    setBuscar('')
    onCambio({
      productId,
      costo: fila.costo || (hermano?.cost_price ? String(hermano.cost_price) : ''),
      nuevo: { ...n, modo: 'sabor', venta: n.venta || String(hermano?.sale_price || ''), mayoreo: n.mayoreo || String(hermano?.wholesale_price || '') },
    })
  }

  return (
    <li className="rounded-xl p-4 flex gap-4" style={{ background: 'var(--surface)', border: `1px solid ${color.borde}` }}>
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={`Foto ${(fila.foto ?? 0) + 1}`} className="w-16 h-20 object-cover rounded-lg shrink-0" />
      )}
      <fieldset disabled={bloqueado} className="flex-1 min-w-0 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
              {variante?.name ?? nombreProducto ?? fila.leido}
              {variante?.flavor && <span style={{ color: 'var(--accent)' }}> · {variante.flavor}</span>}
            </p>
            {fila.lectura && <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Se leyó: {fila.leido}</p>}
            <p className="text-xs mt-1 font-medium" style={{ color: color.texto }}>{problema ?? 'Listo'}</p>
          </div>
          <button type="button" onClick={onQuitar} className="text-xs px-2 py-1 rounded-lg shrink-0"
            style={{ color: 'var(--text-muted)', border: '1px solid var(--border)' }}>Quitar</button>
        </div>

        {fila.estado === 'producto' && (
          <div className="flex flex-wrap gap-2">
            {fila.opcionesProducto.map(id => (
              <Opcion key={id} onClick={() => onProducto(id)}>{catalogo.find(v => v.product_id === id)?.name}</Opcion>
            ))}
            <Opcion onClick={() => onCambio({ estado: 'pendiente', productId: null })}>No está en mi catálogo</Opcion>
          </div>
        )}
        {fila.estado === 'producto' && (
          <>
            <Campo label="¿No es ninguno? Búscalo" value={buscar} onChange={setBuscar} placeholder="Escribe marca o nombre" />
            {resultados.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {resultados.map(r => <Opcion key={r.id} onClick={() => { setBuscar(''); onProducto(r.id) }}>{r.name}</Opcion>)}
              </div>
            )}
          </>
        )}

        {fila.estado === 'sabor' && (
          <div className="flex flex-wrap gap-2">
            {[...delProducto].sort((a, b) => Number(b.id === fila.sugeridaId) - Number(a.id === fila.sugeridaId)).map(v => (
              <Opcion key={v.id} activa={v.id === fila.sugeridaId} onClick={() => onVariante(v)}>
                {v.flavor ?? 'Sin sabor'}{v.id === fila.sugeridaId ? ' (parece este)' : ''}
              </Opcion>
            ))}
            <Opcion onClick={() => { if (fila.productId) { onCambio({ estado: 'pendiente' }) } }}>Es otro sabor</Opcion>
          </div>
        )}

        {fila.estado === 'repetido' && (
          <div className="flex flex-wrap gap-2">
            <Opcion onClick={onQuitar}>Es el mismo, quitar</Opcion>
            <Opcion onClick={() => onCambio({ estado: 'listo' })}>Llegaron más, sumar aparte</Opcion>
          </div>
        )}

        {fila.estado === 'pendiente' && (
          <div className="flex flex-col gap-3">
            <Campo label="Código de barras" value={n.barcode} onChange={cambiarCodigo} inputMode="numeric" autoComplete="off" placeholder="Escanéalo aquí" />
            <div className="flex flex-wrap gap-2">
              <Opcion activa={n.modo === 'sabor'} onClick={() => fila.productId ? esSaborDe(fila.productId) : cambiarNuevo({ modo: 'sabor' })}>Sabor nuevo de un producto que ya tengo</Opcion>
              <Opcion activa={n.modo === 'producto'} onClick={() => cambiarNuevo({ modo: 'producto' })}>Producto nuevo</Opcion>
            </div>

            {n.modo === 'sabor' && (
              <>
                <Campo label={nombreProducto ? `Producto: ${nombreProducto}. Escribe para cambiarlo` : '¿De qué producto?'} value={buscar} onChange={setBuscar} placeholder="Buscar en tu catálogo" />
                {resultados.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {resultados.map(r => <Opcion key={r.id} onClick={() => esSaborDe(r.id)}>{r.name}</Opcion>)}
                  </div>
                )}
              </>
            )}
            {n.modo === 'producto' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo label="Marca" value={n.marca} onChange={marca => cambiarNuevo({ marca })} />
                <Campo label="Nombre con gramos" value={n.nombre} onChange={nombre => cambiarNuevo({ nombre })} placeholder="Critical Whey 2kg" />
                <label className="block">
                  <span className="text-xs mb-1 block" style={{ color: 'var(--text-muted)' }}>Categoría</span>
                  <select value={n.categoria} onChange={e => cambiarNuevo({ categoria: e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    <option value="">Elegir</option>
                    {categorias.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <Campo label={n.modo === 'sabor' ? 'Sabor' : 'Sabor (si tiene)'} value={n.sabor} onChange={sabor => cambiarNuevo({ sabor })} />
              <Campo label="Precio de venta" value={n.venta} onChange={venta => cambiarNuevo({ venta })} inputMode="decimal" />
              <Campo label="Mayoreo (opcional)" value={n.mayoreo} onChange={mayoreo => cambiarNuevo({ mayoreo })} inputMode="decimal" />
              <Campo label="Caducidad (opcional)" type="date" value={n.caducidad} onChange={caducidad => cambiarNuevo({ caducidad })} />
            </div>
          </div>
        )}

        {(fila.estado === 'listo' || fila.estado === 'pendiente') && (
          <div className="flex flex-wrap items-end gap-3">
            <Campo ancho="w-24" label="Cantidad" value={fila.cantidad} onChange={cantidad => onCambio({ cantidad })} inputMode="numeric" onFocus={e => e.currentTarget.select()} />
            <Campo ancho="w-36" label={fila.estado === 'listo' ? 'Costo (si cambió)' : 'Costo'} value={fila.costo} onChange={costo => onCambio({ costo })} inputMode="decimal"
              placeholder={variante?.cost_price ? String(variante.cost_price) : ''} />
            {variante && <p className="text-xs pb-2.5" style={{ color: 'var(--text-muted)' }}>En stock: {variante.stock}</p>}
          </div>
        )}
      </fieldset>
    </li>
  )
}
