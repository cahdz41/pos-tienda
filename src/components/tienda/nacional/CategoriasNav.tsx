import Link from 'next/link'
import { urlCategoriaNacional } from '@/lib/categoriasNacional'

/** Ligas a las páginas por categoría (también le enseñan a Google qué vendemos). */
export default function CategoriasNav({ categorias, actual }: { categorias: { nombre: string; cuantos: number }[]; actual?: string }) {
  if (categorias.length === 0) return null
  return (
    <nav aria-label="Categorías" style={{ marginTop: '18px' }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {actual && (
          <li>
            <Link href="/tienda/nacional" style={chip(false)}>Todo el catálogo</Link>
          </li>
        )}
        {categorias.map(c => {
          const activa = c.nombre === actual
          return (
            <li key={c.nombre}>
              <Link href={urlCategoriaNacional(c.nombre)} aria-current={activa ? 'page' : undefined} style={chip(activa)}>
                {c.nombre} <span style={{ opacity: 0.65 }}>({c.cuantos})</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const chip = (activa: boolean): React.CSSProperties => ({
  display: 'inline-block',
  padding: '7px 14px',
  borderRadius: '999px',
  fontSize: '13.5px',
  fontWeight: 600,
  textDecoration: 'none',
  border: `1px solid ${activa ? '#C8102E' : '#E2DFD8'}`,
  background: activa ? '#C8102E' : '#FFFFFF',
  color: activa ? '#FFFFFF' : '#2A2A2A',
})
