import assert from 'node:assert/strict'
import test from 'node:test'

import { leerCredencial } from '../src/lib/googleCredencial.ts'

test('credencial: cuenta del dueño (authorized_user)', () => {
  const c = leerCredencial({ type: 'authorized_user', client_id: ' id ', client_secret: 's', refresh_token: 'r' })
  assert.deepEqual(c, { tipo: 'cuenta', client_id: 'id', client_secret: 's', refresh_token: 'r' })
})

test('credencial: cuenta de servicio sigue funcionando', () => {
  const c = leerCredencial({ type: 'service_account', client_email: 'a@b.iam.gserviceaccount.com', private_key: 'K' })
  assert.deepEqual(c, { tipo: 'servicio', client_email: 'a@b.iam.gserviceaccount.com', private_key: 'K' })
})

test('credencial: cuenta incompleta o archivo raro → error claro', () => {
  assert.throws(() => leerCredencial({ type: 'authorized_user', client_id: 'id' }), /incompleto/)
  assert.throws(() => leerCredencial({}), /no es de una cuenta/)
  assert.throws(() => leerCredencial(null), /no es de una cuenta/)
})
