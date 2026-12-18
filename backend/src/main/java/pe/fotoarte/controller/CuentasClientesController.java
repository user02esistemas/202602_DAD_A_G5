package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import pe.fotoarte.dto.UsuarioGuardarDTO;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.ClavesClientes;
import pe.fotoarte.service.UsuariosService;

/**
 * USUARIOS DE CLIENTES — la parte del módulo Usuarios que también usa el
 * vendedor: ver las cuentas de clientes, crear una nueva (siempre con rol
 * «cliente») y ver o cambiar su clave para dársela al cliente.
 *
 * No toca cuentas del personal ni roles: eso sigue siendo solo del administrador.
 */
@RestController
@RequestMapping("/api/cuentas-clientes")
public class CuentasClientesController {

    private final JdbcTemplate db;
    private final UsuariosService usuarios;
    private final ClavesClientes claves;

    public CuentasClientesController(JdbcTemplate db, UsuariosService usuarios, ClavesClientes claves) {
        this.db = db;
        this.usuarios = usuarios;
        this.claves = claves;
    }

    /** Vendedor o administrador. */
    private static boolean puede(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "pedidos.gestionar") || AuthInterceptor.puede(req, "usuarios.gestionar");
    }

    @GetMapping
    public ResponseEntity<?> listar(@RequestParam(required = false) String buscar, HttpServletRequest req) {
        if (!puede(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para ver cuentas de clientes");
        String q = buscar == null || buscar.isBlank() ? null : "%" + buscar.strip().toLowerCase() + "%";
        return ResponseEntity.ok(db.queryForList("""
            SELECT u.id, u.nombre, u.usuario, u.email, u.telefono, u.activo,
                   to_char(u.creado_en, 'YYYY-MM-DD') creado, c.id "clienteId", c.documento_numero documento,
                   (SELECT COUNT(*) FROM ventas v WHERE v.cliente_id = c.id AND v.estado <> 'ANULADA') pedidos
              FROM usuarios u JOIN roles r ON r.id = u.rol_id AND r.nombre = 'cliente'
              LEFT JOIN clientes c ON c.usuario_id = u.id
             WHERE (CAST(? AS text) IS NULL OR lower(u.nombre || ' ' || u.usuario || ' ' || u.email || ' ' || COALESCE(c.documento_numero, '')) LIKE ?)
             ORDER BY u.id DESC LIMIT 300
            """, q, q));
    }

    /** Clientes registrados que todavía no tienen cuenta (para crearles una). */
    @GetMapping("/sin-cuenta")
    public ResponseEntity<?> sinCuenta(@RequestParam(required = false) String buscar, HttpServletRequest req) {
        if (!puede(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso");
        String q = buscar == null || buscar.isBlank() ? null : "%" + buscar.strip().toLowerCase() + "%";
        return ResponseEntity.ok(db.queryForList("""
            SELECT c.id, c.nombre, c.documento_tipo "documentoTipo", c.documento_numero documento, c.telefono, c.email
              FROM clientes c
             WHERE c.usuario_id IS NULL AND COALESCE(c.activo, true)
               AND (CAST(? AS text) IS NULL OR lower(c.nombre || ' ' || COALESCE(c.documento_numero, '')) LIKE ?)
             ORDER BY c.nombre LIMIT 30
            """, q, q));
    }

    public record NuevaCuenta(Long clienteId, String nombre, String usuario, String email, String telefono, String password) {}

    /** Crea la cuenta SIEMPRE con rol cliente y, si viene, la enlaza con su ficha de cliente. */
    @PostMapping
    @Transactional
    public ResponseEntity<?> crear(@RequestBody NuevaCuenta d, HttpServletRequest req) {
        if (!puede(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para crear cuentas de clientes");
        if (d.clienteId() != null) {
            List<Long> libre = db.queryForList("SELECT id FROM clientes WHERE id = ? AND usuario_id IS NULL", Long.class, d.clienteId());
            if (libre.isEmpty()) return error(HttpStatus.BAD_REQUEST, "Ese cliente ya tiene una cuenta o no existe");
        }
        Long rolCliente = db.queryForObject("SELECT id FROM roles WHERE nombre = 'cliente'", Long.class);
        String clave = d.password() == null || d.password().isBlank() ? claves.generar() : d.password();
        try {
            var cuenta = usuarios.crear(new UsuarioGuardarDTO(texto(d.nombre()), texto(d.usuario()), texto(d.email()),
                    texto(d.telefono()), rolCliente, clave, true));
            if (d.clienteId() != null) {
                db.update("UPDATE clientes SET usuario_id = ? WHERE id = ? AND usuario_id IS NULL", cuenta.id(), d.clienteId());
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", cuenta.id());
            out.put("usuario", cuenta.usuario());
            out.put("clave", clave);
            return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(out);
        } catch (IllegalArgumentException e) {
            return error(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    public record NuevaClave(String clave) {}

    @GetMapping("/{id}/clave")
    public ResponseEntity<?> verClave(@PathVariable long id, HttpServletRequest req) {
        if (!puede(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para ver claves de clientes");
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(usuarios.claveCliente(id));
        } catch (ResponseStatusException e) {
            return error(HttpStatus.valueOf(e.getStatusCode().value()), e.getReason());
        }
    }

    @PostMapping("/{id}/clave")
    public ResponseEntity<?> cambiarClave(@PathVariable long id, @RequestBody(required = false) NuevaClave d, HttpServletRequest req) {
        if (!puede(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para cambiar claves de clientes");
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(usuarios.cambiarClaveCliente(id, d == null ? null : d.clave()));
        } catch (ResponseStatusException e) {
            return error(HttpStatus.valueOf(e.getStatusCode().value()), e.getReason());
        } catch (IllegalArgumentException e) {
            return error(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    private static String texto(String s) {
        return s == null ? null : s.strip();
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).cacheControl(CacheControl.noStore()).body(Map.of("error", mensaje == null ? "Error" : mensaje));
    }
}
