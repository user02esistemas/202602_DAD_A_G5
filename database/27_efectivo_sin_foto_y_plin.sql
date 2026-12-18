-- El efectivo se cobra sin foto y PLIN sigue disponible (la 17 los cambiaba).
BEGIN;
UPDATE metodos_pago SET pide_comprobante = FALSE WHERE codigo = 'EFECTIVO';
UPDATE metodos_pago SET activo = TRUE WHERE codigo = 'PLIN';
COMMIT;
