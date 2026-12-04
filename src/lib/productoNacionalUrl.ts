// URL de la ficha de un producto del catálogo nacional: /tienda/nacional/p/<slug>-<id>.
// El slug (nombre legible) ayuda en Google; lo que cuenta para encontrar el producto es el id.

export const slugProducto = (nombre: string) =>
  nombre
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')

export const urlProductoNacional = (p: { id: string; nombre: string }) =>
  `/tienda/nacional/p/${slugProducto(p.nombre)}-${p.id}`

const UUID_AL_FINAL = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/** Saca el id del final del slug: "creatina-gat-…-<uuid>" → "<uuid>". */
export const idDeSlug = (slug: string) => slug.match(UUID_AL_FINAL)?.[1]?.toLowerCase() ?? null
