package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;

import java.sql.Date;
import java.time.LocalDate;
import java.util.*;

/**
 * La agenda del FOTÓGRAFO y el registro de ASISTENCIA:
 *
 *   GET  /api/mi-agenda?desde=&hasta=    sus sesiones (sin montos)
 *   GET  /api/mi-agenda/{id}             detalle: cliente, teléfono, lugar, paquete, notas
 *   PUT  /api/mi-agenda/{id}/asistencia  { asistencia: ASISTIO | NO_ASISTIO, observacion }
 *   POST /api/mi-agenda/{id}/realizada   marca la sesión como realizada (si el cliente asistió)
 *
 * El fotógrafo sólo ve y registra SUS sesiones; quien gestiona sesiones
 * (administrador, vendedor) puede ver y registrar cualquiera.
 */
@RestController
@RequestMapping("/api/mi-agenda")
public class MiAgendaController {

    private static final String COLUMNAS = """
        s.id, s.codigo, to_char(s.inicio, 'YYYY-MM-DD"T"HH24:MI') inicio, to_char(s.fin, 'YYYY-MM-DD"T"HH24:MI') fin,
        s.estado, s.asunto, s.lugar, s.personas, s.asistencia, s.asistencia_obs "asistenciaObs",
        to_char(s.asistencia_en, 'DD/MM/YYYY HH24:MI') "asistenciaEn",
        CASE WHEN s.lugar <> 'ESTUDIO' THEN regexp_replace(s.notas, '^Dirección: ', '') END direccion,
        CASE WHEN s.lugar = 'ESTUDIO' THEN s.notas END notas,
        c.nombre cliente, c.telefono, u.nombre fotografo, v.codigo venta,
        COALESCE(v.detalle, p.nombre, s.asunto) paquete, p.cantidad_fotos "cantidadFotos", v.horas_extra "horasExtra",
        v.tematica, COALESCE(p.fotos_tomar, p.cantidad_fotos * 3) "fotosTomar", s.fotografo_id "fotografoId"
        FROM sesiones s
        JOIN clientes c ON c.id = s.cliente_id
        LEFT JOIN usuarios u ON u.id = s.fotografo_id
        LEFT JOIN ventas v ON v.id = s.venta_id
        LEFT JOIN paquetes p ON p.id = v.paquete_id
        """;

    private final JdbcTemplate db;

    public MiAgendaController(JdbcTemplate db) {
        this.db = db;
    }

    private static boolean gestiona(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "sesiones.gestionar");
    }

    private static boolean puedeVer(HttpServletRequest req) {
        Usuario u = AuthInterceptor.usuario(req);
        return u != null && AuthInterceptor.puede(req, "sesiones.ver") && !"cliente".equals(u.getRol().getNombre());
    }

    @GetMapping
    public ResponseEntity<?> listar(@RequestParam LocalDate desde, @RequestParam LocalDate hasta, HttpServletRequest req) {
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para ver la agenda");
        if (hasta.isBefore(desde) || desde.plusDays(62).isBefore(hasta)) return error(HttpStatus.BAD_REQUEST, "Elige un rango de hasta 2 meses");
        List<Object> args = new ArrayList<>(List.of(Date.valueOf(desde), Date.valueOf(hasta.plusDays(1))));
        String propias = "";
        if (!gestiona(req)) {
            propias = " AND s.fotografo_id = ?";
            args.add(AuthInterceptor.usuario(req).getId());
        }
        return ResponseEntity.ok(db.queryForList("SELECT " + COLUMNAS
                + " WHERE s.inicio >= ? AND s.inicio < ?" + propias + " ORDER BY s.inicio, s.id", args.toArray()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Long id, HttpServletRequest req) {
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para ver la agenda");
        Map<String, Object> s = sesion(id, req);
        return s == null ? error(HttpStatus.NOT_FOUND, "Sesión no encontrada") : ResponseEntity.ok(s);
    }

    public record Asistencia(String asistencia, String observacion) {}

    @PutMapping("/{id}/asistencia")
    @Transactional
    public ResponseEntity<?> asistencia(@PathVariable Long id, @RequestBody Asistencia datos, HttpServletRequest req) {
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para registrar la asistencia");
        Map<String, Object> s = sesion(id, req);
        if (s == null) return error(HttpStatus.NOT_FOUND, "Sesión no encontrada");
        String valor = datos.asistencia() == null ? "" : datos.asistencia().strip().toUpperCase(Locale.ROOT);
        if (!valor.equals("ASISTIO") && !valor.equals("NO_ASISTIO")) return error(HttpStatus.BAD_REQUEST, "Indica si el cliente asistió o no");
        if ("CANCELADA".equals(s.get("estado")) || "REPROGRAMADA".equals(s.get("estado"))) {
            return error(HttpStatus.BAD_REQUEST, "La sesión está " + String.valueOf(s.get("estado")).toLowerCase(Locale.ROOT));
        }
        if (s.get("inicio") == null || db.queryForObject("SELECT inicio > NOW() + INTERVAL '30 minutes' FROM sesiones WHERE id = ?", Boolean.class, id)) {
            return error(HttpStatus.BAD_REQUEST, "La asistencia se registra el día de la sesión, desde 30 minutos antes de la hora");
        }
        String obs = datos.observacion() == null ? null : datos.observacion().strip();
        if (obs != null && obs.isEmpty()) obs = null;
        if (obs != null && obs.length() > 300) obs = obs.substring(0, 300);
        boolean nuevaFalta = valor.equals("NO_ASISTIO") && !"NO_ASISTIO".equals(s.get("asistencia"));
        db.update("UPDATE sesiones SET asistencia = ?, asistencia_obs = ?, asistencia_en = NOW(), asistencia_por = ?, actualizado_en = NOW() WHERE id = ?",
                valor, obs, AuthInterceptor.usuario(req).getId(), id);
        if (nuevaFalta) {
            // quien vende se entera para reprogramar (con su penalidad) o anular
            db.update("""
                INSERT INTO notificaciones (usuario_id, sesion_id, texto)
                SELECT u.id, ?, LEFT(?, 300) FROM usuarios u JOIN roles r ON r.id = u.rol_id
                 WHERE u.activo AND r.nombre IN ('vendedor', 'administrador')
                """, id, s.get("codigo") + " · " + s.get("cliente") + " no asistió a su sesión. Coordina la reprogramación.");
        }
        return ResponseEntity.ok(sesion(id, req));
    }

    @PostMapping("/{id}/realizada")
    @Transactional
    public ResponseEntity<?> realizada(@PathVariable Long id, HttpServletRequest req) {
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "No tienes permiso para cerrar la sesión");
        Map<String, Object> s = sesion(id, req);
        if (s == null) return error(HttpStatus.NOT_FOUND, "Sesión no encontrada");
        if (!"ASISTIO".equals(s.get("asistencia"))) {
            return error(HttpStatus.BAD_REQUEST, "Primero registra que el cliente asistió");
        }
        if ("COMPLETADA".equals(s.get("estado"))) return ResponseEntity.ok(s);
        db.update("UPDATE sesiones SET estado = 'COMPLETADA', actualizado_en = NOW() WHERE id = ?", id);
        return ResponseEntity.ok(sesion(id, req));
    }

    /** La sesión, si es del fotógrafo (o si quien pide gestiona sesiones). */
    private Map<String, Object> sesion(Long id, HttpServletRequest req) {
        List<Object> args = new ArrayList<>(List.of(id));
        String propias = "";
        if (!gestiona(req)) {
            propias = " AND s.fotografo_id = ?";
            args.add(AuthInterceptor.usuario(req).getId());
        }
        return db.queryForList("SELECT " + COLUMNAS + " WHERE s.id = ?" + propias, args.toArray())
                .stream().findFirst().orElse(null);
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("error", mensaje));
    }
}
