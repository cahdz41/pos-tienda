// Lo que se le dice al oído después de cada foto. Lógica pura.
import type { FilaRecepcion } from './recepcionBorrador.ts'
import type { VarianteCatalogo } from './recepcionMatch.ts'

/** "Raw - Cbum Essential Pre-Workout 30serv" -> "Cbum Essential" (sin marca, tamaño ni palabras de relleno). */
export function nombreCorto(nombre: string): string {
  const sinMarca = nombre.includes(' - ') ? nombre.split(' - ').slice(1).join(' ') : nombre
  const limpio = sinMarca.replace(/\b\d+(\.\d+)?\s*(lbs?|kg|g|grs?|serv|servings|caps|tabs|ml|oz|pza)\b/gi, '')
    .replace(/\b(pre-?workout|protein|proteina)\b/gi, '').replace(/\s+/g, ' ').trim()
  return limpio || sinMarca
}

export function resumenParaVoz(filas: FilaRecepcion[], cortados: number, catalogo: VarianteCatalogo[]): string {
  const v = (id: string | null) => catalogo.find(x => x.id === id)
  const p = (id: string | null) => catalogo.find(x => x.product_id === id)
  const listos = filas.filter(f => f.estado === 'listo').map(f => {
    const x = v(f.variantId)
    const n = Number(f.cantidad)
    return `${n > 1 ? `${n} ` : ''}${x ? nombreCorto(x.name) : 'producto'}${x?.flavor ? ` ${x.flavor}` : ''}`
  })
  const sabor = filas.filter(f => f.estado === 'sabor').map(f => nombreCorto(p(f.productId)?.name ?? f.leido))
  const otros = filas.filter(f => f.estado === 'producto' || f.estado === 'pendiente' || f.estado === 'repetido').length
  const partes: string[] = []
  if (listos.length) partes.push(`Listos: ${listos.join(', ')}.`)
  if (sabor.length) partes.push(`Falta el sabor de ${sabor.join(' y de ')}.`)
  if (otros) partes.push(otros === 1 ? 'Uno por revisar en la PC.' : `${otros} por revisar en la PC.`)
  if (cortados) partes.push(cortados === 1 ? 'Un producto salió cortado.' : `${cortados} productos salieron cortados.`)
  return partes.join(' ') || 'No reconocí productos. Acércate un poco y toma otra foto.'
}
