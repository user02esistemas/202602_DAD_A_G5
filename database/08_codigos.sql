-- Código público de cada venta (V-1001) y sesión (S-1001). El id queda interno.
BEGIN;

CREATE SEQUENCE IF NOT EXISTS venta_codigo START 1001;
CREATE SEQUENCE IF NOT EXISTS sesion_codigo START 1001;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS codigo VARCHAR(20);
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS codigo VARCHAR(20);

-- las que ya existían se numeran en el orden en que se registraron
DO $$
DECLARE f RECORD;
BEGIN
    FOR f IN SELECT id FROM ventas WHERE codigo IS NULL ORDER BY id LOOP
        UPDATE ventas SET codigo = 'V-' || nextval('venta_codigo') WHERE id = f.id;
    END LOOP;
    FOR f IN SELECT id FROM sesiones WHERE codigo IS NULL ORDER BY id LOOP
        UPDATE sesiones SET codigo = 'S-' || nextval('sesion_codigo') WHERE id = f.id;
    END LOOP;
END $$;

ALTER TABLE ventas ALTER COLUMN codigo SET DEFAULT 'V-' || nextval('venta_codigo'), ALTER COLUMN codigo SET NOT NULL;
ALTER TABLE sesiones ALTER COLUMN codigo SET DEFAULT 'S-' || nextval('sesion_codigo'), ALTER COLUMN codigo SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ventas_codigo ON ventas (codigo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sesiones_codigo ON sesiones (codigo);

COMMIT;
