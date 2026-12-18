BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema()
          AND table_name = 'sesiones' AND column_name = 'lugar'
    ) THEN
        ALTER TABLE sesiones ADD COLUMN lugar VARCHAR(10) NOT NULL DEFAULT 'ESTUDIO'
            CHECK (lugar IN ('ESTUDIO', 'CIUDAD', 'FUERA'));
        UPDATE sesiones SET lugar = 'CIUDAD' WHERE destino = 'DOMICILIO';
    END IF;
END $$;

ALTER TABLE sesiones
    ADD COLUMN IF NOT EXISTS regreso_minutos INTEGER NOT NULL DEFAULT 0 CHECK (regreso_minutos BETWEEN 0 AND 4320),
    ADD COLUMN IF NOT EXISTS viaticos NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (viaticos >= 0);

COMMIT;
