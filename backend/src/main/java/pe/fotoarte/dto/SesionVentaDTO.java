package pe.fotoarte.dto;

import java.math.BigDecimal;

/**
 * Sesión programada junto a una venta: FECHA y HORARIO de un servicio.
 *
 *   · Se RECIBE en el alta de la venta (`sesiones[]`): el formulario pone
 *     la fecha de cada servicio incluido en el paquete.
 *   · Se DEVUELVE en la venta para que la tabla muestre la FECHA real y
 *     para poder reprogramarla desde el módulo de Ventas.
 *   · La misma fila vive en `sesiones`, así que el Cronograma la muestra
 *     y la edita igual que a cualquier otra sesión (todo sincronizado).
 *
 */
public record SesionVentaDTO(
        Long id,
        String servicio,
        /** AAAA-MM-DD */
        String fecha,
        /** HH:mm (24 h) */
        String inicio,
        /** HH:mm (24 h) */
        String fin,
        String estado,
        String lugar,
        String direccion,
        Integer regresoMinutos,
        BigDecimal viaticos) {
}
