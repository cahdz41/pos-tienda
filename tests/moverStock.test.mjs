import assert from 'node:assert/strict'
import test from 'node:test'
import { moverStock } from '../src/lib/moverStock.ts'

const probar = async error => {
  let anterior = 0, enviado
  const ok = await moverStock({ rpc: async (n, d) => { enviado = [n, d]; return { error } } }, [{ variant_id: 'a', cambio: -2 }], async () => { anterior++ })
  return { ok, anterior, enviado }
}
test('usa la función de la base', async () => {
  const r = await probar(null)
  assert.deepEqual(r, { ok: true, anterior: 0, enviado: ['mover_stock', { p_items: [{ variant_id: 'a', cambio: -2 }] }] })
})
test('sin la función en la base sigue funcionando como antes', async () => assert.equal((await probar({ code: 'PGRST202', message: '' })).anterior, 1))
test('un corte de red no descuenta doble', async () => assert.deepEqual((({ ok, anterior }) => ({ ok, anterior }))(await probar({ message: 'fetch failed' })), { ok: false, anterior: 0 }))
