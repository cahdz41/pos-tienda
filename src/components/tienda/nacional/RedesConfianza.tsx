import { FACEBOOK, INSTAGRAM, INSTAGRAM_USUARIO, MAPS_TIENDA, DIRECCION_TIENDA, TIKTOK } from '@/lib/redes'
import { IconoFacebook, IconoInstagram, IconoTikTok, IconoUbicacion } from '@/components/tienda/IconosRedes'

/**
 * "Somos tienda física en Querétaro": ligas grandes a Instagram, Facebook y Google Maps,
 * para que el cliente compruebe que somos un negocio real antes de comprar.
 * `compacto`: versión corta para la ficha de producto y el carrito.
 */
export default function RedesConfianza({ compacto = false }: { compacto?: boolean }) {
  return (
    <section className={`nx-redes${compacto ? ' nx-redes-compacto' : ''}`} aria-label="Nuestras redes sociales y tienda física">
      <div className="nx-redes-texto">
        <b>🏪 Somos tienda física en Querétaro</b>
        {!compacto && <span>Antes de comprar, conócenos: mira nuestras redes, a nuestros clientes y nuestra tienda en {DIRECCION_TIENDA}.</span>}
      </div>
      <div className="nx-redes-botones">
        <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-ig" aria-label={`Instagram ${INSTAGRAM_USUARIO}`}>
          <IconoInstagram /> Instagram
        </a>
        <a href={FACEBOOK} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-fb" aria-label="Facebook de Chocholand">
          <IconoFacebook /> Facebook
        </a>
        <a href={TIKTOK} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-tt" aria-label="TikTok de Chocholand">
          <IconoTikTok /> TikTok
        </a>
        <a href={MAPS_TIENDA} target="_blank" rel="noopener noreferrer" className="nx-red nx-red-mapa" aria-label="Ver la tienda en Google Maps">
          <IconoUbicacion /> Ver tienda
        </a>
      </div>
    </section>
  )
}
