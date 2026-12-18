-- Cada sesión tiene SU editor. Al enviar el cliente su selección se asigna
-- solo al editor con menos trabajo; el administrador puede cambiarlo.
BEGIN;
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS editor_id BIGINT REFERENCES usuarios (id);
CREATE INDEX IF NOT EXISTS idx_sesiones_editor ON sesiones (editor_id);
COMMIT;
