import 'server-only'

import { createAdminClient } from '@/lib/supabase-admin'

// Comprobantes de pago a TSN y copias de las cotizaciones de Odoo de los pedidos nacionales.
// Bucket privado (sql/pedidos_nacionales_tsn_flujo.sql): solo el servidor; se ven con ligas de 10 min.

const BUCKET = 'comprobantes-nacionales'
export const MAX_ARCHIVO_BYTES = 4 * 1024 * 1024
const TIPOS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const storage = () => (createAdminClient() as any).storage.from(BUCKET)

export type ResultadoArchivo = { ok: true; ruta: string; bytes: Uint8Array; tipo: string } | { ok: false; error: string }

/** Guarda un archivo del pedido. carpeta: 'comprobantes' o 'cotizaciones'. */
export async function guardarArchivoNacional(archivo: unknown, carpeta: 'comprobantes' | 'cotizaciones', folio: number): Promise<ResultadoArchivo> {
  if (!(archivo instanceof Blob) || archivo.size === 0) return { ok: false, error: 'Elige una foto o PDF.' }
  const extension = TIPOS[archivo.type]
  if (!extension) return { ok: false, error: 'Solo se aceptan fotos JPG, PNG, WEBP o PDF.' }
  if (archivo.size > MAX_ARCHIVO_BYTES) return { ok: false, error: 'El archivo pesa más de 4 MB.' }
  const bytes = new Uint8Array(await archivo.arrayBuffer())
  const ruta = `${carpeta}/N-${folio}-${Date.now()}.${extension}`
  const { error } = await storage().upload(ruta, bytes, { contentType: archivo.type, upsert: false })
  if (error) {
    console.error('No se pudo guardar el archivo del pedido nacional:', error)
    return { ok: false, error: 'No se pudo guardar el archivo. ¿Ya se ejecutó sql/pedidos_nacionales_tsn_flujo.sql?' }
  }
  return { ok: true, ruta, bytes, tipo: archivo.type }
}

/** Descarga un archivo guardado (para reenviarlo a TSN). */
export async function leerArchivoNacional(ruta: string): Promise<Blob | null> {
  const { data, error } = await storage().download(ruta)
  return error ? null : (data as Blob)
}

/** Liga temporal (10 min) para ver el archivo. */
export async function ligaArchivoNacional(ruta: string | null | undefined): Promise<string | null> {
  if (!ruta) return null
  const { data, error } = await storage().createSignedUrl(ruta, 600)
  return error ? null : (data?.signedUrl as string) ?? null
}

/** Copia la cotización de TSN a este bucket (para que siempre se pueda consultar aquí). */
export async function copiarDesdeUrl(url: string, folio: number): Promise<string | null> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    if (!response.ok) {
      console.error('Copia de cotización: TSN respondió', response.status)
      return null
    }
    let tipo = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    // Si el servidor no dice el tipo, se deduce de la extensión de la liga.
    if (!TIPOS[tipo]) {
      const ext = new URL(url).pathname.split('.').pop()?.toLowerCase()
      tipo = Object.keys(TIPOS).find(t => TIPOS[t] === (ext === 'jpeg' ? 'jpg' : ext)) ?? tipo
    }
    const blob = new Blob([await response.arrayBuffer()], { type: tipo })
    const guardado = await guardarArchivoNacional(blob, 'cotizaciones', folio)
    if (!guardado.ok) console.error('Copia de cotización:', tipo, guardado.error)
    return guardado.ok ? guardado.ruta : null
  } catch (error) {
    console.error('Copia de cotización falló:', error)
    return null
  }
}
