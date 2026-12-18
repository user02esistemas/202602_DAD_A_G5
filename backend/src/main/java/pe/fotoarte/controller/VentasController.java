package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.dto.CobroDTO;
import pe.fotoarte.dto.SesionVentaDTO;
import pe.fotoarte.dto.VentaDTO;
import pe.fotoarte.dto.VentaGuardarDTO;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.VentasService;

import java.util.List;
import java.util.Map;

/**
 * Ventas y cobros.
 *
 *   GET    /api/ventas?buscar=&estado=   lista (con saldo)     → ventas.gestionar
 *   POST   /api/ventas                   alta + plan de cuotas → ventas.gestionar
 *   POST   /api/ventas/{id}/pagos        cobro (libre)         → ventas.gestionar
 *   GET    /api/ventas/{id}/sesiones     fechas de la venta    → ventas.gestionar
 *   POST   /api/ventas/{id}/sesiones     programar sesión      → ventas.gestionar
 *   PUT    /api/ventas/sesiones/{id}     reprogramar fecha     → ventas.gestionar
 *   DELETE /api/ventas/{id}              baja (sin cobros)     → ventas.gestionar
 *
 * Las sesiones de una venta se guardan en `sesiones`, la MISMA tabla que
 * usa el Cronograma: editar la fecha desde aquí o desde el calendario
 * cambia el mismo registro (venta_id las distingue).
 *
 * El módulo maneja dinero, así que exige `ventas.gestionar`
 * (administrador y vendedor): sin ese permiso la API no devuelve
 * ni un importe.
 */
@Tag(name = "Ventas", description = "Ventas, cuotas y pagos.")
@RestController
@RequestMapping("/api/ventas")
@CrossOrigin
public class VentasController {

    private final VentasService servicio;

    public VentasController(VentasService servicio) {
        this.servicio = servicio;
    }

    @GetMapping
    public ResponseEntity<?> listar(
            @RequestParam(required = false) String buscar,
            @RequestParam(required = false) String estado,
            HttpServletRequest req) {

        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para ver las ventas");
        }
        try {
            List<VentaDTO> lista = servicio.listar(buscar, estado);
            return ResponseEntity.ok(lista);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para ver las ventas");
        }
        VentaDTO v = servicio.ver(id);
        if (v == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Venta no encontrada"));
        }
        return ResponseEntity.ok(v);
    }

    @PostMapping
    public ResponseEntity<?> crear(@Valid @RequestBody VentaGuardarDTO datos,
                                   HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para registrar ventas");
        }
        if (datos.fechaEntrega() == null) return bad("Elige la fecha de entrega del paquete");
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crear(datos, true));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @PostMapping("/{id}/pagos")
    public ResponseEntity<?> cobrar(@PathVariable Long id,
                                    @Valid @RequestBody CobroDTO datos,
                                    HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para registrar cobros");
        }
        try {
            return ResponseEntity.ok(servicio.cobrar(id, datos, AuthInterceptor.usuario(req).getId()));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    public record Entrega(java.time.LocalDate fecha) {}

    /** Día en que se entrega el paquete terminado. */
    @PutMapping("/{id}/entrega")
    public ResponseEntity<?> cambiarEntrega(@PathVariable Long id, @RequestBody Entrega datos, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para cambiar la entrega");
        }
        try {
            VentaDTO v = servicio.cambiarEntrega(id, datos.fecha());
            return v == null ? ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Venta no encontrada")) : ResponseEntity.ok(v);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    public record Anulacion(String motivo) {}

    /** El vendedor no borra: anula la venta y escribe el motivo. */
    @PostMapping("/{id}/anular")
    public ResponseEntity<?> anular(@PathVariable Long id, @RequestBody Anulacion datos, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para anular ventas");
        }
        try {
            VentaDTO v = servicio.anular(id, datos.motivo(), AuthInterceptor.usuario(req).getId());
            return v == null ? ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Venta no encontrada")) : ResponseEntity.ok(v);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /** Reprogramar las sesiones de la venta con su motivo (y su cargo, si corresponde). */
    @PostMapping("/{id}/reprogramar")
    public ResponseEntity<?> reprogramar(@PathVariable Long id, @RequestBody VentasService.Reprogramacion datos,
                                         HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para reprogramar sesiones");
        }
        try {
            VentaDTO v = servicio.reprogramar(id, datos, AuthInterceptor.usuario(req).getId(),
                    AuthInterceptor.puede(req, "configuracion.gestionar"));
            return v == null ? ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Venta no encontrada")) : ResponseEntity.ok(v);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @GetMapping("/{id}/reprogramaciones")
    public ResponseEntity<?> reprogramaciones(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para ver las ventas");
        }
        return ResponseEntity.ok(servicio.reprogramaciones(id));
    }

    /** Precios de las horas adicionales: 1 h, 2 h y 3 h. */
    @GetMapping("/horas-adicionales")
    public ResponseEntity<?> horasAdicionales(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para ver las ventas");
        }
        return ResponseEntity.ok(servicio.horasAdicionales());
    }

    /** Solo el administrador elimina; el vendedor anula. */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "configuracion.gestionar")) {
            return denegado("Solo el administrador puede eliminar ventas: anúlala y escribe el motivo");
        }
        try {
            if (!servicio.eliminar(id)) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Venta no encontrada"));
            }
            return ResponseEntity.ok(Map.of("ok", "true"));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /** Sesiones (fechas) de una venta, en el mismo orden que se vendieron. */
    @GetMapping("/{id}/sesiones")
    public ResponseEntity<?> sesiones(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para ver las ventas");
        }
        VentaDTO v = servicio.ver(id);
        if (v == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Venta no encontrada"));
        }
        return ResponseEntity.ok(v.sesiones());
    }

    /** Programa una sesión que se dejó en blanco al vender (o se añade ahora). */
    @PostMapping("/{id}/sesiones")
    public ResponseEntity<?> programarSesion(@PathVariable Long id,
                                             @RequestBody SesionVentaDTO datos,
                                             HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para programar sesiones");
        }
        try {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(servicio.crearSesionVenta(id, datos));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /**
     * Reprogramar una sesión de venta (fecha u hora). Escribe en la MISMA
     * tabla `sesiones` que usa el Cronograma: cambia desde Ventas y se ve
     * en el calendario (y al revés), sin pasos intermedios.
     */
    @PutMapping("/sesiones/{id}")
    public ResponseEntity<?> reprogramarSesion(@PathVariable Long id,
                                               @RequestBody SesionVentaDTO datos,
                                               HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para reprogramar sesiones");
        }
        try {
            return ResponseEntity.ok(servicio.programarSinFecha(id, datos));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    // ── respuestas de error ─────────────────────────────────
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
                .map(f -> f.getField() + ": " + f.getDefaultMessage())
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
