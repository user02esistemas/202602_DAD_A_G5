package pe.fotoarte;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import pe.fotoarte.security.JwtService;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class IdentificacionApiTest {
    private static final AtomicInteger LLAMADAS = new AtomicInteger();
    private static HttpServer falso;

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;

    @DynamicPropertySource
    static void proveedor(DynamicPropertyRegistry registro) throws IOException {
        falso = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        falso.createContext("/v1", intercambio -> {
            LLAMADAS.incrementAndGet();
            String ruta = intercambio.getRequestURI().toString();
            String cuerpo = switch (ruta) {
                case "/v1/reniec/dni?numero=80557882" ->
                        "{\"first_name\":\"Eva\",\"first_last_name\":\"Prueba\",\"second_last_name\":\"Loja\"}";
                case "/v1/reniec/dni?numero=80557886" ->
                        "{\"full_name\":\"Nombre completo\",\"first_name\":\"Otro nombre\"}";
                case "/v1/sunat/ruc?numero=20805578822" -> "{\"message\":\"ruc no valido\"}";
                case "/v1/sunat/ruc?numero=20805578821" ->
                        "{\"razon_social\":\"Tienda de prueba\",\"direccion\":\"Av. Prueba 1\"}";
                default -> "{\"error\":\"detalle privado del proveedor\"}";
            };
            int estado = switch (ruta) {
                case "/v1/reniec/dni?numero=80557882", "/v1/reniec/dni?numero=80557886",
                        "/v1/sunat/ruc?numero=20805578821" -> 200;
                case "/v1/sunat/ruc?numero=20805578822" -> 422;
                case "/v1/reniec/dni?numero=80557883" -> 401;
                case "/v1/reniec/dni?numero=80557884" -> 429;
                default -> 404;
            };
            if (!"Bearer clave-falsa".equals(intercambio.getRequestHeaders().getFirst("Authorization"))) estado = 403;
            byte[] datos = cuerpo.getBytes(StandardCharsets.UTF_8);
            intercambio.getResponseHeaders().set("Content-Type", "application/json");
            intercambio.sendResponseHeaders(estado, datos.length);
            try (var salida = intercambio.getResponseBody()) {
                salida.write(datos);
            }
        });
        falso.start();
        registro.add("decolecta.url", () -> "http://127.0.0.1:" + falso.getAddress().getPort() + "/v1");
        registro.add("decolecta.api-key", () -> "clave-falsa");
    }

    @AfterAll
    static void cerrar() {
        falso.stop(0);
    }

    private String vendedor;

    @BeforeEach
    void preparar() {
        vendedor = cuenta("vendedor");
    }

    @Test
    void localConEspaciosTienePrioridadYNoLlamaAlProveedor() throws Exception {
        String documento = Integer.toString(java.util.concurrent.ThreadLocalRandom.current().nextInt(81000000, 99999999));
        long id = db.queryForObject("""
            INSERT INTO clientes (nombre, documento_tipo, documento_numero, telefono, email)
            VALUES ('Ficha local', 'DNI', ?, '900000001', 'ficha@example.test') RETURNING id
            """, Long.class, documento.substring(0, 4) + " " + documento.substring(4));
        int antes = LLAMADAS.get();
        consultar(documento, vendedor).andExpect(status().isOk())
                .andExpect(jsonPath("$.origen").value("LOCAL")).andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.documentoNumero").value(documento))
                .andExpect(jsonPath("$.email").value("ficha@example.test"))
                .andExpect(jsonPath("$.telefono").value("900000001"))
                .andExpect(jsonPath("$.direccion").value(nullValue()));
        assertThat(LLAMADAS.get()).isEqualTo(antes);
    }

    @Test
    void reniecYSunatDevuelvenElContratoSinCamposExternos() throws Exception {
        consultar("80557882", vendedor).andExpect(status().isOk())
                .andExpect(jsonPath("$.origen").value("RENIEC")).andExpect(jsonPath("$.documentoTipo").value("DNI"))
                .andExpect(jsonPath("$.nombre").value("Eva Prueba Loja"))
                .andExpect(jsonPath("$.id").value(nullValue())).andExpect(jsonPath("$.first_name").doesNotExist());
        consultar("80557886", vendedor).andExpect(status().isOk())
                .andExpect(jsonPath("$.nombre").value("Nombre completo"));
        consultar("20805578821", vendedor).andExpect(status().isOk())
                .andExpect(jsonPath("$.origen").value("SUNAT")).andExpect(jsonPath("$.documentoTipo").value("RUC"))
                .andExpect(jsonPath("$.nombre").value("Tienda de prueba"))
                .andExpect(jsonPath("$.direccion").value("Av. Prueba 1"));
    }

    @Test
    void permisosYErroresDeProveedorSonSeguros() throws Exception {
        int antes = LLAMADAS.get();
        consultar("80557882", cuenta("cliente")).andExpect(status().isForbidden());
        consultar("abc80557882", vendedor).andExpect(status().isBadRequest());
        assertThat(LLAMADAS.get()).isEqualTo(antes);
        consultar("80557885", vendedor).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("No se encontró ese DNI"));
        consultar("20805578822", vendedor).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("No se encontró ese RUC"));
        consultar("80557883", vendedor).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").value("No se pudo consultar RENIEC. Escribe los datos a mano."));
        consultar("80557884", vendedor).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").value("No se pudo consultar RENIEC. Escribe los datos a mano."));
    }

    @Test
    void altaYEdicionRechazanDocumentosActivosDuplicados() throws Exception {
        String numero = Integer.toString(java.util.concurrent.ThreadLocalRandom.current().nextInt(61000000, 81000000));
        long existente = db.queryForObject("""
            INSERT INTO clientes (nombre, documento_numero) VALUES ('Original', ?) RETURNING id
            """, Long.class, numero.substring(0, 2) + " " + numero.substring(2));
        long otro = db.queryForObject("INSERT INTO clientes (nombre) VALUES ('Otro') RETURNING id", Long.class);
        String admin = cuenta("administrador");
        byte[] datos = json.writeValueAsBytes(Map.of("nombre", "Nuevo cliente de prueba " + UUID.randomUUID(), "tipo", "PARTICULAR",
                "documentoTipo", "DNI", "documentoNumero", numero, "telefono", "900000001",
                "email", "ficha@example.test"));
        mvc.perform(post("/api/clientes").header("Authorization", admin).contentType(APPLICATION_JSON).content(datos))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("Ya existe un cliente con ese documento"));
        mvc.perform(put("/api/clientes/{id}", otro).header("Authorization", admin).contentType(APPLICATION_JSON).content(datos))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("Ya existe un cliente con ese documento"));
        mvc.perform(put("/api/clientes/{id}", existente).header("Authorization", admin).contentType(APPLICATION_JSON).content(datos))
                .andExpect(status().isOk());
    }

    private org.springframework.test.web.servlet.ResultActions consultar(String numero, String token) throws Exception {
        return mvc.perform(get("/api/clientes/identificar").param("numero", numero).header("Authorization", token));
    }

    private String cuenta(String rol) {
        String usuario = "i" + UUID.randomUUID().toString().replace("-", "");
        String correo = usuario + "@example.test";
        db.update("""
            INSERT INTO usuarios (nombre, usuario, email, password, rol_id)
            SELECT 'Identificación de prueba', ?, ?, '', id FROM roles WHERE nombre = ?
            """, usuario, correo, rol);
        return "Bearer " + jwt.generar(correo, usuario, rol);
    }
}
