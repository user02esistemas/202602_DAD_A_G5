package pe.fotoarte;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pe.fotoarte.security.JwtService;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ReservaApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    private ReservaFixture f;

    @BeforeEach
    void preparar() throws Exception {
        f = new ReservaFixture(mvc, json, db, jwt);
        f.abrirCaja(0);
    }

    @Test
    void reservaParcialCreaSesionConfirmadaVentaYCuenta() throws Exception {
        var alta = f.crear(f.datos());
        assertThat(alta.resultado().path("saldo").asInt()).isEqualTo(50);
        assertThat(alta.resultado().path("abono").asInt()).isEqualTo(50);
        assertThat(alta.resultado().path("total").asInt()).isEqualTo(100);
        assertThat(alta.resultado().path("credenciales").path("clave").asText()).isNotBlank();
        assertThat(db.queryForMap("""
            SELECT s.estado, s.fotografo_id, s.venta_id, v.modalidad_pago
            FROM sesiones s JOIN ventas v ON v.id = s.venta_id WHERE s.id = ?
            """, alta.id())).containsEntry("estado", "CONFIRMADA").containsEntry("fotografo_id", f.fotografo.id())
                .containsEntry("venta_id", alta.venta()).containsEntry("modalidad_pago", "DOS");
        mvc.perform(get(f.galeria(alta)).header("Authorization", f.tokenCliente(alta)))
                .andExpect(status().isOk());
        Map<String, Object> segunda = f.datos();
        segunda.remove("cliente");
        segunda.put("clienteId", alta.resultado().path("galeria").path("clienteId").asLong());
        segunda.put("hora", "14:00");
        assertThat(f.crear(segunda).resultado().path("credenciales").isNull()).isTrue();
    }

    @Test
    void rechazaValidacionesSinGuardarClienteCuentaSesionNiVenta() throws Exception {
        rechazar("abono", 49.99);
        rechazar("abono", 100.01);
        rechazar("fecha", LocalDate.now(ZoneId.of("America/Lima")).minusDays(1).toString());
        rechazar("destino", "DOMICILIO");
        rechazar("metodo", "YAPE");
        try {
            db.update("INSERT INTO feriados (fecha, tipo, nombre) VALUES (?, 'BLOQUEO', 'Reserva de prueba')", f.fecha);
            rechazar("fecha", f.fecha.toString());
        } finally {
            db.update("DELETE FROM feriados WHERE fecha = ? AND nombre = 'Reserva de prueba'", f.fecha);
        }
    }

    @Test
    void dosReservasSimultaneasParaElMismoFotografoSoloGuardanUna() throws Exception {
        Map<String, Object> primera = f.datos();
        Map<String, Object> segunda = f.datos();
        var antes = f.conteos();
        CountDownLatch listas = new CountDownLatch(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> reservarJuntas(primera, listas));
            var b = pool.submit(() -> reservarJuntas(segunda, listas));
            assertThat(List.of(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 409);
        }
        assertThat(f.conteos()).isEqualTo(List.of(antes.get(0) + 1, antes.get(1) + 1, antes.get(2) + 1,
                antes.get(3) + 1, antes.get(4) + 1, antes.get(5) + 2));
    }

    @Test
    void requiereAmbosPermisos() throws Exception {
        for (String permiso : List.of("pedidos.gestionar", "ventas.gestionar")) {
            var cuenta = f.cuentaConPermiso(permiso);
            f.enviar(post("/api/galerias/reservas"), cuenta.token(), f.datos()).andExpect(status().isForbidden());
        }
    }

    @Test
    void reservaPagadaAlCrearPasaDirectamenteAPagadaAlEnviar() throws Exception {
        var datos = f.datos();
        datos.put("abono", 100);
        var alta = f.crear(datos);
        assertThat(db.queryForObject("SELECT modalidad_pago FROM ventas WHERE id = ?", String.class, alta.venta()))
                .isEqualTo("UNICO");
        f.seleccionarYEnviar(alta).andExpect(jsonPath("$.estado").value("PAGADA"));
    }

    @Test
    void cobrarDesdeGaleriaExigeSaldoExactoYReutilizaLaVenta() throws Exception {
        var alta = f.crear(f.datos());
        f.seleccionarYEnviar(alta).andExpect(jsonPath("$.estado").value("ENVIADA"));
        for (int total : List.of(49, 51)) {
            f.enviar(post(f.galeria(alta) + "/cobrar"), f.estudio.token(), Map.of("total", total, "metodo", "EFECTIVO"))
                    .andExpect(status().isConflict());
        }
        f.enviar(post(f.galeria(alta) + "/cobrar"), f.estudio.token(), Map.of("total", 50, "metodo", "EFECTIVO"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("PAGADA"));
        f.verificarVentaPagada(alta);
    }

    @Test
    void pagarElSaldoDesdeVentasTambienActualizaLaGaleria() throws Exception {
        var alta = f.crear(f.datos());
        f.seleccionarYEnviar(alta).andExpect(jsonPath("$.estado").value("ENVIADA"));
        f.enviar(post("/api/ventas/{id}/pagos", alta.venta()), f.estudio.token(),
                Map.of("fecha", f.fecha.toString(), "monto", 50, "metodo", "EFECTIVO"))
                .andExpect(status().isOk());
        mvc.perform(get(f.galeria(alta)).header("Authorization", f.estudio.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("PAGADA"));
        f.verificarVentaPagada(alta);
    }

    private void rechazar(String campo, Object valor) throws Exception {
        var datos = f.datos();
        datos.put(campo, valor);
        var antes = f.conteos();
        f.enviar(post("/api/galerias/reservas"), f.estudio.token(), datos).andExpect(status().isBadRequest());
        assertThat(f.conteos()).isEqualTo(antes);
    }

    private int reservarJuntas(Map<String, Object> datos, CountDownLatch listas) throws Exception {
        listas.countDown();
        assertThat(listas.await(10, TimeUnit.SECONDS)).isTrue();
        return f.enviar(post("/api/galerias/reservas"), f.estudio.token(), datos).andReturn().getResponse().getStatus();
    }
}

final class ReservaFixture {
    record Cuenta(long id, String token) {}
    record Alta(long id, long venta, JsonNode resultado) {}

    final Cuenta estudio;
    final Cuenta fotografo;
    final LocalDate fecha;
    private final long paquete;
    private final MockMvc mvc;
    private final ObjectMapper json;
    private final JdbcTemplate db;
    private final JwtService jwt;

    ReservaFixture(MockMvc mvc, ObjectMapper json, JdbcTemplate db, JwtService jwt) {
        this.mvc = mvc;
        this.json = json;
        this.db = db;
        this.jwt = jwt;
        estudio = cuenta("administrador");
        fotografo = cuenta("fotógrafo");
        fecha = LocalDate.now(ZoneId.of("America/Lima")).plusYears(2).plusDays(fotografo.id());
        paquete = db.queryForObject("INSERT INTO paquetes (nombre, precio) VALUES (?, 100) RETURNING id",
                Long.class, "Reserva " + UUID.randomUUID());
    }

    Cuenta cuenta(String rol) {
        String usuario = "r" + UUID.randomUUID().toString().replace("-", "");
        String correo = usuario + "@example.test";
        long id = db.queryForObject("""
            INSERT INTO usuarios (nombre, usuario, email, password, rol_id)
            SELECT 'Pruebas de reserva', ?, ?, '', id FROM roles WHERE nombre = ? RETURNING id
            """, Long.class, usuario, correo, rol);
        return new Cuenta(id, "Bearer " + jwt.generar(correo, usuario, rol));
    }

    Cuenta cuentaConPermiso(String permiso) {
        String rol = "reserva-" + UUID.randomUUID();
        long id = db.queryForObject("INSERT INTO roles (nombre) VALUES (?) RETURNING id", Long.class, rol);
        db.update("INSERT INTO roles_permisos (rol_id, permiso_id) SELECT ?, id FROM permisos WHERE codigo = ?", id, permiso);
        return cuenta(rol);
    }

    void cerrarCajaSiAbierta() throws Exception {
        cerrarCajaSiAbierta(mvc, json, db, estudio.token());
    }

    static void cerrarCajaSiAbierta(MockMvc mvc, ObjectMapper json, JdbcTemplate db, String token) throws Exception {
        if (Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM caja_turnos WHERE cerrado_en IS NULL)", Boolean.class))) {
            mvc.perform(post("/api/caja/cerrar").header("Authorization", token)
                            .contentType(APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("contado", 0, "nota", "Fin de prueba"))))
                    .andExpect(status().isOk());
        }
    }

    void abrirCaja(int monto) throws Exception {
        cerrarCajaSiAbierta();
        enviar(post("/api/caja/abrir"), estudio.token(), Map.of("montoInicial", monto)).andExpect(status().isOk());
    }

    Map<String, Object> datos() {
        Map<String, Object> datos = new LinkedHashMap<>();
        datos.put("cliente", Map.of("nombre", "Cliente " + UUID.randomUUID(), "telefono", "900000001", "email", UUID.randomUUID() + "@example.test"));
        datos.put("tipo", "paquetes");
        datos.put("itemId", paquete);
        datos.put("fecha", fecha.toString());
        datos.put("hora", "10:00");
        datos.put("minutos", 60);
        datos.put("personas", 2);
        datos.put("destino", "ESTUDIO");
        datos.put("limite", 1);
        datos.put("total", 100);
        datos.put("abono", 50);
        datos.put("metodo", "EFECTIVO");
        datos.put("fotografoId", fotografo.id());
        return datos;
    }

    Alta crear(Map<String, Object> datos) throws Exception {
        JsonNode resultado = cuerpo(enviar(post("/api/galerias/reservas"), estudio.token(), datos)
                .andExpect(status().isCreated()));
        long id = resultado.path("galeria").path("id").asLong();
        long venta = db.queryForObject("SELECT venta_id FROM sesiones WHERE id = ?", Long.class, id);
        return new Alta(id, venta, resultado);
    }

    String tokenCliente(Alta alta) throws Exception {
        var credencial = alta.resultado().path("credenciales");
        var login = cuerpo(enviar(post("/api/auth/login"), null,
                Map.of("usuario", credencial.path("usuario").asText(), "password", credencial.path("clave").asText()))
                .andExpect(status().isOk()));
        return "Bearer " + login.path("token").asText();
    }

    ResultActions seleccionarYEnviar(Alta alta) throws Exception {
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(80, 60, BufferedImage.TYPE_INT_RGB), "png", png);
        mvc.perform(multipart(galeria(alta) + "/fotos").file(new MockMultipartFile("fotos", "foto.png",
                        "image/png", png.toByteArray())).header("Authorization", estudio.token()))
                .andExpect(status().isCreated());
        mvc.perform(post(galeria(alta) + "/entregar").header("Authorization", estudio.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ABIERTA"));
        long foto = cuerpo(mvc.perform(get(galeria(alta) + "/fotos").header("Authorization", estudio.token()))
                .andExpect(status().isOk())).get(0).path("id").asLong();
        String cliente = tokenCliente(alta);
        enviar(put(galeria(alta) + "/fotos/" + foto + "/favorita"), cliente, Map.of("favorita", true))
                .andExpect(status().isOk());
        mvc.perform(post(galeria(alta) + "/enviar").header("Authorization", cliente))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EDICION"));
        mvc.perform(multipart(galeria(alta) + "/fotos")
                        .file(new MockMultipartFile("fotos", "editada.png", "image/png", png.toByteArray()))
                        .header("Authorization", estudio.token()))
                .andExpect(status().isCreated());
        return mvc.perform(post(galeria(alta) + "/publicar").header("Authorization", estudio.token()))
                .andExpect(status().isOk());
    }

    void verificarVentaPagada(Alta alta) throws Exception {
        assertThat(db.queryForObject("""
            SELECT COUNT(*) FROM ventas WHERE cliente_id =
                (SELECT cliente_id FROM sesiones WHERE id = ?)
            """, Integer.class, alta.id())).isEqualTo(1);
        mvc.perform(get("/api/ventas/{id}", alta.venta()).header("Authorization", estudio.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.saldo").value(0))
                .andExpect(jsonPath("$.pagos.length()").value(2));
    }

    List<Long> conteos() {
        return List.of("clientes", "usuarios", "sesiones", "ventas", "venta_pagos", "venta_cuotas").stream()
                .map(tabla -> db.queryForObject("SELECT COUNT(*) FROM " + tabla, Long.class)).toList();
    }

    String galeria(Alta alta) {
        return "/api/galerias/" + alta.id();
    }

    ResultActions enviar(MockHttpServletRequestBuilder req, String token, Object datos) throws Exception {
        if (token != null) req.header("Authorization", token);
        return mvc.perform(req.contentType(APPLICATION_JSON).content(json.writeValueAsBytes(datos)));
    }

    JsonNode cuerpo(ResultActions respuesta) throws Exception {
        return json.readTree(respuesta.andReturn().getResponse().getContentAsByteArray());
    }
}
