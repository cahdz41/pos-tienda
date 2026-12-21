-- Suma o resta existencias directo en la base (ventas y anulaciones del POS).
-- Correr una sola vez en Supabase → SQL Editor. No cambia ninguna existencia por sí sola.
-- Antes el POS guardaba un total calculado en pantalla y podía borrar lo que
-- otra caja vendió o lo que se recibió mientras el ticket estaba abierto.
-- Usa los permisos de quien la llama: nadie puede hacer más de lo que ya podía.

create or replace function public.mover_stock(p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  it record;
begin
  for it in -- en orden fijo, para que dos cajas no se bloqueen entre sí
    select (e->>'variant_id')::uuid as variant_id, sum((e->>'cambio')::integer) as cambio
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    update public.product_variants set stock = greatest(0, stock + it.cambio) where id = it.variant_id;
  end loop;
end;
$$;

revoke all on function public.mover_stock(jsonb) from public, anon;
grant execute on function public.mover_stock(jsonb) to authenticated;
