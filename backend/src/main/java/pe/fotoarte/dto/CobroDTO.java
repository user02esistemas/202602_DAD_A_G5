package pe.fotoarte.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Cobro libre sobre una venta: el monto que el cliente entrega hoy.
 *
 * Se aplica de corrido sobre las cuotas PENDIENTES (y sobre las
 * PARCIALES) empezando por la primera: si no alcanza para terminar
 * una cuota, esa queda PARCIAL y el resto sigue hacia la siguiente.
 */
public record CobroDTO(
        @NotNull(message = "La fecha es obligatoria")
        LocalDate fecha,

        @NotNull(message = "El monto es obligatorio")
        @DecimalMin(value = "0.01", message = "El monto debe ser mayor que cero")
        BigDecimal monto,

        @Size(max = 30)
        String metodo,

        @Size(max = 255)
        String concepto,

        /** Foto del comprobante en base64 · obligatoria si el método no es EFECTIVO. */
        @Size(max = 4000000, message = "La foto del comprobante pesa demasiado")
        String comprobante,

        @Size(max = 255)
        String notas) {
}
