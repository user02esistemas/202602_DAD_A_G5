package pe.fotoarte;

import org.junit.jupiter.api.Test;
import pe.fotoarte.service.ReglasPago;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ReglasPagoTest {
    @Test
    void efectivoEsElMetodoPorDefecto() {
        assertThat(ReglasPago.validarMetodo("  ", false, null)).isEqualTo("EFECTIVO");
    }

    @Test
    void normalizaElMetodo() {
        assertThat(ReglasPago.validarMetodo("  transferencia ", false, null)).isEqualTo("TRANSFERENCIA");
    }

    @Test
    void yapeSiempreExigeCaptura() {
        assertThatThrownBy(() -> ReglasPago.validarMetodo("Yape", false, null))
                .hasMessageContaining("captura del Yape");
    }

    @Test
    void plinSiempreExigeCaptura() {
        assertThatThrownBy(() -> ReglasPago.validarMetodo("PLIN", false, null))
                .hasMessageContaining("captura del Plin");
    }

    @Test
    void cualquierMetodoConfiguradoPuedeExigirComprobante() {
        assertThatThrownBy(() -> ReglasPago.validarMetodo("TARJETA", true, null))
                .hasMessage("Adjunta la foto del comprobante de pago");
    }

    @Test
    void permiteMetodoConCapturaPresente() {
        assertThat(ReglasPago.validarMetodo("YAPE", false, "data:image/png;base64,AA=="))
                .isEqualTo("YAPE");
    }
}
