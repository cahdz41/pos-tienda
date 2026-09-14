export interface SocialPostPromptIdentity {
  background: string
  lighting: string
  materials: string
  palette: string
  effects: string
}

export interface SocialPostPromptText {
  hook?: string
  price?: string
  supportPoints?: string[]
}

export interface SocialCarouselPromptItem {
  name: string
  referenceNumbers: number[]
  facts: string[]
  price?: string
  originalPrice?: string
  kind: 'product' | 'offer' | 'package'
}

export type SocialPostModelMode = 'none' | 'fictional' | 'avatar_reference'

function logoReferenceNumber(modelMode: SocialPostModelMode, includeLogo: boolean): number | null {
  if (!includeLogo) return null
  return modelMode === 'avatar_reference' ? 3 : 2
}

function buildReferenceMap(productName: string, modelMode: SocialPostModelMode, includeLogo: boolean): string[] {
  const references = [
    `@image 1: fotografía real de "${productName}". Toma únicamente el producto, su geometría, etiqueta, tapa, colores, texto impreso, logotipo y proporciones.`,
  ]

  if (modelMode === 'avatar_reference') {
    references.push('@image 2: fotografía real de la persona/avatar de marca. Conserva su identidad, rostro, tono de piel, cabello, complexión, vestuario y accesorios; no copies el fondo de esta referencia.')
  }

  const logoNumber = logoReferenceNumber(modelMode, includeLogo)
  if (logoNumber) {
    references.push(`@image ${logoNumber}: logotipo oficial de CHOCHOLAND. Toma únicamente el logotipo y su texto; no copies el fondo ni otros elementos de esta referencia.`)
  }

  return references
}

function buildSubjectInstructions(modelMode: SocialPostModelMode): string {
  if (modelMode === 'avatar_reference') {
    return [
      'Usa a la misma persona de @image 2 como personaje secundario y al producto de @image 1 como héroe principal. La acción, pose y encuadre deben expresar el concepto creativo; no fuerces una selfie ni que el producto aparezca pequeño en su mano.',
      'Puedes usar primer plano, plano medio, perfil o figura parcial si fortalece la composición. Conserva exactamente identidad, proporciones corporales, vestuario y accesorios.',
      'El producto debe aparecer en primer plano a escala dominante, claramente visible, iluminado y enfocado, sin oclusiones sobre su etiqueta.',
    ].join(' ')
  }

  if (modelMode === 'fictional') {
    return [
      'Incluye una atleta de fitness adulta completamente ficticia, no basada en ninguna persona real o identificable, con complexión atlética natural y ropa deportiva funcional no sexualizada.',
      'La atleta es un elemento narrativo secundario: su acción, pose y encuadre deben expresar el concepto creativo. No fuerces una selfie, una pose frontal ni que sostenga un producto pequeño.',
      'El producto de @image 1 debe aparecer en primer plano a escala dominante, claramente visible, iluminado y enfocado, sin oclusiones sobre su etiqueta.',
    ].join(' ')
  }

  return 'El producto de @image 1 es el héroe visual. Dale escala monumental y presencia de campaña —aproximadamente 45–70% del lienzo— mediante primer plano, capas, profundidad y una superficie creíble; no lo reduzcas a un envase pequeño centrado sobre un fondo genérico.'
}

function buildTextInstructions(bakedText: SocialPostPromptText | undefined, logoNumber: number | null): string {
  const hook = bakedText?.hook?.trim()
  const price = bakedText?.price?.trim()
  const supportPoints = (bakedText?.supportPoints ?? []).map(point => point.trim()).filter(Boolean).slice(0, 5)

  const logoInstruction = logoNumber
    ? `Integra una sola vez el logotipo oficial tomado de @image ${logoNumber}, con la palabra CHOCHOLAND perfectamente legible. Trátalo como un lockup de marca dentro del diseño —por ejemplo en una franja inferior, una esquina con contraste o un bloque editorial— según lo que mejor equilibre esta composición. No dibujes un círculo vacío, placeholder, medallón hueco ni una zona reservada. No inventes ni dupliques el logo.`
    : 'No agregues logotipos, símbolos de marca ni marcas de agua.'

  if (!hook && !price && supportPoints.length === 0) {
    return [
      'Deja una zona de contraste útil para añadir después un gancho, pero no dibujes cajas, círculos ni placeholders vacíos.',
      logoInstruction,
      'No agregues otras palabras, precios ni marcas de agua. La imagen debe conservar una composición completa aun sin copy.',
    ].join(' ')
  }

  return [
    'Texto exacto, verbatim, sin texto adicional, sin palabras adicionales y sin texto duplicado:',
    hook ? `Titular: "${hook}". Debe ser la primera lectura verbal; elige ubicación, escala y carácter tipográfico a partir del concepto y del arte visible del producto, sin imponer siempre el tercio superior.` : '',
    price ? `Precio: "${price}". Una sola vez, como golpe promocional de gran escala integrado en el layout; su forma y posición deben responder a la composición, no a una plantilla fija.` : '',
    supportPoints.length > 0
      ? `Puntos de apoyo: ${supportPoints.map(point => `"${point}"`).join(', ')}. Cada frase aparece una sola vez. Diseña una jerarquía editorial compacta con iconos, rótulos, notas o una columna si beneficia al concepto; no uses dos columnas simétricas de tarjetas idénticas.`
      : '',
    'Mantén todo el texto perfectamente legible, con espaciado amplio y contraste suficiente; no tapes el producto ni su etiqueta.',
    logoInstruction,
    'No generes ninguna otra marca de agua.',
  ].filter(Boolean).join('\n')
}

/**
 * Prompt de edición/composición comercial basado en el contrato visual de la
 * skill GPT Image 2. Los parámetros de API se mantienen fuera del prompt.
 */
export function buildSocialPostImagePrompt(input: {
  productName: string
  identity: SocialPostPromptIdentity
  bakedText?: SocialPostPromptText
  modelMode: SocialPostModelMode
  creativeBrief?: string
  includeLogo?: boolean
}): string {
  const { productName, identity, bakedText, modelMode } = input
  const creativeBrief = input.creativeBrief?.trim()
  const includeLogo = input.includeLogo === true
  const logoNumber = logoReferenceNumber(modelMode, includeLogo)
  const references = buildReferenceMap(productName, modelMode, includeLogo)

  return [
    'MAPA DE REFERENCIAS',
    ...references,
    '',
    'ENTREGABLE Y TESIS VISUAL',
    'Crea un key visual publicitario cuadrado 1:1 para Instagram de una tienda de suplementos deportivos. La primera lectura debe ser el producto real a escala hero; la segunda, una idea visual memorable conectada con el producto; la tercera, el mensaje de venta. Debe sentirse como arte de campaña específico para esta marca y este producto, no como una foto de catálogo ni una plantilla genérica de gimnasio.',
    '',
    'CONCEPTO CREATIVO',
    creativeBrief
      ? `Interpreta esta idea como la tesis dominante de la imagen: "${creativeBrief}". Conviértela en una escena, metáfora visual, acción y jerarquía concretas; no la reduzcas a texto decorativo.`
      : 'Construye una sola metáfora visual basada en el nombre, categoría, colores y lenguaje gráfico visibles en el producto. La escena debe sentirse creada específicamente para ese envase.',
    '',
    'CONSERVA EXACTAMENTE',
    'Conserva de @image 1 la forma, proporciones, tapa, colores, arte de etiqueta, texto impreso y logotipo del producto. No lo redibujes, deformes, recortes, renombres ni sustituyas por un envase genérico.',
    modelMode === 'avatar_reference'
      ? 'Conserva de @image 2 la misma persona, rostro, rasgos, tono de piel, cabello, complexión, vestuario y accesorios. No la sustituyas, generifiques ni rediseñes.'
      : undefined,
    '',
    'SUJETO Y COMPOSICIÓN',
    buildSubjectInstructions(modelMode),
    '',
    'DIRECCIÓN VISUAL',
    `Punto de partida ambiental, subordinado al concepto: ${identity.background}. Si entra en conflicto con la idea o con el lenguaje visual del envase, reinterprétalo en vez de repetirlo literalmente.`,
    `Luz sugerida: ${identity.lighting}. Superficies sugeridas: ${identity.materials}.`,
    `Toma la paleta principal del propio producto y usa como apoyo: ${identity.palette}.`,
    `Efectos disponibles, solo si refuerzan la tesis: ${identity.effects}. No los uses como decoración automática ni cubras la silueta, etiqueta o texto impreso.`,
    'Evita el layout recurrente de persona frontal de cuerpo completo, producto pequeño en la mano, tarjetas simétricas a ambos lados y fondo de gimnasio genérico. Varía escala, profundidad, recorte, posición del héroe, asimetría y relación entre primer plano y fondo según este concepto.',
    '',
    'INTEGRACIÓN FÍSICA',
    'Iguala perspectiva, escala, oclusión, sombras de contacto, reflejos, grano y temperatura de color entre referencias y entorno. El producto debe quedar apoyado o sostenido de forma físicamente creíble, nunca con aspecto de recorte pegado.',
    '',
    'TEXTO Y RESTRICCIONES',
    buildTextInstructions(bakedText, logoNumber),
    'No inventes claims, productos, accesorios, palabras, etiquetas ni elementos de marca. No añadas un segundo envase. Sin marca de agua.',
  ].filter((line): line is string => line !== undefined).join('\n')
}

function carouselItemContract(item: SocialCarouselPromptItem): string {
  const refs = item.referenceNumbers.map(number => `@image ${number}`).join(', ')
  const facts = item.facts.filter(Boolean).slice(0, item.referenceNumbers.length > 1 ? 2 : 4)
  const price = item.price
    ? ` Precio de oferta EXACTO: "${item.price}".${item.originalPrice ? ` Precio anterior: "${item.originalPrice}".` : ''}`
    : ''
  return `Producto/oferta "${item.name}" (${refs}). ${item.kind === 'package' ? 'Las referencias son los componentes reales del paquete; deben aparecer juntos y conservar su identidad.' : 'Conserva el envase, etiqueta, texto impreso, colores y proporciones de su referencia.'}${facts.length ? ` Datos permitidos: ${facts.map(fact => `"${fact}"`).join('; ')}.` : ''}${price}`
}

export function buildSocialCarouselPrompt(input: {
  items: SocialCarouselPromptItem[]
  identity: SocialPostPromptIdentity
  creativeBrief?: string
  slideIndex: number
  totalSlides: number
  logoReferenceNumber?: number
  headline?: string
}): string {
  const { items, identity, slideIndex, totalSlides, logoReferenceNumber } = input
  const isCollage = items.length > 1
  const allReferenceNumbers = items.flatMap(item => item.referenceNumbers)

  return [
    'MAPA DE REFERENCIAS',
    ...items.flatMap(item => item.referenceNumbers.map(number => `@image ${number}: referencia real de ${item.kind === 'package' ? `un componente del paquete "${item.name}"` : `"${item.name}"`}; tomar identidad, envase, etiqueta, color y proporciones, no el fondo.`)),
    logoReferenceNumber ? `@image ${logoReferenceNumber}: logotipo oficial de CHOCHOLAND; tomar únicamente el logotipo y su texto, no el fondo.` : undefined,
    '',
    'CONTRATO DE SERIE',
    `Crea la lámina ${slideIndex + 1} de ${totalSlides} de un carrusel cuadrado 1:1 para Instagram. Todas las láminas deben pertenecer a la misma campaña: misma familia tipográfica, paleta base, contraste, dirección de luz, tratamiento de bordes, textura y sistema de marca; cada lámina cambia la composición para favorecer sus productos.`,
    `Style block — reutilizar en toda la serie: paleta tomada de los empaques con apoyo de ${identity.palette}; ${identity.lighting}; materiales ${identity.materials}; contraste marcado; profundidad por capas; textura física visible; fondos con densidad controlada y zonas de lectura claras.`,
    '',
    'TESIS VISUAL',
    input.creativeBrief?.trim()
      ? `La idea dominante de la campaña es: "${input.creativeBrief.trim()}". Interprétala de forma específica para los productos de esta lámina.`
      : 'Presenta estas ofertas como una selección de alto rendimiento de CHOCHOLAND, usando el lenguaje visual real de los empaques para construir una escena específica.',
    isCollage
      ? `Esta lámina es un collage editorial de ${items.length} productos/ofertas. Debe sentirse como una sola escena publicitaria con profundidad, solapamientos controlados, pedestales o niveles y una jerarquía clara; no como una cuadrícula, catálogo, captura de ecommerce ni mosaico de cajas.`
      : 'Esta lámina presenta una sola oferta: el producto es monumental, ocupa aproximadamente 50–70% del lienzo y domina el primer plano.',
    '',
    'PRODUCTOS Y DATOS VERIFICADOS',
    ...items.map(carouselItemContract),
    '',
    'COMPOSICIÓN',
    `Incluye exactamente ${allReferenceNumbers.length} envase${allReferenceNumbers.length === 1 ? '' : 's'} real${allReferenceNumbers.length === 1 ? '' : 'es'}, uno por cada referencia de producto: ${allReferenceNumbers.map(number => `@image ${number}`).join(', ')}. No omitas, dupliques, fusiones ni inventes productos.`,
    isCollage
      ? 'Distribuye los héroes con ritmo asimétrico y escalas relacionadas: uno puede liderar y los demás apoyar, pero todas las etiquetas deben permanecer reconocibles. Usa primer plano, plano medio, sombras de contacto, reflejos y elementos ambientales que unan la escena.'
      : 'Construye una metáfora visual alrededor del producto y de sus datos verificados. No uses persona o avatar; el envase y sus propiedades son los protagonistas.',
    `Punto ambiental opcional: ${identity.background}. Reinterprétalo si el concepto o los empaques piden otra escena. Efectos disponibles solo si ayudan: ${identity.effects}.`,
    '',
    'TEXTO EXACTO Y MARCA',
    input.headline?.trim() ? `Titular de campaña, una sola vez: "${input.headline.trim()}".` : undefined,
    'Usa únicamente los nombres, datos y precios declarados arriba. Texto verbatim, sin palabras adicionales, sin duplicados y sin claims inventados. Máximo tres datos breves por producto individual; en collage, máximo un dato breve por producto para conservar legibilidad.',
    logoReferenceNumber
      ? `Integra una sola vez el logotipo de @image ${logoReferenceNumber} como lockup de CHOCHOLAND con lectura clara. No dibujes círculos vacíos, placeholders ni medallones huecos.`
      : 'No agregues logotipos ni marcas de agua.',
    '',
    'INTEGRACIÓN Y RESTRICCIONES',
    'Iguala perspectiva, escala, oclusión, sombras de contacto, reflejos, grano y temperatura de color. Conserva cada etiqueta real. Sin avatar, sin manos sosteniendo envases, sin fondos genéricos repetidos, sin cuadrícula rígida, sin producto adicional y sin marca de agua.',
  ].filter((line): line is string => line !== undefined).join('\n')
}
