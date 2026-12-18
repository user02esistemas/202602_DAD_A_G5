package pe.fotoarte.controller;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pe.fotoarte.security.AuthInterceptor;

import java.util.Map;

@Tag(name = "Notificaciones", description = "Avisos del usuario.")
@RestController
@RequestMapping("/api/notificaciones")
public class NotificacionesController {
    private static final String PROPIAS = """
         WHERE (n.usuario_id = ? OR EXISTS (
            SELECT 1 FROM clientes c WHERE c.id = n.cliente_id AND c.usuario_id = ?
         ))
        """;
    private final JdbcTemplate db;

    public NotificacionesController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> listar(HttpServletRequest req) {
        long usuario = AuthInterceptor.usuario(req).getId();
        var lista = db.queryForList("""
            SELECT n.id, n.texto, n.sesion_id "sesionId", n.leida_en IS NOT NULL leida,
                   n.creado_en "creadoEn" FROM notificaciones n
            """ + PROPIAS + " ORDER BY n.creado_en DESC, n.id DESC LIMIT 50", usuario, usuario);
        var sinLeer = db.queryForObject("SELECT COUNT(*) FROM notificaciones n " + PROPIAS
                + " AND n.leida_en IS NULL", Long.class, usuario, usuario);
        return Map.of("sinLeer", sinLeer, "lista", lista);
    }

    @PostMapping("/leer")
    public Map<String, Object> leer(HttpServletRequest req) {
        long usuario = AuthInterceptor.usuario(req).getId();
        db.update("UPDATE notificaciones n SET leida_en = CURRENT_TIMESTAMP " + PROPIAS
                + " AND n.leida_en IS NULL", usuario, usuario);
        return Map.of("ok", true);
    }
}
