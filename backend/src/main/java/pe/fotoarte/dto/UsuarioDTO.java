package pe.fotoarte.dto;

import java.time.LocalDateTime;

/**
 * Cuenta de usuario en lectura.
 *
 * Nunca lleva la contraseña: en la tabla `usuarios` sólo vive su hash
 * bcrypt y la interfaz jamás lo pide.
 */
public record UsuarioDTO(
        Long id,
        String nombre,
        /** Nombre de acceso único (se puede entrar con él o con el correo). */
        String usuario,
        String email,
        String telefono,
        Long rolId,
        String rol,
        String descripcionRol,
        Boolean activo,
        LocalDateTime creadoEn) {
}
