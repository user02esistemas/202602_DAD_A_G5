-- Temática de la sesión (se anota al vender) y fotos que el fotógrafo debe
-- tomar según el paquete, para que llegue preparado.
BEGIN;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS tematica VARCHAR(200);
ALTER TABLE paquetes ADD COLUMN IF NOT EXISTS fotos_tomar INTEGER CHECK (fotos_tomar > 0);
-- sugerencia inicial: unas 3 tomas por cada foto que elige el cliente
UPDATE paquetes SET fotos_tomar = cantidad_fotos * 3 WHERE fotos_tomar IS NULL AND cantidad_fotos > 0;
COMMIT;
