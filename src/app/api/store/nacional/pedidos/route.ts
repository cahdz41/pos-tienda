import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { limpiarEnvio, validarEnvio } from '@/lib/datosEnvio'
import { cotizacionPublica, leerLineas, validarCarrito } from '@/lib/pedidoNacional'
import { TsnApiError } from '@/lib/tsnApi'
import { esEntregaLocal, esModoEntrega } from '@/lib/envioNacional'
import { procesadorPago } from '@/lib/pagoEnLinea'
import { sendBotAlert } from '@/lib/telegram'
import { mensajePedidoNuevo } from '@/lib/avisoPedido'

/**
 * POST { envio: {...}, items: [{ id, cantidad }], modo?, notas? }
 * modo: 'paqueteria' (default) | 'local_domicilio' | 'local_tienda' (Querétaro). Se guarda en shipping.modo_entrega.
 * Guarda el pedido nacional como "pendiente de pago". NO se manda a TSN aquí:
 * el dueño lo envía desde su panel cuando confirma el pago.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)

    const modo = esModoEntrega(body?.modo) ? body.modo : 'paqueteria'
    const errores = validarEnvio(body?.envio ?? {}, modo === 'local_tienda')
    if (Object.keys(errores).length) {
      return NextResponse.json({ error: 'Revisa los datos de envío.', campos: errores }, { status: 400 })
    }
    const envio = limpiarEnvio(body.envio)

    const pedidas = leerLineas(body?.items)
    if (!pedidas) return NextResponse.json({ error: 'El carrito no es válido o está vacío.' }, { status: 400 })

    const resultado = await validarCarrito(pedidas, true, modo)
    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.error, no_disponibles: resultado.noDisponibles }, { status: 409 })
    }
    const { lineas, cotizacion } = resultado
    const notas = typeof body?.notas === 'string' ? body.notas.trim().slice(0, 500) || null : null

    const customerId = await clienteDeLaSesion(request)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createAdminClient() as any
    const { data, error } = await supabase
      .from('store_national_orders')
      .insert({
        customer_id: customerId,
        customer_name: envio.nombre,
        customer_phone: envio.telefono,
        customer_email: envio.email,
        shipping: { ...envio, modo_entrega: modo },
        items: lineas,
        subtotal: cotizacion.subtotal,
        shipping_cost: cotizacion.costo_envio,
        total: cotizacion.total,
        weight_kg: cotizacion.peso_kg,
        shipping_labels: esEntregaLocal(modo) ? 0 : cotizacion.guias,
        free_shipping: cotizacion.envio_gratis,
        estimated_profit: cotizacion.ganancia_neta,
        notes: notas,
      })
      // '*': así no falla aunque aún no exista la columna public_token (sql/pedidos_nacionales_mercadopago.sql).
      .select('*')
      .single()
    if (error) throw error

    const pagoEnLinea = Boolean(procesadorPago(process.env)) && Boolean(data.public_token)
    // Aviso al dueño aunque aún no pague: si no termina, le escribe por WhatsApp.
    await sendBotAlert(mensajePedidoNuevo({
      folio: data.folio,
      nombre: envio.nombre,
      telefono: envio.telefono,
      total: Number(data.total),
      modo,
      ciudad: envio.ciudad,
      estado: envio.estado,
      piezas: lineas.reduce((n, l) => n + Number(l.cantidad), 0),
      pagoEnLinea,
    }))

    return NextResponse.json({
      pedido: {
        folio: data.folio,
        // Llave para pagar en línea y ver el estado del pedido (solo la tiene este cliente).
        token: data.public_token ?? null,
        pago_en_linea: pagoEnLinea,
        procesador: procesadorPago(process.env),
        total: Number(data.total),
        creado: data.created_at,
        lineas: lineas.map(l => ({ nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, sabores: l.sabores?.map(s => s.nombre) ?? [] })),
        cotizacion: cotizacionPublica(cotizacion),
      },
    }, { status: 201 })
  } catch (error) {
    console.error('Error en POST /api/store/nacional/pedidos:', error)
    const mensaje = error instanceof TsnApiError ? error.message : 'No se pudo guardar tu pedido. Intenta de nuevo.'
    return NextResponse.json({ error: mensaje }, { status: error instanceof TsnApiError ? 503 : 500 })
  }
}

/** Si el cliente inició sesión en la tienda, liga el pedido a su cuenta. */
async function clienteDeLaSesion(request: Request): Promise<string | null> {
  const authorization = request.headers.get('authorization') ?? ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createAdminClient() as any
    const { data: { user } } = await supabase.auth.getUser(token)
    if (!user) return null
    const { data } = await supabase.from('store_customers').select('id').eq('id', user.id).maybeSingle()
    return data?.id ?? null
  } catch {
    return null
  }
}
