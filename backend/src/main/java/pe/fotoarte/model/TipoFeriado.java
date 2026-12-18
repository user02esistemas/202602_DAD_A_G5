package pe.fotoarte.model;

/**
 * Clase de feriado (tabla `feriados`).
 *
 *  · NACIONAL — feriado de ley (DL 713): Año Nuevo, Angamos, Navidad…
 *  · BLOQUEO  — día marcado por el cliente en su calendario (ej. 04/10/2026).
 *
 * Ambos tipos se pintan en rojo en la agenda; sólo cambia el motivo.
 */
public enum TipoFeriado {
    NACIONAL,
    BLOQUEO
}
