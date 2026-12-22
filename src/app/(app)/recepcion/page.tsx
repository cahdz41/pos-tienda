'use client'
// Recepción de mercancía: fotos → la IA lee las etiquetas → resuelves dudas →
// revisas el informe → se suma al stock. Nada toca el inventario antes de confirmar.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import {
  codigosRepetidos, elegirProducto, elegirVariante, faltante, filasDeFoto, filaVacia, itemsParaConfirmar,
  type FilaRecepcion, type VarianteRecepcion,
} from '@/lib/recepcionBorrador'
import type { ProductoLeido } from '@/lib/recepcionVision'
import Renglon from './Renglon'

const CLAVE = 'recepcion-borrador-v1'
const LADO_MAX = 1800
const PESO_MAX = 900_000 // el servidor web corta en 1 MB si no se configura otra cosa

/** Un envío sin respuesta se reintenta idéntico: la base reconoce el id y no suma dos veces. */
interface Envio { id: string; keys: string[]; items: ReturnType<typeof itemsParaConfirmar> }
interface Borrador { filas: FilaRecepcion[]; fotos: string[]; envio: Envio | null }
const VACIO: Borrador = { filas: [], fotos: [], envio: null }

function leerBorrador(): Borrador {
  try {
    const b = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Borrador | null
    return b && Array.isArray(b.filas) && Array.isArray(b.fotos) ? b : VACIO
  } catch { return VACIO }
}

async function prepararFoto(archivo: File): Promise<{ foto: Blob; miniatura: string }> {
  const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const dibujar = (lado: number) => {
    const e = Math.min(1, lado / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * e); c.height = Math.round(img.height * e)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c
  }
  const grande = dibujar(LADO_MAX)
  let foto: Blob | null = null
  for (const calidad of [0.88, 0.75, 0.6, 0.45]) {
    foto = await new Promise<Blob | null>(ok => grande.toBlob(ok, 'image/jpeg', calidad))
    if (foto && foto.size <= PESO_MAX) break
  }
  if (!foto) throw new Error('No se pudo preparar la foto.')
  const miniatura = dibujar(240).toDataURL('image/jpeg', 0.6)
  img.close()
  return { foto, miniatura }
}

async function cargarCatalogo(): Promise<VarianteRecepcion[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createClient() as any
  const filas: VarianteRecepcion[] = []
  for (let p = 0; ; p++) {
    const { data, error } = await supabase.from('product_variants')
      .select('id, product_id, barcode, flavor, stock, cost_price, sale_price, wholesale_price, products(name, category)')
      .order('id').range(p * 1000, p * 1000 + 999)
    if (error) throw new Error(error.message)
    for (const v of data ?? []) {
      if (!v.products?.name) continue
      filas.push({
        id: String(v.id), product_id: String(v.product_id), name: v.products.name, category: v.products.category ?? null,
        barcode: String(v.barcode ?? ''), flavor: v.flavor || null, stock: Number(v.stock ?? 0),
        cost_price: Number(v.cost_price ?? 0), sale_price: Number(v.sale_price ?? 0), wholesale_price: Number(v.wholesale_price ?? 0),
      })
    }
    if (!data || data.length < 1000) return filas
  }
}

function Boton({ children, principal = false, ...p }: { principal?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...p} className="px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
      style={principal ? { background: 'var(--accent)', color: '#000' } : { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
      {children}
    </button>
  )
}

export default function RecepcionPage() {
  const { profile, accessToken } = useAuth()
  const [catalogo, setCatalogo] = useState<VarianteRecepcion[] | null>(null)
  const [borrador, setBorrador] = useState<Borrador>(VACIO)
  const actual = useRef<Borrador>(VACIO)
  const [leyendo, setLeyendo] = useState<string | null>(null)
  const [avisos, setAvisos] = useState<string[]>([])
  const [informe, setInforme] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState<string | null>(null)
  const [paraTodos, setParaTodos] = useState('')
  const selector = useRef<HTMLInputElement>(null)
  const [codigo, setCodigo] = useState<{ codigo: string; expira: string } | null>(null)
  const [lentesActivos, setLentesActivos] = useState(true)

  const cambiar = useCallback((f: (b: Borrador) => Borrador) => {
    actual.current = f(actual.current)
    setBorrador(actual.current)
    try { localStorage.setItem(CLAVE, JSON.stringify(actual.current)) } catch { /* sin espacio: sigue en memoria */ }
  }, [])

  const recargar = useCallback(async () => {
    try { setCatalogo(await cargarCatalogo()) }
    catch (e) { console.error('[Recepción]', e); setAvisos(['No se pudo cargar tu catálogo. Recarga la página.']) }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => { actual.current = leerBorrador(); setBorrador(actual.current); return recargar() })
  }, [recargar])

  // Fotos de los lentes: llegan al servidor y esta pantalla las toma cada 3 segundos.
  useEffect(() => {
    if (!catalogo || !lentesActivos) return
    let vivo = true
    const revisar = async () => {
      if (document.hidden || actual.current.envio) return
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (createClient() as any).rpc('recepcion_tomar_capturas')
      if (!vivo) return
      if (error) { if (error.code === 'PGRST202') setLentesActivos(false); return }
      const llegaron = (data ?? []) as { id: string; miniatura: string | null; productos: ProductoLeido[] }[]
      if (!llegaron.length) return
      const nuevos: string[] = []
      for (const c of llegaron) {
        const n = actual.current.fotos.length
        const res = filasDeFoto(c.productos, n, catalogo, actual.current.filas, () => crypto.randomUUID())
        cambiar(b => ({ ...b, fotos: [...b.fotos, c.miniatura ?? ''], filas: [...b.filas, ...res.filas] }))
        nuevos.push(`Llegó la foto ${n + 1} de los lentes: ${res.filas.length} ${res.filas.length === 1 ? 'producto' : 'productos'}${res.cortados ? `, ${res.cortados} cortado${res.cortados > 1 ? 's' : ''}` : ''}.`)
      }
      setExito(null)
      setAvisos(nuevos)
      setCodigo(null)
    }
    const t = setInterval(() => void revisar(), 3000)
    void revisar()
    return () => { vivo = false; clearInterval(t) }
  }, [catalogo, lentesActivos, cambiar])

  async function vincular() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (createClient() as any).rpc('recepcion_crear_vinculo')
    if (error) { setAvisos([error.code === 'PGRST202' ? 'Falta preparar la base: corre sql/recepcion_lentes.sql en Supabase.' : `No se pudo crear el código. ${error.message}`]); return }
    setCodigo(data as { codigo: string; expira: string })
  }

  const { filas, fotos, envio } = borrador
  const categorias = useMemo(() => [...new Set((catalogo ?? []).map(v => v.category).filter((c): c is string => !!c))].sort(), [catalogo])
  const repetidos = codigosRepetidos(filas)
  const completas = filas.filter(f => faltante(f) === null)
  const pendientes = filas.length - completas.length
  const piezas = completas.reduce((s, f) => s + Number(f.cantidad), 0)

  const cambiarFila = (key: string, f: (x: FilaRecepcion, todas: FilaRecepcion[]) => FilaRecepcion) =>
    cambiar(b => ({ ...b, filas: b.filas.map(x => (x.key === key ? f(x, b.filas) : x)) }))

  async function subir(archivos: File[]) {
    if (!catalogo || !accessToken) return
    setExito(null)
    const nuevos: string[] = []
    for (const [i, archivo] of archivos.entries()) {
      setLeyendo(archivos.length > 1 ? `Leyendo foto ${i + 1} de ${archivos.length}…` : 'Leyendo etiquetas…')
      try {
        const { foto, miniatura } = await prepararFoto(archivo).catch(() => { throw new Error('ese formato no se puede abrir; usa JPG o PNG') })
        const cuerpo = new FormData()
        cuerpo.append('foto', foto, 'foto.jpg')
        const r = await fetch('/api/recepcion/leer-foto', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: cuerpo })
        const j = await r.json().catch(() => ({})) as { productos?: ProductoLeido[]; error?: string }
        if (!r.ok || !j.productos) throw new Error(j.error ?? 'no se pudo leer')
        const n = actual.current.fotos.length
        const res = filasDeFoto(j.productos, n, catalogo, actual.current.filas, () => crypto.randomUUID())
        cambiar(b => ({ ...b, fotos: [...b.fotos, miniatura], filas: [...b.filas, ...res.filas] }))
        if (res.cortados) nuevos.push(`Foto ${n + 1}: ${res.cortados === 1 ? 'un producto salió cortado' : `${res.cortados} productos salieron cortados`}. Toma otra foto de ${res.cortados === 1 ? 'ese' : 'esos'}.`)
        else if (!res.filas.length) nuevos.push(`Foto ${n + 1}: no se reconoció ningún producto.`)
      } catch (e) {
        nuevos.push(`${archivo.name}: ${e instanceof Error ? e.message : 'no se pudo leer'}`)
      }
    }
    setAvisos(nuevos)
    setLeyendo(null)
  }

  async function confirmar() {
    if (guardando) return
    const e: Envio = actual.current.envio ?? { id: crypto.randomUUID(), keys: completas.map(f => f.key), items: itemsParaConfirmar(filas) }
    if (!e.items.length) return
    setGuardando(true)
    setAvisos([])
    cambiar(b => ({ ...b, envio: e }))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (createClient() as any).rpc('confirmar_recepcion', { p_id: e.id, p_items: e.items })
    if (error && !error.code) {
      setAvisos(['Se cortó la conexión y no sabemos si se guardó. Toca "Reintentar": no se sumará dos veces.'])
    } else if (error) {
      // La base lo rechazó completo: nada se sumó y puedes corregir.
      cambiar(b => ({ ...b, envio: null }))
      setAvisos([error.code === 'PGRST202' ? 'Falta preparar la base: corre sql/recepcion_mercancia.sql en Supabase.' : `No se sumó nada. ${error.message}`])
    } else {
      cambiar(b => {
        const quedan = b.filas.filter(f => !e.keys.includes(f.key))
        return { filas: quedan, fotos: quedan.length ? b.fotos : [], envio: null }
      })
      const total = e.items.reduce((s, i) => s + i.cantidad, 0)
      setExito(`Listo: ${total} ${total === 1 ? 'pieza sumada' : 'piezas sumadas'} a tu stock.`)
      await recargar()
    }
    setInforme(false)
    setGuardando(false)
  }

  if (profile && profile.role !== 'owner') {
    return <p className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>Solo el propietario puede recibir mercancía.</p>
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Recepción de mercancía</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>Tu stock no cambia hasta que confirmes el informe.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {filas.length > 0 && (
            <Boton disabled={!!envio || !!leyendo} onClick={() => {
              if (window.confirm('¿Vaciar la lista? Se borran los productos leídos. Tu stock no cambia.')) { cambiar(() => VACIO); setAvisos([]); setExito(null) }
            }}>Vaciar lista</Boton>
          )}
          {lentesActivos && <Boton disabled={!catalogo} onClick={() => void vincular()}>Vincular lentes</Boton>}
          <Boton disabled={!catalogo || !!envio} onClick={() => cambiar(b => ({ ...b, filas: [...b.filas, filaVacia(crypto.randomUUID())] }))}>Agregar por código</Boton>
          <Boton principal disabled={!catalogo || !!leyendo || !!envio} onClick={() => selector.current?.click()}>{leyendo ?? (catalogo ? 'Subir fotos' : 'Cargando catálogo…')}</Boton>
        </div>
        <input ref={selector} type="file" accept="image/*" multiple hidden
          onChange={e => { const a = [...(e.target.files ?? [])]; e.target.value = ''; if (a.length) void subir(a) }} />
      </header>

      {codigo && (
        <div className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3" style={{ border: '1px solid var(--accent)', background: 'var(--surface)' }}>
          <div>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Escribe este código en la app Chocholand del celular. Vale 10 minutos y una sola vez.</p>
            <p className="text-3xl font-bold tracking-widest mt-1 font-mono" style={{ color: 'var(--accent)' }}>{codigo.codigo.slice(0, 4)}-{codigo.codigo.slice(4)}</p>
          </div>
          <Boton onClick={() => setCodigo(null)}>Listo</Boton>
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {exito && <p className="rounded-xl px-4 py-3 text-sm" style={{ background: '#0D2B0D', color: '#8BE08F' }}>{exito}</p>}
        {avisos.map(a => <p key={a} className="rounded-xl px-4 py-3 text-sm" style={{ background: '#3D2A00', color: '#F6CF6B' }}>{a}</p>)}
        {repetidos.map(c => <p key={c} className="rounded-xl px-4 py-3 text-sm" style={{ background: '#2D1010', color: '#FF9B9B' }}>El código {c} está en dos renglones nuevos. Corrige uno.</p>)}
      </div>

      {envio && !guardando && (
        <div className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3" style={{ border: '1px solid var(--accent)' }}>
          <p className="text-sm" style={{ color: 'var(--text)' }}>Quedó un envío sin confirmar.</p>
          <Boton principal onClick={() => void confirmar()}>Reintentar</Boton>
        </div>
      )}

      {catalogo && filas.length === 0 && !leyendo && (
        <div className="rounded-xl p-8 text-sm text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          Acomoda unos 5 productos con la etiqueta de frente y presiona el botón de foto de los lentes: aparecerán aquí solos. También puedes subir fotos.
        </div>
      )}

      {catalogo && filas.length > 0 && (
        <>
          {completas.length > 1 && (
            <form className="flex items-end gap-2" onSubmit={e => {
              e.preventDefault()
              if (/^[1-9]\d{0,3}$/.test(paraTodos)) { cambiar(b => ({ ...b, filas: b.filas.map(f => (f.estado === 'listo' ? { ...f, cantidad: paraTodos } : f)) })); setParaTodos('') }
            }}>
              <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                <span className="block mb-1">Misma cantidad para todos los listos</span>
                <input value={paraTodos} onChange={e => setParaTodos(e.target.value)} inputMode="numeric" placeholder="12" className="w-24 rounded-lg px-3 py-2 text-sm"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              </label>
              <button type="submit" disabled={!!envio} className="px-3 py-2 rounded-lg text-sm" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Poner a todos</button>
            </form>
          )}
          <ul className="flex flex-col gap-3">
            {/* Los pendientes siempre quedan al final */}
            {[...filas].sort((a, b) => Number(a.estado === 'pendiente') - Number(b.estado === 'pendiente')).map(f => (
              <Renglon key={f.key} fila={f} foto={f.foto === null ? null : fotos[f.foto] ?? null} catalogo={catalogo} categorias={categorias} bloqueado={!!envio}
                onCambio={c => cambiarFila(f.key, x => ({ ...x, ...c }))}
                onVariante={v => cambiarFila(f.key, (x, todas) => elegirVariante(x, v, todas))}
                onProducto={id => cambiarFila(f.key, (x, todas) => elegirProducto(x, id, catalogo, todas))}
                onQuitar={() => cambiar(b => ({ ...b, filas: b.filas.filter(x => x.key !== f.key) }))} />
            ))}
          </ul>
          <footer className="sticky bottom-0 py-3 flex flex-wrap items-center justify-between gap-3 pr-20" style={{ background: 'var(--bg)', borderTop: '1px solid var(--border)' }}>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {completas.length} {completas.length === 1 ? 'producto listo' : 'productos listos'}, {piezas} {piezas === 1 ? 'pieza' : 'piezas'}{pendientes > 0 && `. ${pendientes} por resolver`}
            </p>
            <Boton principal disabled={!completas.length || !!repetidos.length || !!envio || !!leyendo} onClick={() => setInforme(true)}>Ver informe</Boton>
          </footer>
        </>
      )}

      {informe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.85)' }}>
          <div role="dialog" aria-modal="true" aria-label="Informe de recepción" className="w-full max-w-2xl max-h-full rounded-2xl flex flex-col overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <h2 className="px-5 py-4 text-base font-bold" style={{ color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Revisa antes de sumar</h2>
            <div className="overflow-auto px-5 py-3">
              <table className="w-full text-sm" style={{ color: 'var(--text)' }}>
                <thead><tr className="text-left text-xs" style={{ color: 'var(--text-muted)' }}>
                  <th className="py-2 font-medium">Producto</th><th className="py-2 font-medium text-right">Llegan</th><th className="py-2 font-medium text-right">Stock</th>
                </tr></thead>
                <tbody>
                  {completas.map(f => {
                    const v = catalogo?.find(x => x.id === f.variantId)
                    const nombre = v?.name ?? (f.nuevo.modo === 'sabor' ? catalogo?.find(x => x.product_id === f.productId)?.name : `${f.nuevo.marca} - ${f.nuevo.nombre}`)
                    const sabor = v ? v.flavor : f.nuevo.sabor
                    return (
                      <tr key={f.key} style={{ borderTop: '1px solid var(--border)' }}>
                        <td className="py-2.5 pr-3">{nombre}{sabor && <span style={{ color: 'var(--accent)' }}> · {sabor}</span>}
                          {!v && <span className="block text-xs" style={{ color: '#A0A0FF' }}>{f.nuevo.modo === 'sabor' ? 'Sabor nuevo' : 'Producto nuevo'}</span>}</td>
                        <td className="py-2.5 text-right tabular-nums font-semibold">+{f.cantidad}</td>
                        <td className="py-2.5 text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>{v?.stock ?? 0} → {(v?.stock ?? 0) + Number(f.cantidad)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {pendientes > 0 && <p className="text-sm py-3" style={{ color: '#F6CF6B' }}>{pendientes === 1 ? 'Queda 1 producto por resolver: no se suma todavía y sigue en la lista.' : `Quedan ${pendientes} productos por resolver: no se suman todavía y siguen en la lista.`}</p>}
            </div>
            <div className="px-5 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid var(--border)' }}>
              <Boton disabled={guardando} onClick={() => setInforme(false)}>Corregir</Boton>
              <Boton principal disabled={guardando} onClick={() => void confirmar()}>{guardando ? 'Sumando…' : `Sumar ${piezas} ${piezas === 1 ? 'pieza' : 'piezas'}`}</Boton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
