package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.security.AuthInterceptor;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Tipos de pago del estudio. No se borran: se desactivan, porque los cobros ya hechos los usan. */
@RestController
@RequestMapping("/api/metodos-pago")
public class MetodosPagoController {
    private static final String COLUMNAS = "codigo, nombre, pide_comprobante \"pideComprobante\", activo";
    private final JdbcTemplate db;

    public MetodosPagoController(JdbcTemplate db) {
        this.db = db;
    }

    record Metodo(String nombre, boolean pideComprobante, boolean activo) {}

    @GetMapping
    public ResponseEntity<?> listar(HttpServletRequest req) {
        if (!configura(req) && !AuthInterceptor.puede(req, "ventas.gestionar") && !AuthInterceptor.puede(req, "pedidos.gestionar")) {
            return denegado();
        }
        return ResponseEntity.ok(db.queryForList("SELECT " + COLUMNAS + " FROM metodos_pago ORDER BY orden"));
    }

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody Metodo m, HttpServletRequest req) {
        if (!configura(req)) return denegado();
        String nombre = nombre(m);
        String codigo = Normalizer.normalize(nombre, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
        if (codigo.isEmpty()) throw new IllegalArgumentException("El nombre debe tener letras o números");
        if (codigo.length() > 30) codigo = codigo.substring(0, 30);
        return ResponseEntity.status(201).body(db.queryForMap("INSERT INTO metodos_pago (codigo, nombre, pide_comprobante) "
                + "VALUES (?, ?, ?) RETURNING " + COLUMNAS, codigo, nombre, m.pideComprobante()));
    }

    @PutMapping("/{codigo}")
    public ResponseEntity<?> editar(@PathVariable String codigo, @RequestBody Metodo m, HttpServletRequest req) {
        if (!configura(req)) return denegado();
        // la caja cuadra con el efectivo: ese tipo siempre existe y nunca pide foto
        if ("EFECTIVO".equals(codigo)) throw new IllegalArgumentException("El efectivo no se puede cambiar: lo usa la caja");
        List<Map<String, Object>> fila = db.queryForList("UPDATE metodos_pago SET nombre = ?, pide_comprobante = ?, activo = ? "
                + "WHERE codigo = ? RETURNING " + COLUMNAS, nombre(m), m.pideComprobante(), m.activo(), codigo);
        return fila.isEmpty() ? ResponseEntity.status(404).body(Map.of("error", "Ese tipo de pago no existe")) : ResponseEntity.ok(fila.get(0));
    }

    private static String nombre(Metodo m) {
        String n = m.nombre() == null ? "" : m.nombre().strip();
        if (n.isEmpty() || n.length() > 40) throw new IllegalArgumentException("Escribe un nombre de hasta 40 letras");
        return n;
    }

    private static boolean configura(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "configuracion.gestionar");
    }

    private static ResponseEntity<?> denegado() {
        return ResponseEntity.status(403).body(Map.of("error", "No tienes permiso para los tipos de pago"));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<Map<String, String>> invalido(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<Map<String, String>> repetido() {
        return ResponseEntity.status(409).body(Map.of("error", "Ya existe un tipo de pago con ese nombre"));
    }
}
