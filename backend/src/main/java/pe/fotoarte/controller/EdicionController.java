package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;

import java.sql.Date;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * El trabajo del EDITOR:
 *   GET /api/edicion?desde=&hasta=   sus sesiones: cuándo se las enviaron, cuándo se entregan y qué le toca
 *   GET /api/edicion/editores        editores activos (para que el administrador asigne)
 */
@RestController
@RequestMapping("/api/edicion")
public class EdicionController {

    private final JdbcTemplate db;

    public EdicionController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping
    public ResponseEntity<?> agenda(@RequestParam LocalDate desde, @RequestParam LocalDate hasta, HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (!AuthInterceptor.puede(req, "fotos.publicar") || yo == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Sin permiso"));
        }
        List<Object> args = new ArrayList<>(List.of(Date.valueOf(desde), Date.valueOf(hasta)));
        String propias = "";
        if (yo.soloEdicionAsignada()) {
            propias = " AND s.editor_id = ?";
            args.add(yo.getId());
        }
        // lo pendiente sale siempre; lo terminado, si su entrega cae en el rango
        return ResponseEntity.ok(db.queryForList("""
            SELECT s.id, s.codigo, c.nombre cliente, s.galeria_estado estado, ed.nombre editor, s.editor_id "editorId",
                   COALESCE(v.detalle, p.nombre, s.asunto) paquete, v.codigo venta, v.tematica,
                   to_char(v.fecha_entrega, 'YYYY-MM-DD') "fechaEntrega",
                   to_char((SELECT MAX(e.creado_en) FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'EDICION'),
                           'YYYY-MM-DD"T"HH24:MI') "enviadaEn",
                   (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.favorita) elegidas,
                   (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'EDICION'
                     AND f.seleccion_version = s.seleccion_version) editadas,
                   (p.componentes_json LIKE '%"PRODUCTO"%') "conFisicas"
              FROM sesiones s
              JOIN clientes c ON c.id = s.cliente_id
              LEFT JOIN usuarios ed ON ed.id = s.editor_id
              LEFT JOIN ventas v ON v.id = s.venta_id
              LEFT JOIN paquetes p ON p.id = v.paquete_id
             WHERE s.galeria_estado IN ('EDICION', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA')
               AND (s.galeria_estado IN ('EDICION', 'PAGADA') OR v.fecha_entrega BETWEEN ? AND ?)
            """ + propias + " ORDER BY v.fecha_entrega NULLS LAST, s.id", args.toArray()));
    }

    /**
     * CRONOGRAMA del editor: cada trabajo con su fecha de ENTREGA al cliente y
     * la fecha en que debe SUBIR lo editado a más tardar (2 días antes si es
     * solo digital; 4 si hay que imprimir, para que alcance la producción).
     * Lo pendiente sale siempre; lo terminado, si sus fechas caen en el mes.
     */
    @GetMapping("/cronograma")
    public ResponseEntity<?> cronograma(@RequestParam LocalDate desde, @RequestParam LocalDate hasta, HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (!AuthInterceptor.puede(req, "fotos.publicar") || yo == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Sin permiso"));
        }
        List<Object> args = new ArrayList<>(List.of(Date.valueOf(desde), Date.valueOf(hasta), Date.valueOf(desde), Date.valueOf(hasta)));
        // el editor ve lo suyo; el administrador, todo lo que ya tiene editor
        String propias = " AND t.\"editorId\" IS NOT NULL";
        if (yo.soloEdicionAsignada()) {
            propias = " AND t.\"editorId\" = ?";
            args.add(yo.getId());
        }
        return ResponseEntity.ok(db.queryForList("""
            SELECT * FROM (
              SELECT s.id, s.codigo, c.nombre cliente, s.galeria_estado estado, s.revision_estado revision,
                     s.produccion_estado produccion, ed.nombre editor, s.editor_id "editorId",
                     COALESCE(v.detalle, p.nombre, s.asunto) paquete, v.codigo venta, v.tematica,
                     to_char(s.inicio, 'YYYY-MM-DD') "fechaSesion",
                     to_char(v.fecha_entrega, 'YYYY-MM-DD') "fechaEntrega",
                     to_char(plazo_subir(COALESCE(s.inicio::date, (SELECT MIN(e.creado_en)::date FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA')), v.fecha_entrega, COALESCE(p.componentes_json LIKE '%"PRODUCTO"%', false)), 'YYYY-MM-DD') "limiteSubir",
                     (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA') tomadas,
                     (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.favorita) elegidas,
                     (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'EDICION'
                       AND f.seleccion_version = s.seleccion_version) editadas,
                     (SELECT COUNT(*) FROM galeria_correcciones k WHERE k.sesion_id = s.id AND k.estado <> 'RESUELTA') correcciones,
                     (p.componentes_json LIKE '%"PRODUCTO"%') "conFisicas",
                     (s.galeria_estado = 'EDICION' OR s.revision_estado = 'CORRECCION'
                       OR s.produccion_estado IN ('POR_IMPRIMIR', 'EN_IMPRESION', 'EN_ARMADO', 'CORRECCION')) pendiente,
                     v.fecha_entrega
                FROM sesiones s
                JOIN clientes c ON c.id = s.cliente_id
                LEFT JOIN usuarios ed ON ed.id = s.editor_id
                LEFT JOIN ventas v ON v.id = s.venta_id
                LEFT JOIN paquetes p ON p.id = v.paquete_id
               WHERE s.galeria_estado IN ('TOMA', 'ABIERTA', 'EDICION', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA')
                 AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA')
                 AND (v.id IS NULL OR v.estado <> 'ANULADA')
            ) t
             WHERE (t.pendiente OR t.estado IN ('TOMA', 'ABIERTA')
                    OR t.fecha_entrega BETWEEN ? AND ? OR to_date(t.\"limiteSubir\", 'YYYY-MM-DD') BETWEEN ? AND ?)
            """ + propias + " ORDER BY t.fecha_entrega NULLS LAST, t.id", args.toArray()));
    }

    @GetMapping("/editores")
    public ResponseEntity<?> editores(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "configuracion.gestionar")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Sin permiso"));
        }
        return ResponseEntity.ok(db.queryForList("""
            SELECT u.id, u.nombre,
                   (SELECT COUNT(*) FROM sesiones s WHERE s.editor_id = u.id AND s.galeria_estado IN ('EDICION', 'ENVIADA', 'PAGADA')) pendientes
              FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.activo AND r.nombre = 'editor' ORDER BY u.nombre
            """));
    }
}
