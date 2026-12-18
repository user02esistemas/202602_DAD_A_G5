package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.security.AuthInterceptor;

import java.util.Locale;
import java.util.Map;

/**
 * Lugares de exterior frecuentes para la venta:
 *   GET  /api/lugares          la lista (estudio aparte)
 *   POST /api/lugares          { nombre, direccion, zona: CIUDAD | FUERA } → se agrega al vender
 */
@RestController
@RequestMapping("/api/lugares")
public class LugaresController {

    private final JdbcTemplate db;

    public LugaresController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping
    public ResponseEntity<?> listar(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) return error(HttpStatus.FORBIDDEN, "Sin permiso");
        return ResponseEntity.ok(db.queryForList(
                "SELECT id, nombre, direccion, zona FROM lugares_exterior WHERE activo ORDER BY zona, nombre"));
    }

    public record Lugar(String nombre, String direccion, String zona) {}

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody Lugar l, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) return error(HttpStatus.FORBIDDEN, "Sin permiso");
        String zona = l.zona() == null ? "" : l.zona().strip().toUpperCase(Locale.ROOT);
        String direccion = l.direccion() == null ? "" : l.direccion().strip();
        String nombre = l.nombre() == null || l.nombre().isBlank() ? direccion : l.nombre().strip();
        if (!zona.equals("CIUDAD") && !zona.equals("FUERA")) return error(HttpStatus.BAD_REQUEST, "Elige en Chiclayo o fuera de la ciudad");
        if (direccion.length() < 5 || direccion.length() > 300) return error(HttpStatus.BAD_REQUEST, "Escribe la dirección del lugar");
        if (nombre.length() > 120) nombre = nombre.substring(0, 120);
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(db.queryForMap(
                    "INSERT INTO lugares_exterior (nombre, direccion, zona) VALUES (?,?,?) RETURNING id, nombre, direccion, zona",
                    nombre, direccion, zona));
        } catch (DuplicateKeyException e) {
            return error(HttpStatus.CONFLICT, "Ese lugar ya está en la lista");
        }
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("error", mensaje));
    }
}
