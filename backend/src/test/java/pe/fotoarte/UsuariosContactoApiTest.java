package pe.fotoarte;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import pe.fotoarte.security.JwtService;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class UsuariosContactoApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;

    @Test
    void exigeTelefonoYCorreoPersonalAlCrearOEditarPersonal() throws Exception {
        String sufijo = UUID.randomUUID().toString();
        String emailAdmin = "admin-" + sufijo + "@example.test";
        db.update("""
            INSERT INTO usuarios (nombre, usuario, email, password, rol_id)
            SELECT 'Responsable de prueba', ?, ?, '', id FROM roles WHERE nombre = 'administrador'
            """, "a-" + sufijo, emailAdmin);
        String token = "Bearer " + jwt.generar(emailAdmin, "Responsable de prueba", "administrador");
        long rol = db.queryForObject("SELECT id FROM roles WHERE nombre = 'fotógrafo'", Long.class);
        var datos = new LinkedHashMap<String, Object>(Map.of(
                "nombre", "Fotógrafa de prueba", "usuario", "f-" + sufijo, "rolId", rol,
                "password", UUID.randomUUID().toString()));
        String correo = "contacto-" + sufijo + "@example.test";

        datos.put("email", correo);
        mvc.perform(post("/api/usuarios").header("Authorization", token).contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(datos)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("El teléfono es obligatorio"));
        datos.put("telefono", "900000001");
        datos.remove("email");
        mvc.perform(post("/api/usuarios").header("Authorization", token).contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(datos)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("El correo es obligatorio"));
        datos.put("email", correo);
        var respuesta = mvc.perform(post("/api/usuarios").header("Authorization", token).contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(datos)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.email").value(correo))
                .andExpect(jsonPath("$.telefono").value("900000001")).andReturn().getResponse();
        long id = json.readTree(respuesta.getContentAsByteArray()).path("id").asLong();

        datos.remove("password");
        datos.put("telefono", " ");
        mvc.perform(put("/api/usuarios/{id}", id).header("Authorization", token).contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(datos)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("El teléfono es obligatorio"));
        datos.put("telefono", "900000002");
        mvc.perform(put("/api/usuarios/{id}", id).header("Authorization", token).contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(datos)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.telefono").value("900000002"));
    }
}
