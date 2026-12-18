package pe.fotoarte.dto;

/**
 * Cambio de FECHA y/o HORARIO de una sesión, sin tocar nada más
 * (cliente, asunto, estado…). Lo usa «Ver sesiones» del Cronograma:
 * sirve tanto para las que ya tienen día como para las que nacieron
 * de una venta sin fecha.
 */
public record HorarioDTO(
        /** AAAA-MM-DD (opcional si la sesión ya tiene fecha) */
        String fecha,
        /** HH:mm (opcional: conserva la hora actual) */
        String inicio,
        /** HH:mm (opcional: conserva la duración actual) */
        String fin) {
}
