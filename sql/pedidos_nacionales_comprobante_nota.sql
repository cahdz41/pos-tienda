-- Nota que mandas a TSN junto con tu comprobante de pago. Idempotente.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand), después de pedidos_nacionales_tsn_flujo.sql.
ALTER TABLE public.store_national_orders ADD COLUMN IF NOT EXISTS comprobante_nota TEXT;

-- Comprobación (solo lectura): debe decir true.
SELECT EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'store_national_orders' AND column_name = 'comprobante_nota') AS nota_comprobante;
