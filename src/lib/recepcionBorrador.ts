// Renglones de una recepción de mercancía antes de confirmarla. Lógica pura.
import { resolverConCatalogo, resolverSaborDicho, type Resolucion, type VarianteCatalogo } from './recepcionMatch.ts'
import type { ProductoLeido } from './recepcionVision.ts'

export interface VarianteRecepcion extends VarianteCatalogo {
  cost_price: number
  sale_price: number
  wholesale_price: number
  category: string | null
}

export interface DatosNuevos {
  modo: 'sabor' | 'producto'
  marca: string
  nombre: string
  categoria: string
  sabor: string
  barcode: string
  venta: string
  mayoreo: string
  caducidad: string
}

export type EstadoFila = 'listo' | 'sabor' | 'producto' | 'repetido' | 'pendiente'

export interface FilaRecepcion {
  key: string
  foto: number | null
  leido: string
  estado: EstadoFila
  variantId: string | null
  productId: string | null
  opcionesProducto: string[]
  sugeridaId: string | null
  /** tal como se leyó, para resolver el sabor cuando elijas el producto */
  lectura: ProductoLeido | null
  cantidad: string
  costo: string
  nuevo: DatosNuevos
}

export function describir(l: ProductoLeido): string {
  return [l.marca, l.producto, l.tamano, l.sabor].filter(Boolean).join(' · ') || 'Producto sin etiqueta legible'
}

function aplicar(fila: FilaRecepcion, r: Resolucion, previas: FilaRecepcion[]): FilaRecepcion {
  if (r.estado === 'listo') {
    const repetido = previas.some(f => f.key !== fila.key && f.variantId === r.variante.id && f.estado === 'listo')
    return { ...fila, estado: repetido ? 'repetido' : 'listo', variantId: r.variante.id, productId: r.variante.product_id }
  }
  if (r.estado === 'preguntar_sabor') return { ...fila, estado: 'sabor', productId: r.productId, sugeridaId: r.sugerida?.id ?? null }
  if (r.estado === 'elegir_producto') return { ...fila, estado: 'producto', opcionesProducto: r.opciones.map(o => o.productId) }
  return { ...fila, estado: 'pendiente', productId: r.productId, nuevo: { ...fila.nuevo, modo: r.productId ? 'sabor' : 'producto' } }
}

export function filaVacia(key: string, foto: number | null = null, l: ProductoLeido | null = null): FilaRecepcion {
  return {
    key, foto, leido: l ? describir(l) : 'Agregado a mano', estado: 'pendiente', variantId: null, productId: null,
    opcionesProducto: [], sugeridaId: null, lectura: l, cantidad: l ? String(l.piezas) : '1', costo: '',
    nuevo: {
      modo: 'producto', marca: l?.marca ?? '', nombre: [l?.producto, l?.tamano].filter(Boolean).join(' '), categoria: '',
      sabor: l?.sabor ?? '', barcode: '', venta: '', mayoreo: '', caducidad: '',
    },
  }
}

/** Convierte lo leído en una foto en renglones. Los envases cortados se cuentan aparte. */
export function filasDeFoto(leidos: ProductoLeido[], foto: number, catalogo: VarianteCatalogo[], previas: FilaRecepcion[], nuevaKey: () => string) {
  const filas: FilaRecepcion[] = []
  let cortados = 0
  for (const l of leidos) {
    if (!l.completo) { cortados++; continue }
    const fila = aplicar(filaVacia(nuevaKey(), foto, l), resolverConCatalogo(l, catalogo), previas)
    // En la misma foto, solo se suman los que resultaron ser el mismo sabor de tu catálogo.
    const igual = fila.estado === 'listo' ? filas.find(f => f.estado === 'listo' && f.variantId === fila.variantId) : undefined
    if (igual) { igual.cantidad = String(Number(igual.cantidad) + Number(fila.cantidad)); continue }
    filas.push(fila)
  }
  return { filas, cortados }
}

/** Elegiste una variante concreta (botón de sabor o código de barras). */
export function elegirVariante(fila: FilaRecepcion, variante: VarianteCatalogo, todas: FilaRecepcion[]): FilaRecepcion {
  return aplicar(fila, { estado: 'listo', variante }, todas)
}

/** Elegiste entre dos productos parecidos: el sabor leído se resuelve dentro de ese producto. */
export function elegirProducto(fila: FilaRecepcion, productId: string, catalogo: VarianteCatalogo[], todas: FilaRecepcion[]): FilaRecepcion {
  const opciones = catalogo.filter(v => v.product_id === productId)
  if (opciones.length === 1 && !opciones[0].flavor) return elegirVariante(fila, opciones[0], todas)
  if (fila.lectura?.sabor && fila.lectura.saborLegible) {
    return aplicar(fila, resolverSaborDicho(fila.lectura.sabor, productId, catalogo), todas)
  }
  return { ...fila, estado: 'sabor', productId, sugeridaId: null }
}

const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : NaN)
const dinero = (t: string) => (t.trim() === '' ? null : /^\d+(\.\d{1,2})?$/.test(t.trim()) ? Number(t) : NaN)

/** Qué le falta a un renglón para poder sumarse; null si está completo. */
export function faltante(f: FilaRecepcion): string | null {
  if (f.estado === 'sabor') return 'Elige el sabor'
  if (f.estado === 'producto') return 'Elige cuál producto es'
  if (f.estado === 'repetido') return 'Ya estaba en la lista'
  const c = entero(f.cantidad)
  if (!(c > 0 && c <= 10_000)) return 'Pon la cantidad'
  if (Number.isNaN(dinero(f.costo))) return 'Revisa el costo'
  if (f.estado === 'listo') return null
  const n = f.nuevo
  if (!n.barcode.trim()) return 'Escanea el código de barras'
  if (n.modo === 'sabor' && !f.productId) return 'Elige a qué producto pertenece'
  if (n.modo === 'sabor' && !n.sabor.trim()) return 'Escribe el sabor'
  if (n.modo === 'producto' && (!n.marca.trim() || !n.nombre.trim())) return 'Completa marca y nombre con gramos'
  if (n.modo === 'producto' && !n.categoria.trim()) return 'Elige la categoría'
  if (!(Number(dinero(f.costo)) > 0)) return 'Pon el costo'
  if (!(Number(dinero(n.venta)) > 0)) return 'Pon el precio de venta'
  if (Number.isNaN(dinero(n.mayoreo))) return 'Revisa el precio de mayoreo'
  return null
}

/** Renglones completos, en el formato de la función confirmar_recepcion de la base. */
export function itemsParaConfirmar(filas: FilaRecepcion[]) {
  return filas.filter(f => faltante(f) === null).map(f => {
    const base = { cantidad: entero(f.cantidad), costo: dinero(f.costo) }
    if (f.estado === 'listo') return { tipo: 'existente', variant_id: f.variantId, ...base }
    const n = f.nuevo
    const comun = { ...base, barcode: n.barcode.trim(), sabor: n.sabor.trim(), venta: dinero(n.venta), mayoreo: dinero(n.mayoreo), caducidad: n.caducidad || null }
    return n.modo === 'sabor'
      ? { tipo: 'sabor_nuevo', product_id: f.productId, ...comun }
      : { tipo: 'producto_nuevo', nombre: `${n.marca.trim()} - ${n.nombre.trim()}`, categoria: n.categoria.trim(), ...comun }
  })
}

/** Códigos nuevos que se repiten entre renglones (la base los rechazaría). */
export function codigosRepetidos(filas: FilaRecepcion[]): string[] {
  const vistos = new Set<string>(), rep = new Set<string>()
  for (const f of filas) {
    const b = f.estado === 'pendiente' ? f.nuevo.barcode.trim() : ''
    if (b && vistos.has(b)) rep.add(b)
    vistos.add(b)
  }
  return [...rep]
}
