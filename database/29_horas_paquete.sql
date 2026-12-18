-- Horas que dura cada sesión del paquete: con ellas se calcula la hora de fin
-- al vender. Las horas adicionales se suman aparte.
ALTER TABLE paquetes ADD COLUMN IF NOT EXISTS horas NUMERIC(3,1) NOT NULL DEFAULT 1
    CHECK (horas >= 0.5 AND horas <= 24);
