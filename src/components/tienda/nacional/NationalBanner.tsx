import Link from 'next/link'

// Acceso a "Envíos a todo México" desde la portada de la tienda.
// Solo aparece con NEXT_PUBLIC_ENVIO_NACIONAL=1, para poder publicar la tienda sin
// mostrar la sección mientras el catálogo nacional no esté listo.
export default function NationalBanner() {
  if (process.env.NEXT_PUBLIC_ENVIO_NACIONAL !== '1') return null
  return (
    <section style={{ padding: '32px max(24px, calc(50vw - 680px)) 0' }}>
      <Link
        href="/tienda/nacional"
        style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
          padding: '20px 24px', borderRadius: '16px', textDecoration: 'none',
          background: 'linear-gradient(90deg, rgba(22,163,74,0.18), rgba(22,163,74,0.05))',
          border: '1px solid rgba(22,163,74,0.35)',
        }}
      >
        <span>
          <span style={{ display: 'block', fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800, fontSize: '24px', color: '#fff' }}>
            🚚 Envíos a todo México
          </span>
          <span style={{ display: 'block', fontSize: '14px', color: 'rgba(255,255,255,0.75)', marginTop: '4px' }}>
            Cientos de productos más a tu domicilio. Envío gratis llevando 3 productos participantes.
          </span>
        </span>
        <span style={{ background: '#16a34a', color: '#fff', borderRadius: '12px', padding: '10px 18px', fontWeight: 800, fontSize: '14px' }}>
          Ver catálogo →
        </span>
      </Link>
    </section>
  )
}
