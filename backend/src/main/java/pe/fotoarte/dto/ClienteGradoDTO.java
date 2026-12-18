package pe.fotoarte.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Grado y sección de un colegio (leer y escribir). */
public record ClienteGradoDTO(
        Long id,
        @NotBlank(message = "El grado no puede quedar vacío")
        @Size(max = 20)
        String grado,
        @NotBlank(message = "La sección no puede quedar vacía")
        @Size(max = 10)
        String seccion) {
}
