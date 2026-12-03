-- Pedidos de la sección "Envíos a todo México" (catálogo de TSN, dropshipping).
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand). Idempotente.
-- Tabla nueva: no toca products, product_variants ni store_orders.
-- Solo el servidor (service_role) la lee y escribe: guarda direcciones de clientes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.store_national_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    folio BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    customer_id UUID REFERENCES public.store_customers(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    -- Dirección completa para la paquetería (mismos campos que pide TSN).
    shipping JSONB NOT NULL,
    -- [{ tsn_product_id, nombre, cantidad, precio, precio_distribuidor, peso_kg, participa_envio_gratis, foto_url }]
    items JSONB NOT NULL,
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    shipping_cost NUMERIC(12, 2) NOT NULL CHECK (shipping_cost >= 0),
    total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
    weight_kg NUMERIC(8, 2) NOT NULL DEFAULT 0,
    shipping_labels INTEGER NOT NULL DEFAULT 1,
    free_shipping BOOLEAN NOT NULL DEFAULT FALSE,
    -- Ganancia estimada (público − distribuidor − guías). Solo la ve el dueño.
    estimated_profit NUMERIC(12, 2),
    status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'paid', 'sent_to_tsn', 'shipped', 'delivered', 'cancelled')),
    notes TEXT,
    -- Datos del pre-pedido en TSN (se llenan al confirmar el pago y enviarlo).
    tsn_reference TEXT UNIQUE,
    tsn_folio BIGINT,
    tsn_status TEXT,
    tsn_carrier TEXT,
    tsn_tracking TEXT,
    paid_at TIMESTAMPTZ,
    sent_to_tsn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_national_orders_status_idx
    ON public.store_national_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS store_national_orders_customer_idx
    ON public.store_national_orders (customer_id, created_at DESC);

ALTER TABLE public.store_national_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.store_national_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.store_national_orders TO service_role;

COMMIT;

-- Comprobación (solo lectura): debe decir true.
SELECT to_regclass('public.store_national_orders') IS NOT NULL AS tabla_pedidos_nacionales;
