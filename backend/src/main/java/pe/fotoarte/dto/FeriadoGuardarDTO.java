package pe.fotoarte.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import pe.fotoarte.model.TipoFeriado;

import java.time.LocalDate;

/**
 * Alta o edición de un feriado (la fecha es la clave primaria).
 *
 *  · NACIONAL — feriado de ley.
 *  · BLOQUEO  — día marcado por el cliente para no agendar sesiones.
 */
public record FeriadoGuardarDTO(
        @NotNull(message = "Indica la fecha") LocalDate fecha,
        @NotNull(message = "Elige un tipo: NACIONAL o BLOQUEO") TipoFeriado tipo,
        @NotBlank(message = "El nombre es obligatorio")
        @Size(max = 120) String nombre,
        @Size(max = 220) String nota) {
}
