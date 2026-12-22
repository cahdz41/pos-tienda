-- Lentes → Recepción en la PC. Correr una sola vez en Supabase → SQL Editor (se puede repetir).
-- No modifica productos ni existencias: guarda vínculos de dispositivos y las fotos leídas.

create table if not exists public.recepcion_vinculos (
  codigo text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  expira timestamptz not null
);

create table if not exists public.recepcion_dispositivos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,      -- solo el hash; la llave queda en el celular
  nombre text not null default 'Lentes',
  created_at timestamptz not null default now(),
  usado_at timestamptz,
  revocado_at timestamptz
);

create table if not exists public.recepcion_capturas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  dispositivo_id uuid references public.recepcion_dispositivos(id) on delete set null,
  created_at timestamptz not null default now(),
  miniatura text,                       -- jpeg pequeño en base64 (data:), solo para mostrar
  productos jsonb not null,
  tomada_at timestamptz
);
create index if not exists recepcion_capturas_pendientes on public.recepcion_capturas (owner_id, created_at) where tomada_at is null;

alter table public.recepcion_vinculos enable row level security;
alter table public.recepcion_dispositivos enable row level security;
alter table public.recepcion_capturas enable row level security;
drop policy if exists recepcion_dispositivos_dueno on public.recepcion_dispositivos;
create policy recepcion_dispositivos_dueno on public.recepcion_dispositivos for select to authenticated using (owner_id = auth.uid() and public.get_my_role() = 'owner');
revoke all on public.recepcion_vinculos, public.recepcion_dispositivos, public.recepcion_capturas from anon, authenticated;
grant select on public.recepcion_dispositivos to authenticated;

-- PC: crea un código de 8 letras que vale 10 minutos.
create or replace function public.recepcion_crear_vinculo()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_codigo text;
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null or coalesce(public.get_my_role() <> 'owner', true) then
    raise exception 'Solo el propietario puede vincular lentes.';
  end if;
  delete from public.recepcion_vinculos where expira < now() or owner_id = auth.uid();
  select string_agg(substr(letras, 1 + (get_byte(b, i) % length(letras)), 1), '')
    into v_codigo from (select uuid_send(gen_random_uuid()) b) x, generate_series(0, 7) i;
  insert into public.recepcion_vinculos (codigo, owner_id, expira) values (v_codigo, auth.uid(), now() + interval '10 minutes');
  return jsonb_build_object('codigo', v_codigo, 'expira', now() + interval '10 minutes');
end $$;

-- Servidor (llave de servicio): canjea el código por un dispositivo. El código sirve una sola vez.
create or replace function public.recepcion_vincular_dispositivo(p_codigo text, p_token_hash text, p_nombre text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  delete from public.recepcion_vinculos where codigo = upper(replace(btrim(p_codigo), '-', '')) and expira > now()
    returning owner_id into v_owner;
  if v_owner is null then raise exception 'Código inválido o vencido. Genera otro en la PC.'; end if;
  insert into public.recepcion_dispositivos (owner_id, token_hash, nombre) values (v_owner, p_token_hash, coalesce(nullif(btrim(p_nombre), ''), 'Lentes'));
  return jsonb_build_object('ok', true);
end $$;

-- Servidor: guarda una foto leída de un dispositivo vigente.
create or replace function public.recepcion_guardar_captura(p_token_hash text, p_miniatura text, p_productos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d record; v_id uuid;
begin
  select id, owner_id into d from public.recepcion_dispositivos where token_hash = p_token_hash and revocado_at is null;
  if not found then raise exception 'Este celular ya no está vinculado.'; end if;
  update public.recepcion_dispositivos set usado_at = now() where id = d.id;
  insert into public.recepcion_capturas (owner_id, dispositivo_id, miniatura, productos)
  values (d.owner_id, d.id, left(p_miniatura, 200000), p_productos) returning id into v_id;
  delete from public.recepcion_capturas where created_at < now() - interval '7 days';
  return jsonb_build_object('id', v_id);
end $$;

-- Servidor: ¿la llave sigue vigente? (para contestar rápido sin gastar en la IA)
create or replace function public.recepcion_dispositivo_vigente(p_token_hash text)
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from public.recepcion_dispositivos where token_hash = p_token_hash and revocado_at is null)
$$;

-- PC: toma las fotos que llegaron (cada una se entrega una sola vez, aunque haya dos pestañas).
create or replace function public.recepcion_tomar_capturas()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if auth.uid() is null or coalesce(public.get_my_role() <> 'owner', true) then
    raise exception 'Solo el propietario puede recibir mercancía.';
  end if;
  with tomadas as (
    update public.recepcion_capturas set tomada_at = now()
    where id in (select id from public.recepcion_capturas where owner_id = auth.uid() and tomada_at is null order by created_at limit 20 for update skip locked)
    returning id, created_at, miniatura, productos
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'creada', created_at, 'miniatura', miniatura, 'productos', productos) order by created_at), '[]') into r from tomadas;
  return r;
end $$;

-- PC: desvincular todos los celulares.
create or replace function public.recepcion_desvincular_todo()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or coalesce(public.get_my_role() <> 'owner', true) then raise exception 'Solo el propietario.'; end if;
  update public.recepcion_dispositivos set revocado_at = now() where owner_id = auth.uid() and revocado_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.recepcion_crear_vinculo(), public.recepcion_tomar_capturas(), public.recepcion_desvincular_todo() from public, anon;
grant execute on function public.recepcion_crear_vinculo(), public.recepcion_tomar_capturas(), public.recepcion_desvincular_todo() to authenticated;
revoke all on function public.recepcion_vincular_dispositivo(text, text, text), public.recepcion_guardar_captura(text, text, jsonb), public.recepcion_dispositivo_vigente(text) from public, anon, authenticated;
