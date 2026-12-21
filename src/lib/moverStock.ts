// Suma (+) o resta (−) existencias en la base, sin depender del número que ve la pantalla.
export interface MovimientoStock { variant_id: string; cambio: number }

interface ClienteRpc {
  rpc(nombre: string, datos: { p_items: MovimientoStock[] }): PromiseLike<{ error: { code?: string; message: string } | null }>
}

/**
 * No lanza: una venta ya cobrada no debe fallar por el inventario.
 * `metodoAnterior` corre solo si la base aún no tiene la función (falta correr
 * sql/mover_stock.sql); ante un corte de red no, porque podría descontar doble.
 */
export async function moverStock(supabase: ClienteRpc, items: MovimientoStock[], metodoAnterior: () => Promise<unknown>): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('mover_stock', { p_items: items })
    if (!error) return true
    if (error.code === 'PGRST202') {
      console.warn('[stock] Falta correr sql/mover_stock.sql en Supabase; se usa el método anterior.')
      await metodoAnterior()
      return true
    }
    console.error('[stock] No se pudo actualizar el inventario:', error.message)
  } catch (e) {
    console.error('[stock] No se pudo actualizar el inventario:', e)
  }
  return false
}
