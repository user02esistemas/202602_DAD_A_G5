package pe.fotoarte;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pe.fotoarte.service.PlanProduccion;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;

class PlanProduccionTest {
    @ParameterizedTest
    @CsvSource({
        "Retrato de graduación,true,false",
        "Foto grupal impresa,true,false",
        "Ficha con foto y copia digital,true,false",
        "Foto 10 × 15,true,false",
        "Cuadro familiar,true,true",
        "Cuadro 20 × 30,true,true",
        "Álbum de 30 fotos,true,true",
        "Marco de cortesía,false,true"
    })
    void preparaSoloLoQueRequiereElProducto(String nombre, boolean imprime, boolean arma) {
        var plan = PlanProduccion.producto(nombre);
        assertThat(plan.imprimir()).isEqualTo(imprime);
        assertThat(plan.armar()).isEqualTo(arma);
    }

    @Test
    void lasImpresionesPasanARevisionSinArmado() {
        assertThat(PlanProduccion.estados(true, false))
                .containsExactly("POR_IMPRIMIR", "EN_IMPRESION", "LISTO_REVISION");
    }

    @Test
    void elAlbumIndicaEncuadernadoYUnMarcoSueltoNoExigeImpresion() {
        assertThat(PlanProduccion.producto("Álbum de 30 fotos").proceso()).contains("encuadernado");
        assertThat(PlanProduccion.estados(false, true)).containsExactly("EN_ARMADO", "LISTO_REVISION");
    }

    @Test
    void elPaqueteMixtoConservaLosPasosDeAmbosProductos() {
        Map<String, Object> trabajo = new HashMap<>();
        PlanProduccion.completar(trabajo, List.of(
                Map.of("requiereImpresion", true, "requiereArmado", false),
                Map.of("requiereImpresion", false, "requiereArmado", true)));
        assertThat(trabajo.get("estadosProduccion"))
                .isEqualTo(List.of("POR_IMPRIMIR", "EN_IMPRESION", "EN_ARMADO", "LISTO_REVISION"));
    }

    @Test
    void losServiciosSinProductosNoGeneranProduccionFisica() {
        Map<String, Object> trabajo = new HashMap<>();
        PlanProduccion.completar(trabajo, List.of());
        assertThat(trabajo.get("conFisicas")).isEqualTo(false);
        assertThat(trabajo.get("estadosProduccion")).isEqualTo(List.of());
    }
}
