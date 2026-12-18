-- El cliente puede dejar una indicación en cada foto que elige
-- (por ejemplo «en blanco y negro»); el editor la ve junto a la foto.
BEGIN;
ALTER TABLE galeria_fotos ADD COLUMN IF NOT EXISTS comentario VARCHAR(300);
COMMIT;
