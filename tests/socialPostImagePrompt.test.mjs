import assert from 'node:assert/strict'
import test from 'node:test'

import { buildSocialCarouselPrompt, buildSocialPostImagePrompt } from '../src/lib/socialPostImagePrompt.ts'

const identity = {
  background: 'un gimnasio industrial con concreto pulido',
  lighting: 'luz lateral suave y direccional',
  materials: 'concreto, metal y hule',
  palette: 'grafito con acentos naranja',
  effects: 'partículas naranjas sutiles',
}

test('estructura el prompt comercial y preserva el producto como @image 1', () => {
  const prompt = buildSocialPostImagePrompt({
    productName: 'Proteína Demo',
    identity,
    modelMode: 'none',
  })

  assert.match(prompt, /MAPA DE REFERENCIAS/)
  assert.match(prompt, /@image 1: fotografía real de "Proteína Demo"/)
  assert.match(prompt, /CONSERVA EXACTAMENTE/)
  assert.match(prompt, /INTEGRACIÓN FÍSICA/)
  assert.doesNotMatch(prompt, /@image 2/)
  assert.match(prompt, /No agregues logotipos, símbolos de marca/)
  assert.match(prompt, /No agregues otras palabras, precios/)
})

test('asigna el avatar real a @image 2 y fija sus invariantes', () => {
  const prompt = buildSocialPostImagePrompt({
    productName: 'Creatina Demo',
    identity,
    modelMode: 'avatar_reference',
  })

  assert.match(prompt, /@image 2: fotografía real de la persona\/avatar/)
  assert.match(prompt, /misma persona de @image 2/)
  assert.match(prompt, /Conserva de @image 2 la misma persona, rostro, rasgos/)
  assert.match(prompt, /perspectiva, escala, oclusión, sombras de contacto, reflejos/)
})

test('declara copy exacto, jerarquía, no duplicación y zona del logo', () => {
  const prompt = buildSocialPostImagePrompt({
    productName: 'Preentreno Demo',
    identity,
    modelMode: 'fictional',
    bakedText: {
      hook: 'ENTRENA MÁS FUERTE',
      price: '$599',
      supportPoints: ['Energía sostenida', 'Enfoque intenso'],
    },
  })

  assert.match(prompt, /Texto exacto, verbatim, sin texto adicional, sin palabras adicionales y sin texto duplicado/)
  assert.match(prompt, /Titular: "ENTRENA MÁS FUERTE"/)
  assert.match(prompt, /Precio: "\$599"/)
  assert.match(prompt, /"Energía sostenida", "Enfoque intenso"/)
  assert.doesNotMatch(prompt, /círculo de 160×160/)
  assert.match(prompt, /no uses dos columnas simétricas de tarjetas idénticas/)
})

test('usa la idea como tesis y el logo como referencia integrada sin placeholder', () => {
  const prompt = buildSocialPostImagePrompt({
    productName: 'Preentreno Demo',
    identity,
    modelMode: 'avatar_reference',
    creativeBrief: 'Disciplina oscura y energía morada inspirada en el sabor uva',
    includeLogo: true,
  })

  assert.match(prompt, /@image 3: logotipo oficial de CHOCHOLAND/)
  assert.match(prompt, /Disciplina oscura y energía morada inspirada en el sabor uva/)
  assert.match(prompt, /No dibujes un círculo vacío, placeholder, medallón hueco ni una zona reservada/)
  assert.match(prompt, /producto real a escala hero/)
})

test('hace protagonista al producto individual del carrusel sin avatar', () => {
  const prompt = buildSocialCarouselPrompt({
    items: [{
      name: 'Mutant Whey',
      referenceNumbers: [1],
      facts: ['22 g de proteína por porción'],
      price: '$899.00',
      originalPrice: '$999.00',
      kind: 'offer',
    }],
    identity,
    slideIndex: 0,
    totalSlides: 4,
    logoReferenceNumber: 2,
    headline: '¡México entrena con Mutant Whey!',
  })

  assert.match(prompt, /lámina 1 de 4/)
  assert.match(prompt, /producto es monumental/)
  assert.match(prompt, /22 g de proteína por porción/)
  assert.match(prompt, /Precio de oferta EXACTO: "\$899\.00"/)
  assert.match(prompt, /Precio anterior: "\$999\.00"/)
  assert.match(prompt, /logotipo de @image 2/)
  assert.match(prompt, /Sin avatar/)
})

test('dirige el collage como escena editorial y preserva cada referencia real', () => {
  const prompt = buildSocialCarouselPrompt({
    items: [
      { name: 'Pre A', referenceNumbers: [1], facts: ['Cafeína: 200 mg'], kind: 'offer' },
      { name: 'Paquete B', referenceNumbers: [2, 3], facts: ['Incluye: Creatina + Whey'], kind: 'package' },
    ],
    identity,
    creativeBrief: 'Energía eléctrica morada en un gimnasio nocturno',
    slideIndex: 2,
    totalSlides: 8,
  })

  assert.match(prompt, /collage editorial de 2 productos\/ofertas/)
  assert.match(prompt, /no como una cuadrícula, catálogo/)
  assert.match(prompt, /exactamente 3 envases reales/)
  assert.match(prompt, /@image 1, @image 2, @image 3/)
  assert.match(prompt, /No omitas, dupliques, fusiones ni inventes productos/)
  assert.match(prompt, /Energía eléctrica morada en un gimnasio nocturno/)
})
