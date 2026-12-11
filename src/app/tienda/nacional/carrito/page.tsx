'use client'

import Link from 'next/link'
import { medir } from '@/lib/medicion'
import RedesConfianza from '@/components/tienda/nacional/RedesConfianza'
import { useEffect, useMemo, useState } from 'react'
import { useNationalCart } from '@/contexts/NationalCartContext'
import { useStoreAuth } from '@/contexts/StoreAuthContext'
import { getStoreSupabase } from '@/lib/supabase-store'
import { cldUrl } from '@/lib/cloudinary'
import { camposRequeridos, ENVIO_VACIO, validarEnvio, type CampoEnvio, type DatosEnvio } from '@/lib/datosEnvio'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_LOCAL_COSTO, type ModoEntrega } from '@/lib/envioNacional'
import { openWhatsApp } from '@/lib/whatsapp'
import BotonPagoEnLinea from '@/components/tienda/nacional/BotonPagoEnLinea'

const WA_NUMBER = process.env.NEXT_PUBLIC_STORE_WHATSAPP || '524427086715'
const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const OPCIONES_ENTREGA: { modo: ModoEntrega; titulo: string; detalle: string }[] = [
  { modo: 'paqueteria', titulo: '📦 Paquetería a todo México', detalle: `$${ENVIO_COSTO_GUIA} ($${ENVIO_COMBO_COSTO} con combo) · gratis con ${ENVIO_GRATIS_PIEZAS} participantes · llega en 3 a 8 días hábiles` },
  { modo: 'local_domicilio', titulo: '🏠 Querétaro: entrega a domicilio', detalle: `$${ENVIO_LOCAL_COSTO} · gratis con ${ENVIO_GRATIS_PIEZAS} participantes · en 2 días` },
  { modo: 'local_tienda', titulo: '🏪 Querétaro: recoger en tienda', detalle: 'Gratis · listo en 2 días' },
]

const TITULO_DATOS: Record<ModoEntrega, string> = {
  paqueteria: '¿A dónde lo enviamos?',
  local_domicilio: '¿A dónde te lo llevamos?',
  local_tienda: '¿Quién lo recoge?',
}

interface Cotizacion {
  subtotal: number
  costo_envio: number
  envio_gratis: boolean
  envio_combo?: boolean
  faltan_para_gratis: number
  guias: number
  peso_kg: number
  total: number
}

interface PedidoCreado {
  folio: number
  token: string | null
  pago_en_linea: boolean
  procesador?: 'stripe' | 'mercadopago' | null
  total: number
  lineas: { nombre: string; cantidad: number; precio: number; sabores?: string[] }[]
  cotizacion: Cotizacion
}

function lineaEntrega(modo: ModoEntrega, envio: DatosEnvio) {
  if (modo === 'local_tienda') return `Entrega: recojo en tienda (Querétaro), a nombre de ${envio.nombre}`
  if (modo === 'local_domicilio') return `Entrega a domicilio en Querétaro: ${envio.nombre}, ${envio.calle} ${envio.numero_exterior}, ${envio.colonia}`
  return `Envío a: ${envio.nombre}, ${envio.ciudad}, ${envio.estado} (C.P. ${envio.codigo_postal})`
}

function mensajeWhatsApp(p: PedidoCreado, envio: DatosEnvio, modo: ModoEntrega) {
  return [
    `Hola, hice el pedido nacional *N-${p.folio}* en chocholand.cloud y quiero pagarlo.`,
    '',
    ...p.lineas.flatMap(l => [
      `• ${l.cantidad} x ${l.nombre} — ${fmt(l.precio * l.cantidad)}`,
      ...(l.sabores ?? []).map(s => `    ◦ ${s}`),
    ]),
    '',
    `Envío: ${p.cotizacion.envio_gratis ? 'GRATIS' : fmt(p.cotizacion.costo_envio)}`,
    `*Total: ${fmt(p.total)}*`,
    '',
    lineaEntrega(modo, envio),
  ].join('\n')
}

export default function CarritoNacionalPage() {
  const cart = useNationalCart()
  const { customer } = useStoreAuth()
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null)
  const [cotizando, setCotizando] = useState(false)
  const [errorCarrito, setErrorCarrito] = useState<string | null>(null)
  const [noDisponibles, setNoDisponibles] = useState<string[]>([])
  const [envio, setEnvio] = useState<DatosEnvio>(ENVIO_VACIO)
  const [errores, setErrores] = useState<Partial<Record<CampoEnvio, string>>>({})
  const [notas, setNotas] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [creado, setCreado] = useState<{ pedido: PedidoCreado; envio: DatosEnvio; modo: ModoEntrega } | null>(null)
  const [modo, setModo] = useState<ModoEntrega>('paqueteria')
  const soloContacto = modo === 'local_tienda'

  const elegirModo = (nuevo: ModoEntrega) => {
    setModo(nuevo)
    setErrores({})
    setErrorEnvio(null)
    if (nuevo === 'local_domicilio') {
      setEnvio(prev => ({
        ...prev,
        ciudad: prev.ciudad || 'Querétaro',
        municipio: prev.municipio || 'Querétaro',
        estado: prev.estado || 'Querétaro',
      }))
    }
  }

  // Prellenar con los datos de la cuenta, si el cliente inició sesión.
  useEffect(() => {
    if (!customer) return
    setEnvio(prev => ({
      ...prev,
      nombre: prev.nombre || customer.full_name || '',
      email: prev.email || customer.email || '',
      telefono: prev.telefono || (customer.phone ?? '').replace(/\D/g, '').slice(-10),
    }))
  }, [customer])

  const lineasParaServidor = (items: typeof cart.items) =>
    items.map(i => ({ id: i.id, cantidad: i.cantidad, ...(i.sabores?.length ? { sabores: i.sabores.map(s => s.id) } : {}) }))
  const itemsClave = useMemo(() => JSON.stringify(lineasParaServidor(cart.items)), [cart.items])

  // Cotización del envío (precios y pesos los decide el servidor).
  useEffect(() => {
    if (!cart.hydrated) return
    if (cart.items.length === 0) { setCotizacion(null); return }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setCotizando(true)
      setErrorCarrito(null)
      try {
        const response = await fetch('/api/store/nacional/cotizar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: JSON.parse(itemsClave), modo }),
          signal: controller.signal,
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          setCotizacion(null)
          setNoDisponibles(Array.isArray(data.no_disponibles) ? data.no_disponibles : [])
          setErrorCarrito(data.error || 'No se pudo calcular el envío')
          return
        }
        setNoDisponibles([])
        setCotizacion(data.cotizacion)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setErrorCarrito('No se pudo calcular el envío. Revisa tu conexión.')
      } finally {
        if (!controller.signal.aborted) setCotizando(false)
      }
    }, 350)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [itemsClave, cart.hydrated, cart.items.length, modo])

  const enviarPedido = async (event: React.FormEvent) => {
    event.preventDefault()
    const encontrados = validarEnvio(envio, soloContacto)
    setErrores(encontrados)
    if (Object.keys(encontrados).length) {
      setErrorEnvio('Revisa los datos marcados en rojo.')
      return
    }
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const { data: { session } } = await getStoreSupabase().auth.getSession()
      const response = await fetch('/api/store/nacional/pedidos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ envio, modo, notas, items: lineasParaServidor(cart.items) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (data.campos) setErrores(data.campos)
        if (Array.isArray(data.no_disponibles)) setNoDisponibles(data.no_disponibles)
        setErrorEnvio(data.error || 'No se pudo guardar tu pedido. Intenta de nuevo.')
        return
      }
      medir('begin_checkout', cart.items.map(i => ({ id: i.id, nombre: i.nombre, precio: i.precio, cantidad: i.cantidad })), { valor: Number(data.pedido?.total) || undefined })
      setCreado({ pedido: data.pedido, envio, modo })
      cart.vaciar()
      window.scrollTo({ top: 0 })
    } catch {
      setErrorEnvio('No se pudo guardar tu pedido. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  const tarjeta: React.CSSProperties = { background: '#FFFFFF', border: '1px solid #ECEAE5', borderRadius: '18px', padding: '20px' }
  const titulo: React.CSSProperties = {
    fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800, color: '#141414', margin: '0 0 16px',
    fontSize: '24px', letterSpacing: '-0.5px',
  }

  if (creado) {
    const { pedido } = creado
    return (
      <main style={{ maxWidth: '640px', margin: '0 auto', padding: '48px 20px 96px' }}>
        <div role="status" style={{ ...tarjeta, borderColor: 'rgba(22,163,74,0.4)' }}>
          <h1 style={titulo}>¡Pedido N-{pedido.folio} recibido!</h1>
          <p style={{ color: '#4A4A4A', lineHeight: 1.6, margin: '0 0 12px' }}>
            Total a pagar: <strong style={{ color: '#141414' }}>{fmt(pedido.total)}</strong>
            {creado.modo === 'local_tienda' ? ' (recoges en tienda)' : pedido.cotizacion.envio_gratis ? ' (envío gratis)' : ` (incluye ${fmt(pedido.cotizacion.costo_envio)} de envío)`}.
          </p>
          <p style={{ color: '#4A4A4A', lineHeight: 1.6, margin: '0 0 20px' }}>
            {pedido.pago_en_linea && pedido.token
              ? 'Elige cómo pagar. '
              : 'Para confirmarlo, escríbenos por WhatsApp y te pasamos los datos de pago. '}
            {creado.modo === 'paqueteria'
              ? 'Tu pedido se envía en cuanto confirmemos el pago y te mandamos el número de guía.'
              : creado.modo === 'local_tienda'
                ? 'Te avisamos por WhatsApp cuando esté listo para recoger (unos 2 días después del pago).'
                : 'Te lo llevamos a domicilio unos 2 días después de confirmar el pago.'}
          </p>
          {pedido.pago_en_linea && pedido.token && (
            <div style={{ marginBottom: '14px' }}><BotonPagoEnLinea token={pedido.token} procesador={pedido.procesador ?? 'stripe'} /></div>
          )}
          <button
            type="button"
            onClick={() => openWhatsApp(WA_NUMBER, mensajeWhatsApp(pedido, creado.envio, creado.modo))}
            style={{
              width: '100%', borderRadius: '12px', padding: '14px 20px', fontSize: '15px', fontWeight: 800, cursor: 'pointer',
              ...(pedido.pago_en_linea && pedido.token
                ? { background: '#FFFFFF', color: '#15803D', border: '1px solid #16a34a' }
                : { background: '#16a34a', color: '#FFFFFF', border: 'none' }),
            }}
          >
            {pedido.pago_en_linea && pedido.token ? 'Prefiero pagar por WhatsApp' : 'Pagar por WhatsApp'}
          </button>
          <p style={{ marginTop: '16px', textAlign: 'center' }}>
            <Link href="/tienda/nacional" style={{ color: '#6B6B6B', fontSize: '13px', textDecoration: 'none' }}>Seguir comprando</Link>
          </p>
        </div>
      </main>
    )
  }

  return (
    <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 20px 96px' }}>
      <div style={{ marginBottom: '20px' }}>
        <Link href="/tienda/nacional" style={{ fontSize: '13px', color: '#5F5F5F', textDecoration: 'none' }}>← Seguir comprando</Link>
      </div>
      <h1 style={{ ...titulo, fontSize: 'clamp(28px, 4vw, 40px)' }}>Tu pedido</h1>

      {!cart.hydrated ? (
        <p role="status" style={{ color: '#6B6B6B' }}>Cargando carrito…</p>
      ) : cart.items.length === 0 ? (
        <div style={tarjeta}>
          <p style={{ color: '#4A4A4A', margin: '0 0 12px' }}>Tu carrito de envío nacional está vacío.</p>
          <Link href="/tienda/nacional" style={{ color: '#C8102E', fontWeight: 700, textDecoration: 'none' }}>Ver productos con envío a todo México →</Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '20px', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', alignItems: 'start' }}>
          <section style={tarjeta} aria-labelledby="productos-titulo">
            <h2 id="productos-titulo" style={{ ...titulo, fontSize: '20px' }}>Productos</h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {cart.items.map(item => {
                const agotado = noDisponibles.includes(item.id)
                return (
                  <li key={item.clave} style={{ display: 'flex', gap: '12px', alignItems: 'center', opacity: agotado ? 0.6 : 1 }}>
                    <div style={{ width: '64px', height: '64px', flexShrink: 0, background: '#FFFFFF', border: '1px solid #ECEAE5', borderRadius: '10px', overflow: 'hidden' }}>
                      {item.foto_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cldUrl(item.foto_url, { width: 128 })} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: '13px', color: '#141414', lineHeight: 1.35 }}>{item.nombre}</p>
                      <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#6B6B6B' }}>
                        {fmt(item.precio)} {item.participa_envio_gratis && <span style={{ color: '#15803D' }}>· 🚚 participa</span>}
                      </p>
                      {item.sabores?.length ? (
                        <ul style={{ margin: '4px 0 0', paddingLeft: '16px', fontSize: '12px', color: '#4A4A4A' }}>
                          {item.sabores.map((s, i) => <li key={i}>{s.nombre}</li>)}
                          {item.incluye?.map((t, i) => <li key={`inc-${i}`} style={{ color: '#6B6B6B' }}>Incluye: {t}</li>)}
                        </ul>
                      ) : null}
                      {item.cantidad_minima && item.cantidad_minima > 1 ? (
                        <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#6B6B6B' }}>Mínimo {item.cantidad_minima} piezas</p>
                      ) : null}
                      {agotado && <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#B91C1C' }}>Ya no está disponible: quítalo para continuar.</p>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button type="button" aria-label={`Quitar uno de ${item.nombre}`} onClick={() => cart.cambiarCantidad(item.clave, item.cantidad - 1)}
                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #D9D6CF', background: '#FFFFFF', color: '#141414', cursor: 'pointer' }}>−</button>
                      <span aria-live="polite" style={{ minWidth: '20px', textAlign: 'center', color: '#141414' }}>{item.cantidad}</span>
                      <button type="button" aria-label={`Agregar uno de ${item.nombre}`} onClick={() => cart.cambiarCantidad(item.clave, item.cantidad + 1)}
                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #D9D6CF', background: '#FFFFFF', color: '#141414', cursor: 'pointer' }}>+</button>
                    </div>
                  </li>
                )
              })}
            </ul>

            <div style={{ borderTop: '1px solid #ECEAE5', marginTop: '18px', paddingTop: '14px', fontSize: '14px', color: '#4A4A4A' }}>
              {errorCarrito ? (
                <p role="alert" style={{ color: '#B91C1C', margin: 0 }}>{errorCarrito}</p>
              ) : !cotizacion ? (
                <p role="status" style={{ margin: 0, color: '#6B6B6B' }}>{cotizando ? 'Calculando envío…' : ''}</p>
              ) : (
                <>
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '0 0 6px' }}><span>Subtotal</span><span>{fmt(cotizacion.subtotal)}</span></p>
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '0 0 6px' }}>
                    <span>{modo === 'local_tienda' ? 'Recoger en tienda' : 'Envío'}</span>
                    <span style={{ color: cotizacion.envio_gratis ? '#15803D' : undefined }}>{cotizacion.envio_gratis ? 'GRATIS' : fmt(cotizacion.costo_envio)}</span>
                  </p>
                  {cotizacion.envio_combo && (
                    <p style={{ margin: '0 0 6px', fontSize: '12px', color: '#C2410C', fontWeight: 600 }}>
                      🎁 Tarifa de combo: envío de ${ENVIO_COMBO_COSTO} en lugar de ${ENVIO_COSTO_GUIA}
                      {cotizacion.guias > 1 ? ` (el primer paquete; los otros ${cotizacion.guias - 1}, $${ENVIO_COSTO_GUIA} c/u)` : ''}.
                    </p>
                  )}
                  {!cotizacion.envio_gratis && cotizacion.faltan_para_gratis > 0 && (
                    <p style={{ margin: '0 0 6px', fontSize: '12px', color: '#B45309' }}>
                      Agrega {cotizacion.faltan_para_gratis} producto{cotizacion.faltan_para_gratis === 1 ? '' : 's'} con 🚚 para envío gratis
                      (se necesitan {ENVIO_GRATIS_PIEZAS}).
                    </p>
                  )}
                  {!cotizacion.envio_gratis && cotizacion.faltan_para_gratis === 0 && cotizacion.guias > 1 && (
                    <p style={{ margin: '0 0 6px', fontSize: '12px', color: '#B45309' }}>
                      Tu pedido pesa {cotizacion.peso_kg} kg y va en {cotizacion.guias} paquetes: el primero va gratis.
                    </p>
                  )}
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '10px 0 0', fontSize: '18px', fontWeight: 800, color: '#141414' }}>
                    <span>Total</span><span>{fmt(cotizacion.total)}</span>
                  </p>
                </>
              )}
            </div>
          </section>

          <form onSubmit={enviarPedido} noValidate style={tarjeta} aria-labelledby="envio-titulo">
            <fieldset style={{ border: 'none', margin: '0 0 18px', padding: 0 }}>
              <legend style={{ ...titulo, fontSize: '20px', padding: 0 }}>¿Cómo lo quieres recibir?</legend>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {OPCIONES_ENTREGA.map(op => {
                  const activo = modo === op.modo
                  return (
                    <label key={op.modo} style={{
                      display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', padding: '12px 14px', borderRadius: '12px',
                      border: `1px solid ${activo ? '#16a34a' : '#E1DED7'}`, background: activo ? '#F0FDF4' : '#FFFFFF',
                    }}>
                      <input type="radio" name="modo_entrega" value={op.modo} checked={activo} onChange={() => elegirModo(op.modo)}
                        style={{ marginTop: '3px', accentColor: '#16a34a' }} />
                      <span>
                        <span style={{ display: 'block', color: '#141414', fontSize: '14px', fontWeight: 700 }}>{op.titulo}</span>
                        <span style={{ display: 'block', color: '#6B6B6B', fontSize: '12px', marginTop: '2px' }}>{op.detalle}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <h2 id="envio-titulo" style={{ ...titulo, fontSize: '20px' }}>{TITULO_DATOS[modo]}</h2>
            <div style={{ display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              {camposRequeridos(soloContacto).map(campo => {
                const error = errores[campo.key]
                return (
                  <label key={campo.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#6B6B6B', gridColumn: campo.key === 'referencias' ? '1 / -1' : undefined }}>
                    {campo.label}
                    <input
                      value={envio[campo.key]}
                      onChange={e => {
                        const valor = campo.key === 'telefono' || campo.key === 'codigo_postal' ? e.target.value.replace(/\D/g, '') : e.target.value
                        setEnvio(prev => ({ ...prev, [campo.key]: valor.slice(0, campo.max) }))
                        if (error) setErrores(prev => ({ ...prev, [campo.key]: undefined }))
                      }}
                      placeholder={campo.placeholder}
                      maxLength={campo.max}
                      type={'type' in campo ? campo.type : 'text'}
                      inputMode={'inputMode' in campo ? campo.inputMode : undefined}
                      autoComplete={'autoComplete' in campo ? campo.autoComplete : undefined}
                      aria-invalid={Boolean(error)}
                      style={{
                        background: '#FFFFFF', border: `1px solid ${error ? '#B91C1C' : '#D9D6CF'}`, borderRadius: '10px',
                        color: '#141414', padding: '10px 12px', fontSize: '14px', outline: 'none',
                      }}
                    />
                    {error && <span style={{ color: '#B91C1C' }}>{error}</span>}
                  </label>
                )
              })}
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#6B6B6B', gridColumn: '1 / -1' }}>
                Notas (opcional)
                <textarea value={notas} onChange={e => setNotas(e.target.value.slice(0, 500))} rows={2}
                  style={{ background: '#FFFFFF', border: '1px solid #D9D6CF', borderRadius: '10px', color: '#141414', padding: '10px 12px', fontSize: '14px', resize: 'vertical' }} />
              </label>
            </div>
            {errorEnvio && <p role="alert" style={{ color: '#B91C1C', fontSize: '13px', margin: '14px 0 0' }}>{errorEnvio}</p>}
            <button
              type="submit"
              disabled={enviando || !cotizacion || noDisponibles.length > 0}
              style={{
                marginTop: '16px', width: '100%', background: '#141414', color: '#FFFFFF', border: 'none', borderRadius: '12px',
                padding: '14px', fontSize: '15px', fontWeight: 800, cursor: 'pointer', opacity: enviando || !cotizacion || noDisponibles.length ? 0.5 : 1,
              }}
            >
              {enviando ? 'Guardando pedido…' : cotizacion ? `Hacer pedido · ${fmt(cotizacion.total)}` : 'Hacer pedido'}
            </button>
            <p style={{ fontSize: '12px', color: '#6B6B6B', margin: '10px 0 0', lineHeight: 1.5 }}>
              Al hacer tu pedido eliges cómo pagar. {modo === 'paqueteria' ? 'Enviamos tu pedido cuando confirmamos el pago.' : 'Preparamos tu pedido cuando confirmamos el pago.'}
            </p>
            <p style={{ fontSize: '12px', color: '#6B6B6B', margin: '8px 0 0', lineHeight: 1.5 }}>
              Al hacer tu pedido aceptas los{' '}
              <Link href="/tienda/terminos" target="_blank" style={{ color: '#C8102E', fontWeight: 600 }}>Términos y condiciones</Link>, la política de{' '}
              <Link href="/tienda/devoluciones" target="_blank" style={{ color: '#C8102E', fontWeight: 600 }}>Cambios y devoluciones</Link> y el{' '}
              <Link href="/tienda/aviso-de-privacidad" target="_blank" style={{ color: '#C8102E', fontWeight: 600 }}>Aviso de privacidad</Link>.
            </p>
            <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: '12px 14px', background: '#F6F4EF', borderRadius: '12px', fontSize: '12.5px', color: '#4A4A4A', lineHeight: 1.6 }}>
              <li>💬 Te atendemos por WhatsApp si tienes cualquier duda.</li>
              <li>📦 {modo === 'paqueteria' ? 'Te mandamos tu número de guía para rastrear el paquete.' : 'Tienda física: 15 de Mayo 5B, Centro, Querétaro.'}</li>
              <li>🔒 Tus datos solo se usan para entregarte tu pedido.</li>
            </ul>
            <RedesConfianza compacto />
          </form>
        </div>
      )}
    </main>
  )
}
