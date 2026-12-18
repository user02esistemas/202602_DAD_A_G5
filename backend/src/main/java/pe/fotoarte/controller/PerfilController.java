package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.security.JwtService;
import pe.fotoarte.service.UsuariosService;

import java.util.LinkedHashMap;
import java.util.Map;

/** La cuenta propia: cada quien ve y cambia solo lo suyo, sin importar su rol. */
@RestController
@RequestMapping("/api/perfil")
public class PerfilController {
    private static final int FOTO_MAXIMA = 600_000;

    private final UsuariosService usuarios;
    private final JwtService jwt;
    private final JdbcTemplate db;

    public PerfilController(UsuariosService usuarios, JwtService jwt, JdbcTemplate db) {
        this.usuarios = usuarios;
        this.jwt = jwt;
        this.db = db;
    }

    record Foto(String foto) {}
    record Contacto(String nombre, String email, String telefono, String clave) {}
    record Clave(String actual, String nueva) {}

    @GetMapping
    public Map<String, Object> ver(HttpServletRequest req) {
        return datos(AuthInterceptor.usuario(req));
    }

    /** Sin foto = quitarla. */
    @PutMapping("/foto")
    public Map<String, Object> foto(@RequestBody Foto f, HttpServletRequest req) {
        Usuario u = AuthInterceptor.usuario(req);
        if (f.foto() == null || f.foto().isBlank()) {
            db.update("DELETE FROM usuario_fotos WHERE usuario_id = ?", u.getId());
        } else {
            if (f.foto().length() > FOTO_MAXIMA) throw new IllegalArgumentException("La foto pesa demasiado");
            if (!f.foto().startsWith("data:image/jpeg;base64,")) throw new IllegalArgumentException("La foto no es válida");
            db.update("""
                INSERT INTO usuario_fotos (usuario_id, foto) VALUES (?, ?)
                ON CONFLICT (usuario_id) DO UPDATE SET foto = EXCLUDED.foto, actualizado_en = CURRENT_TIMESTAMP
                """, u.getId(), f.foto());
        }
        return datos(u);
    }

    /** El token lleva el correo: al cambiarlo se entrega uno nuevo para no cerrar la sesión. */
    @PutMapping("/contacto")
    public Map<String, Object> contacto(@RequestBody Contacto c, HttpServletRequest req) {
        Usuario u = usuarios.cambiarMiContacto(AuthInterceptor.usuario(req).getId(), c.nombre(), c.email(), c.telefono(), c.clave());
        Map<String, Object> r = datos(u);
        r.put("token", jwt.generar(u.getEmail(), u.getNombre(), u.getRol().getNombre(), jwt.esRecordado(req.getHeader("Authorization"))));
        return r;
    }

    @PutMapping("/clave")
    public Map<String, Object> clave(@RequestBody Clave c, HttpServletRequest req) {
        usuarios.cambiarMiClave(AuthInterceptor.usuario(req).getId(), c.actual(), c.nueva());
        return Map.of("ok", true);
    }

    private Map<String, Object> datos(Usuario u) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("nombre", u.getNombre());
        r.put("usuario", u.getUsuario());
        r.put("email", u.getEmail());
        r.put("telefono", u.getTelefono());
        r.put("rol", u.getRol().getNombre());
        r.put("foto", db.queryForList("SELECT foto FROM usuario_fotos WHERE usuario_id = ?", String.class, u.getId())
                .stream().findFirst().orElse(null));
        return r;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<Map<String, String>> invalido(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<Map<String, String>> repetido() {
        return ResponseEntity.status(409).body(Map.of("error", "Ya existe una cuenta con ese correo"));
    }
}
