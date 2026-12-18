package pe.fotoarte.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Una cuota del plan de pagos de una venta.
 *
 *  · PENDIENTE → pagado = 0
 *  · PARCIAL   → 0 < pagado < monto  (pagó una parte)
 *  · PAGADA    → pagado >= monto
 */
public record CuotaDTO(
        Long id,
        Integer numero,
        BigDecimal monto,
        BigDecimal pagado,
        LocalDate vencimiento,
        LocalDate pagadoEn,
        String estado,
        String metodoPago,
        String observacion) {
}
