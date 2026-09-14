export const INSTAGRAM_CAROUSEL_LIMIT = 10

export function nextStepAfterSocialSelection(selectionPreset: string): 'idea' | 'images' {
  return selectionPreset === 'manual' ? 'idea' : 'images'
}

/**
 * Una lámina por elemento hasta el límite de Instagram. Si hay más, usa el
 * menor tamaño de grupo par que permita quedar dentro de diez láminas. Para
 * totales impares, solo una lámina queda impar cuando matemáticamente no se
 * puede repartir todo en grupos pares.
 */
export function planCarouselGroups<T>(items: T[], limit = INSTAGRAM_CAROUSEL_LIMIT): T[][] {
  if (items.length === 0) return []
  if (items.length <= limit) return items.map(item => [item])

  let groupSize = Math.ceil(items.length / limit)
  if (groupSize % 2 !== 0) groupSize += 1

  const groups: T[][] = []
  for (let index = 0; index < items.length; index += groupSize) {
    groups.push(items.slice(index, index + groupSize))
  }

  const last = groups.at(-1)
  const previous = groups.at(-2)
  if (last?.length === 1 && previous && previous.length > 2) {
    last.unshift(previous.pop() as T)
  }

  return groups
}
