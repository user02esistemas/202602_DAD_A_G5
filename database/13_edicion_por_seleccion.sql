BEGIN;

-- La versión cero conserva la visibilidad de las galerías publicadas antes de este cambio.
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS seleccion_version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE galeria_fotos ADD COLUMN IF NOT EXISTS seleccion_version BIGINT NOT NULL DEFAULT 0;

COMMIT;
