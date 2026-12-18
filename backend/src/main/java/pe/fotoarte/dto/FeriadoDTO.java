package pe.fotoarte.dto;

import java.time.LocalDate;

/**
 * Feriado: fecha + tipo (NACIONAL o BLOQUEO) + nombre + nota.
 * Los dos tipos se pintan en rojo en la agenda.
 */
public record FeriadoDTO(
        LocalDate fecha,
        String tipo,
        String nombre,
        String nota) {
}
