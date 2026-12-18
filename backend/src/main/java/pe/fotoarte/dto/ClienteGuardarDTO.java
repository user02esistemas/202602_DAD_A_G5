package pe.fotoarte.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import pe.fotoarte.model.TipoCliente;

import java.math.BigDecimal;
import java.util.List;

/**
 * Alta / edición de un cliente.
 * Los minutos por alumno son opcionales: en null manda la configuración global.
 */
public record ClienteGuardarDTO(
        @NotBlank(message = "El tipo de documento es obligatorio")
        String documentoTipo,

        @NotBlank(message = "El número de documento es obligatorio")
        @Size(max = 20)
        String documentoNumero,

        @NotNull(message = "Elige un tipo: INSTITUCION o PARTICULAR")
        TipoCliente tipo,

        @NotBlank(message = "El nombre es obligatorio")
        @Size(max = 150)
        String nombre,

        @NotBlank(message = "El teléfono es obligatorio")
        @Size(max = 30)
        String telefono,

        @NotBlank(message = "El correo es obligatorio")
        @Email(message = "El correo no es válido")
        @Size(max = 150)
        String email,

        String notas,

        Integer minutosTomaAlumno,
        BigDecimal minutosMeetAlumno,

        /**
         * Cuenta de usuario (rol cliente) de la ficha.
         *   null → no se toca el enlace actual
         *   0    → se quita el enlace
         *   n    → se enlaza con esa cuenta (debe existir y ser rol cliente)
         */
        Long usuarioId,

        List<ClienteDocenteDTO> docentes,
        List<ClienteGradoDTO> grados) {
}
