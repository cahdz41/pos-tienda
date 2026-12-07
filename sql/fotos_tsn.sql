-- Fotos de TSN en la tienda local: cada sabor (product_variants) se puede enlazar con un
-- producto (sabor) del catálogo de TSN para usar su foto. Tus nombres NO cambian.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand). Idempotente.
-- Solo AGREGA columnas: no borra ni cambia fotos ni nombres que ya existen.
BEGIN;

ALTER TABLE public.product_variants
    -- id del producto de TSN (sabor) cuya foto se usa; vacío = sin enlazar.
    ADD COLUMN IF NOT EXISTS tsn_product_id TEXT,
    -- true = el dueño revisó y este sabor NO existe en TSN (se queda con su foto).
    ADD COLUMN IF NOT EXISTS tsn_sin_pareja BOOLEAN NOT NULL DEFAULT false,
    -- cuándo se enlazó o se marcó (para saber qué ya se revisó).
    ADD COLUMN IF NOT EXISTS tsn_revisado_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS product_variants_tsn_product_id_idx
    ON public.product_variants (tsn_product_id)
    WHERE tsn_product_id IS NOT NULL;

COMMIT;

-- Comprobación (solo lectura): debe decir 3.
SELECT COUNT(*) AS columnas_fotos_tsn
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'product_variants'
  AND column_name IN ('tsn_product_id', 'tsn_sin_pareja', 'tsn_revisado_at');
