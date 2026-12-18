BEGIN;

ALTER TABLE sesiones DROP CONSTRAINT IF EXISTS sesiones_galeria_flujo_check;
ALTER TABLE sesiones ADD CONSTRAINT sesiones_galeria_flujo_check
    CHECK (galeria_estado IN ('TOMA', 'EDICION', 'ABIERTA', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA'));

-- Constancia de que el cliente recibió sus fotos físicas. Sin observaciones = todo conforme.
CREATE TABLE IF NOT EXISTS galeria_entregas (
    sesion_id BIGINT PRIMARY KEY REFERENCES sesiones(id) ON DELETE CASCADE,
    foto TEXT NOT NULL,
    observaciones VARCHAR(500),
    usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
