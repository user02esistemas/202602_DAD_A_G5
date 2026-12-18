package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.ReportesService;

import java.time.LocalDate;
import java.util.Map;

/**
 * Reportes del estudio: ventas, sesiones atendidas y estadísticas.
 *
 *   GET /api/reportes/resumen?desde=&hasta=    cifras grandes
 *   GET /api/reportes/ventas?desde=&hasta=     serie mensual y repartos
 *   GET /api/reportes/sesiones?desde=&hasta=   estados, destinos y días
 *
 * Todo exige `reportes.ver` (administrador y vendedor): el camarógrafo
 * no ve ningún importe.
 *
 * `desde` es inclusiva y `hasta` exclusiva; si no vienen, va de enero
 * del año en curso a mañana.
 */
@Tag(name = "Reportes", description = "Informes de ventas y operación.")
@RestController
@RequestMapping("/api/reportes")
@CrossOrigin
public class ReportesController {

    private final ReportesService servicio;

    public ReportesController(ReportesService servicio) {
        this.servicio = servicio;
    }

    @GetMapping("/resumen")
    public ResponseEntity<?> resumen(@RequestParam(required = false) LocalDate desde,
                                     @RequestParam(required = false) LocalDate hasta,
                                     HttpServletRequest req) {
        if (!puedeVer(req)) return denegado();
        Periodo p = periodo(desde, hasta);
        if (p == null) return bad("El periodo no es válido: «desde» debe ser anterior a «hasta»");
        return ResponseEntity.ok(servicio.resumen(p.desde, p.hasta));
    }

    @GetMapping("/ventas")
    public ResponseEntity<?> ventas(@RequestParam(required = false) LocalDate desde,
                                    @RequestParam(required = false) LocalDate hasta,
                                    HttpServletRequest req) {
        if (!puedeVer(req)) return denegado();
        Periodo p = periodo(desde, hasta);
        if (p == null) return bad("El periodo no es válido: «desde» debe ser anterior a «hasta»");
        return ResponseEntity.ok(servicio.ventas(p.desde, p.hasta));
    }

    @GetMapping("/sesiones")
    public ResponseEntity<?> sesiones(@RequestParam(required = false) LocalDate desde,
                                      @RequestParam(required = false) LocalDate hasta,
                                      HttpServletRequest req) {
        if (!puedeVer(req)) return denegado();
        Periodo p = periodo(desde, hasta);
        if (p == null) return bad("El periodo no es válido: «desde» debe ser anterior a «hasta»");
        return ResponseEntity.ok(servicio.sesiones(p.desde, p.hasta));
    }

    // ── utilidades ─────────────────────────────────────────
    private record Periodo(LocalDate desde, LocalDate hasta) { }

    /** Rellena los valores por defecto y valida el orden. */
    private static Periodo periodo(LocalDate desde, LocalDate hasta) {
        LocalDate d = desde != null ? desde : LocalDate.now().withDayOfMonth(1);
        LocalDate h = hasta != null ? hasta : LocalDate.now().plusDays(1);
        if (d.isAfter(h) || d.equals(h)) return null;
        return new Periodo(d, h);
    }

    private static boolean puedeVer(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "reportes.ver");
    }

    private static ResponseEntity<Map<String, String>> denegado() {
        return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                .body(Map.of("error", "No tienes permiso para ver reportes"));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
                       MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Map<String, String>> malasPeticiones(Exception e) {
        return bad("Petición mal formada: revisa las fechas del periodo (AAAA-MM-DD)");
    }
}
