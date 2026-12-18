-- Recordatorio de un día antes: se anota cuándo se envió para no repetirlo.
-- Si la sesión se reprograma, se vuelve a enviar para la nueva fecha.
BEGIN;
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS recordatorio_en TIMESTAMP;
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS recordatorio_para DATE;
COMMIT;
