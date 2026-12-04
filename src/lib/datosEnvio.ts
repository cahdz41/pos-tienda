// Datos de envío del cliente para pedidos nacionales (mismos campos que pide TSN).
// Sin dependencias: se usa en el formulario y en el servidor.

export const CAMPOS_ENVIO = [
  { key: 'nombre', label: 'Nombre completo', placeholder: 'Nombre y apellidos de quien recibe', max: 120, autoComplete: 'name' },
  { key: 'email', label: 'Correo', placeholder: 'tucorreo@ejemplo.com', max: 120, autoComplete: 'email', type: 'email' },
  { key: 'telefono', label: 'Teléfono', placeholder: '10 dígitos', max: 10, autoComplete: 'tel', type: 'tel', inputMode: 'tel' },
  { key: 'calle', label: 'Calle', placeholder: 'Calle o avenida', max: 150, autoComplete: 'address-line1' },
  { key: 'numero_exterior', label: 'Número exterior', placeholder: 'Si no tiene, escribe S/N', max: 20 },
  { key: 'numero_interior', label: 'Número interior', placeholder: 'Si no aplica, escribe N/A', max: 20 },
  { key: 'colonia', label: 'Colonia', placeholder: 'Colonia o fraccionamiento', max: 120 },
  { key: 'codigo_postal', label: 'Código postal', placeholder: '5 dígitos', max: 5, autoComplete: 'postal-code', inputMode: 'numeric' },
  { key: 'ciudad', label: 'Ciudad', placeholder: 'Ciudad o localidad', max: 100, autoComplete: 'address-level2' },
  { key: 'municipio', label: 'Municipio', placeholder: 'Municipio o alcaldía', max: 100 },
  { key: 'estado', label: 'Estado', placeholder: 'Estado', max: 60, autoComplete: 'address-level1' },
  { key: 'referencias', label: 'Referencias', placeholder: 'Entre calles, color de fachada…', max: 300 },
] as const

export type CampoEnvio = typeof CAMPOS_ENVIO[number]['key']
export type DatosEnvio = Record<CampoEnvio, string>

/** Para recoger en tienda solo pedimos cómo contactar al cliente. */
export const CAMPOS_CONTACTO: readonly CampoEnvio[] = ['nombre', 'email', 'telefono']

/** Campos que se piden según cómo recibe el pedido. */
export function camposRequeridos(soloContacto: boolean) {
  return soloContacto ? CAMPOS_ENVIO.filter(c => CAMPOS_CONTACTO.includes(c.key)) : CAMPOS_ENVIO
}

export const ENVIO_VACIO = Object.fromEntries(CAMPOS_ENVIO.map(c => [c.key, ''])) as DatosEnvio

/** Errores por campo; objeto vacío si todo está bien. */
export function validarEnvio(envio: Partial<Record<string, unknown>>, soloContacto = false): Partial<Record<CampoEnvio, string>> {
  const errores: Partial<Record<CampoEnvio, string>> = {}
  for (const campo of camposRequeridos(soloContacto)) {
    const raw = envio[campo.key]
    const valor = typeof raw === 'string' ? raw.trim() : ''
    if (!valor) errores[campo.key] = 'Obligatorio'
    else if (valor.length > campo.max) errores[campo.key] = `Máximo ${campo.max} caracteres`
  }
  if (!errores.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(envio.email ?? '').trim())) errores.email = 'Correo no válido'
  if (!soloContacto && !errores.codigo_postal && !/^\d{5}$/.test(String(envio.codigo_postal ?? '').trim())) errores.codigo_postal = 'Deben ser 5 dígitos'
  if (!errores.telefono && !/^\d{10}$/.test(String(envio.telefono ?? '').trim())) errores.telefono = 'Deben ser 10 dígitos'
  return errores
}

export function limpiarEnvio(envio: Partial<Record<string, unknown>>): DatosEnvio {
  return Object.fromEntries(CAMPOS_ENVIO.map(c => {
    const raw = envio[c.key]
    return [c.key, typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '']
  })) as DatosEnvio
}

/**
 * Datos de envío que recibe TSN. En paquetería son los del cliente (envío a ciegas).
 * En entregas de Querétaro Chocholand recoge en TSN: no se genera guía y el teléfono es el
 * de la tienda, para que TSN avise a Chocholand y no al cliente.
 */
export function envioParaTsn(
  shipping: Partial<Record<string, unknown>>,
  opciones: { folio: number; telefonoTienda: string },
): DatosEnvio {
  const envio = limpiarEnvio(shipping)
  const modo = shipping.modo_entrega
  if (modo !== 'local_domicilio' && modo !== 'local_tienda') return envio
  return {
    nombre: `CHOCHOLAND - RECOGE EN TSN (N-${opciones.folio})`,
    email: envio.email,
    telefono: opciones.telefonoTienda,
    calle: 'RECOGE CHOCHOLAND EN TSN',
    numero_exterior: 'S/N',
    numero_interior: 'N/A',
    colonia: 'ENTREGA LOCAL',
    codigo_postal: '76000',
    ciudad: 'Querétaro',
    municipio: 'Querétaro',
    estado: 'Querétaro',
    referencias: `NO GENERAR GUÍA. Chocholand recoge el pedido en TSN (entrega local en Querétaro, pedido N-${opciones.folio}).`,
  }
}
