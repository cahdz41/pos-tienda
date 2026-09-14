import 'server-only'

// Resuelve productos del catálogo para los tres pasos de generación con IA
// (ideas, caption, imagen). Centralizado porque los tres endpoints necesitan
// exactamente los mismos datos: nombre, marca, categoría, descripción
// publicada (si existe ficha) y la foto real del producto en Cloudinary.

export interface ResolvedSocialPostProduct {
  id: string
  kind: 'product' | 'offer' | 'package'
  name: string
  brand: string | null
  category: string | null
  short_description: string
  sale_price: number | null
  image_url: string | null
  source_image_urls: string[]
  facts: string[]
  original_price: number | null
}

interface ProductRow {
  id: string
  name: string
  brand: string | null
  category: string | null
  image_url: string | null
  product_variants: Array<{ image_url: string | null; sale_price: number | null }> | null
}

interface ContentRow {
  product_id: string
  status: string
  short_description: string
  key_features?: unknown
  ingredients?: string | null
}

export async function resolveSocialPostProducts(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  productIds: string[],
): Promise<ResolvedSocialPostProduct[]> {
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select(`
      id, name, brand, category, image_url,
      product_variants (image_url, sale_price)
    `)
    .in('id', productIds)
  if (productsError) throw new Error(productsError.message)

  const { data: contentRows, error: contentError } = await supabase
    .from('store_product_content')
    .select('product_id, status, short_description, key_features, ingredients')
    .in('product_id', productIds)
  if (contentError) throw new Error(contentError.message)

  const shortDescriptionByProduct = new Map(
    ((contentRows ?? []) as ContentRow[])
      .filter(row => row.status === 'published')
      .map(row => [row.product_id, row.short_description]),
  )
  const contentByProduct = new Map(
    ((contentRows ?? []) as ContentRow[])
      .filter(row => row.status === 'published')
      .map(row => [row.product_id, row]),
  )

  const byId = new Map(((products ?? []) as ProductRow[]).map(product => [product.id, product]))

  return productIds
    .map(id => byId.get(id))
    .filter((product): product is ProductRow => Boolean(product))
    .map(product => {
      const variants = product.product_variants ?? []
      const referenceImage = product.image_url || variants.find(variant => variant.image_url)?.image_url || null
      const salePrices = variants
        .map(variant => variant.sale_price)
        .filter((price): price is number => typeof price === 'number' && Number.isFinite(price))

      return {
        id: product.id,
        kind: 'product' as const,
        name: product.name,
        brand: product.brand,
        category: product.category,
        short_description: shortDescriptionByProduct.get(product.id) ?? '',
        sale_price: salePrices.length ? Math.min(...salePrices) : null,
        image_url: referenceImage,
        source_image_urls: referenceImage ? [referenceImage] : [],
        facts: (() => {
          const content = contentByProduct.get(product.id)
          const features = Array.isArray(content?.key_features)
            ? content.key_features.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, 5)
            : []
          if (features.length) return features
          if (content?.short_description) return [content.short_description]
          return content?.ingredients ? [`Ingredientes declarados: ${content.ingredients.slice(0, 220)}`] : []
        })(),
        original_price: null,
      }
    })
}

export interface SocialPostSelectionInput {
  productIds?: string[]
  offerIds?: number[]
  packageIds?: number[]
}

interface OfferRow {
  id: number
  nombre: string
  nombre_completo: string | null
  variant_id: string | null
  categoria: string | null
  imagen: string | null
  precio_lista: number
  precio_oferta: number
}

interface PackageProductRow {
  nombre?: string
  imagen?: string | null
  variant_id?: string | null
}

interface PackageRow {
  id: number
  nombre: string
  productos: PackageProductRow[] | null
  precio_lista: number
  precio_oferta: number
  activo: boolean
}

export async function resolveSocialPostSelection(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  selection: SocialPostSelectionInput,
): Promise<ResolvedSocialPostProduct[]> {
  const productIds = [...new Set(selection.productIds ?? [])]
  const offerIds = [...new Set(selection.offerIds ?? [])]
  const packageIds = [...new Set(selection.packageIds ?? [])]

  const [{ data: offers, error: offersError }, { data: packages, error: packagesError }] = await Promise.all([
    offerIds.length
      ? supabase.from('offers').select('id, nombre, nombre_completo, variant_id, categoria, imagen, precio_lista, precio_oferta').in('id', offerIds)
      : Promise.resolve({ data: [], error: null }),
    packageIds.length
      ? supabase.from('packages').select('id, nombre, productos, precio_lista, precio_oferta, activo').in('id', packageIds).eq('activo', true)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (offersError) throw new Error(offersError.message)
  if (packagesError) throw new Error(packagesError.message)

  const offerRows = (offers ?? []) as OfferRow[]
  const packageRows = (packages ?? []) as PackageRow[]
  const variantIds = [...new Set([
    ...offerRows.map(offer => offer.variant_id).filter((id): id is string => Boolean(id)),
    ...packageRows.flatMap(pkg => (pkg.productos ?? []).map(product => product.variant_id).filter((id): id is string => Boolean(id))),
  ])]

  const { data: variants, error: variantsError } = variantIds.length
    ? await supabase.from('product_variants').select('id, product_id, image_url').in('id', variantIds)
    : { data: [], error: null }
  if (variantsError) throw new Error(variantsError.message)
  const variantRows = (variants ?? []) as Array<{ id: string; product_id: string; image_url: string | null }>
  const productIdByVariant = new Map(variantRows.map(row => [row.id, row.product_id]))
  const imageByVariant = new Map(variantRows.map(row => [row.id, row.image_url]))
  const referencedProductIds = [
    ...offerRows.map(offer => offer.variant_id ? productIdByVariant.get(offer.variant_id) : undefined),
    ...packageRows.flatMap(pkg => (pkg.productos ?? []).map(product => product.variant_id ? productIdByVariant.get(product.variant_id) : undefined)),
  ].filter((id): id is string => Boolean(id))
  const allProductIds = [...new Set([...productIds, ...referencedProductIds])]
  const resolvedProducts = allProductIds.length ? await resolveSocialPostProducts(supabase, allProductIds) : []
  const productById = new Map(resolvedProducts.map(product => [product.id, product]))
  const results: ResolvedSocialPostProduct[] = productIds.map(id => productById.get(id)).filter((item): item is ResolvedSocialPostProduct => Boolean(item))

  for (const offerId of offerIds) {
    const offer = offerRows.find(row => row.id === offerId)
    if (!offer) continue
    const productId = offer.variant_id ? productIdByVariant.get(offer.variant_id) : undefined
    const product = productId ? productById.get(productId) : undefined
    const image = offer.imagen || (offer.variant_id ? imageByVariant.get(offer.variant_id) : null) || product?.image_url || null
    results.push({
      id: `offer:${offer.id}`,
      kind: 'offer',
      name: offer.nombre_completo || offer.nombre,
      brand: product?.brand ?? null,
      category: offer.categoria || product?.category || null,
      short_description: product?.short_description ?? '',
      sale_price: offer.precio_oferta,
      original_price: offer.precio_lista,
      image_url: image,
      source_image_urls: image ? [image] : [],
      facts: product?.facts ?? [],
    })
  }

  for (const packageId of packageIds) {
    const pkg = packageRows.find(row => row.id === packageId)
    if (!pkg) continue
    const components = pkg.productos ?? []
    const componentImages = components.map(component => {
      if (component.imagen) return component.imagen
      if (component.variant_id && imageByVariant.get(component.variant_id)) return imageByVariant.get(component.variant_id) as string
      const productId = component.variant_id ? productIdByVariant.get(component.variant_id) : undefined
      return productId ? productById.get(productId)?.image_url ?? null : null
    })
    const images = componentImages.filter((url): url is string => Boolean(url))
    const hasEveryComponentImage = components.length > 0 && componentImages.every(Boolean)
    const componentNames = components.map(component => component.nombre?.trim()).filter((name): name is string => Boolean(name))
    const componentFacts = components.flatMap(component => {
      const productId = component.variant_id ? productIdByVariant.get(component.variant_id) : undefined
      const product = productId ? productById.get(productId) : undefined
      return product?.facts[0] ? [`${component.nombre || product.name}: ${product.facts[0]}`] : []
    })
    results.push({
      id: `package:${pkg.id}`,
      kind: 'package',
      name: pkg.nombre,
      brand: 'CHOCHOLAND',
      category: 'Paquetes',
      short_description: componentNames.length ? `Incluye ${componentNames.join(' + ')}` : '',
      sale_price: pkg.precio_oferta,
      original_price: pkg.precio_lista,
      image_url: images[0] ?? null,
      source_image_urls: hasEveryComponentImage ? images : [],
      facts: [...(componentNames.length ? [`Incluye: ${componentNames.join(' + ')}`] : []), ...componentFacts].slice(0, 5),
    })
  }

  return results
}
