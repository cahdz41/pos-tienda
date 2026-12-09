import Link from 'next/link'
import { cldUrl } from '@/lib/cloudinary'
import { ENVIO_COMBO_COSTO } from '@/lib/envioNacional'
import { urlProductoNacional } from '@/lib/productoNacionalUrl'
import type { ProductoNacional } from '@/lib/tsnApi'
import { fmt } from '@/components/tienda/nacional/formato'
import CarruselCombos from '@/components/tienda/nacional/CarruselCombos'

/** Franja deslizable con los combos, arriba del catálogo: son lo que más se promueve. */
export default function FranjaCombos({ productos }: { productos: ProductoNacional[] }) {
  const combos = productos
    .filter(p => p.categoria === 'Combos' && p.foto_url)
    .sort((a, b) => a.precio - b.precio)
  if (combos.length === 0) return null

  return (
    <section className="nx-combos" aria-labelledby="titulo-combos">
      <div className="nx-combos-cab">
        <div>
          <h2 id="titulo-combos" className="nx-combos-h2">🔥 Combos · Envío ${ENVIO_COMBO_COSTO}</h2>
          <p className="nx-combos-sub">Dos o más productos en un solo precio. Tú eliges los sabores.</p>
        </div>
        <Link href="/tienda/nacional/c/combos" className="nx-combos-todos">Ver los {combos.length} combos →</Link>
      </div>
      <CarruselCombos>
        {combos.map(p => (
          <li key={p.id} className="nx-combo">
            {/* Sin prefetch: si no, el navegador pide las 22 fichas al mostrar la franja. */}
            <Link href={urlProductoNacional(p)} className="nx-combo-link" prefetch={false}>
              <span className="nx-combo-foto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cldUrl(p.foto_url!, { width: 320 })} alt={p.nombre} loading="lazy" decoding="async" />
                <span className="nx-combo-envio">Envío ${ENVIO_COMBO_COSTO}</span>
              </span>
              {p.marca && <span className="nx-marca">{p.marca}</span>}
              <span className="nx-combo-nombre">{p.nombre}</span>
              <span className="nx-combo-precio">{fmt(p.precio)}</span>
            </Link>
          </li>
        ))}
      </CarruselCombos>
    </section>
  )
}
