import assert from 'node:assert/strict'
import test from 'node:test'

import { envioParaTsn, validarEnvio } from '../src/lib/datosEnvio.ts'

const completo = {
  nombre: 'Ana Pérez', email: 'ana@ejemplo.com', telefono: '4421234567', calle: 'Av. Uno', numero_exterior: '10',
  numero_interior: 'N/A', colonia: 'Centro', codigo_postal: '76000', ciudad: 'Querétaro', municipio: 'Querétaro',
  estado: 'Querétaro', referencias: 'Portón negro',
}

test('recoger en tienda solo pide nombre, correo y teléfono', () => {
  assert.deepEqual(validarEnvio({ nombre: 'Ana', email: 'ana@ejemplo.com', telefono: '4421234567' }, true), {})
  assert.ok(validarEnvio({ nombre: 'Ana', email: 'ana@ejemplo.com', telefono: '4421234567' }).calle)
})

test('paquetería: TSN recibe la dirección del cliente', () => {
  const envio = envioParaTsn({ ...completo, modo_entrega: 'paqueteria' }, { folio: 7, telefonoTienda: '4427086715' })
  assert.equal(envio.calle, 'Av. Uno')
  assert.equal(envio.telefono, '4421234567')
  assert.equal('modo_entrega' in envio, false)
})

test('pedidos viejos sin modo se tratan como paquetería', () => {
  assert.equal(envioParaTsn(completo, { folio: 1, telefonoTienda: '4427086715' }).calle, 'Av. Uno')
})

test('entrega local: Chocholand recoge en TSN, sin dirección del cliente', () => {
  for (const modo of ['local_domicilio', 'local_tienda']) {
    const envio = envioParaTsn({ ...completo, modo_entrega: modo }, { folio: 7, telefonoTienda: '4427086715' })
    assert.equal(envio.calle, 'RECOGE CHOCHOLAND EN TSN')
    assert.equal(envio.telefono, '4427086715')
    assert.match(envio.referencias, /NO GENERAR GUÍA/)
    assert.deepEqual(validarEnvio(envio), {})
  }
})
