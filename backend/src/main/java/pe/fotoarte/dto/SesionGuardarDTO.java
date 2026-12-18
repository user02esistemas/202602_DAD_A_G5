package pe.fotoarte.dto;

import pe.fotoarte.model.DestinoSesion;
import pe.fotoarte.model.EstadoSesion;
import pe.fotoarte.model.TipoSesion;

import java.time.LocalDateTime;

/**
 * Alta o edición de una Sesión.
 * Las validaciones (horario, destino, enlace de Meet, solapes) las hace el
 * servicio en el servidor: si algo falla, el error no depende de la interfaz.
 *
 * `estado` es opcional al crear (por defecto PENDIENTE).
 */
public record SesionGuardarDTO(
        Long clienteId,
        Long fotografoId,
        String asunto,
        /** Personas que participan: si vienen con `inicio` sugiere el `fin`. */
        Integer personas,
        LocalDateTime inicio,
        LocalDateTime fin,
        DestinoSesion destino,
        /** Color de la barra: TOMA (por defecto) · SALIDA · SELECCION · TENTATIVA. */
        TipoSesion tipo,
        String enlaceMeet,
        EstadoSesion estado,
        String notas,
        /**
         * Cruce de horario con el mismo fotógrafo:
         *   false/null → el servidor lo rechaza con 409 (aviso normal)
         *   true       → el usuario ya lo confirmó y se guarda igual
         */
        Boolean confirmarChoque
) {}
