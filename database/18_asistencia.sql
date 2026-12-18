-- Asistencia de la sesión: el fotógrafo registra si el cliente vino o no
-- (aparte de marcar la sesión como realizada).
BEGIN;
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS asistencia VARCHAR(12)
    CHECK (asistencia IN ('ASISTIO', 'NO_ASISTIO'));
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS asistencia_obs VARCHAR(300);
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS asistencia_en TIMESTAMP;
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS asistencia_por BIGINT REFERENCES usuarios (id);

-- El fotógrafo ya no entra a Clientes: lo que necesita (nombre y teléfono para
-- llamar) lo ve en el detalle de su sesión, en Asistencia.
DELETE FROM roles_permisos
 WHERE rol_id = (SELECT id FROM roles WHERE nombre = 'fotógrafo')
   AND permiso_id = (SELECT id FROM permisos WHERE codigo = 'clientes.ver');
COMMIT;
