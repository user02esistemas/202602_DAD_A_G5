package pe.fotoarte.dto;

import java.time.LocalDateTime;

/**
 * Duración sugerida para una Sesión.
 *
 * El servidor la calcula con los minutos de `configuracion`
 * (o con los de la ficha del cliente, si los tiene puestos):
 *
 *   base 60 min en estudio · 45 min por videollamada
 *   + 15 min por cada persona adicional
 *
 * La interfaz propone esa hora de fin y el usuario puede cambiarla:
 * la sugerencia no manda, sólo ahorra teclear.
 */
public record SugerenciaDTO(LocalDateTime fin, Integer minutos) {}
