-- Pago en línea con Mercado Pago para los pedidos nacionales.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand) DESPUÉS de pedidos_nacionales.sql.
-- Idempotente: solo agrega columnas a store_national_orders, no borra ni cambia datos.
BEGIN;

ALTER TABLE public.store_national_orders
    -- Llave secreta para que el cliente vea el estado de SU pedido (página de regreso del pago).
    ADD COLUMN IF NOT EXISTS public_token UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS mp_preference_id TEXT,
    ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
    -- approved, pending, in_process, rejected, cancelled, refunded, charged_back…
    ADD COLUMN IF NOT EXISTS mp_status TEXT,
    ADD COLUMN IF NOT EXISTS mp_status_detail TEXT,
    ADD COLUMN IF NOT EXISTS mp_payment_method TEXT,
    ADD COLUMN IF NOT EXISTS mp_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS mp_updated_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS store_national_orders_public_token_idx
    ON public.store_national_orders (public_token);

COMMIT;

-- Comprobación (solo lectura): debe decir true.
SELECT COUNT(*) = 2 AS columnas_mercado_pago
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'store_national_orders'
  AND column_name IN ('public_token', 'mp_status');
