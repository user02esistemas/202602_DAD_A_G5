package pe.fotoarte.dto;

/**
 * Una clave de la tabla `configuracion`.
 *
 * `tipo` decide cómo se pinta en el formulario (ENTERO / DECIMAL con
 * input numérico, TEXTO y FECA a mano) y qué admite el servidor al
 * guardarla.
 */
public record ConfiguracionDTO(
        String clave,
        String valor,
        String tipo,
        String descripcion) {
}
