BEGIN;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS clave_cifrada TEXT;

CREATE OR REPLACE FUNCTION limpiar_claves_al_renombrar_rol() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.nombre COLLATE "C" = 'cliente' AND NEW.nombre COLLATE "C" <> 'cliente' THEN
        UPDATE usuarios SET clave_cifrada = NULL WHERE rol_id = NEW.id AND clave_cifrada IS NOT NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER roles_limpian_claves_cliente
    AFTER UPDATE OF nombre ON roles
    FOR EACH ROW EXECUTE FUNCTION limpiar_claves_al_renombrar_rol();
COMMIT;
