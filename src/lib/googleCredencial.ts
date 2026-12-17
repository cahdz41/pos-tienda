// Interpreta el archivo de credenciales de Google del reporte semanal. Acepta dos formas:
//   • cuenta de servicio (robot):  { "type": "service_account", "client_email", "private_key", … }
//   • cuenta del dueño (OAuth):    { "type": "authorized_user", "client_id", "client_secret", "refresh_token" }
// La segunda la escribe scripts/google-conectar.mjs; solo tiene permisos de lectura.

export type Credencial =
  | { tipo: 'servicio'; client_email: string; private_key: string }
  | { tipo: 'cuenta'; client_id: string; client_secret: string; refresh_token: string }

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function leerCredencial(json: unknown): Credencial {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const refresh_token = texto(o.refresh_token)
  if (o.type === 'authorized_user' || refresh_token) {
    const client_id = texto(o.client_id), client_secret = texto(o.client_secret)
    if (!client_id || !client_secret || !refresh_token) {
      throw new Error('el archivo de Google de la cuenta está incompleto; vuelve a correr google-conectar')
    }
    return { tipo: 'cuenta', client_id, client_secret, refresh_token }
  }
  const client_email = texto(o.client_email), private_key = typeof o.private_key === 'string' ? o.private_key : ''
  if (!client_email || !private_key) throw new Error('el archivo de Google no es de una cuenta de servicio ni de una cuenta conectada')
  return { tipo: 'servicio', client_email, private_key }
}
