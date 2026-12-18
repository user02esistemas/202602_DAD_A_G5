-- Plazos de un pedido medidos entre la SESIÓN y la ENTREGA.
--   Ejemplo: sesión el 16, entrega el 18 →
--     · 16: el cliente elige sus fotos ese mismo día, hasta la medianoche;
--     · 17: el editor tiene todo el día para editar, subir y mandar a imprimir;
--     · 18: se entrega.
--   Con más tiempo: el cliente tiene como mucho 3 días para elegir y el editor
--   sube 1 día antes de la entrega (3 si hay impresos, para la producción).
--   «base» es el día en que el cliente puede empezar a elegir (el día que se
--   abrieron las fotos, o el día de la sesión si aún no se abren).
BEGIN;

DROP FUNCTION IF EXISTS plazo_subir(date, date, boolean);
DROP FUNCTION IF EXISTS plazo_elegir(date, date, boolean);

CREATE OR REPLACE FUNCTION plazo_elegir(base date, entrega date, fisicos boolean) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN base IS NULL THEN NULL
    WHEN entrega IS NULL THEN base + 3
    -- sin al menos un día completo para editar, no se promete un plazo
    WHEN entrega < base + 2 THEN NULL
    ELSE GREATEST(base, LEAST(base + 3, entrega - 2))
  END
$$;

CREATE OR REPLACE FUNCTION plazo_subir(base date, entrega date, fisicos boolean) RETURNS date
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
