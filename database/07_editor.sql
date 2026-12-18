-- El editor sube y retira las fotos de las sesiones; el vendedor vende y cobra.
BEGIN;

INSERT INTO roles (id, nombre, descripcion)
VALUES (5, 'editor', 'Sube las fotos editadas de cada sesión')
ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('roles', 'id'), (SELECT max(id) FROM roles));

INSERT INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r
  JOIN permisos p ON p.codigo IN ('fotos.subir', 'fotos.gestionar', 'fotos.ver', 'fotos.descargar', 'sesiones.ver')
 WHERE r.nombre = 'editor'
ON CONFLICT DO NOTHING;

COMMIT;
