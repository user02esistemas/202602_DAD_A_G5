package pe.fotoarte;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import pe.fotoarte.security.JwtService;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class CajaApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;

    @Test
    void cajaAgrupaPagosDeLaFechaYSeparaLaSeleccionEnviadaDeVentas() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.abrirCaja(0);
        var datos = f.datos();
        datos.put("total", 198.50);
        datos.put("abono", 100);
        var enviada = f.crear(datos);
        datos = f.datos();
        datos.put("hora", "14:00");
        var abierta = f.crear(datos);
        f.seleccionarYEnviar(enviada).andExpect(jsonPath("$.estado").value("ENVIADA"));

        // Fija el día contable para aislar el escenario de otras pruebas.
        db.update("UPDATE venta_pagos SET fecha = ? WHERE venta_id IN (?, ?)", f.fecha, enviada.venta(), abierta.venta());
        var respuesta = mvc.perform(get("/api/caja").param("fecha", f.fecha.toString())
                        .header("Authorization", f.estudio.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fecha").value(f.fecha.toString()))
                .andExpect(jsonPath("$.total").value(150))
                .andExpect(jsonPath("$.metodos[0].metodo").value("EFECTIVO"))
                .andExpect(jsonPath("$.metodos[0].cantidad").value(2))
                .andExpect(jsonPath("$.metodos[0].total").value(150))
                .andExpect(jsonPath("$.pagos.length()").value(2));
        JsonNode caja = f.cuerpo(respuesta);
        assertThat(caja.path("fotos").isArray()).isTrue();
        assertThat(caja.path("fotos")).anySatisfy(foto -> {
            assertThat(foto.path("id").asLong()).isEqualTo(enviada.id());
            assertThat(foto.path("saldo").asDouble()).isEqualTo(98.50);
        });
        assertThat(caja.path("ventas").isArray()).isTrue();
        assertThat(caja.path("ventas")).anySatisfy(venta ->
                assertThat(venta.path("id").asLong(venta.path("ventaId").asLong())).isEqualTo(abierta.venta()));
        assertThat(caja.path("ventas")).noneSatisfy(venta ->
                assertThat(venta.path("id").asLong(venta.path("ventaId").asLong())).isEqualTo(enviada.venta()));
    }

    @Test
    void cajaRequiereGestionarVentas() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        mvc.perform(get("/api/caja").param("fecha", f.fecha.toString())
                        .header("Authorization", f.fotografo.token()))
                .andExpect(status().isForbidden());
        f.enviar(post("/api/caja/abrir"), f.fotografo.token(), Map.of("montoInicial", 0))
                .andExpect(status().isForbidden());
        f.enviar(post("/api/caja/movimientos"), f.fotografo.token(),
                Map.of("tipo", "INGRESO", "concepto", "Prueba", "monto", 1)).andExpect(status().isForbidden());
        f.enviar(post("/api/caja/cerrar"), f.fotografo.token(), Map.of("contado", 0))
                .andExpect(status().isForbidden());
    }

    @Test
    void dobleAperturaSimultaneaDejaUnSoloTurno() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.cerrarCajaSiAbierta();
        Callable<Integer> abrir = () -> f.enviar(post("/api/caja/abrir"), f.estudio.token(), Map.of("montoInicial", 10))
                .andReturn().getResponse().getStatus();
        assertThat(simultaneas(abrir, abrir)).containsExactlyInAnyOrder(200, 409);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM caja_turnos WHERE cerrado_en IS NULL", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void calculaCuadreYRegistraDiferenciaSoloConNota() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.abrirCaja(20);
        var alta = f.crear(f.datos());
        f.enviar(post("/api/caja/movimientos"), f.estudio.token(),
                Map.of("tipo", "INGRESO", "concepto", "Cambio", "monto", 10)).andExpect(status().isOk());
        f.enviar(post("/api/caja/movimientos"), f.estudio.token(),
                Map.of("tipo", "GASTO", "concepto", "Material", "monto", 5)).andExpect(status().isOk())
                .andExpect(jsonPath("$.turno.efectivo").value(50)).andExpect(jsonPath("$.turno.esperado").value(75))
                .andExpect(jsonPath("$.turno.movimientos.length()").value(2));
        f.enviar(post("/api/caja/movimientos"), f.estudio.token(),
                Map.of("tipo", "GASTO", "concepto", "Exceso", "monto", 76))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("No hay tanto efectivo en caja"));
        f.enviar(post("/api/caja/cerrar"), f.estudio.token(), Map.of("contado", 74))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("Explica la diferencia"));
        f.enviar(post("/api/caja/cerrar"), f.estudio.token(), Map.of("contado", 74, "nota", "Falta un sol"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.turno").isEmpty())
                .andExpect(jsonPath("$.cierres[0].esperado").value(75))
                .andExpect(jsonPath("$.cierres[0].diferencia").value(-1));
        // Una venta cobrada no se puede borrar.
        mvc.perform(delete("/api/ventas/{id}", alta.venta()).header("Authorization", f.estudio.token()))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/caja").header("Authorization", f.estudio.token()))
                .andExpect(jsonPath("$.cierres[0].esperado").value(75));
    }

    @Test
    void rechazaEfectivoSinCajaEnLosCuatroCaminosSinGuardarCambios() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.cerrarCajaSiAbierta();
        var conTarjeta = f.datos();
        conTarjeta.put("metodo", "TRANSFERENCIA");
        conTarjeta.put("comprobante", "data:image/png;base64,YQ==");
        var alta = f.crear(conTarjeta);
        long cliente = alta.resultado().path("galeria").path("clienteId").asLong();
        f.seleccionarYEnviar(alta).andExpect(jsonPath("$.estado").value("ENVIADA"));
        var antes = f.conteos();
        String error = "Abre la caja antes de cobrar en efectivo";
        f.enviar(post("/api/ventas"), f.estudio.token(), Map.of("clienteId", cliente, "total", 100,
                        "modalidadPago", "DOS", "abonoInicial", 50,
                        "fechaEntrega", LocalDate.now().plusDays(30).toString()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value(error));
        f.enviar(post("/api/ventas/{id}/pagos", alta.venta()), f.estudio.token(),
                        Map.of("fecha", LocalDate.now().toString(), "monto", 50, "metodo", "EFECTIVO"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value(error));
        f.enviar(post(f.galeria(alta) + "/cobrar"), f.estudio.token(), Map.of("total", 50, "metodo", "EFECTIVO"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value(error));
        var otraHora = f.datos();
        otraHora.put("hora", "14:00");
        f.enviar(post("/api/galerias/reservas"), f.estudio.token(), otraHora)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value(error));
        f.enviar(post("/api/caja/movimientos"), f.estudio.token(),
                Map.of("tipo", "INGRESO", "concepto", "Prueba", "monto", 1))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("Abre la caja primero"));
        assertThat(f.conteos()).isEqualTo(antes);
        assertThat(db.queryForObject("SELECT turno_id FROM venta_pagos WHERE venta_id = ?", Long.class, alta.venta()))
                .isNull();
        mvc.perform(get("/api/ventas/{id}", alta.venta()).header("Authorization", f.estudio.token()))
                .andExpect(jsonPath("$.saldo").value(50));
    }

    @Test
    void noBorraVentaCobradaYCierraSinNotaSiCuadra() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.abrirCaja(20);
        var alta = f.crear(f.datos());
        mvc.perform(delete("/api/ventas/{id}", alta.venta()).header("Authorization", f.estudio.token()))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/caja").header("Authorization", f.estudio.token()))
                .andExpect(jsonPath("$.turno.esperado").value(70));
        f.enviar(post("/api/caja/cerrar"), f.estudio.token(), Map.of("contado", 70)).andExpect(status().isOk())
                .andExpect(jsonPath("$.cierres[0].diferencia").value(0));
    }

    @Test
    void cobroYCierreSimultaneosConservanElCuadreDelTurno() throws Exception {
        var f = new ReservaFixture(mvc, json, db, jwt);
        f.abrirCaja(20);
        var datos = f.datos();
        datos.put("metodo", "TRANSFERENCIA");
        datos.put("comprobante", "data:image/png;base64,YQ==");
        var alta = f.crear(datos);
        var estados = simultaneas(
                () -> f.enviar(post("/api/ventas/{id}/pagos", alta.venta()), f.estudio.token(),
                        Map.of("fecha", LocalDate.now().toString(), "monto", 50, "metodo", "EFECTIVO"))
                        .andReturn().getResponse().getStatus(),
                () -> f.enviar(post("/api/caja/cerrar"), f.estudio.token(), Map.of("contado", 20, "nota", "Prueba concurrente"))
                        .andReturn().getResponse().getStatus());
        assertThat(estados.getLast()).isEqualTo(200);
        assertThat(estados.getFirst()).isIn(200, 409);
        int esperado = estados.getFirst() == 200 ? 70 : 20;
        mvc.perform(get("/api/caja").header("Authorization", f.estudio.token()))
                .andExpect(jsonPath("$.cierres[0].esperado").value(esperado));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM venta_pagos WHERE venta_id = ? AND metodo = 'EFECTIVO'",
                Integer.class, alta.venta())).isEqualTo(estados.getFirst() == 200 ? 1 : 0);
    }

    private List<Integer> simultaneas(Callable<Integer> una, Callable<Integer> otra) throws Exception {
        CountDownLatch listas = new CountDownLatch(2);
        try (var ejecutor = Executors.newFixedThreadPool(2)) {
            var primera = ejecutor.submit(() -> ejecutarJuntas(una, listas));
            var segunda = ejecutor.submit(() -> ejecutarJuntas(otra, listas));
            return List.of(primera.get(15, TimeUnit.SECONDS), segunda.get(15, TimeUnit.SECONDS));
        }
    }

    private int ejecutarJuntas(Callable<Integer> peticion, CountDownLatch listas) throws Exception {
        listas.countDown();
        assertThat(listas.await(10, TimeUnit.SECONDS)).isTrue();
        return peticion.call();
    }
}
