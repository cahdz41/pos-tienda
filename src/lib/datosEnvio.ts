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

export const ENVIO_VACIO = Object.fromEntries(CAMPOS_ENVIO.map(c => [c.key, ''])) as DatosEnvio

/** Errores por campo; objeto vacío si todo está bien. */
export function validarEnvio(envio: Partial<Record<string, unknown>>): Partial<Record<CampoEnvio, string>> {
  const errores: Partial<Record<CampoEnvio, string>> = {}
  for (const campo of CAMPOS_ENVIO) {
    const raw = envio[campo.key]
    const valor = typeof raw === 'string' ? raw.trim() : ''
    if (!valor) errores[campo.key] = 'Obligatorio'
    else if (valor.length > campo.max) errores[campo.key] = `Máximo ${campo.max} caracteres`
  }
  if (!errores.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(envio.email ?? '').trim())) errores.email = 'Correo no válido'
  if (!errores.codigo_postal && !/^\d{5}$/.test(String(envio.codigo_postal ?? '').trim())) errores.codigo_postal = 'Deben ser 5 dígitos'
  if (!errores.telefono && !/^\d{10}$/.test(String(envio.telefono ?? '').trim())) errores.telefono = 'Deben ser 10 dígitos'
  return errores
}

export function limpiarEnvio(envio: Partial<Record<string, unknown>>): DatosEnvio {
  return Object.fromEntries(CAMPOS_ENVIO.map(c => {
    const raw = envio[c.key]
    return [c.key, typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '']
  })) as DatosEnvio
}
