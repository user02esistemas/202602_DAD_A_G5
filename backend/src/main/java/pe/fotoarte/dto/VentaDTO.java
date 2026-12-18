package pe.fotoarte.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Venta con su cliente, su plan de cuotas y SU SALDO.
 *
 *   saldo   = total − pagado
 *   estado  = PENDIENTE (nada cobrado) · PARCIAL · PAGADO
 */
public record VentaDTO(
        Long id,
        /** Código público (V-1001): el que se dice y se busca. */
        String codigo,
        Long clienteId,
        String cliente,
        String documento,
        String telefono,
        Long paqueteId,
        String detalle,
        Integer participantes,
        BigDecimal total,
        BigDecimal pagado,
        BigDecimal saldo,
        String modalidadPago,
        String estado,
        LocalDateTime creadoEn,
        List<CuotaDTO> cuotas,
        /** Sesiones programadas de esta venta (fecha y hora de cada servicio). */
        List<SesionVentaDTO> sesiones,
        /**
         * Historial de pagos con su comprobante. Sólo se carga en
         * `GET /api/ventas/{id}`: el listado lo manda vacío para no
         * arrastrar fotos en cada consulta.
         */
        List<PagoDTO> pagos,
        BigDecimal viaticos,
        LocalDate fechaEntrega,
        /** Horas adicionales vendidas como paquete aparte (0 si no hay). */
        Integer horasExtra,
        BigDecimal horasExtraMonto,
        /** Motivo de la anulación; null si la venta sigue viva. */
        String anuladaMotivo,
        LocalDateTime anuladaEn) {

    public boolean anulada() {
        return "ANULADA".equals(estado);
    }
}
