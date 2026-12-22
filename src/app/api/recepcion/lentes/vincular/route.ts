import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { db, hashToken, nuevoToken } from '@/lib/recepcionLentesServidor'

// La app del celular canjea el código que muestra la PC por su llave. Solo se guarda el hash.
export async function POST(request: NextRequest) {
  const { codigo, nombre } = await request.json().catch(() => ({})) as { codigo?: string; nombre?: string }
  if (typeof codigo !== 'string' || !/^[A-Za-z0-9-\s]{8,12}$/.test(codigo)) {
    return NextResponse.json({ error: 'Escribe el código de 8 letras que aparece en la PC.' }, { status: 400 })
  }
  const token = nuevoToken()
  const { error } = await db().rpc('recepcion_vincular_dispositivo', {
    p_codigo: codigo, p_token_hash: hashToken(token), p_nombre: String(nombre ?? 'Lentes').slice(0, 60),
  })
  if (error) {
    const sinSql = error.code === 'PGRST202'
    return NextResponse.json({ error: sinSql ? 'Falta preparar la base: corre sql/recepcion_lentes.sql.' : 'Código inválido o vencido. Genera otro en la PC.' }, { status: sinSql ? 503 : 400 })
  }
  return NextResponse.json({ token })
}
