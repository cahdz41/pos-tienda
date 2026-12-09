// Regla de envío de la sección "Envíos a todo México" (catálogo de TSN, dropshipping).
// Sin dependencias: se usa en el servidor y en las pruebas.
//
// - Envío normal: $169 por guía (cada guía cubre hasta 5 kg).
// - Envío gratis: 3 o más piezas que "participan" (dejan $150 o más de ganancia cada una),
//   siempre que la ganancia del pedido pague todas las guías y aún deje la ganancia mínima.
//   Si no alcanza, se cobran las guías extra ($169 c/u) y la primera sigue gratis.
// - Pedido con combo: la primera guía cuesta $100 en lugar de $169 (las extra, $169 c/u).
//   Decisión del dueño: $100 para todos los combos, aunque Chocholand ponga la diferencia.

export const ENVIO_COSTO_GUIA = 169
/** Primera guía de un pedido que lleva al menos un combo. */
export const ENVIO_COMBO_COSTO = 100
/** Lo que realmente cuesta la guía a Chocholand (5 kg). */
export const ENVIO_COSTO_REAL_GUIA = 160
export const ENVIO_KG_POR_GUIA = 5
export const ENVIO_GRATIS_PIEZAS = 3
/** Ganancia que debe quedar después de pagar las guías: 3 × $150 − $160. */
export const ENVIO_GRATIS_GANANCIA_RESTANTE_MIN = ENVIO_GRATIS_PIEZAS * 150 - ENVIO_COSTO_REAL_GUIA

/**
 * Cómo recibe el cliente su pedido:
 * - 'paqueteria'      guía a cualquier parte de México (TSN envía directo al cliente).
 * - 'local_domicilio' Querétaro: Chocholand recoge en TSN y lo lleva al domicilio ($80).
 * - 'local_tienda'    Querétaro: Chocholand recoge en TSN y el cliente lo recoge en tienda (gratis).
 * En las dos locales no hay guía de paquetería.
 */
export type ModoEntrega = 'paqueteria' | 'local_domicilio' | 'local_tienda'
export const MODOS_ENTREGA: readonly ModoEntrega[] = ['paqueteria', 'local_domicilio', 'local_tienda']
export const esModoEntrega = (v: unknown): v is ModoEntrega => MODOS_ENTREGA.includes(v as ModoEntrega)
export const esEntregaLocal = (m: ModoEntrega) => m !== 'paqueteria'

/** Entrega a domicilio en Querétaro. Gratis con 3 piezas participantes. */
export const ENVIO_LOCAL_COSTO = 80

export interface LineaCotizacion {
  cantidad: number
  precio_publico: number
  precio_distribuidor: number
  peso_kg: number
  participa_envio_gratis: boolean
  /** Combo de la categoría "Combos": baja la primera guía a $100. */
  es_combo?: boolean
}

export interface CotizacionEnvio {
  modo: ModoEntrega
  subtotal: number
  peso_kg: number
  guias: number
  /** Se aplicó la tarifa de combo ($100 la primera guía). */
  envio_combo: boolean
  piezas_participantes: number
  /** Piezas que faltan para el envío gratis (0 si ya aplica). */
  faltan_para_gratis: number
  envio_gratis: boolean
  costo_envio: number
  total: number
  /** Solo para el dueño: ganancia del pedido después del costo real de las guías. */
  ganancia_neta: number
}

const round = (n: number) => Math.round(n * 100) / 100

export function cotizarEnvio(lineas: LineaCotizacion[], modo: ModoEntrega = 'paqueteria'): CotizacionEnvio {
  let subtotal = 0
  let peso = 0
  let ganancia = 0
  let participantes = 0
  for (const l of lineas) {
    const cantidad = Math.max(0, Math.floor(l.cantidad))
    subtotal += l.precio_publico * cantidad
    peso += Math.max(0, l.peso_kg) * cantidad
    ganancia += (l.precio_publico - l.precio_distribuidor) * cantidad
    if (l.participa_envio_gratis) participantes += cantidad
  }

  if (esEntregaLocal(modo)) {
    const alcanza = participantes >= ENVIO_GRATIS_PIEZAS
    const costo = subtotal === 0 || modo === 'local_tienda' || alcanza ? 0 : ENVIO_LOCAL_COSTO
    return {
      modo,
      subtotal: round(subtotal),
      peso_kg: round(peso),
      guias: 0,
      envio_combo: false,
      piezas_participantes: participantes,
      faltan_para_gratis: modo === 'local_tienda' ? 0 : Math.max(0, ENVIO_GRATIS_PIEZAS - participantes),
      envio_gratis: subtotal > 0 && costo === 0,
      costo_envio: costo,
      total: round(subtotal + costo),
      ganancia_neta: round(ganancia),
    }
  }

  const guias = subtotal > 0 ? Math.max(1, Math.ceil(round(peso) / ENVIO_KG_POR_GUIA)) : 0
  const costoReal = guias * ENVIO_COSTO_REAL_GUIA
  const alcanzaPiezas = participantes >= ENVIO_GRATIS_PIEZAS
  const pagaTodasLasGuias = ganancia - costoReal >= ENVIO_GRATIS_GANANCIA_RESTANTE_MIN

  let costoEnvio: number
  let gratis = false
  if (guias === 0) {
    costoEnvio = 0
  } else if (alcanzaPiezas && pagaTodasLasGuias) {
    costoEnvio = 0
    gratis = true
  } else if (alcanzaPiezas) {
    // La primera guía va gratis; las extra se cobran.
    costoEnvio = (guias - 1) * ENVIO_COSTO_GUIA
    gratis = costoEnvio === 0
  } else {
    costoEnvio = guias * ENVIO_COSTO_GUIA
  }

  // Con combo, la primera guía cuesta $100 (solo si eso baja el costo; nunca lo sube).
  const tarifaCombo = !gratis && guias > 0 && lineas.some(l => l.es_combo && l.cantidad > 0)
    && ENVIO_COMBO_COSTO + (guias - 1) * ENVIO_COSTO_GUIA < costoEnvio
  if (tarifaCombo) costoEnvio = ENVIO_COMBO_COSTO + (guias - 1) * ENVIO_COSTO_GUIA

  return {
    modo,
    subtotal: round(subtotal),
    peso_kg: round(peso),
    guias,
    envio_combo: tarifaCombo,
    piezas_participantes: participantes,
    faltan_para_gratis: Math.max(0, ENVIO_GRATIS_PIEZAS - participantes),
    envio_gratis: gratis,
    costo_envio: costoEnvio,
    total: round(subtotal + costoEnvio),
    ganancia_neta: round(ganancia - costoReal),
  }
}
