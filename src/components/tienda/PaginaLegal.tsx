import Link from 'next/link'
import { ACTUALIZADO, NEGOCIO, TEXTOS_LEGALES, type TextoLegal } from '@/lib/textosLegales'

const parrafo: React.CSSProperties = { fontSize: '15px', lineHeight: 1.75, color: 'rgba(255,255,255,0.75)', margin: 0 }

/** Página de texto legal con el mismo estilo que la Política de envíos. */
export default function PaginaLegal({ texto }: { texto: TextoLegal }) {
  const otros = [
    ...TEXTOS_LEGALES.filter(t => t.ruta !== texto.ruta).map(t => ({ ruta: t.ruta, titulo: t.titulo })),
    { ruta: '/tienda/envios', titulo: 'Política de envíos' },
  ]
  return (
    <main style={{ maxWidth: '760px', margin: '0 auto', padding: '56px 24px 96px' }}>
      <div style={{ marginBottom: '32px' }}>
        <Link href="/tienda" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← Volver a la tienda</Link>
      </div>

      <p style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontSize: '11px', fontWeight: 700,
        letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(255,80,80,0.85)', margin: '0 0 10px',
      }}>
        Información legal
      </p>
      <h1 style={{
        fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 800,
        fontSize: 'clamp(30px, 5vw, 48px)', color: '#fff', margin: '0 0 12px', lineHeight: 1.05, letterSpacing: '-1.5px',
      }}>
        {texto.titulo}
      </h1>
      <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', margin: '0 0 36px' }}>Última actualización: {ACTUALIZADO}</p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {texto.intro.map((p, i) => <p key={i} style={parrafo}>{p}</p>)}
      </div>

      {texto.secciones.map(s => (
        <section key={s.titulo} style={{ marginTop: '36px' }}>
          <h2 style={{
            fontFamily: 'var(--font-barlow-condensed, system-ui)', fontWeight: 700, fontSize: '24px',
            color: '#fff', margin: '0 0 14px', letterSpacing: '-0.3px',
          }}>
            {s.titulo}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {s.parrafos?.map((p, i) => <p key={i} style={parrafo}>{p}</p>)}
            {s.lista && (
              <ul style={{ ...parrafo, paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {s.lista.map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            )}
            {s.despues?.map((p, i) => <p key={i} style={parrafo}>{p}</p>)}
          </div>
        </section>
      ))}

      <div style={{
        marginTop: '44px', padding: '20px 24px', borderRadius: '14px',
        background: 'rgba(200,20,20,0.06)', border: '1px solid rgba(200,20,20,0.25)',
      }}>
        <p style={{ margin: 0, fontSize: '14px', color: 'rgba(255,255,255,0.8)', lineHeight: 1.7 }}>
          <strong>{NEGOCIO.nombre}</strong><br />
          {NEGOCIO.domicilio}<br />
          Correo: <a href={`mailto:${NEGOCIO.correo}`} style={{ color: '#ff5050', fontWeight: 700, textDecoration: 'none' }}>{NEGOCIO.correo}</a>
          {' · '}WhatsApp: <a href={NEGOCIO.whatsappLink} target="_blank" rel="noopener noreferrer" style={{ color: '#ff5050', fontWeight: 700, textDecoration: 'none' }}>{NEGOCIO.whatsapp}</a><br />
          Atención: {NEGOCIO.horario}
        </p>
      </div>

      <nav aria-label="Otras políticas" style={{ marginTop: '28px', display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: '14px' }}>
        {otros.map(o => (
          <Link key={o.ruta} href={o.ruta} style={{ color: '#ff5050', fontWeight: 600, textDecoration: 'none' }}>{o.titulo} →</Link>
        ))}
      </nav>
    </main>
  )
}
