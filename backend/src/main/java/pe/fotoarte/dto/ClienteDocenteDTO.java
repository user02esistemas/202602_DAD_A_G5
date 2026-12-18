package pe.fotoarte.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Docente de un colegio.
 * Sirve para LEER (trae `id`) y para ESCRIBIR (el id llega en null).
 */
public record ClienteDocenteDTO(
        Long id,
        @NotBlank(message = "El docente necesita nombre")
        @Size(max = 150)
        String nombre,
        @Size(max = 100)
        String contacto) {
}
