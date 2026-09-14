import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { createAdminClient } from '@/lib/supabase-admin'
import { requireOwner } from '@/lib/ownerApiAuth'
import { resolveSocialPostSelection } from '@/lib/socialPostProducts'
import { generateCarouselSlide, generateProductImage, getVisualIdentity, pickNextVisualIdentity } from '@/lib/socialPostImage'
import { planCarouselGroups } from '@/lib/socialCarouselPlan'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

function parseProductIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 120)
}

function parseNumericIds(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return value.map(Number).filter(id => Number.isInteger(id) && id > 0).slice(0, 120)
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null) as {
    product_ids?: unknown; offer_ids?: unknown; package_ids?: unknown; mode?: unknown; text_mode?: unknown; hook?: unknown; price?: unknown; support_points?: unknown; include_model?: unknown; avatar_image_url?: unknown; creative_brief?: unknown; include_logo?: unknown; include_price?: unknown; slide_index?: unknown; visual_identity_key?: unknown
  } | null
  const productIds = parseProductIds(body?.product_ids)
  const offerIds = parseNumericIds(body?.offer_ids)
  const packageIds = parseNumericIds(body?.package_ids)
  const mode = body?.mode === 'carousel' ? 'carousel' : 'single'
  const textMode = body?.text_mode === 'ai' ? 'ai' : 'local'
  const hook = typeof body?.hook === 'string' ? body.hook.trim().slice(0, 140) : ''
  const price = typeof body?.price === 'string' ? body.price.trim().slice(0, 40) : ''
  const supportPoints = Array.isArray(body?.support_points)
    ? body.support_points.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 8).map(item => item.trim().slice(0, 60))
    : []
  const includeModel = body?.include_model === true
  const avatarImageUrl = typeof body?.avatar_image_url === 'string' && body.avatar_image_url.trim() ? body.avatar_image_url.trim() : undefined
  const creativeBrief = typeof body?.creative_brief === 'string' ? body.creative_brief.trim().slice(0, 1600) : ''
  const includeLogo = textMode === 'ai' && body?.include_logo === true
  const requestedSlideIndex = Number.isInteger(body?.slide_index) && Number(body?.slide_index) >= 0
    ? Number(body?.slide_index)
    : null
  const requestedIdentityKey = typeof body?.visual_identity_key === 'string' ? body.visual_identity_key.trim() : ''
  if (productIds.length + offerIds.length + packageIds.length === 0) {
    return NextResponse.json({ error: 'Selecciona al menos un producto.' }, { status: 400 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any
  let products
  try {
    products = await resolveSocialPostSelection(supabase, { productIds, offerIds, packageIds })
  } catch (error) {
    return NextResponse.json({
      error: 'La migración de fichas de producto todavía no está aplicada en Supabase.',
      detail: error instanceof Error ? error.message : String(error),
    }, { status: 503 })
  }
  if (products.length === 0) {
    return NextResponse.json({ error: 'No se encontraron los productos seleccionados.' }, { status: 404 })
  }

  const targets = mode === 'carousel' ? products : products.slice(0, 1)
  // Restricción imperativa de negocio: nunca se genera una imagen sin la foto
  // real del producto como referencia. Si falta, se bloquea antes de llamar a
  // OpenAI en vez de inventar o usar una imagen genérica.
  const missingPhotos = targets.filter(product => product.source_image_urls.length === 0).map(product => product.name)
  if (missingPhotos.length) {
    return NextResponse.json({
      error: 'Estos productos no tienen foto real en la tienda, así que no se puede generar su imagen.',
      missing: missingPhotos,
    }, { status: 400 })
  }

  const requestedIdentity = requestedIdentityKey ? getVisualIdentity(requestedIdentityKey) : null
  if (requestedSlideIndex !== null && requestedSlideIndex > 0 && !requestedIdentity) {
    return NextResponse.json({ error: 'Falta la identidad visual de la primera lámina para continuar el carrusel.' }, { status: 400 })
  }
  const identity = requestedIdentity ?? await pickNextVisualIdentity(supabase)
  const bakedText = textMode === 'ai' && (hook || price || supportPoints.length > 0)
    ? { hook: hook || undefined, price: price || undefined, supportPoints: supportPoints.length > 0 ? supportPoints : undefined }
    : undefined
  const images: Array<{ base_image_url: string; cloudinary_public_id: string; source_product_id: string; display_name: string }> = []
  let imageModel = ''
  let avatarReferenceUsed = false
  let logoReferenceUsed = false

  try {
    const groups = mode === 'carousel' ? planCarouselGroups(targets) : targets.map(product => [product])
    if (requestedSlideIndex !== null && requestedSlideIndex >= groups.length) {
      return NextResponse.json({ error: 'La lámina solicitada no existe en este carrusel.' }, { status: 400 })
    }
    const groupIndexes = requestedSlideIndex === null
      ? groups.map((_, index) => index)
      : [requestedSlideIndex]
    for (const groupIndex of groupIndexes) {
      const group = groups[groupIndex]
      const result = mode === 'carousel'
        ? await generateCarouselSlide({
            items: group,
            identity,
            creativeBrief,
            slideIndex: groupIndex,
            totalSlides: groups.length,
            includeLogo,
            includePrices: body?.include_price === true,
            headline: hook || undefined,
          })
        : await generateProductImage({
            sourceImageUrl: group[0].image_url as string,
            productName: group[0].name,
            identity,
            bakedText,
            includeModel,
            avatarImageUrl,
            creativeBrief,
            includeLogo,
          })
      imageModel = result.model
      avatarReferenceUsed = avatarReferenceUsed || result.avatarReferenceUsed
      logoReferenceUsed = logoReferenceUsed || result.logoReferenceUsed

      const dataUri = `data:image/png;base64,${result.buffer.toString('base64')}`
      const uploaded = await cloudinary.uploader.upload(dataUri, {
        folder: 'pos-tienda/social-posts',
        resource_type: 'image',
        use_filename: false,
        unique_filename: true,
        overwrite: false,
      })
      images.push({
        base_image_url: uploaded.secure_url,
        cloudinary_public_id: uploaded.public_id,
        source_product_id: group.map(product => product.id).join('|'),
        display_name: group.map(product => product.name).join(' + '),
      })
    }
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error
        ? error.message
        : 'No se pudo generar la imagen. Verifica que la foto del producto esté disponible o intenta con otro producto.',
    }, { status: 422 })
  }

  return NextResponse.json({
    images,
    visual_identity_key: identity.key,
    image_model: imageModel,
    image_model_fallback_used: false,
    text_baked: mode === 'carousel' ? true : Boolean(bakedText),
    avatar_reference_used: avatarReferenceUsed,
    logo_reference_used: logoReferenceUsed,
    total_slides: mode === 'carousel' ? planCarouselGroups(targets).length : 1,
    generated_slide_index: requestedSlideIndex,
  })
}
