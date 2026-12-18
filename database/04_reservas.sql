-- FotoArte · qué se vendió cuando no es un paquete. Se puede repetir.
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS detalle VARCHAR(200);
