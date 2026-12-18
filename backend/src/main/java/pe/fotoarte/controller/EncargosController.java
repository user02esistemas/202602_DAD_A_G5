package pe.fotoarte.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.GaleriasService;
import pe.fotoarte.service.PlanProduccion;

import java.util.*;

/**
 * El TRABAJO del editor y su revisión por el vendedor.
 *
 *   Solo digital:  EDICION → terminar → EN_REVISION → (vendedor) aprobar → el cliente las ve al pagar
 *                                                   ↘ pedir corrección → CORRECCION → reenviar → EN_REVISION
 *   Con físicos:   EDICION → terminar → producción POR_IMPRIMIR → EN_IMPRESION → EN_ARMADO
 *                  → enviar → LISTO_REVISION → (vendedor) aprobar → listo para recoger (si ya pagó)
 *                                            ↘ pedir corrección → CORRECCION → reenviar → LISTO_REVISION
 *
 *   GET  /api/encargos                      los del editor (todos, para quien gestiona)
 *   GET  /api/encargos/resumen              cifras, prioridades y actividad del editor
 *   GET  /api/encargos/{id}                 lo contratado, material, selección y correcciones
 *   POST /api/encargos/{id}/terminar        editor: edición terminada
 *   PUT  /api/encargos/{id}/produccion      editor: { estado, observacion, enviar }
 *   PUT  /api/encargos/correcciones/{cid}   editor: { respuesta, enlace, estado, enviar }
 *   POST /api/encargos/{id}/correccion      vendedor: { observacion, evidencia }
 *   POST /api/encargos/{id}/aprobar         vendedor: aprueba y avisa al cliente
 */
@RestController
@RequestMapping("/api/encargos")
public class EncargosController {

    private static final String BASE = """
        SELECT s.id, s.codigo, c.nombre cliente, s.galeria_estado estado, s.revision_estado "revision",
               s.produccion_estado "produccion", s.produccion_obs "produccionObs", s.editor_id "editorId", ed.nombre editor,
               v.codigo venta, COALESCE(v.detalle, p.nombre, s.asunto) paquete, v.tematica,
               CASE WHEN s.lugar = 'ESTUDIO' THEN s.notas END notas, v.participantes,
               p.componentes_json componentes, s.galeria_limite limite,
               to_char(v.fecha_entrega, 'YYYY-MM-DD') "fechaEntrega",
               to_char((SELECT MAX(e.creado_en) FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'EDICION'), 'YYYY-MM-DD') "enviadaEn",
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.favorita) elegidas,
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA') tomadas,
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'EDICION'
                 AND f.seleccion_version = s.seleccion_version) editadas,
               (SELECT COUNT(*) FROM galeria_correcciones k WHERE k.sesion_id = s.id AND k.estado <> 'RESUELTA') "correccionesAbiertas",
               (s.venta_id IS NULL OR p.componentes_json LIKE '%"PRODUCTO"%') "conFisicas"
          FROM sesiones s
          JOIN clientes c ON c.id = s.cliente_id
          LEFT JOIN usuarios ed ON ed.id = s.editor_id
          LEFT JOIN ventas v ON v.id = s.venta_id
          LEFT JOIN paquetes p ON p.id = v.paquete_id
        """;

    private final JdbcTemplate db;
    private final GaleriasService galerias;
    private final ObjectMapper json = new ObjectMapper();

    public EncargosController(JdbcTemplate db, GaleriasService galerias) {
        this.db = db;
        this.galerias = galerias;
    }

    // ── lectura ─────────────────────────────────────────────

    @GetMapping
    public ResponseEntity<?> listar(HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "Sin permiso");
        List<Object> args = new ArrayList<>();
        String propias = "";
        if (yo.soloEdicionAsignada()) { propias = " AND s.editor_id = ?"; args.add(yo.getId()); }
        List<Map<String, Object>> filas = db.queryForList(BASE
                // también lo que «está por llegar»: ya asignado, con fotos, y el cliente aún elige
                + " WHERE (s.galeria_estado IN ('EDICION', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA')"
                + " OR (s.galeria_estado IN ('TOMA', 'ABIERTA') AND s.editor_id IS NOT NULL"
                + " AND EXISTS (SELECT 1 FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA')))" + propias
                + " ORDER BY v.fecha_entrega NULLS LAST, s.id", args.toArray());
        filas.forEach(this::completar);
        return ResponseEntity.ok(filas);
    }

    @GetMapping("/resumen")
    public ResponseEntity<?> resumen(HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (!puedeVer(req)) return error(HttpStatus.FORBIDDEN, "Sin permiso");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("actividad", db.queryForList("""
            SELECT a.texto, to_char(a.creado_en, 'YYYY-MM-DD') fecha, s.codigo
              FROM trabajo_actividad a JOIN sesiones s ON s.id = a.sesion_id
             WHERE a.usuario_id = ? ORDER BY a.creado_en DESC LIMIT 6
            """, yo.getId()));
        return ResponseEntity.ok(out);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable long id, HttpServletRequest req) {
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        t.put("seleccion", db.queryForList("""
            SELECT id, nombre, orden, comentario FROM galeria_fotos WHERE sesion_id = ? AND favorita ORDER BY orden
            """, id));
        Map<String, Object> enlaces = new HashMap<>();
        db.queryForList("SELECT etapa, url FROM galeria_enlaces WHERE sesion_id = ?", id)
                .forEach(f -> enlaces.put((String) f.get("etapa"), f.get("url")));
        t.put("enlaces", enlaces);
        t.put("correcciones", db.queryForList("""
            SELECT k.id, k.etapa, k.observacion, k.evidencia, k.estado, k.respuesta, k.enlace,
                   to_char(k.creado_en, 'YYYY-MM-DD"T"HH24:MI') "creadoEn", u.nombre "reportadoPor", r.nombre rol
              FROM galeria_correcciones k LEFT JOIN usuarios u ON u.id = k.reportado_por LEFT JOIN roles r ON r.id = u.rol_id
             WHERE k.sesion_id = ? ORDER BY k.id DESC
            """, id));
        return ResponseEntity.ok(t);
    }

    // ── editor ──────────────────────────────────────────────

    /** Edición terminada: a producción si hay físicos; si no, a revisión del vendedor. */
    @PostMapping("/{id}/terminar")
    @Transactional
    public ResponseEntity<?> terminar(@PathVariable long id, HttpServletRequest req) {
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        if (!esEditorDe(t, req)) return error(HttpStatus.FORBIDDEN, "Sólo el editor del trabajo puede terminarlo");
        if (!"EDICION".equals(t.get("estado")) || t.get("revision") != null || t.get("produccion") != null) {
            return error(HttpStatus.CONFLICT, "Este trabajo ya se envió");
        }
        if (num(t.get("editadas")) < Math.max(1, num(t.get("elegidas")))) {
            return error(HttpStatus.BAD_REQUEST, "Sube las " + num(t.get("elegidas")) + " fotos editadas antes de terminar");
        }
        if (db.queryForObject("SELECT COUNT(*) FROM galeria_enlaces WHERE sesion_id = ? AND etapa = 'EDICION'", Integer.class, id) == 0) {
            return error(HttpStatus.BAD_REQUEST, "Pega el enlace de las fotos editadas en Drive");
        }
        if (Boolean.TRUE.equals(t.get("conFisicas"))) {
            db.update("UPDATE sesiones SET produccion_estado = ? WHERE id = ?",
                    Boolean.TRUE.equals(t.get("requiereImpresion")) ? "POR_IMPRIMIR" : "EN_ARMADO", id);
            actividad(id, req, "Terminaste la edición de " + t.get("codigo") + " y pasó a producción.");
        } else {
            db.update("UPDATE sesiones SET revision_estado = 'EN_REVISION' WHERE id = ?", id);
            avisarVentas(id, t.get("codigo") + " · " + t.get("cliente") + ": la edición está lista para tu revisión.");
            actividad(id, req, "Entregaste " + t.get("codigo") + " para revisión.");
        }
        return ResponseEntity.ok(trabajo(id, req));
    }

    public record Produccion(String estado, String observacion, Boolean enviar) {}

    @PutMapping("/{id}/produccion")
    @Transactional
    public ResponseEntity<?> produccion(@PathVariable long id, @RequestBody Produccion d, HttpServletRequest req) {
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        if (!esEditorDe(t, req)) return error(HttpStatus.FORBIDDEN, "Sólo el editor del trabajo maneja su producción");
        String actual = (String) t.get("produccion");
        if (actual == null || "APROBADA".equals(actual) || "LISTO_REVISION".equals(actual)) {
            return error(HttpStatus.CONFLICT, "Este trabajo no está en producción");
        }
        String estado = d.estado() == null ? actual : d.estado().strip().toUpperCase(Locale.ROOT);
        if (!((List<?>) t.get("estadosProduccion")).contains(estado)) {
            return error(HttpStatus.BAD_REQUEST, "Ese paso no corresponde a los productos contratados");
        }
        boolean enviar = Boolean.TRUE.equals(d.enviar()) || "LISTO_REVISION".equals(estado);
        String obs = d.observacion() == null || d.observacion().isBlank() ? null : d.observacion().strip();
        if (obs != null && obs.length() > 500) obs = obs.substring(0, 500);
        db.update("UPDATE sesiones SET produccion_estado = ?, produccion_obs = ? WHERE id = ?",
                enviar ? "LISTO_REVISION" : estado, obs, id);
        if (enviar) {
            avisarVentas(id, t.get("codigo") + " · " + t.get("cliente") + ": la producción está lista para tu revisión.");
            actividad(id, req, "Enviaste la producción de " + t.get("codigo") + " a revisión.");
        }
        return ResponseEntity.ok(trabajo(id, req));
    }

    public record Respuesta(String respuesta, String enlace, String estado, Boolean enviar) {}

    @PutMapping("/correcciones/{cid}")
    @Transactional
    public ResponseEntity<?> corregir(@PathVariable long cid, @RequestBody Respuesta d, HttpServletRequest req) {
        Map<String, Object> k = db.queryForList("SELECT id, sesion_id, etapa, estado FROM galeria_correcciones WHERE id = ?", cid)
                .stream().findFirst().orElse(null);
        if (k == null) return error(HttpStatus.NOT_FOUND, "Corrección no encontrada");
        long id = ((Number) k.get("sesion_id")).longValue();
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        if (!esEditorDe(t, req)) return error(HttpStatus.FORBIDDEN, "Sólo el editor del trabajo responde la corrección");
        if ("RESUELTA".equals(k.get("estado"))) return error(HttpStatus.CONFLICT, "Esta corrección ya se envió");
        String respuesta = d.respuesta() == null ? "" : d.respuesta().strip();
        boolean enviar = Boolean.TRUE.equals(d.enviar());
        if (enviar && respuesta.length() < 5) return error(HttpStatus.BAD_REQUEST, "Describe qué se corrigió");
        if (respuesta.length() > 500) respuesta = respuesta.substring(0, 500);
        String enlace = d.enlace() == null || d.enlace().isBlank() ? null : d.enlace().strip();
        if (enlace != null && (!enlace.startsWith("https://") || enlace.length() > 500)) return error(HttpStatus.BAD_REQUEST, "El enlace debe empezar con https://");
        db.update("UPDATE galeria_correcciones SET respuesta = ?, enlace = ?, estado = ?, respondido_en = NOW() WHERE id = ?",
                respuesta.isEmpty() ? null : respuesta, enlace, enviar ? "RESUELTA" : "EN_PROCESO", cid);
        if (enviar) {
            if ("PRODUCCION".equals(k.get("etapa"))) db.update("UPDATE sesiones SET produccion_estado = 'LISTO_REVISION' WHERE id = ?", id);
            else db.update("UPDATE sesiones SET revision_estado = 'EN_REVISION' WHERE id = ?", id);
            avisarVentas(id, t.get("codigo") + " · " + t.get("cliente") + ": la corrección está lista para tu revisión.");
            actividad(id, req, "Enviaste la corrección de " + t.get("codigo") + " a revisión.");
        }
        return ResponseEntity.ok(trabajo(id, req));
    }

    // ── vendedor ────────────────────────────────────────────

    public record Observacion(String observacion, String evidencia) {}

    @PostMapping("/{id}/correccion")
    @Transactional
    public ResponseEntity<?> pedirCorreccion(@PathVariable long id, @RequestBody Observacion d, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "pedidos.gestionar")) return error(HttpStatus.FORBIDDEN, "Sólo ventas revisa los trabajos");
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        String obs = d.observacion() == null ? "" : d.observacion().strip();
        if (obs.length() < 5) return error(HttpStatus.BAD_REQUEST, "Escribe qué hay que corregir");
        if (obs.length() > 500) obs = obs.substring(0, 500);
        String evidencia = d.evidencia() == null || d.evidencia().isBlank() ? null : d.evidencia().strip();
        if (evidencia != null && (!evidencia.startsWith("data:image/") || evidencia.length() > 4_000_000)) {
            return error(HttpStatus.BAD_REQUEST, "La foto de evidencia no es válida");
        }
        String etapa;
        if ("EN_REVISION".equals(t.get("revision"))) {
            etapa = "EDICION";
            db.update("UPDATE sesiones SET revision_estado = 'CORRECCION' WHERE id = ?", id);
        } else if ("LISTO_REVISION".equals(t.get("produccion"))) {
            etapa = "PRODUCCION";
            db.update("UPDATE sesiones SET produccion_estado = 'CORRECCION' WHERE id = ?", id);
        } else {
            return error(HttpStatus.CONFLICT, "Este trabajo no está esperando revisión");
        }
        db.update("INSERT INTO galeria_correcciones (sesion_id, etapa, observacion, evidencia, reportado_por) VALUES (?,?,?,?,?)",
                id, etapa, obs, evidencia, AuthInterceptor.usuario(req).getId());
        db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT editor_id, id, LEFT(?, 300) FROM sesiones WHERE id = ? AND editor_id IS NOT NULL
            """, "El vendedor observó " + t.get("codigo") + ": revisa los comentarios y corrige.", id);
        return ResponseEntity.ok(trabajo(id, req));
    }

    @PostMapping("/{id}/aprobar")
    @Transactional
    public ResponseEntity<?> aprobar(@PathVariable long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "pedidos.gestionar")) return error(HttpStatus.FORBIDDEN, "Sólo ventas aprueba los trabajos");
        Map<String, Object> t = trabajo(id, req);
        if (t == null) return error(HttpStatus.NOT_FOUND, "Trabajo no encontrado");
        if ("EN_REVISION".equals(t.get("revision"))) {
            db.update("UPDATE sesiones SET revision_estado = 'APROBADA' WHERE id = ?", id);
        } else if ("LISTO_REVISION".equals(t.get("produccion"))) {
            db.update("UPDATE sesiones SET revision_estado = 'APROBADA', produccion_estado = 'APROBADA' WHERE id = ?", id);
        } else {
            return error(HttpStatus.CONFLICT, "Este trabajo no está esperando revisión");
        }
        if ("EDICION".equals(t.get("estado"))) galerias.aprobarYPublicar(id, quien(req));
        db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT editor_id, id, LEFT(?, 300) FROM sesiones WHERE id = ? AND editor_id IS NOT NULL
            """, "El vendedor aprobó " + t.get("codigo") + ". ¡Buen trabajo!", id);
        return ResponseEntity.ok(trabajo(id, req));
    }

    // ── internos ────────────────────────────────────────────

    private Map<String, Object> trabajo(long id, HttpServletRequest req) {
        if (!puedeVer(req)) return null;
        Usuario yo = AuthInterceptor.usuario(req);
        List<Object> args = new ArrayList<>(List.of(id));
        String propias = "";
        if (yo.soloEdicionAsignada()) { propias = " AND s.editor_id = ?"; args.add(yo.getId()); }
        Map<String, Object> t = db.queryForList(BASE + " WHERE s.id = ?" + propias, args.toArray()).stream().findFirst().orElse(null);
        if (t != null) completar(t);
        return t;
    }

    /** Lo contratado: las fotos a editar y cada producto con su cantidad para todos los integrantes. */
    private void completar(Map<String, Object> t) {
        String componentes = (String) t.remove("componentes");
        int personas = Math.max(1, num(t.get("participantes")));
        List<Map<String, Object>> productos = new ArrayList<>();
        if (componentes != null && !componentes.isBlank()) {
            try {
                for (Map<String, Object> c : json.readValue(componentes, new TypeReference<List<Map<String, Object>>>() {})) {
                    if (!"PRODUCTO".equals(c.get("tipo"))) continue;
                    long pid = ((Number) c.get("id")).longValue();
                    int cantidad = (c.get("cantidad") == null ? 1 : ((Number) c.get("cantidad")).intValue()) * personas;
                    String nombre = db.queryForList("SELECT nombre FROM productos WHERE id = ?", String.class, pid)
                            .stream().findFirst().orElse("Producto");
                    Map<String, Object> p = new LinkedHashMap<>();
                    p.put("nombre", nombre);
                    p.put("cantidad", cantidad);
                    var preparacion = PlanProduccion.producto(nombre);
                    p.put("requiereImpresion", preparacion.imprimir());
                    p.put("requiereArmado", preparacion.armar());
                    p.put("proceso", preparacion.proceso());
                    java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d+)\\s*[x×]\\s*(\\d+)").matcher(nombre);
                    p.put("medida", m.find() ? m.group(1) + "x" + m.group(2) : null);
                    productos.add(p);
                }
            } catch (Exception ignorada) {
                // paquete con componentes mal guardados: sin productos
            }
        }
        t.put("productos", productos);
        PlanProduccion.completar(t, productos);
    }

    private static boolean puedeVer(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "fotos.publicar") || AuthInterceptor.puede(req, "pedidos.gestionar");
    }

    private static boolean esEditorDe(Map<String, Object> t, HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        return AuthInterceptor.puede(req, "fotos.publicar")
                && (!yo.soloEdicionAsignada() || Objects.equals(((Number) t.getOrDefault("editorId", 0)).longValue(), yo.getId()));
    }

    private void avisarVentas(long sesion, String texto) {
        db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT u.id, ?, LEFT(?, 300) FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre IN ('vendedor', 'administrador')
            """, sesion, texto);
    }

    private void actividad(long sesion, HttpServletRequest req, String texto) {
        db.update("INSERT INTO trabajo_actividad (sesion_id, usuario_id, texto) VALUES (?,?,?)",
                sesion, AuthInterceptor.usuario(req).getId(), texto);
    }

    private static GaleriasService.Quien quien(HttpServletRequest req) {
        boolean gestiona = AuthInterceptor.puede(req, "pedidos.gestionar");
        boolean sube = AuthInterceptor.puede(req, "fotos.subir");
        return new GaleriasService.Quien(AuthInterceptor.usuario(req), gestiona || sube, gestiona, sube,
                AuthInterceptor.puede(req, "fotos.publicar"));
    }

    private static int num(Object v) {
        return v == null ? 0 : ((Number) v).intValue();
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("error", mensaje));
    }
}
