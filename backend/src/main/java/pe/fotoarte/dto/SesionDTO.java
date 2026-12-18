package pe.fotoarte.dto;

import pe.fotoarte.model.DestinoSesion;
import pe.fotoarte.model.EstadoSesion;
import pe.fotoarte.model.TipoSesion;

import java.time.LocalDateTime;

/**
 * Una Sesión tal y como se devuelve al cliente de la APn.
 * No contiene ningún importe: el camarógrafo puede leerla entera.
 */
public record SesionDTO(
        Long id,
        /** Código público (S-1001): el que se dice y se busca. */
        String codigo,
        Long clienteId,
        String cliente,
        Long fotografoId,
        String fotografo,
        String asunto,
        Integer personas,
        LocalDateTime inicio,
        LocalDateTime fin,
        EstadoSesion estado,
        /** true en cuanto la Sesión se edita o se cancela: aviso para el camarógrafo. */
        Boolean modificada,
        DestinoSesion destino,
        /** Clase de sesión → color de la barra en el calendario. */
        TipoSesion tipo,
        String enlaceMeet,
        Long sesionOrigenId,
        String notas,
        LocalDateTime creadoEn,
        /** ventaId != null → la Sesión nació de una venta: enlaza con la Ventas. */
        Long ventaId,
        String lugar,
        Integer regresoMinutos
) {}
