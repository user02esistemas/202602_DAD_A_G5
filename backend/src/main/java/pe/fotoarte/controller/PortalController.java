package pe.fotoarte.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;

import java.math.BigDecimal;
import java.util.*;

/**
 * El PORTAL DEL CLIENTE: sólo lo suyo (las fichas enlazadas a su cuenta).
 *
 *   GET  /api/portal                          sesiones, pedidos, pagos y entregas
 *   GET  /api/portal/pagos/{id}/comprobante   la foto del comprobante o boleta de un pago suyo
 *   POST /api/portal/sesiones/{id}/cambio-fecha  { mensaje } → avisa al estudio
 *
 * Las fotos digitales (Drive) se entregan al final y con todo pagado:
 * solo digital, al quedar pagada; con productos físicos, junto con la entrega en el local.
 */
@Tag(name = "Portal", description = "Consultas del portal del cliente.")
@RestController
@RequestMapping("/api/portal")
public class PortalController {

    private final JdbcTemplate db;
    private final ObjectMapper json = new ObjectMapper();

    public PortalController(JdbcTemplate db) {
        this.db = db;
    }

    private static Usuario cliente(HttpServletRequest req) {
        Usuario u = AuthInterceptor.usuario(req);
        return u != null && "cliente".equals(u.getRol().getNombre()) ? u : null;
    }

    @GetMapping
    public ResponseEntity<?> portal(HttpServletRequest req) {
        Usuario yo = cliente(req);
        if (yo == null) return error(HttpStatus.FORBIDDEN, "Solo para clientes");

        List<Map<String, Object>> sesiones = db.queryForList("""
            SELECT s.id, s.codigo, s.asunto, s.estado, s.galeria_estado "galeria", s.galeria_limite limite, s.lugar,
                   to_char(s.inicio, 'YYYY-MM-DD"T"HH24:MI') inicio, to_char(s.fin, 'YYYY-MM-DD"T"HH24:MI') fin,
                   CASE WHEN s.lugar <> 'ESTUDIO' THEN regexp_replace(s.notas, '^Dirección: ', '') END direccion,
                   s.venta_id "ventaId", v.codigo venta, fo.nombre fotografo, COALESCE(v.detalle, p.nombre, s.asunto) paquete,
                   (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.favorita) elegidas,
                   (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA') "totalFotos",
                   v.tematica, ed.nombre editor,
                   CASE WHEN s.galeria_estado <> 'TOMA' THEN (SELECT f.id FROM galeria_fotos f WHERE f.sesion_id = s.id
                         AND f.etapa = 'TOMA' ORDER BY f.favorita DESC, f.orden LIMIT 1) END portada,
                   -- plazos medidos desde la entrega (ver database/24_plazos.sql)
                   to_char(plazo_elegir(COALESCE(s.inicio::date, (SELECT MIN(e.creado_en)::date FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA')), v.fecha_entrega, COALESCE(p.componentes_json LIKE '%"PRODUCTO"%', false)), 'YYYY-MM-DD') "limiteElegir",
                   to_char(plazo_elegir(COALESCE(s.inicio::date, (SELECT MIN(e.creado_en)::date FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA')), v.fecha_entrega, COALESCE(p.componentes_json LIKE '%"PRODUCTO"%', false)), 'YYYY-MM-DD') "planElegir",
                   to_char(plazo_subir(COALESCE(s.inicio::date, (SELECT MIN(e.creado_en)::date FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA')), v.fecha_entrega, COALESCE(p.componentes_json LIKE '%"PRODUCTO"%', false)), 'YYYY-MM-DD') "limiteEdicion"
              FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
              LEFT JOIN ventas v ON v.id = s.venta_id LEFT JOIN paquetes p ON p.id = v.paquete_id
              LEFT JOIN usuarios fo ON fo.id = s.fotografo_id LEFT JOIN usuarios ed ON ed.id = s.editor_id
             WHERE c.usuario_id = ? AND s.inicio IS NOT NULL AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA')
               AND (v.id IS NULL OR v.estado <> 'ANULADA')
             ORDER BY s.inicio
            """, yo.getId());

        List<Map<String, Object>> pedidos = db.queryForList("""
            SELECT v.id, v.codigo, COALESCE(v.detalle, p.nombre, 'Pedido') paquete, v.total, v.participantes,
                   to_char(v.fecha_entrega, 'YYYY-MM-DD') "fechaEntrega", to_char(v.creado_en, 'YYYY-MM-DD') contratado, v.tematica,
                   v.horas_extra "horasExtra", v.horas_extra_monto "horasExtraMonto", p.componentes_json componentes, p.cantidad_fotos fotos,
                   COALESCE((SELECT SUM(q.pagado) FROM venta_cuotas q WHERE q.venta_id = v.id), 0) pagado
              FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN paquetes p ON p.id = v.paquete_id
             WHERE c.usuario_id = ? AND v.estado <> 'ANULADA' ORDER BY v.creado_en DESC, v.id DESC
            """, yo.getId());
        for (Map<String, Object> v : pedidos) {
            long id = ((Number) v.get("id")).longValue();
            BigDecimal total = (BigDecimal) v.get("total");
            BigDecimal pagado = (BigDecimal) v.get("pagado");
            v.put("saldo", total.subtract(pagado).max(BigDecimal.ZERO));
            v.put("productos", productos((String) v.remove("componentes"), v.get("participantes")));
            v.put("cuotas", db.queryForList("""
                SELECT numero, monto, pagado, to_char(vencimiento, 'YYYY-MM-DD') vencimiento, observacion
                  FROM venta_cuotas WHERE venta_id = ? ORDER BY numero
                """, id));
            v.put("pagos", db.queryForList("""
                SELECT id, to_char(fecha, 'YYYY-MM-DD') fecha, to_char(creado_en, 'HH24:MI') hora, monto, metodo, concepto,
                       comprobante IS NOT NULL "tieneComprobante"
                  FROM venta_pagos WHERE venta_id = ? ORDER BY id
                """, id));
            // estado de la galería principal del pedido y su entrega
            Map<String, Object> g = db.queryForList("""
                SELECT s.id, s.galeria_estado estado, s.produccion_estado produccion, s.inicio,
                       (SELECT f.id FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA'
                         ORDER BY f.favorita DESC, f.orden LIMIT 1) portada,
                       (SELECT url FROM galeria_enlaces e WHERE e.sesion_id = s.id AND e.etapa = 'EDICION') drive,
                       (SELECT url FROM galeria_enlaces e WHERE e.sesion_id = s.id AND e.etapa = 'TOMA') originales,
                       to_char((SELECT e.actualizado_en FROM galeria_enlaces e WHERE e.sesion_id = s.id AND e.etapa = 'EDICION'), 'YYYY-MM-DD') "driveSubido",
                       to_char((SELECT MAX(e.creado_en) FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo IN ('PAGADA', 'IMPRESA')),
                               'YYYY-MM-DD') "habilitadaEn"
                  FROM sesiones s WHERE s.venta_id = ? ORDER BY s.inicio DESC NULLS LAST LIMIT 1
                """, id).stream().findFirst().orElse(null);
            boolean fisicos = !((List<?>) v.get("productos")).isEmpty();
            boolean pagadoTodo = ((BigDecimal) v.get("saldo")).signum() == 0;
            v.put("conFisicos", fisicos);
            String estado = g == null ? null : (String) g.get("estado");
            v.put("estadoFotos", estado);
            v.put("sesionId", g == null ? null : g.get("id"));
            boolean digitalListo = pagadoTodo && estado != null
                    && (fisicos ? List.of("IMPRESA", "ENTREGADA") : List.of("PAGADA", "IMPRESA", "ENTREGADA")).contains(estado);
            v.put("drive", digitalListo && g != null ? g.get("drive") : null);
            v.put("driveDesde", digitalListo && g != null ? g.get("habilitadaEn") : null);
            // originales sin editar: también solo con todo pagado
            v.put("originales", digitalListo && g != null ? g.get("originales") : null);
            v.put("driveSubido", digitalListo && g != null ? g.get("driveSubido") : null);
            // con la producción aprobada ya puede venir: paga lo que falta al recoger
            boolean produccionLista = g != null && "APROBADA".equals(g.get("produccion"));
            boolean pagarAlRecoger = fisicos && produccionLista && "ENVIADA".equals(estado) && !pagadoTodo;
            v.put("pagarAlRecoger", pagarAlRecoger);
            v.put("listoParaRecoger", fisicos && ("IMPRESA".equals(estado) || pagarAlRecoger));
            v.put("portada", g == null || "TOMA".equals(estado) ? null : g.get("portada"));
            v.put("entregado", "ENTREGADA".equals(estado));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("nombre", yo.getNombre());
        db.queryForList("""
            SELECT documento_tipo "documentoTipo", documento_numero documento, telefono, email
              FROM clientes WHERE usuario_id = ? ORDER BY id LIMIT 1
            """, yo.getId()).stream().findFirst().ifPresent(out::putAll);
        out.put("sesiones", sesiones);
        out.put("pedidos", pedidos);
        return ResponseEntity.ok(out);
    }

    @GetMapping("/pagos/{id}/comprobante")
    public ResponseEntity<?> comprobante(@PathVariable long id, HttpServletRequest req) {
        Usuario yo = cliente(req);
        if (yo == null) return error(HttpStatus.FORBIDDEN, "Solo para clientes");
        return db.queryForList("""
            SELECT p.comprobante FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id JOIN clientes c ON c.id = v.cliente_id
             WHERE p.id = ? AND c.usuario_id = ?
            """, String.class, id, yo.getId()).stream().findFirst()
                .<ResponseEntity<?>>map(c -> ResponseEntity.ok(Map.of("comprobante", c == null ? "" : c)))
                .orElse(error(HttpStatus.NOT_FOUND, "Pago no encontrado"));
    }

    public record Cambio(String mensaje) {}

    /** El cliente pide otra fecha: el estudio la confirma (no se mueve sola). */
    @PostMapping("/sesiones/{id}/cambio-fecha")
    public ResponseEntity<?> cambioFecha(@PathVariable long id, @RequestBody Cambio c, HttpServletRequest req) {
        Usuario yo = cliente(req);
        if (yo == null) return error(HttpStatus.FORBIDDEN, "Solo para clientes");
        Map<String, Object> s = db.queryForList("""
            SELECT s.codigo, cl.nombre FROM sesiones s JOIN clientes cl ON cl.id = s.cliente_id
             WHERE s.id = ? AND cl.usuario_id = ? AND s.inicio > NOW()
            """, id, yo.getId()).stream().findFirst().orElse(null);
        if (s == null) return error(HttpStatus.NOT_FOUND, "Esa sesión no se puede cambiar");
        String mensaje = c.mensaje() == null ? "" : c.mensaje().strip();
        if (mensaje.length() > 200) mensaje = mensaje.substring(0, 200);
        db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT u.id, ?, LEFT(?, 300) FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre IN ('vendedor', 'administrador')
            """, id, s.get("nombre") + " pide cambiar la fecha de " + s.get("codigo") + (mensaje.isEmpty() ? "." : ": " + mensaje));
        return ResponseEntity.ok(Map.of("ok", "Listo. El estudio te escribirá para confirmar la nueva fecha."));
    }

    private List<Map<String, Object>> productos(String componentes, Object participantes) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (componentes == null || componentes.isBlank()) return out;
        int personas = participantes == null ? 1 : Math.max(1, ((Number) participantes).intValue());
        try {
            for (Map<String, Object> c : json.readValue(componentes, new TypeReference<List<Map<String, Object>>>() {})) {
                if (!"PRODUCTO".equals(c.get("tipo"))) continue;
                String nombre = db.queryForList("SELECT nombre FROM productos WHERE id = ?", String.class,
                        ((Number) c.get("id")).longValue()).stream().findFirst().orElse("Producto");
                int cantidad = (c.get("cantidad") == null ? 1 : ((Number) c.get("cantidad")).intValue()) * personas;
                out.add(Map.of("nombre", nombre, "cantidad", cantidad));
            }
        } catch (Exception ignorada) {
            // componentes mal guardados: sin productos
        }
        return out;
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("error", mensaje));
    }
}
