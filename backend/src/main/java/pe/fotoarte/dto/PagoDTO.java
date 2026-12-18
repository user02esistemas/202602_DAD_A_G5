package pe.fotoarte.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Un PAGO de la venta, con su respaldo.
 *
 *  · El primero se registra junto al alta (el pago inicial sin el que
 *    la venta no se confirma) y los siguientes al cobrar desde la tabla.
 *  · `comprobante` guarda la foto de la transferencia/QR en base64
 *    (mismo formato que las imágenes del catálogo).
 *  · El reparto en `venta_cuotas` sigue siendo el que manda para el
 *    SALDO; esta tabla sólo deja constancia de cada entrega.
 */
public record PagoDTO(
        Long id,
        LocalDate fecha,
        BigDecimal monto,
        String metodo,
        String concepto,
        String comprobante,
        LocalDateTime creadoEn) {
}
