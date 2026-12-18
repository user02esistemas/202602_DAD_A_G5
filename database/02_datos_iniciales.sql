-- ============================================================
--  fotoarte_db · datos iniciales
--  Roles, permisos, administradores, configuración, feriados y
--  catálogo base. De las contraseñas sólo se guarda el hash bcrypt.
-- ============================================================

INSERT INTO roles (id, nombre, descripcion) VALUES
  (1, 'administrador', 'Acceso total: usuarios, roles, configuración y reportes'),
  (2, 'fotógrafo', 'Sube y gestiona sus fotos y sesiones'),
  (3, 'vendedor', 'Gestiona ventas, pedidos y clientes'),
  (4, 'cliente', 'Ve y descarga sus propias fotos');

INSERT INTO permisos (id, codigo, descripcion) VALUES
  (1, 'usuarios.ver', 'Ver el listado de usuarios'),
  (2, 'usuarios.gestionar', 'Crear, editar y eliminar usuarios'),
  (3, 'roles.gestionar', 'Crear y modificar roles y permisos'),
  (4, 'configuracion.gestionar', 'Cambiar la configuración del sistema'),
  (5, 'reportes.ver', 'Consultar reportes y estadísticas'),
  (6, 'fotos.subir', 'Subir fotos y crear sesiones'),
  (7, 'fotos.gestionar', 'Editar, mover y eliminar fotos'),
  (8, 'fotos.ver', 'Ver el catálogo de fotos'),
  (9, 'fotos.descargar', 'Descargar fotos'),
  (11, 'ventas.gestionar', 'Registrar y gestionar ventas'),
  (12, 'pedidos.gestionar', 'Gestionar pedidos'),
  (13, 'clientes.gestionar', 'Crear y editar clientes'),
  (14, 'clientes.ver', 'Ver fichas de clientes'),
  (15, 'sesiones.gestionar', 'Crear y modificar las sesiones del cronograma'),
  (17, 'sesiones.ver', 'Ver el cronograma y las sesiones del estudio');

INSERT INTO roles_permisos (rol_id, permiso_id) VALUES
  (1, 1),
  (1, 2),
  (1, 3),
  (1, 4),
  (1, 5),
  (1, 6),
  (1, 7),
  (1, 8),
  (1, 9),
  (1, 11),
  (1, 12),
  (1, 13),
  (1, 14),
  (1, 15),
  (1, 17),
  (2, 6),
  (2, 7),
  (2, 8),
  (2, 9),
  (2, 14),
  (2, 17),
  (3, 5),
  (3, 8),
  (3, 11),
  (3, 12),
  (3, 13),
  (3, 14),
  (3, 15),
  (3, 17),
  (4, 8),
  (4, 9),
  (4, 17);

INSERT INTO usuarios (id, nombre, usuario, email, password, rol_id, telefono, activo) VALUES
  (1, 'Administrador', 'admin', 'admin@fotoarte.pe', '$2y$10$DbROAOAp3qP08kiR78TMM.uYj4Vz60dGzpC2eJdTRZYs4APq5kdLy', 1, NULL, TRUE);

INSERT INTO configuracion (clave, valor, tipo, descripcion) VALUES
  ('adelanto_porcentaje', '50', 'ENTERO', 'Porcentaje de adelanto que se cobra al firmar'),
  ('minimo_alumnos', '15', 'ENTERO', 'Mínimo de alumnos para aplicar el precio de paquete'),
  ('minutos_extra', '15', 'DECIMAL', 'Minutos que se suman por cada persona adicional'),
  ('minutos_meet', '45', 'DECIMAL', 'Minutos de sesión por videollamada (base)'),
  ('minutos_toma', '60', 'DECIMAL', 'Minutos de sesión en estudio (base)');

INSERT INTO feriados (fecha, tipo, nombre, nota) VALUES
  ('2026-01-01', 'NACIONAL', 'Año Nuevo', NULL),
  ('2026-04-02', 'NACIONAL', 'Jueves Santo', 'Semana Santa'),
  ('2026-04-03', 'NACIONAL', 'Viernes Santo', 'Semana Santa'),
  ('2026-05-01', 'NACIONAL', 'Día del Trabajo', NULL),
  ('2026-06-07', 'NACIONAL', 'Batalla de Arica y Día de la Bandera', 'Feriado en domingo'),
  ('2026-06-29', 'NACIONAL', 'San Pedro y San Pablo', NULL),
  ('2026-07-23', 'NACIONAL', 'Día de la Fuerza Aérea del Perú', NULL),
  ('2026-07-28', 'NACIONAL', 'Fiestas Patrias', NULL),
  ('2026-07-29', 'NACIONAL', 'Fiestas Patrias', NULL),
  ('2026-08-06', 'NACIONAL', 'Batalla de Junín', NULL),
  ('2026-08-30', 'NACIONAL', 'Santa Rosa de Lima', 'Feriado en domingo'),
  ('2026-10-04', 'BLOQUEO', 'No disponible', 'marcado por el cliente en su calendario'),
  ('2026-10-08', 'NACIONAL', 'Combate de Angamos', NULL),
  ('2026-11-01', 'NACIONAL', 'Día de Todos los Santos', 'Feriado en domingo'),
  ('2026-12-08', 'NACIONAL', 'Inmaculada Concepción', NULL),
  ('2026-12-09', 'NACIONAL', 'Batalla de Ayacucho', NULL),
  ('2026-12-25', 'NACIONAL', 'Navidad', NULL);

INSERT INTO clientes (id, documento_tipo, documento_numero, tipo, nombre, telefono, email, notas, usuario_id, minutos_toma_alumno, minutos_meet_alumno, activo) VALUES
  (1, NULL, NULL, 'INSTITUCION', 'I.E. José Faustino Carrión', '944 120 345', NULL, 'Coordinación: Srta. Rosa Palomino', NULL, NULL, NULL, TRUE),
  (2, NULL, NULL, 'INSTITUCION', 'Colegio San Martín de Porres', '952 887 110', NULL, 'Turno mañana · 4 grados de 5.°', NULL, 7, 4.0, TRUE);

INSERT INTO cliente_docentes (id, cliente_id, nombre, contacto) VALUES
  (1, 1, 'Rosa Palomino', '944 120 345');

INSERT INTO cliente_grados (id, cliente_id, grado, seccion) VALUES
  (1, 1, '5.° primaria', 'A'),
  (2, 1, '5.° primaria', 'B'),
  (3, 1, '3.° secundaria', 'A');

INSERT INTO productos (id, nombre, descripcion, precio, imagenes_json, cantidad_fotos, activo) VALUES
  (1, 'Cuadro familiar', 'Cuadro con marco para la familia', 400.00, NULL, NULL, TRUE),
  (2, 'Marco de cortesía', 'Marco ofrecido como cortesía', 0.00, NULL, NULL, TRUE);

INSERT INTO paquetes_escolares (id, nombre, descripcion, precio, activo) VALUES
  (1, 'Paquete escolar', 'Ficha del alumno con fotografía y copia digital', 10.00, TRUE);

INSERT INTO promocion_modelos (id, nombre, precio_base, incremento, incremento_desde, activo) VALUES
  (1, 'Promoción 2026', 110.00, 5.00, '2026-08-01', TRUE),
  (2, 'Promoción 2026 Plus', 120.00, 5.00, '2026-08-01', TRUE);

INSERT INTO evento_piezas (id, tipo, nombre, precio, activo) VALUES
  (1, 'FOTO', 'Fotografía de evento', 250.00, TRUE),
  (2, 'VIDEO', 'Video de evento', 250.00, TRUE),
  (3, 'EXTRA_EDITADA', 'Foto editada adicional', 100.00, TRUE);

INSERT INTO impresion_tamanos (id, tamanio, orden, unidad, activo) VALUES
  (1, '10x15', 1, 'UNIDAD', TRUE),
  (2, '13x18', 2, 'DOCENA', TRUE),
  (3, '20x30', 3, 'DOCENA', TRUE),
  (4, '30x45', 4, 'UNIDAD', TRUE);

INSERT INTO impresion_tramos (id, tamano_id, desde, hasta, precio) VALUES
  (1, 1, 1, 12, 7.00),
  (2, 1, 13, 49, 5.00),
  (3, 1, 50, NULL, 3.00),
  (4, 2, 1, NULL, 16.00),
  (5, 3, 1, NULL, 28.00),
  (6, 4, 1, NULL, 60.00);

-- Los datos anteriores llevan id fijo: cada secuencia sigue tras el último
SELECT setval(pg_get_serial_sequence('roles', 'id'), (SELECT MAX(id) FROM roles));
SELECT setval(pg_get_serial_sequence('permisos', 'id'), (SELECT MAX(id) FROM permisos));
SELECT setval(pg_get_serial_sequence('usuarios', 'id'), (SELECT MAX(id) FROM usuarios));
SELECT setval(pg_get_serial_sequence('clientes', 'id'), (SELECT MAX(id) FROM clientes));
SELECT setval(pg_get_serial_sequence('cliente_docentes', 'id'), (SELECT MAX(id) FROM cliente_docentes));
SELECT setval(pg_get_serial_sequence('cliente_grados', 'id'), (SELECT MAX(id) FROM cliente_grados));
SELECT setval(pg_get_serial_sequence('productos', 'id'), (SELECT MAX(id) FROM productos));
SELECT setval(pg_get_serial_sequence('paquetes_escolares', 'id'), (SELECT MAX(id) FROM paquetes_escolares));
SELECT setval(pg_get_serial_sequence('promocion_modelos', 'id'), (SELECT MAX(id) FROM promocion_modelos));
SELECT setval(pg_get_serial_sequence('evento_piezas', 'id'), (SELECT MAX(id) FROM evento_piezas));
SELECT setval(pg_get_serial_sequence('impresion_tamanos', 'id'), (SELECT MAX(id) FROM impresion_tamanos));
SELECT setval(pg_get_serial_sequence('impresion_tramos', 'id'), (SELECT MAX(id) FROM impresion_tramos));
