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
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class GaleriasApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;

    private String estudio;
    private Galeria galeria;

    private record Galeria(long id, long cliente, String token, String usuario, String clave) {}
    @FunctionalInterface
    private interface Peticion { ResultActions ejecutar() throws Exception; }

    @BeforeEach
    void preparar() throws Exception {
        String usuario = "g" + UUID.randomUUID().toString().replace("-", "");
        String correo = usuario + "@example.test";
        db.update("""
            INSERT INTO usuarios (nombre, usuario, email, password, rol_id)
            SELECT 'Estudio de prueba', ?, ?, '', id FROM roles WHERE nombre = 'administrador'
            """, usuario, correo);
        estudio = "Bearer " + jwt.generar(correo, "Estudio de prueba", "administrador");
        galeria = crear();
    }

    @Test
    void altaEnUnPasoYLoginConLasCredencialesEntregadas() throws Exception {
        assertThat(galeria.clave()).matches("[A-Za-z2-9]{5}(?:-[A-Za-z2-9]{5}){2}").doesNotContain("O", "I", "l");
        String hash = db.queryForObject("SELECT password FROM usuarios WHERE usuario = ?", String.class, galeria.usuario());
        assertThat(hash).startsWith("$2").isNotEqualTo(galeria.clave());
        mvc.perform(get("/api/galerias/mias").header("Authorization", galeria.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(galeria.id()))
                .andExpect(jsonPath("$[0].estado").value("TOMA"))
                .andExpect(jsonPath("$[0].inicio").isNotEmpty())
                .andExpect(jsonPath("$[0].telefono").doesNotExist())
                .andExpect(jsonPath("$[0].usuario").doesNotExist())
                .andExpect(jsonPath("$[0].cobrado").doesNotExist());
    }

    @Test
    void unaGaleriaAjenaDevuelve404EnLasRutasDelCliente() throws Exception {
        Galeria ajena = crear();
        long foto = subir("foto.png");
        for (String sufijo : List.of("", "/fotos", "/fotos/" + foto + "/miniatura", "/fotos/" + foto + "/vista")) {
            mvc.perform(get(ruta(sufijo)).header("Authorization", ajena.token()))
                    .andExpect(status().isNotFound()).andExpect(jsonPath("$.error").isString());
        }
        favorita(foto, ajena.token()).andExpect(status().isNotFound());
        mvc.perform(post(ruta("/enviar")).header("Authorization", ajena.token()))
                .andExpect(status().isNotFound());
    }

    @Test
    void favoritasSimultaneasRespetanElLimite() throws Exception {
        long una = subir("primera.png");
        long otra = subir("segunda.png");
        accion("/entregar", estudio).andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ABIERTA"));
        assertThat(simultaneas(() -> favorita(una, galeria.token()), () -> favorita(otra, galeria.token())))
                .containsExactlyInAnyOrder(200, 409);
        mvc.perform(get(ruta("")).header("Authorization", galeria.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.favoritas").value(1));
    }

    @Test
    void enviarBloqueaYReabrirConservaLaFavorita() throws Exception {
        long foto = subir("foto.png");
        accion("/enviar", galeria.token()).andExpect(status().isConflict());
        accion("/entregar", estudio).andExpect(status().isOk());
        favorita(foto, galeria.token()).andExpect(status().isOk());
        accion("/enviar", galeria.token()).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EDICION"));
        favorita(foto, galeria.token()).andExpect(status().isConflict());
        mvc.perform(multipart(ruta("/fotos")).file(imagen("cliente.png"))
                        .header("Authorization", galeria.token()))
                .andExpect(status().isForbidden());
        accion("/publicar", estudio).andExpect(status().isConflict());
        enviar(post(ruta("/reabrir")), estudio, Map.of("nota", "Revisar selección"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ABIERTA"))
                .andExpect(jsonPath("$.favoritas").value(1))
                .andExpect(jsonPath("$.eventos[*].nota", org.hamcrest.Matchers.hasItem("Revisar selección")));
        accion("/enviar", galeria.token()).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EDICION"));
    }

    @Test
    void dobleClicRegistraUnaSolaVentaYSoloSeImprimeTrasPagar() throws Exception {
        accion("/impresa", estudio).andExpect(status().isConflict());
        long foto = subir("foto.png");
        accion("/entregar", estudio).andExpect(status().isOk());
        favorita(foto, galeria.token()).andExpect(status().isOk());
        accion("/enviar", galeria.token()).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EDICION"));
        carga(imagen("editada.png")).andExpect(status().isCreated());
        accion("/publicar", estudio).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ENVIADA"));
        accion("/impresa", estudio).andExpect(status().isConflict());

        ReservaFixture.cerrarCajaSiAbierta(mvc, json, db, estudio);
        enviar(post("/api/caja/abrir"), estudio, Map.of("montoInicial", 0)).andExpect(status().isOk());
        Peticion cobrar = () -> enviar(post(ruta("/cobrar")), estudio, Map.of("total", 17.50, "metodo", "EFECTIVO"));
        assertThat(simultaneas(cobrar, cobrar)).containsExactlyInAnyOrder(200, 409);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM ventas WHERE cliente_id = ?", Integer.class, galeria.cliente()))
                .isEqualTo(1);
        long idVenta = db.queryForObject("SELECT venta_impresion_id FROM sesiones WHERE id = ?", Long.class, galeria.id());
        mvc.perform(get("/api/ventas/{id}", idVenta).header("Authorization", estudio))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(17.50))
                .andExpect(jsonPath("$.saldo").value(0)).andExpect(jsonPath("$.pagos.length()").value(1));
        accion("/impresa", estudio).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("IMPRESA"));
    }

    @Test
    void unArchivoInvalidoNoSeGuardaComoFoto() throws Exception {
        carga(new MockMultipartFile("fotos", "falsa.png", "image/png", new byte[]{1, 2, 3}))
                .andExpect(status().isBadRequest());
        mvc.perform(get(ruta("/fotos")).header("Authorization", estudio))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void zipSoloParaEstudioContieneLosOriginalesDeLasFavoritas() throws Exception {
        byte[] original = imagen("elegida.png").getBytes();
        long elegida = subir("elegida.png");
        subir("otra.png");
        accion("/entregar", estudio).andExpect(status().isOk());
        favorita(elegida, galeria.token()).andExpect(status().isOk());
        mvc.perform(get(ruta("/favoritas.zip")).header("Authorization", galeria.token()))
                .andExpect(status().isForbidden());
        mvc.perform(get(ruta("/fotos/" + elegida + "/original")).header("Authorization", galeria.token()))
                .andExpect(status().isForbidden());
        byte[] zip = mvc.perform(get(ruta("/favoritas.zip")).header("Authorization", estudio))
                .andExpect(status().isOk()).andExpect(content().contentType("application/zip"))
                .andReturn().getResponse().getContentAsByteArray();
        try (ZipInputStream entradas = new ZipInputStream(new ByteArrayInputStream(zip))) {
            assertThat(entradas.getNextEntry().getName()).matches("\\d+.*elegida\\.png");
            assertThat(entradas.readAllBytes()).isEqualTo(original);
            assertThat(entradas.getNextEntry()).isNull();
        }
    }

    @Test
    void exigeCorreoValidoYTelefonoEnClientesYGalerias() throws Exception {
        for (String campo : List.of("email", "telefono")) {
            var datos = new java.util.HashMap<String, Object>(Map.of("nombre", "Contacto de prueba",
                    "documentoTipo", "DNI", "documentoNumero", "98325671", "tipo", "PARTICULAR",
                    "email", "contacto@example.test", "telefono", "900000001"));
            datos.remove(campo);
            validarContacto(datos, campo.equals("email") ? "El correo es obligatorio" : "El teléfono es obligatorio");
        }
        validarContacto(Map.of("nombre", "Contacto de prueba", "documentoTipo", "DNI",
                "documentoNumero", "98325671", "tipo", "PARTICULAR", "telefono", "900000001",
                "email", "correo-invalido"), "El correo no es válido");
    }

    @Test
    void completaContactoDeFichaPreviaYLoUsaEnLaCuenta() throws Exception {
        String documento = Integer.toString(java.util.concurrent.ThreadLocalRandom.current().nextInt(10000000, 99999999));
        long id = db.queryForObject("""
            INSERT INTO clientes (nombre, documento_tipo, documento_numero, telefono)
            VALUES ('Contacto previo', 'DNI', ?, '') RETURNING id
            """, Long.class, documento);
        String correo = "contacto-" + documento + "@example.test";
        JsonNode alta = cuerpo(enviar(post("/api/galerias"), estudio, Map.of("cliente", Map.of(
                "nombre", "Contacto previo", "documentoNumero", documento, "telefono", "910000001",
                "email", correo))).andExpect(status().isCreated()));
        assertThat(alta.path("galeria").path("clienteId").asLong()).isEqualTo(id);
        assertThat(db.queryForMap("SELECT email, telefono FROM clientes WHERE id = ?", id))
                .containsEntry("email", correo).containsEntry("telefono", "910000001");
        assertThat(db.queryForMap("""
            SELECT u.email, u.telefono FROM usuarios u JOIN clientes c ON c.usuario_id = u.id WHERE c.id = ?
            """, id)).containsEntry("email", correo).containsEntry("telefono", "910000001");
        enviar(post("/api/auth/login"), null, Map.of("usuario", correo,
                "password", alta.path("credenciales").path("clave").asText())).andExpect(status().isOk());
    }

    private void validarContacto(Map<String, Object> datos, String error) throws Exception {
        enviar(post("/api/clientes"), estudio, datos).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(error));
        enviar(post("/api/galerias"), estudio, Map.of("cliente", datos)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(error));
    }

    @Test
    void cadaSeleccionRequiereSusEditadasYConservaLasAnteriores() throws Exception {
        long toma = subir("toma.png");
        long antigua = db.queryForObject("""
            INSERT INTO galeria_fotos (sesion_id, nombre, archivo, orden, etapa)
            VALUES (?, 'anterior.jpg', 'archivo-previo.jpg', 10, 'EDICION') RETURNING id
            """, Long.class, galeria.id());
        accion("/entregar", estudio).andExpect(status().isOk());
        favorita(toma, galeria.token()).andExpect(status().isOk());
        accion("/enviar", galeria.token()).andExpect(status().isOk());

        mvc.perform(get(ruta("")).header("Authorization", estudio))
                .andExpect(jsonPath("$.totalEditadas").value(0));
        mvc.perform(get(ruta("/fotos/" + antigua + "/original")).header("Authorization", estudio))
                .andExpect(status().isNotFound());
        accion("/publicar", estudio).andExpect(status().isConflict());

        long primeraEdicion = subir("primera-edicion.png");
        mvc.perform(get(ruta("")).header("Authorization", estudio))
                .andExpect(jsonPath("$.totalEditadas").value(1));
        enviar(post(ruta("/reabrir")), estudio, Map.of()).andExpect(status().isOk());
        accion("/enviar", galeria.token()).andExpect(status().isOk());
        accion("/publicar", estudio).andExpect(status().isConflict());
        mvc.perform(get(ruta("/fotos/" + primeraEdicion + "/miniatura")).header("Authorization", estudio))
                .andExpect(status().isNotFound());

        long editadaVigente = subir("edicion-vigente.png");
        accion("/publicar", estudio).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ENVIADA"));
        mvc.perform(get(ruta("/fotos")).header("Authorization", galeria.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].etapa").value("TOMA"));
        JsonNode altaVenta = cuerpo(enviar(post("/api/ventas"), estudio, Map.of(
                        "clienteId", galeria.cliente(), "total", 17.50, "modalidadPago", "DOS",
                        "abonoInicial", 8.75, "metodoPagoInicial", "TRANSFERENCIA",
                        "comprobanteInicial", "data:image/png;base64,YQ==", "participantes", 1,
                        "fechaEntrega", java.time.LocalDate.now().plusDays(30).toString()))
                .andExpect(status().isCreated()));
        long venta = altaVenta.path("id").asLong();
        db.update("UPDATE sesiones SET venta_id = ? WHERE id = ?", venta, galeria.id());
        enviar(post(ruta("/cobrar")), estudio, Map.of("total", 8.75, "metodo", "TRANSFERENCIA",
                        "comprobante", "data:image/png;base64,YQ=="))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("PAGADA"));
        mvc.perform(get(ruta("/fotos")).header("Authorization", galeria.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[1].id").value(editadaVigente));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM galeria_fotos WHERE sesion_id = ?", Integer.class,
                galeria.id())).isEqualTo(4);
    }

    private Galeria crear() throws Exception {
        JsonNode alta = cuerpo(enviar(post("/api/galerias"), estudio,
                Map.of("cliente", Map.of("nombre", "Cliente " + UUID.randomUUID(), "telefono", "900000001", "email", UUID.randomUUID() + "@example.test"),
                        "asunto", "Impresión de prueba", "limite", 1)).andExpect(status().isCreated()));
        String usuario = alta.path("credenciales").path("usuario").asText();
        String clave = alta.path("credenciales").path("clave").asText();
        JsonNode login = cuerpo(enviar(post("/api/auth/login"), null, Map.of("usuario", usuario, "password", clave))
                .andExpect(status().isOk()));
        return new Galeria(alta.path("galeria").path("id").asLong(), alta.path("galeria").path("clienteId").asLong(),
                "Bearer " + login.path("token").asText(), usuario, clave);
    }

    private long subir(String nombre) throws Exception {
        carga(imagen(nombre)).andExpect(status().isCreated());
        return cuerpo(mvc.perform(get(ruta("/fotos")).header("Authorization", estudio)).andExpect(status().isOk()))
                .findValues("id").getLast().asLong();
    }

    private MockMultipartFile imagen(String nombre) throws Exception {
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(80, 60, BufferedImage.TYPE_INT_RGB), "png", png);
        return new MockMultipartFile("fotos", nombre, "image/png", png.toByteArray());
    }

    private ResultActions carga(MockMultipartFile archivo) throws Exception {
        return mvc.perform(multipart(ruta("/fotos")).file(archivo).header("Authorization", estudio));
    }

    private ResultActions favorita(long foto, String token) throws Exception {
        return enviar(put(ruta("/fotos/" + foto + "/favorita")), token, Map.of("favorita", true));
    }

    private ResultActions accion(String sufijo, String token) throws Exception {
        return mvc.perform(post(ruta(sufijo)).header("Authorization", token));
    }

    private ResultActions enviar(MockHttpServletRequestBuilder req, String token, Object datos) throws Exception {
        if (token != null) req.header("Authorization", token);
        return mvc.perform(req.contentType(APPLICATION_JSON).content(json.writeValueAsBytes(datos)));
    }

    private JsonNode cuerpo(ResultActions respuesta) throws Exception {
        return json.readTree(respuesta.andReturn().getResponse().getContentAsByteArray());
    }

    private String ruta(String sufijo) {
        return "/api/galerias/" + galeria.id() + sufijo;
    }

    private List<Integer> simultaneas(Peticion una, Peticion otra) throws Exception {
        CountDownLatch listas = new CountDownLatch(2);
        try (var ejecutor = Executors.newFixedThreadPool(2)) {
            var primera = ejecutor.submit(() -> concurrente(una, listas));
            var segunda = ejecutor.submit(() -> concurrente(otra, listas));
            return List.of(primera.get(15, TimeUnit.SECONDS), segunda.get(15, TimeUnit.SECONDS));
        }
    }

    private int concurrente(Peticion peticion, CountDownLatch listas) throws Exception {
        listas.countDown();
        assertThat(listas.await(10, TimeUnit.SECONDS)).isTrue();
        return peticion.ejecutar().andReturn().getResponse().getStatus();
    }
}
