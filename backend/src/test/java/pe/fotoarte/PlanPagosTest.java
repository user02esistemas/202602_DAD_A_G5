package pe.fotoarte;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pe.fotoarte.service.PlanPagos;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PlanPagosTest {
    @ParameterizedTest
    @CsvSource({
        "100, 50, 50", "100, 25, 75", "80, 50, 50", "9.99, 33.33, 66.67",
        "1000.01, 40, 60", "0.10, 50, 50"
    })
    void reparteLosPorcentajesYConservaElTotal(String total, String primero, String segundo) {
        var plan = PlanPagos.leer("""
            [{"porcentaje":%s,"cuando":"RESERVA"},{"porcentaje":%s,"cuando":"ENTREGA"}]
            """.formatted(primero, segundo));
        List<BigDecimal> montos = PlanPagos.montos(new BigDecimal(total), plan);
        assertThat(montos).hasSize(2);
        assertThat(montos.stream().reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo(total);
    }

    @Test
    void ajustaLaUltimaCuotaPorElRedondeo() {
        var plan = PlanPagos.leer("""
                [{"porcentaje":33.33,"cuando":"RESERVA"},
                 {"porcentaje":33.33,"cuando":"SESION"},
                 {"porcentaje":33.34,"cuando":"ENTREGA"}]
                """);
        assertThat(PlanPagos.montos(new BigDecimal("10.00"), plan))
                .containsExactly(new BigDecimal("3.33"), new BigDecimal("3.33"), new BigDecimal("3.34"));
    }

    @ParameterizedTest
    @CsvSource({
        "[{\"porcentaje\":50,\"cuando\":\"SESION\"},{\"porcentaje\":50,\"cuando\":\"ENTREGA\"}]",
        "[{\"porcentaje\":40,\"cuando\":\"RESERVA\"},{\"porcentaje\":50,\"cuando\":\"ENTREGA\"}]",
        "[{\"porcentaje\":0,\"cuando\":\"RESERVA\"},{\"porcentaje\":100,\"cuando\":\"ENTREGA\"}]",
        "[{\"porcentaje\":50,\"cuando\":\"RESERVA\"},{\"porcentaje\":50,\"cuando\":\"DIAS\",\"dias\":731}]"
    })
    void rechazaPlanesIncompletosOInvalidos(String json) {
        assertThatThrownBy(() -> PlanPagos.leer(json)).isInstanceOf(IllegalArgumentException.class);
    }
}
