import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { catalogoTsn, productoPublico, tsnConfigurado } from '@/lib/tsnApi'
import { categoriaPorSlug, categoriasDe, urlCategoriaNacional } from '@/lib/categoriasNacional'
import { categoriaDeSlugViejo } from '@/lib/categoriasChocholand'
import { ENVIO_COMBO_COSTO, ENVIO_COSTO_GUIA, ENVIO_GRATIS_PIEZAS, ENVIO_LOCAL_COSTO } from '@/lib/envioNacional'
import { SITE_URL } from '@/lib/site'
import { urlProductoNacional } from '@/lib/productoNacionalUrl'
import NationalCatalog from '@/components/tienda/nacional/NationalCatalog'
import CategoriasNav from '@/components/tienda/nacional/CategoriasNav'
import RedesConfianza from '@/components/tienda/nacional/RedesConfianza'
import { ComoComprar, Contacto, JsonLd, SellosConfianza } from '@/components/tienda/nacional/InfoNacional'

// Una página por categoría del catálogo nacional (mismo catálogo en caché de 15 min).
export const revalidate = 900
// Sin esto Next arma la página en cada visita (lento). Lista vacía = se arma la primera
// vez que alguien la abre y se guarda 15 minutos, como la página principal.
export async function generateStaticParams() { return [] }

type Props = { params: Promise<{ categoria: string }> }

const buscar = cache(async (slug: string) => {
  if (!tsnConfigurado()) return null
  const todos = (await catalogoTsn()).map(productoPublico)
  const encontrada = categoriaPorSlug(todos, slug)
  if (!encontrada) return null
  return { ...encontrada, categorias: categoriasDe(todos) }
})

const marcasDe = (productos: { marca: string | null }[]) => {
  const veces = new Map<string, number>()
  for (const p of productos) if (p.marca) veces.set(p.marca, (veces.get(p.marca) ?? 0) + 1)
  return [...veces].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => m)
}

const descripcionDe = (nombre: string, cuantos: number, marcas: string[]) =>
  `${cuantos} productos de ${nombre.toLowerCase()}${marcas.length ? ` (${marcas.join(', ')} y más)` : ''} con envío a todo México. `
  + `Envío gratis llevando ${ENVIO_GRATIS_PIEZAS} productos participantes. Entrega local en Querétaro.`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categoria } = await params
  const datos = await buscar(categoria).catch(() => null)
  if (!datos) return { title: 'Categoría no disponible — Chocholand', robots: { index: false } }
  const url = `${SITE_URL}${urlCategoriaNacional(datos.nombre)}`
  const titulo = `${datos.nombre} con envío a todo México | Chocholand`
  const descripcion = descripcionDe(datos.nombre, datos.productos.length, marcasDe(datos.productos))
  const OG = `${SITE_URL}/og-tienda.png`
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, siteName: 'Chocholand', title: titulo, description: descripcion, images: [{ url: OG, width: 1200, height: 630 }], locale: 'es_MX' },
    twitter: { card: 'summary_large_image', title: titulo, description: descripcion, images: [OG] },
  }
}

export default async function CategoriaNacional({ params }: Props) {
  const { categoria } = await params
  const datos = await buscar(categoria)
  if (!datos) {
    // Ligas viejas (categorías de TSN, p. ej. /c/proteina en estados de WhatsApp) → categoría nueva.
    const nueva = categoriaDeSlugViejo(categoria)
    if (nueva && urlCategoriaNacional(nueva) !== urlCategoriaNacional(categoria)) permanentRedirect(urlCategoriaNacional(nueva))
    notFound()
  }
  const { nombre, productos, categorias } = datos
  const url = `${SITE_URL}${urlCategoriaNacional(nombre)}`
  const marcas = marcasDe(productos)

  const migas = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tienda', item: `${SITE_URL}/tienda` },
      { '@type': 'ListItem', position: 2, name: 'Envíos a todo México', item: `${SITE_URL}/tienda/nacional` },
      { '@type': 'ListItem', position: 3, name: nombre, item: url },
    ],
  }
  const lista = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: nombre,
    itemListElement: productos.slice(0, 30).map((p, i) => ({
      '@type': 'ListItem', position: i + 1, name: p.nombre, url: `${SITE_URL}${urlProductoNacional(p)}`,
    })),
  }

  return (
    <>
      <JsonLd data={migas} />
      <JsonLd data={lista} />

      <header className="nx-hero">
        <div className="nx-hero-in">
          <nav aria-label="Ruta" className="nx-migas">
            <Link href="/tienda">Tienda</Link><span aria-hidden="true"> / </span>
            <Link href="/tienda/nacional">Envíos a todo México</Link><span aria-hidden="true"> / </span>
            <span>{nombre}</span>
          </nav>
          <p className="nx-eyebrow">Envíos a todo México</p>
          <h1 className="nx-h1">{nombre}</h1>
          <p className="nx-lead">
            {productos.length} productos de {nombre.toLowerCase()}{marcas.length ? <> de marcas como <strong>{marcas.join(', ')}</strong></> : null},
            directo a tu domicilio.{' '}
            {nombre === 'Combos'
              ? <><strong>Envío de solo ${ENVIO_COMBO_COSTO}</strong> a todo México (en lugar de ${ENVIO_COSTO_GUIA}); tú eliges los sabores.</>
              : <><strong>Envío gratis</strong> llevando {ENVIO_GRATIS_PIEZAS} productos participantes; si no, el envío cuesta ${ENVIO_COSTO_GUIA}.</>}
            {' '}En Querétaro recoges gratis en tienda o te lo llevamos por ${ENVIO_LOCAL_COSTO}.
          </p>
          <CategoriasNav categorias={categorias} actual={nombre} />
          <SellosConfianza />
          <RedesConfianza />
        </div>
      </header>

      <main className="nx-wrap">
        <NationalCatalog productos={productos} />
        <ComoComprar />
        <Contacto />
      </main>
    </>
  )
}
