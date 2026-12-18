package pe.fotoarte.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Alta o edición de una cuenta de usuario.
 *
 * `password` es obligatoria al crear la cuenta. En la edición, en blanco o
 * ausente significa «no tocar la contraseña» (la larga, 6 caracteres
 * mínimo, la comprueba el servicio con mensaje propio).
 *
 * `activo` en null = conservar el que tenga la cuenta.
 */
public record UsuarioGuardarDTO(
        @NotBlank(message = "El nombre es obligatorio")
        @Size(max = 100) String nombre,

        @NotBlank(message = "El nombre de usuario es obligatorio")
        @Size(max = 50) String usuario,

        @NotBlank(message = "El correo es obligatorio")
        @Email(message = "El correo no es válido")
        @Size(max = 150) String email,

        @NotBlank(message = "El teléfono es obligatorio")
        @Size(max = 20) String telefono,

        @NotNull(message = "Elige un rol")
        Long rolId,

        @Size(max = 100) String password,

        Boolean activo) {
}
