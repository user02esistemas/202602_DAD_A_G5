package pe.fotoarte.dto;

import java.util.List;

/**
 * Alta o edición de un rol desde la interfaz.
 *
 *   { "nombre": "Coordinador", "descripcion": "…", "permisos": ["clientes.ver"] }
 *
 * `permisos` sólo se tiene en cuenta al crear el rol: para cambiarlo
 * después está `PUT /api/roles/{id}/permisos`.
 */
public record RolGuardarDTO(String nombre, String descripcion, List<String> permisos) {}
