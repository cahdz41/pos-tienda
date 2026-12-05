-- Alerta roja en el POS para pedidos nacionales nuevos o recién pagados.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand). Idempotente.
-- owner_seen_at vacío = el dueño aún no lo ve en Config. Tienda → Pedidos nacionales.
BEGIN;

ALTER TABLE public.store_national_orders
    ADD COLUMN IF NOT EXISTS owner_seen_at TIMESTAMPTZ;

-- Los pedidos que ya existen cuentan como vistos (no prenden la alerta).
UPDATE public.store_national_orders
SET owner_seen_at = now()
WHERE owner_seen_at IS NULL AND created_at < now();

COMMIT;

-- Comprobación (solo lectura): debe decir true.
SELECT COUNT(*) = 1 AS columna_alerta
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'store_national_orders' AND column_name = 'owner_seen_at';
