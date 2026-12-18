package pe.fotoarte.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/** Cuotas que trae definidas un paquete: qué parte se paga y cuándo. */
public final class PlanPagos {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final BigDecimal CIEN = new BigDecimal("100");
    private static final List<String> MOMENTOS = List.of("RESERVA", "SESION", "ENTREGA", "DIAS");

    /** `dias` solo cuenta cuando `cuando` es DIAS: días después de la venta. */
    public record Cuota(BigDecimal porcentaje, String cuando, Integer dias) {}

    private PlanPagos() {}

    /** Lista vacía = el paquete no tiene cuotas definidas. */
    public static List<Cuota> leer(String json) {
        if (json == null || json.isBlank()) return List.of();
        List<Cuota> plan;
        try {
            plan = JSON.readValue(json, new TypeReference<>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Las cuotas del paquete no son válidas");
        }
        if (plan == null || plan.isEmpty()) return List.of();
        if (plan.size() > 12) throw new IllegalArgumentException("Un paquete puede tener hasta 12 cuotas");
        BigDecimal suma = BigDecimal.ZERO;
        for (Cuota c : plan) {
            if (c == null || c.porcentaje() == null || c.porcentaje().signum() <= 0
                    || c.porcentaje().stripTrailingZeros().scale() > 2) {
                throw new IllegalArgumentException("Cada cuota necesita un porcentaje mayor que cero, con hasta dos decimales");
            }
            if (c.cuando() == null || !MOMENTOS.contains(c.cuando())) {
                throw new IllegalArgumentException("Indica cuándo se paga cada cuota");
            }
            if ("DIAS".equals(c.cuando()) && (c.dias() == null || c.dias() < 1 || c.dias() > 730)) {
                throw new IllegalArgumentException("Indica a cuántos días se paga la cuota (de 1 a 730)");
            }
            suma = suma.add(c.porcentaje());
        }
        if (!"RESERVA".equals(plan.get(0).cuando())) {
            throw new IllegalArgumentException("La primera cuota se paga al reservar");
        }
        if (suma.compareTo(CIEN) != 0) {
            throw new IllegalArgumentException("Las cuotas deben sumar 100 % (ahora suman " + suma.stripTrailingZeros().toPlainString() + " %)");
        }
        return plan;
    }

    /** La última cuota se queda con los céntimos del redondeo. */
    public static List<BigDecimal> montos(BigDecimal total, List<Cuota> plan) {
        List<BigDecimal> montos = new ArrayList<>();
        BigDecimal resto = total;
        for (int i = 0; i < plan.size(); i++) {
            BigDecimal monto = i == plan.size() - 1 ? resto
                    : total.multiply(plan.get(i).porcentaje()).divide(CIEN, 2, RoundingMode.HALF_UP);
            if (monto.signum() <= 0) throw new IllegalArgumentException("El total es muy bajo para repartirlo en esas cuotas");
            montos.add(monto);
            resto = resto.subtract(monto);
        }
        return montos;
    }
}
