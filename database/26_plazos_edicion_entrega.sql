-- Regla final de plazos (deja las funciones igual que 24_plazos.sql, por si
-- una base ya tenía una versión anterior): se mide entre la SESIÓN y la ENTREGA.
-- Ejemplo: sesión el 16, entrega el 18 → el cliente elige el 16 hasta las
-- 23:59; el 17 el editor edita, sube y manda a producción; el 18 se entrega.
-- Con más margen: el cliente tiene como mucho 3 días y el editor sube 1 día
-- antes de la entrega (3 si hay impresos).
BEGIN;

DROP FUNCTION IF EXISTS plazo_subir(date, date, boolean);
DROP FUNCTION IF EXISTS plazo_elegir(date, date, boolean);

CREATE FUNCTION plazo_elegir(base date, entrega date, fisicos boolean) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN base IS NULL THEN NULL
    WHEN entrega IS NULL THEN base + 3
    -- sin al menos un día completo para editar, no se promete un plazo
    WHEN entrega < base + 2 THEN NULL
    ELSE GREATEST(base, LEAST(base + 3, entrega - 2))
  END
$$;

CREATE FUNCTION plazo_subir(base date, entrega date, fisicos boolean) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN entrega IS NULL THEN NULL
    WHEN base IS NULL THEN entrega - (CASE WHEN fisicos THEN 3 ELSE 1 END)
    WHEN entrega < base + 2 THEN NULL
    ELSE LEAST(entrega, GREATEST(plazo_elegir(base, entrega, fisicos) + 1,
                                 entrega - (CASE WHEN fisicos THEN 3 ELSE 1 END)))
  END
$$;

COMMIT;
