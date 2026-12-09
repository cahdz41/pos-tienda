-- Precios propios de chocholand para productos de TSN (Config. Tienda → Precios TSN).
-- Un renglón por producto (sabor) de TSN cuyo precio al cliente cambiaste.
-- TSN no se entera: TSN siempre te cobra el precio de distribuidor.
-- Ejecutar en el SQL Editor de Supabase (proyecto de chocholand). Idempotente.
-- Solo CREA una tabla nueva: no cambia nada de lo que ya existe.
BEGIN;

CREATE TABLE IF NOT EXISTS public.tsn_precios (
    tsn_product_id TEXT PRIMARY KEY,
    precio NUMERIC(10, 2) NOT NULL CHECK (precio > 0),
    -- Para el panel: con qué precio de distribuidor se guardó y qué sugería TSN.
    precio_distribuidor_al_guardar NUMERIC(10, 2),
    precio_tsn_al_guardar NUMERIC(10, 2),
    actualizado_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Solo el servidor (llave de servicio) lee y escribe; nadie más.
ALTER TABLE public.tsn_precios ENABLE ROW LEVEL SECURITY;

COMMIT;

-- Comprobación (solo lectura): debe decir 1.
SELECT COUNT(*) AS tabla_precios_tsn
FROM information_schema.tables
WHERE table_schema = 'public' AND table_name = 'tsn_precios';
