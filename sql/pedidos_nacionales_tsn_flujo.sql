-- Flujo con TSN de los pedidos nacionales: cotización de Odoo que apruebas, comprobante de tu
-- pago a TSN, pago validado, guías o entrega en TSN.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand). Idempotente.
-- No borra ni cambia pedidos que ya existen.
BEGIN;

ALTER TABLE public.store_national_orders
    -- Cotización de Odoo que hace TSN (copia del PDF en el bucket comprobantes-nacionales).
    ADD COLUMN IF NOT EXISTS tsn_folio_odoo TEXT,
    ADD COLUMN IF NOT EXISTS tsn_cotizado_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS tsn_cotizacion_path TEXT,
    ADD COLUMN IF NOT EXISTS tsn_cotizacion_aprobada_at TIMESTAMPTZ,
    -- Comprobante de tu pago a TSN: se guarda aquí y se le manda a TSN.
    ADD COLUMN IF NOT EXISTS comprobante_path TEXT,
    ADD COLUMN IF NOT EXISTS comprobante_subido_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS comprobante_enviado_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS tsn_pago_validado_at TIMESTAMPTZ,
    -- [{ "paqueteria": "Estafeta", "numero": "123…" }, …]
    ADD COLUMN IF NOT EXISTS tsn_guias JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS tsn_entregado_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS tsn_recogio TEXT,
    ADD COLUMN IF NOT EXISTS tsn_updated_at TIMESTAMPTZ;

-- Bucket privado: comprobantes y cotizaciones (solo el servidor; se ven con ligas temporales).
DO $$
BEGIN
    IF to_regclass('storage.buckets') IS NOT NULL THEN
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES ('comprobantes-nacionales', 'comprobantes-nacionales', false, 5242880,
                ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
        ON CONFLICT (id) DO NOTHING;
    END IF;
END $$;

COMMIT;

-- Comprobación (solo lectura): todo debe decir true.
SELECT
    EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'store_national_orders' AND column_name = 'comprobante_path') AS columnas_flujo,
    EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'comprobantes-nacionales') AS bucket_comprobantes;
