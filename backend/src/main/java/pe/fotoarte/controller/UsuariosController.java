package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.dto.UsuarioDTO;
import pe.fotoarte.dto.UsuarioGuardarDTO;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.UsuariosService;

import java.util.List;
import java.util.Map;

/**
 * Cuentas de usuario y su rol.
 *
 *   GET    /api/usuarios?buscar=&rol=   lista   → usuarios.ver
 *   GET    /api/usuarios/{id}           detalle → usuarios.ver
 *   POST   /api/usuarios                alta    → usuarios.gestionar
 *   PUT    /api/usuarios/{id}           edición → usuarios.gestionar
 *   DELETE /api/usuarios/{id}           baja    → usuarios.gestionar
 *
 * La baja es lógica (activo = 0): se conserva el histórico de ventas y
 * sesiones de esa cuenta. El servidor además impide desactivarse a uno
 * mismo o dejar el sistema sin administrador activo.
 */
@Tag(name = "Usuarios", description = "Usuarios y roles del sistema.")
@RestController
@RequestMapping("/api/usuarios")
@CrossOrigin
public class UsuariosController {

    private final UsuariosService servicio;

    public UsuariosController(UsuariosService servicio) {
        this.servicio = servicio;
    }

    @GetMapping
    public ResponseEntity<?> listar(
            @RequestParam(required = false) String buscar,
            @RequestParam(required = false) Long rol,
            HttpServletRequest req) {

        if (!AuthInterceptor.puede(req, "usuarios.ver")) {
            return denegado("No tienes permiso para ver usuarios");
        }
        List<UsuarioDTO> lista = servicio.buscar(buscar, rol);
        return ResponseEntity.ok(lista);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.ver")) {
            return denegado("No tienes permiso para ver usuarios");
        }
        UsuarioDTO u = servicio.ver(id);
        if (u == null) return noEncontrado();
        return ResponseEntity.ok(u);
    }

    record NuevaClave(String clave) {}

    @GetMapping("/{id}/clave")
    public ResponseEntity<?> clave(@PathVariable long id, HttpServletRequest req) {
        return gestionarClave(req, () -> servicio.claveCliente(id));
    }

    @PostMapping("/{id}/clave")
    public ResponseEntity<?> clave(@PathVariable long id, @RequestBody(required = false) NuevaClave datos,
                                  HttpServletRequest req) {
        return gestionarClave(req, () -> servicio.cambiarClaveCliente(id, datos == null ? null : datos.clave()));
    }

    private static ResponseEntity<?> gestionarClave(HttpServletRequest req,
                                                    java.util.function.Supplier<Map<String, String>> accion) {
        if (!AuthInterceptor.puedeGestionarClaves(req)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore())
                    .body(Map.of("error", "No tienes permiso para gestionar claves de clientes"));
        }
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(accion.get());
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode()).cacheControl(CacheControl.noStore())
                    .body(Map.of("error", e.getReason()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping
    public ResponseEntity<?> crear(@Valid @RequestBody UsuarioGuardarDTO datos,
                                   HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.gestionar")) {
            return denegado("No tienes permiso para crear usuarios");
        }
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crear(datos));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> editar(@PathVariable Long id,
                                    @Valid @RequestBody UsuarioGuardarDTO datos,
                                    HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.gestionar")) {
            return denegado("No tienes permiso para editar usuarios");
        }
        try {
            UsuarioDTO u = servicio.editar(id, datos, yoId(req));
            if (u == null) return noEncontrado();
            return ResponseEntity.ok(u);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> baja(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.gestionar")) {
            return denegado("No tienes permiso para eliminar usuarios");
        }
        try {
            if (!servicio.baja(id, yoId(req))) return noEncontrado();
            return ResponseEntity.ok(Map.of("ok", "true"));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    // ── utilidades ─────────────────────────────────────────
    /** id de la cuenta que firma la petición (protecciones de auto-baja). */
    private static Long yoId(HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        return yo == null ? null : yo.getId();
    }

    private static ResponseEntity<Map<String, String>> noEncontrado() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", "Usuario no encontrado"));
    }

    private static ResponseEntity<Map<String, String>> denegado(String mensaje) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    /** Mensajes de validación en español y con la primera incidencia. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> noValido(MethodArgumentNotValidException e) {
        String msg = e.getBindingResult().getFieldErrors().stream()
                .map(f -> switch (f.getField()) {
                    case "email", "telefono" -> f.getDefaultMessage();
                    default -> f.getField() + ": " + f.getDefaultMessage();
                })
                .findFirst()
                .orElse("Datos inválidos");
        return bad(msg);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
                       MethodArgumentTypeMismatchException.class,
                       MissingServletRequestParameterException.class})
    public ResponseEntity<Map<String, String>> malasPeticiones(Exception e) {
        return bad("Petición mal formada o valor no reconocido");
    }
}
