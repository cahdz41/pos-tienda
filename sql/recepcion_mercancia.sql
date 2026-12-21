-- Recepción de mercancía con fotos (pantalla /recepcion).
-- Correr una sola vez en Supabase → SQL Editor. Se puede repetir sin dañar nada.
-- No modifica productos ni existencias: solo crea dos tablas y una función.

create table if not exists public.recepciones (
  id uuid primary key,                       -- lo genera la pantalla: evita sumar dos veces
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  total_piezas integer not null default 0
);

create table if not exists public.recepcion_items (
  id uuid primary key default gen_random_uuid(),
  recepcion_id uuid not null references public.recepciones(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete set null,
  tipo text not null check (tipo in ('existente', 'sabor_nuevo', 'producto_nuevo')),
  producto text not null,
  sabor text,
  barcode text,
  cantidad integer not null check (cantidad > 0),
  costo numeric,
  stock_antes numeric not null,
  stock_despues numeric not null
);
create index if not exists recepcion_items_recepcion_idx on public.recepcion_items (recepcion_id);

alter table public.recepciones enable row level security;
alter table public.recepcion_items enable row level security;
drop policy if exists recepciones_dueno_lee on public.recepciones;
create policy recepciones_dueno_lee on public.recepciones for select to authenticated using (public.get_my_role() = 'owner');
drop policy if exists recepcion_items_dueno_lee on public.recepcion_items;
create policy recepcion_items_dueno_lee on public.recepcion_items for select to authenticated using (public.get_my_role() = 'owner');
revoke insert, update, delete on public.recepciones, public.recepcion_items from anon, authenticated;

-- Todo o nada: si un renglón falla, no se suma ninguno.
create or replace function public.confirmar_recepcion(p_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it jsonb;
  v record;
  v_tipo text;
  v_cant integer;
  v_costo numeric;
  v_product_id uuid;
  v_variant_id uuid;
  v_nombre text;
  v_total integer := 0;
begin
  if auth.uid() is null or coalesce(public.get_my_role() <> 'owner', true) then
    raise exception 'Solo el propietario puede recibir mercancía.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La recepción no tiene productos.';
  end if;

  insert into public.recepciones (id, created_by) values (p_id, auth.uid()) on conflict (id) do nothing;
  if not found then
    return jsonb_build_object('ya_confirmada', true);
  end if;

  for it in
    select e.value from jsonb_array_elements(p_items) e order by e.value->>'variant_id' nulls last, e.value->>'barcode'
  loop
    v_tipo  := it->>'tipo';
    v_cant  := (it->>'cantidad')::integer;
    v_costo := nullif((it->>'costo')::numeric, 0);
    if v_cant is null or v_cant <= 0 then raise exception 'Hay un renglón sin cantidad.'; end if;
    if v_costo < 0 then raise exception 'El costo no puede ser negativo.'; end if;

    if v_tipo = 'existente' then
      select pv.id, pv.stock, pv.cost_price, pv.flavor, pv.barcode, p.name
        into v
      from public.product_variants pv join public.products p on p.id = pv.product_id
      where pv.id = (it->>'variant_id')::uuid
      for update of pv;
      if not found then raise exception 'Un producto ya no existe en el catálogo. Recarga la página.'; end if;

      update public.product_variants set
        stock = v.stock + v_cant,
        cost_price = case
          when v_costo is null then v.cost_price
          when v.stock > 0 and v.cost_price > 0 then round((v.stock * v.cost_price + v_cant * v_costo) / (v.stock + v_cant), 2)
          else v_costo end
      where id = v.id;

      insert into public.recepcion_items (recepcion_id, variant_id, tipo, producto, sabor, barcode, cantidad, costo, stock_antes, stock_despues)
      values (p_id, v.id, v_tipo, v.name, v.flavor, v.barcode, v_cant, v_costo, v.stock, v.stock + v_cant);
      v_variant_id := v.id;

    elsif v_tipo in ('sabor_nuevo', 'producto_nuevo') then
      if nullif(btrim(it->>'barcode'), '') is null then raise exception 'Falta el código de barras de un producto nuevo.'; end if;
      if exists (select 1 from public.product_variants where barcode = btrim(it->>'barcode')) then
        raise exception 'El código % ya está registrado.', btrim(it->>'barcode');
      end if;

      if v_tipo = 'sabor_nuevo' then
        select id, name into v_product_id, v_nombre from public.products where id = (it->>'product_id')::uuid;
        if v_product_id is null then raise exception 'El producto del sabor nuevo ya no existe.'; end if;
      else
        v_nombre := btrim(it->>'nombre');
        if coalesce(v_nombre, '') = '' then raise exception 'Falta el nombre de un producto nuevo.'; end if;
        select id into v_product_id from public.products where name = v_nombre;
        if v_product_id is null then
          insert into public.products (name, category, store_visible)
          values (v_nombre, nullif(btrim(it->>'categoria'), ''), true)
          returning id into v_product_id;
        end if;
      end if;

      insert into public.product_variants (product_id, barcode, flavor, cost_price, sale_price, wholesale_price, stock, min_stock, expiration_date)
      values (v_product_id, btrim(it->>'barcode'), nullif(btrim(it->>'sabor'), ''), coalesce(v_costo, 0),
              coalesce((it->>'venta')::numeric, 0), coalesce((it->>'mayoreo')::numeric, 0), v_cant, 0,
              nullif(it->>'caducidad', '')::date)
      returning id into v_variant_id;

      insert into public.recepcion_items (recepcion_id, variant_id, tipo, producto, sabor, barcode, cantidad, costo, stock_antes, stock_despues)
      values (p_id, v_variant_id, v_tipo, v_nombre, nullif(btrim(it->>'sabor'), ''), btrim(it->>'barcode'), v_cant, v_costo, 0, v_cant);
    else
      raise exception 'Tipo de renglón desconocido.';
    end if;

    -- Mismo historial que usa "Ajuste de stock". Si esa tabla cambia, no detiene la recepción.
    begin
      insert into public.inventory_adjustments (variant_id, type, quantity, reason, user_id)
      values (v_variant_id, 'in', v_cant, 'Recepción de mercancía', auth.uid());
    exception when others then
      raise warning 'inventory_adjustments: %', sqlerrm;
    end;
    v_total := v_total + v_cant;
  end loop;

  update public.recepciones set total_piezas = v_total where id = p_id;
  return jsonb_build_object('ya_confirmada', false, 'piezas', v_total);
end;
$$;

revoke all on function public.confirmar_recepcion(uuid, jsonb) from public, anon;
grant execute on function public.confirmar_recepcion(uuid, jsonb) to authenticated;
