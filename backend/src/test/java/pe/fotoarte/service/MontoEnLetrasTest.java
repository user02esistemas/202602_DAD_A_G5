package pe.fotoarte.service;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class MontoEnLetrasTest {
    @ParameterizedTest
    @CsvSource({
        "0.00, CERO CON 00/100 SOLES",
        "1.00, UNO CON 00/100 SOLES",
        "21.05, VEINTIUNO CON 05/100 SOLES",
        "31.50, TREINTA Y UNO CON 50/100 SOLES",
        "100.00, CIEN CON 00/100 SOLES",
        "101.25, CIENTO UNO CON 25/100 SOLES",
        "1000.00, MIL CON 00/100 SOLES",
        "21000.10, VEINTIÚN MIL CON 10/100 SOLES",
        "1000000.99, UN MILLÓN CON 99/100 SOLES"
    })
    void convierteImportesDeBoleta(String monto, String esperado) {
        assertThat(MontoEnLetras.soles(new BigDecimal(monto))).isEqualTo(esperado);
    }
}
