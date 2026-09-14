import 'server-only'

import { buildSocialCarouselPrompt, buildSocialPostImagePrompt, type SocialPostModelMode } from '@/lib/socialPostImagePrompt'
import type { ResolvedSocialPostProduct } from '@/lib/socialPostProducts'

// Generación de imagen del post con OpenAI images.edit. Restricción de
// negocio imperativa: el producto (bote/etiqueta) que sale en la imagen
// generada SIEMPRE debe partir de una foto real del catálogo como imagen de
// referencia — nunca se genera desde texto puro (images.generate), porque
// eso permitiría que la IA invente o deforme la etiqueta real del producto
// que se vende en la tienda.

export const OPENAI_IMAGE_MODEL_PRIMARY = 'gpt-image-2'

const OPENAI_IMAGE_EDIT_URL = 'https://api.openai.com/v1/images/edits'
const STORE_LOGO_IMAGE_URL = 'https://res.cloudinary.com/dflnist9g/image/upload/v1776893327/303479618_567324658514485_3402746677447074430_n_dujqec.jpg'

export interface VisualIdentity {
  key: string
  label: string
  background: string
  lighting: string
  materials: string
  palette: string
  effects: string
}

// Identidades visuales temáticas de gimnasio/suplementos, rotadas para que
// publicaciones consecutivas no luzcan repetidas. Concepto adaptado de la
// rotación de "identidades visuales" del proyecto hermano app-contenido
// (src/generar/imagen_oferta.js), reescrito desde cero para este stack.
// El campo "effects" empuja el resultado hacia el nivel de una campaña real
// de marca de suplementos (piensa Ghost, Redcon1, Nutrex) en vez de una
// simple foto de producto de e-commerce.
export const VISUAL_IDENTITIES: VisualIdentity[] = [
  {
    key: 'concrete-gym',
    label: 'Gimnasio de concreto',
    background: 'piso y muro de concreto pulido de un gimnasio industrial, con un rack de pesas desenfocado al fondo',
    lighting: 'luz dramática lateral tipo spotlight, sombras marcadas, alto contraste cinematográfico',
    materials: 'textura de concreto, metal cepillado, hule de piso de gimnasio',
    palette: 'tonos grafito y negro con acentos naranja/rojo intensos',
    effects: 'chispas y partículas de energía naranja/rojas flotando alrededor del producto, ligero humo o niebla baja, destello de luz (lens flare) sutil',
  },
  {
    key: 'neon-night-gym',
    label: 'Gimnasio neón nocturno',
    background: 'gimnasio moderno de noche con luces de neón azul y morado en el fondo desenfocado',
    lighting: 'iluminación de neón, reflejos intensos, ambiente urbano nocturno de alto contraste',
    materials: 'vidrio esmerilado, metal negro mate, piso reflejante',
    palette: 'azul eléctrico, morado vibrante y negro',
    effects: 'rayos de energía eléctrica azul/morada rodeando el producto, resplandor (glow) neón, reflejo intenso del producto en el piso',
  },
  {
    key: 'outdoor-athletic',
    label: 'Entrenamiento al aire libre',
    background: 'área de entrenamiento funcional al aire libre al amanecer, con una pista de atletismo desenfocada',
    lighting: 'luz natural cálida de amanecer, sombras largas y dramáticas, contraluz intenso',
    materials: 'pista de tartán, cielo despejado con nubes dramáticas, vegetación desenfocada',
    palette: 'naranja cálido intenso, azul cielo profundo y verde',
    effects: 'partículas de polvo/sudor iluminadas por el contraluz, ligero destello solar, sensación de movimiento y velocidad',
  },
  {
    key: 'minimal-studio',
    label: 'Estudio minimalista premium',
    background: 'fondo de estudio fotográfico de alta gama con una superficie reflejante tipo pasarela de producto premium',
    lighting: 'iluminación de estudio dramática con rim light (contorno de luz) marcado, alto contraste, reflejo nítido del producto',
    materials: 'superficie tipo mármol oscuro o acrílico brillante, fondo degradado con viñeta',
    palette: 'negro profundo, gris carbón y acentos dorados metálicos',
    effects: 'rayos de luz dorada cruzando el encuadre, brillo/glow alrededor del producto, sensación de campaña de lanzamiento premium',
  },
  {
    key: 'locker-room',
    label: 'Vestidor deportivo premium',
    background: 'vestidor / área de recuperación de un gimnasio premium, con lockers de madera oscura desenfocados',
    lighting: 'luz cálida ambiental de alto contraste, atmósfera premium tipo club deportivo exclusivo',
    materials: 'madera oscura, cuero, metal dorado mate',
    palette: 'café oscuro, negro y dorado',
    effects: 'partículas doradas suspendidas en el aire, viñeta oscura en los bordes, brillo cálido alrededor del producto',
  },
  {
    key: 'underground-boxing',
    label: 'Box clandestino urbano',
    background: 'gimnasio de box underground con ladrillo expuesto, cadenas y un saco de boxeo colgando desenfocado al fondo',
    lighting: 'un solo foco cenital crudo tipo ring de boxeo, sombras muy marcadas, alto contraste dramático',
    materials: 'ladrillo, cadenas metálicas oxidadas, lona de ring',
    palette: 'rojo sangre, negro y gris humo',
    effects: 'humo denso bajo, partículas de polvo iluminadas por el foco, grano cinematográfico sutil',
  },
  {
    key: 'desert-arena',
    label: 'Arena de combate al atardecer',
    background: 'arena de entrenamiento tipo desierto/coliseo al atardecer, dunas y cielo dramático al fondo',
    lighting: 'contraluz de atardecer intenso naranja/rojo, siluetas marcadas, alto contraste épico',
    materials: 'arena, roca erosionada, cielo con nubes dramáticas',
    palette: 'naranja fuego, rojo intenso y dorado',
    effects: 'partículas de arena/polvo suspendidas iluminadas por el sol, destello solar (lens flare) fuerte, sensación épica tipo gladiador',
  },
  {
    key: 'cyber-lab',
    label: 'Laboratorio de rendimiento futurista',
    background: 'laboratorio de alto rendimiento deportivo futurista, superficies de fibra de carbono y paneles LED al fondo',
    lighting: 'iluminación LED fría azul/verde ácido, alto contraste tecnológico',
    materials: 'fibra de carbono, vidrio, metal cromado',
    palette: 'azul eléctrico, verde ácido y negro',
    effects: 'líneas de energía tipo holograma alrededor del producto, resplandor tecnológico, partículas digitales sutiles',
  },
]

export function getVisualIdentity(key: string): VisualIdentity | null {
  return VISUAL_IDENTITIES.find(identity => identity.key === key) ?? null
}

// Elige una identidad al azar, excluyendo la última usada, para que nunca se
// repita el fondo de una publicación a la siguiente y con el tiempo se cubran
// todas. "Random" en vez de round-robin porque así lo pidió el dueño de la
// tienda — evita además que un patrón secuencial se sienta predecible.
function randomIdentityExcluding(lastKey: string | null): VisualIdentity {
  const pool = lastKey ? VISUAL_IDENTITIES.filter(identity => identity.key !== lastKey) : VISUAL_IDENTITIES
  const candidates = pool.length > 0 ? pool : VISUAL_IDENTITIES
  return candidates[Math.floor(Math.random() * candidates.length)]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function pickNextVisualIdentity(supabase: any): Promise<VisualIdentity> {
  // Importante: se excluyen los borradores sin visual_identity_key todavía
  // (guardados progresivamente en cuanto hay caption, antes de generar
  // imagen). Si no se excluyeran, la fila más reciente casi siempre sería el
  // borrador actual en curso —con la identidad todavía en null— y la función
  // terminaría regresando siempre la primera identidad de la lista.
  const { data } = await supabase
    .from('store_social_posts')
    .select('visual_identity_key')
    .not('visual_identity_key', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return randomIdentityExcluding(data?.visual_identity_key ?? null)
}

export interface BakedText {
  hook?: string
  price?: string
  supportPoints?: string[]
}

interface OpenAiImageErrorBody {
  error?: { message?: string; code?: string; type?: string }
}

class OpenAiImageError extends Error {
  readonly status: number
  readonly body: OpenAiImageErrorBody
  constructor(message: string, status: number, body: OpenAiImageErrorBody) {
    super(message)
    this.status = status
    this.body = body
  }
}

interface ReferenceImage {
  buffer: Buffer
  contentType: string
  filename: string
}

async function callImagesEdit(
  images: ReferenceImage[],
  prompt: string,
  model: string,
  apiKey: string,
): Promise<Buffer> {
  const formData = new FormData()
  formData.set('model', model)
  formData.set('prompt', prompt)
  formData.set('size', '1024x1024')
  formData.set('quality', 'high')
  formData.set('background', 'opaque')
  formData.set('output_format', 'png')
  formData.set('n', '1')
  // Con una sola imagen se manda como "image" (comportamiento ya probado en
  // producción); con dos o más (producto + avatar de referencia) se manda
  // como "image[]" repetido, que es como OpenAI espera múltiples imágenes de
  // referencia en un mismo edit de GPT Image.
  if (images.length === 1) {
    const image = images[0]
    formData.set('image', new Blob([new Uint8Array(image.buffer)], { type: image.contentType || 'image/png' }), image.filename)
  } else {
    for (const image of images) {
      formData.append('image[]', new Blob([new Uint8Array(image.buffer)], { type: image.contentType || 'image/png' }), image.filename)
    }
  }

  const response = await fetch(OPENAI_IMAGE_EDIT_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as OpenAiImageErrorBody
    throw new OpenAiImageError(body.error?.message || `OpenAI images.edit respondió ${response.status}.`, response.status, body)
  }

  const body = await response.json() as { data?: Array<{ b64_json?: string }> }
  const b64 = body.data?.[0]?.b64_json
  if (!b64) throw new Error('OpenAI no devolvió la imagen generada.')
  return Buffer.from(b64, 'base64')
}

export interface GenerateProductImageInput {
  sourceImageUrl: string
  productName: string
  identity: VisualIdentity
  bakedText?: BakedText
  includeModel?: boolean
  // Foto real del avatar/personaje de marca subida por el dueño. Si viene,
  // reemplaza a la modelo ficticia inventada: se manda como segunda imagen de
  // referencia a images.edit y el prompt exige respetar a esa persona (y su
  // vestuario) tal cual, con la misma rigidez que ya se exige para el producto.
  avatarImageUrl?: string
  creativeBrief?: string
  includeLogo?: boolean
}

export interface GenerateProductImageResult {
  buffer: Buffer
  model: string
  avatarReferenceUsed: boolean
  logoReferenceUsed: boolean
}

export async function generateProductImage(input: GenerateProductImageInput): Promise<GenerateProductImageResult> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('Falta configurar OPENAI_API_KEY en el servidor.')

  const sourceResponse = await fetch(input.sourceImageUrl)
  if (!sourceResponse.ok) throw new Error('No se pudo descargar la foto real del producto para usarla como referencia.')
  const sourceBuffer = Buffer.from(await sourceResponse.arrayBuffer())
  const contentType = sourceResponse.headers.get('content-type') || 'image/png'

  const referenceImages: ReferenceImage[] = [{ buffer: sourceBuffer, contentType, filename: 'product.png' }]

  let modelMode: SocialPostModelMode = 'none'
  if (input.includeModel) {
    if (input.avatarImageUrl) {
      const avatarResponse = await fetch(input.avatarImageUrl)
      if (!avatarResponse.ok) throw new Error('No se pudo descargar la foto de referencia del avatar.')
      const avatarBuffer = Buffer.from(await avatarResponse.arrayBuffer())
      const avatarContentType = avatarResponse.headers.get('content-type') || 'image/png'
      referenceImages.push({ buffer: avatarBuffer, contentType: avatarContentType, filename: 'avatar.png' })
      modelMode = 'avatar_reference'
    } else {
      modelMode = 'fictional'
    }
  }

  if (input.includeLogo) {
    const logoResponse = await fetch(STORE_LOGO_IMAGE_URL)
    if (!logoResponse.ok) throw new Error('No se pudo descargar el logotipo oficial para usarlo como referencia.')
    const logoBuffer = Buffer.from(await logoResponse.arrayBuffer())
    const logoContentType = logoResponse.headers.get('content-type') || 'image/jpeg'
    referenceImages.push({ buffer: logoBuffer, contentType: logoContentType, filename: 'chocholand-logo.jpg' })
  }

  const prompt = buildSocialPostImagePrompt({
    productName: input.productName,
    identity: input.identity,
    bakedText: input.bakedText,
    modelMode,
    creativeBrief: input.creativeBrief,
    includeLogo: input.includeLogo,
  })
  const avatarReferenceUsed = modelMode === 'avatar_reference'
  const logoReferenceUsed = input.includeLogo === true
  const buffer = await callImagesEdit(referenceImages, prompt, OPENAI_IMAGE_MODEL_PRIMARY, apiKey)
  return { buffer, model: OPENAI_IMAGE_MODEL_PRIMARY, avatarReferenceUsed, logoReferenceUsed }
}

function formatCurrency(value: number | null): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export async function generateCarouselSlide(input: {
  items: ResolvedSocialPostProduct[]
  identity: VisualIdentity
  creativeBrief?: string
  slideIndex: number
  totalSlides: number
  includeLogo?: boolean
  includePrices?: boolean
  headline?: string
}): Promise<GenerateProductImageResult> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('Falta configurar OPENAI_API_KEY en el servidor.')
  if (input.items.length === 0) throw new Error('La lámina del carrusel no tiene productos.')

  const referenceImages: ReferenceImage[] = []
  const promptItems = []
  for (const item of input.items) {
    const referenceNumbers: number[] = []
    for (const [imageIndex, sourceImageUrl] of item.source_image_urls.entries()) {
      const response = await fetch(sourceImageUrl)
      if (!response.ok) throw new Error(`No se pudo descargar la foto real de "${item.name}".`)
      const buffer = Buffer.from(await response.arrayBuffer())
      referenceImages.push({
        buffer,
        contentType: response.headers.get('content-type') || 'image/png',
        filename: `product-${referenceImages.length + 1}-${imageIndex + 1}.png`,
      })
      referenceNumbers.push(referenceImages.length)
    }
    if (referenceNumbers.length === 0) throw new Error(`"${item.name}" no tiene fotografías reales para el carrusel.`)
    promptItems.push({
      name: item.name,
      referenceNumbers,
      facts: item.facts,
      price: input.includePrices ? formatCurrency(item.sale_price) : undefined,
      originalPrice: input.includePrices ? formatCurrency(item.original_price) : undefined,
      kind: item.kind,
    })
  }

  let logoReferenceNumber: number | undefined
  if (input.includeLogo) {
    const logoResponse = await fetch(STORE_LOGO_IMAGE_URL)
    if (!logoResponse.ok) throw new Error('No se pudo descargar el logotipo oficial para usarlo como referencia.')
    referenceImages.push({
      buffer: Buffer.from(await logoResponse.arrayBuffer()),
      contentType: logoResponse.headers.get('content-type') || 'image/jpeg',
      filename: 'chocholand-logo.jpg',
    })
    logoReferenceNumber = referenceImages.length
  }

  const prompt = buildSocialCarouselPrompt({
    items: promptItems,
    identity: input.identity,
    creativeBrief: input.creativeBrief,
    slideIndex: input.slideIndex,
    totalSlides: input.totalSlides,
    logoReferenceNumber,
    headline: input.slideIndex === 0 ? input.headline : undefined,
  })
  const buffer = await callImagesEdit(referenceImages, prompt, OPENAI_IMAGE_MODEL_PRIMARY, apiKey)
  return {
    buffer,
    model: OPENAI_IMAGE_MODEL_PRIMARY,
    avatarReferenceUsed: false,
    logoReferenceUsed: Boolean(logoReferenceNumber),
  }
}
