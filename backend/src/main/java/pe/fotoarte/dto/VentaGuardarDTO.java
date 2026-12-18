package pe.fotoarte.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Alta de una venta con su PLAN de pagos.
 *
 *  · `modalidadPago` decide cuántas cuotas se generan:
 *      UNICO → 1 cuota      (paga completo)
 *      DOS   → 2 cuotas     (paga la mitad y el resto después)
 *      TRES  → 3 cuotas
 *      PAQUETE → las cuotas definidas en el paquete
 *  · `abonoInicial` es lo que el cliente entrega EN EL MOMENTO:
 *    es OBLIGATORIO (sin él la venta no se confirma) y se descuenta
 *    del saldo de inmediato. Junto con él se guardan `metodoPagoInicial`
 *    y, si el método no es EFECTIVO, la foto `comprobanteInicial`.
 *  · `vencimientos` es opcional: una fecha por cuota para recordar
 *    cuándo vence cada una.
 */
public record VentaGuardarDTO(
        @NotNull(message = "clienteId es obligatorio")
        Long clienteId,

        Long paqueteId,

        @NotNull(message = "El total es obligatorio")
        @DecimalMin(value = "0.01", message = "El total debe ser mayor que cero")
        BigDecimal total,

        @Size(max = 20)
        String modalidadPago,

        @NotNull(message = "El pago inicial es obligatorio")
        @DecimalMin(value = "0.01", message = "El pago inicial debe ser mayor que cero")
        BigDecimal abonoInicial,

        @Size(max = 30)
        String metodoPagoInicial,

        /** Foto del comprobante en base64 (data:image/…;base64,…) · máx. ~3 MB. */
        @Size(max = 4000000, message = "La foto del comprobante pesa demasiado")
        String comprobanteInicial,

        List<LocalDate> vencimientos,

        Integer participantes,

        /**
         * Fecha y hora de cada servicio incluido. Opcional: si el cliente
         * aún no confirma, se manda vacío y se programa después desde
         * Ventas o desde el Cronograma (las dos vías escriben la MISMA fila).
         */
        @Size(max = 30)
        List<SesionVentaDTO> sesiones,

        /** Quien atiende las sesiones de la venta; opcional si aún no hay fecha. */
        Long fotografoId,

        /** Día en que se entrega el paquete terminado. */
        LocalDate fechaEntrega,

        /** Horas adicionales de sesión (hasta 12): se cobran como un paquete aparte. */
        Integer horasExtra,

        /** Temática de la sesión (vintage, jardín, princesa…), para que el fotógrafo llegue preparado. */
        @Size(max = 200, message = "La temática es demasiado larga")
        String tematica) {

    /** Las ventas que nacen de una reserva o de una impresión no llevan horas adicionales. */
    public VentaGuardarDTO(Long clienteId, Long paqueteId, BigDecimal total, String modalidadPago,
                           BigDecimal abonoInicial, String metodoPagoInicial, String comprobanteInicial,
                           List<LocalDate> vencimientos, Integer participantes, List<SesionVentaDTO> sesiones,
                           Long fotografoId, LocalDate fechaEntrega) {
        this(clienteId, paqueteId, total, modalidadPago, abonoInicial, metodoPagoInicial, comprobanteInicial,
                vencimientos, participantes, sesiones, fotografoId, fechaEntrega, null, null);
    }
}
