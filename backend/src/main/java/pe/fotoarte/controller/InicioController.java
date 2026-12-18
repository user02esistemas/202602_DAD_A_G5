package pe.fotoarte.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 *   GET /api/inicio/pendientes          lo que le falta hacer a cada rol, con su botón
 *   GET /api/agenda?desde=&hasta=       Cronograma en lista: sesiones por día con su venta,
 *                                       cliente, fotógrafo, lugar, paquete, servicios y productos
 */
@RestController
@RequestMapping("/api")
public class InicioController {

    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM");
    private final JdbcTemplate db;
    private final ObjectMapper json = new ObjectMapper();

    public InicioController(JdbcTemplate db) {
        this.db = db;
    }

    /** Un aviso: qué falta, para quién y a dónde lleva el botón. */
    private static Map<String, Object> aviso(String tipo, String titulo, String detalle, String boton,
                                             String seccion, String accion, Object id) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tipo", tipo);
        m.put("titulo", titulo);
        m.put("detalle", detalle);
        m.put("boton", boton);
        m.put("seccion", seccion);
        m.put("accion", accion);
        m.put("id", id);
        return m;
    }

    @GetMapping("/inicio/pendientes")
    public ResponseEntity<?> pendientes(HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        List<Map<String, Object>> out = new ArrayList<>();
        LocalDate hoy = LocalDate.now();

        if (AuthInterceptor.puede(req, "ventas.gestionar")) {
            if (db.queryForObject("SELECT COUNT(*) FROM caja_turnos WHERE cerrado_en IS NULL", Integer.class) == 0) {
                out.add(aviso("caja", "La caja está cerrada", "Ábrela para poder cobrar en efectivo.",
                        "Abrir caja", "caja", null, null));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT v.id, v.codigo, c.nombre cliente, q.numero, q.monto - q.pagado falta, q.vencimiento
                      FROM venta_cuotas q JOIN ventas v ON v.id = q.venta_id JOIN clientes c ON c.id = v.cliente_id
                     WHERE v.estado <> 'ANULADA' AND q.pagado < q.monto AND q.vencimiento <= ?
                     ORDER BY q.vencimiento, v.id LIMIT 20
                    """, Date.valueOf(hoy.plusDays(2)))) {
                LocalDate vence = ((Date) f.get("vencimiento")).toLocalDate();
                String cuando = vence.isBefore(hoy) ? "venció el " + DIA.format(vence)
                        : vence.equals(hoy) ? "vence hoy" : "vence el " + DIA.format(vence);
                out.add(aviso(vence.isAfter(hoy) ? "cobro" : "cobro-vencido",
                        f.get("codigo") + " · " + f.get("cliente"),
                        "Cuota " + f.get("numero") + " de S/ " + ((BigDecimal) f.get("falta")).setScale(2) + " " + cuando + ".",
                        "Cobrar", "ventas", "cobrar", f.get("id")));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT v.id, v.codigo, c.nombre cliente, COUNT(*) n
                      FROM sesiones s JOIN ventas v ON v.id = s.venta_id JOIN clientes c ON c.id = v.cliente_id
                     WHERE v.estado <> 'ANULADA' AND s.inicio IS NULL AND s.estado NOT IN ('CANCELADA', 'COMPLETADA')
                     GROUP BY v.id, c.nombre ORDER BY v.id LIMIT 20
                    """)) {
                out.add(aviso("programar", f.get("codigo") + " · " + f.get("cliente"),
                        "Tiene " + f.get("n") + (((Number) f.get("n")).intValue() == 1 ? " sesión sin fecha." : " sesiones sin fecha."),
                        "Programar", "ventas", "reprogramar", f.get("id")));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.galeria_estado = 'IMPRESA' ORDER BY s.id LIMIT 20
                    """)) {
                out.add(aviso("entrega", f.get("codigo") + " · " + f.get("cliente"),
                        "Sus fotos impresas están listas para recoger.", "Entregar", "fotos", null, f.get("id")));
            }
        }

        if (AuthInterceptor.puede(req, "fotos.subir") && yo != null) {
            boolean fotografo = "fotógrafo".equals(yo.getRol().getNombre());
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente, to_char(s.inicio, 'FMHH12:MI') || CASE WHEN EXTRACT(HOUR FROM s.inicio) < 12 THEN ' a. m.' ELSE ' p. m.' END hora FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.fotografo_id = ? AND s.inicio::date = CURRENT_DATE AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA', 'COMPLETADA')
                     ORDER BY s.inicio
                    """, yo.getId())) {
                out.add(aviso("sesion-hoy", f.get("codigo") + " · " + f.get("cliente"),
                        "Sesión hoy a las " + f.get("hora"),
                        // el fotógrafo no tiene Cronograma: lo suyo es «Mi agenda»
                        fotografo ? "Ver mi agenda" : "Ver cronograma", fotografo ? "mi-agenda" : "cronograma", null, null));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.fotografo_id = ? AND s.galeria_estado = 'TOMA' AND s.fin < NOW()
                       AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA') ORDER BY s.inicio LIMIT 20
                    """, yo.getId())) {
                out.add(aviso("subir", f.get("codigo") + " · " + f.get("cliente"),
                        "La sesión ya pasó: sube sus fotos.", "Subir fotos", "fotos", null, f.get("id")));
            }
        }

        if (AuthInterceptor.puede(req, "fotos.publicar") && yo != null) {
            // el editor, sólo lo suyo; el administrador, todo
            boolean soloMias = yo.soloEdicionAsignada();
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente, to_char(v.fecha_entrega, 'DD/MM') entrega
                      FROM sesiones s JOIN clientes c ON c.id = s.cliente_id LEFT JOIN ventas v ON v.id = s.venta_id
                     WHERE s.galeria_estado = 'EDICION' AND (NOT ? OR s.editor_id = ?)
                       AND s.revision_estado IS NULL AND s.produccion_estado IS NULL
                     ORDER BY v.fecha_entrega NULLS LAST, s.id LIMIT 20
                    """, soloMias, yo.getId())) {
                out.add(aviso("editar", f.get("codigo") + " · " + f.get("cliente"),
                        "Edita lo que eligió el cliente"
                                + (f.get("entrega") != null ? " (entrega " + f.get("entrega") + ")." : "."),
                        "Editar", "fotos", null, f.get("id")));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE (s.revision_estado = 'CORRECCION' OR s.produccion_estado = 'CORRECCION') AND (NOT ? OR s.editor_id = ?)
                     ORDER BY s.id LIMIT 20
                    """, soloMias, yo.getId())) {
                out.add(aviso("corregir", f.get("codigo") + " · " + f.get("cliente"),
                        "El vendedor pidió una corrección.", "Corregir", "fotos", null, f.get("id")));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.produccion_estado IN ('POR_IMPRIMIR', 'EN_IMPRESION', 'EN_ARMADO') AND (NOT ? OR s.editor_id = ?)
                     ORDER BY s.id LIMIT 20
                    """, soloMias, yo.getId())) {
                out.add(aviso("producir", f.get("codigo") + " · " + f.get("cliente"),
                        "Prepara sus productos físicos.", "Producir", "produccion", null, f.get("id")));
            }
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                      JOIN ventas v ON v.id = s.venta_id JOIN paquetes p ON p.id = v.paquete_id
                     WHERE s.galeria_estado = 'PAGADA' AND p.componentes_json LIKE '%"PRODUCTO"%' AND (NOT ? OR s.editor_id = ?)
                       AND s.produccion_estado IS NULL
                     ORDER BY s.id LIMIT 20
                    """, soloMias, yo.getId())) {
                out.add(aviso("imprimir", f.get("codigo") + " · " + f.get("cliente"),
                        "Ya pagó: imprime sus fotos y avisa que están listas.", "Imprimir", "fotos", null, f.get("id")));
            }
        }
        if (AuthInterceptor.puede(req, "pedidos.gestionar")) {
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente, s.produccion_estado = 'LISTO_REVISION' produccion
                      FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.revision_estado = 'EN_REVISION' OR s.produccion_estado = 'LISTO_REVISION' ORDER BY s.id LIMIT 20
                    """)) {
                out.add(aviso("revisar", f.get("codigo") + " · " + f.get("cliente"),
                        Boolean.TRUE.equals(f.get("produccion")) ? "La producción está lista: revísala." : "La edición está lista: revísala.",
                        "Revisar", "fotos", null, f.get("id")));
            }
        }
        if (AuthInterceptor.puede(req, "configuracion.gestionar")) {
            for (Map<String, Object> f : db.queryForList("""
                    SELECT s.id, s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
                     WHERE s.galeria_estado IN ('EDICION', 'PAGADA') AND s.editor_id IS NULL ORDER BY s.id LIMIT 20
                    """)) {
                out.add(aviso("asignar", f.get("codigo") + " · " + f.get("cliente"),
                        "No tiene editor: asígnale uno.", "Asignar editor", "fotos", null, f.get("id")));
            }
        }
        return ResponseEntity.ok(out);
    }

    /**
     * Resumen del día para quien vende: cifras de hoy, lo que falta y lo que ya se hizo.
     */
    @GetMapping("/inicio/resumen")
    public ResponseEntity<?> resumen(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Sin permiso"));
        }
        Date hoy = Date.valueOf(LocalDate.now());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cifras", db.queryForMap("""
            SELECT (SELECT COUNT(*) FROM ventas WHERE creado_en::date = ? AND estado <> 'ANULADA') "ventasHoy",
                   (SELECT COALESCE(SUM(total), 0) FROM ventas WHERE creado_en::date = ? AND estado <> 'ANULADA') "vendidoHoy",
                   (SELECT COALESCE(SUM(monto), 0) FROM venta_pagos WHERE fecha = ?) "cobradoHoy",
                   (SELECT COUNT(*) FROM sesiones WHERE inicio::date = ? AND estado NOT IN ('CANCELADA', 'REPROGRAMADA')) "sesionesHoy",
                   (SELECT COALESCE(SUM(q.monto - q.pagado), 0) FROM venta_cuotas q JOIN ventas v ON v.id = q.venta_id
                     WHERE v.estado <> 'ANULADA') "porCobrar",
                   (SELECT COUNT(DISTINCT q.venta_id) FROM venta_cuotas q JOIN ventas v ON v.id = q.venta_id
                     WHERE v.estado <> 'ANULADA' AND q.pagado < q.monto AND q.vencimiento < ?) "vencidas",
                   (SELECT COUNT(*) FROM sesiones WHERE galeria_estado = 'IMPRESA') "porEntregar",
                   (SELECT COUNT(*) FROM caja_turnos WHERE cerrado_en IS NULL) > 0 "cajaAbierta"
            """, hoy, hoy, hoy, hoy, hoy));
        out.put("hecho", db.queryForList("""
            SELECT * FROM (
              SELECT 'venta' tipo, v.creado_en momento, v.codigo, c.nombre cliente, v.total monto,
                     COALESCE(v.detalle, p.nombre, 'Venta') detalle
                FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN paquetes p ON p.id = v.paquete_id
               WHERE v.creado_en::date = ?
              UNION ALL
              SELECT 'cobro', pg.creado_en, v.codigo, c.nombre, pg.monto, COALESCE(pg.concepto, 'Cobro') || ' · ' || initcap(pg.metodo)
                FROM venta_pagos pg JOIN ventas v ON v.id = pg.venta_id JOIN clientes c ON c.id = v.cliente_id
               WHERE pg.fecha = ?
              UNION ALL
              SELECT 'anulada', v.anulada_en, v.codigo, c.nombre, NULL, v.anulada_motivo
                FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE v.anulada_en::date = ?
            ) h ORDER BY momento DESC LIMIT 12
            """, hoy, hoy, hoy).stream().map(f -> {
                Map<String, Object> m = new LinkedHashMap<>(f);
                m.put("hora", f.get("momento") == null ? "" : String.valueOf(f.get("momento")).substring(11, 16));
                m.remove("momento");
                return m;
            }).toList());
        return ResponseEntity.ok(out);
    }

    @GetMapping("/agenda")
    public ResponseEntity<?> agenda(@RequestParam LocalDate desde, @RequestParam LocalDate hasta, HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (!AuthInterceptor.puede(req, "sesiones.ver") || yo == null || "cliente".equals(yo.getRol().getNombre())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "No tienes permiso para ver la agenda"));
        }
        if (hasta.isBefore(desde) || desde.plusDays(120).isBefore(hasta)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Elige un rango de hasta 4 meses"));
        }
        Map<Long, String> servicios = nombres("servicios");
        Map<Long, String> productos = nombres("productos");

        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> f : db.queryForList("""
                SELECT s.id, s.codigo, to_char(s.inicio, 'YYYY-MM-DD"T"HH24:MI') inicio,
                       to_char(s.fin, 'YYYY-MM-DD"T"HH24:MI') fin, s.estado, s.asunto, s.lugar, s.personas, s.venta_id "ventaId",
                       CASE WHEN s.lugar <> 'ESTUDIO' THEN regexp_replace(s.notas, '^Dirección: ', '') END direccion,
                       v.codigo venta, v.estado "ventaEstado", v.horas_extra "horasExtra", v.participantes,
                       c.nombre cliente, u.nombre fotografo,
                       COALESCE(v.detalle, p.nombre) paquete, p.componentes_json componentes,
                       v.tematica, COALESCE(p.fotos_tomar, p.cantidad_fotos * 3) "fotosTomar", s.fotografo_id "fotografoId"
                  FROM sesiones s
                  JOIN clientes c ON c.id = s.cliente_id
                  LEFT JOIN usuarios u ON u.id = s.fotografo_id
                  LEFT JOIN ventas v ON v.id = s.venta_id
                  LEFT JOIN paquetes p ON p.id = v.paquete_id
                 WHERE s.inicio >= ? AND s.inicio < ?
                   AND (? OR s.fotografo_id = ?)
                 ORDER BY s.inicio, s.id
                """, Date.valueOf(desde), Date.valueOf(hasta.plusDays(1)),
                // el fotógrafo sólo ve las suyas; quien gestiona sesiones, todas
                AuthInterceptor.puede(req, "sesiones.gestionar"), yo.getId())) {
            List<String> incluye = new ArrayList<>();
            String componentes = (String) f.remove("componentes");
            if (componentes != null && !componentes.isBlank()) {
                try {
                    int personas = f.get("participantes") == null ? 1 : ((Number) f.get("participantes")).intValue();
                    for (Map<String, Object> c : json.readValue(componentes, new TypeReference<List<Map<String, Object>>>() {})) {
                        long id = ((Number) c.get("id")).longValue();
                        int cantidad = c.get("cantidad") == null ? 1 : ((Number) c.get("cantidad")).intValue();
                        if ("SERVICIO".equals(c.get("tipo"))) incluye.add(servicios.getOrDefault(id, "Servicio"));
                        else incluye.add(productos.getOrDefault(id, "Producto") + " ×" + cantidad * Math.max(1, personas));
                    }
                } catch (Exception ignorada) {
                    // paquete con componentes mal guardados: se muestra sin ellos
                }
            }
            int horas = f.get("horasExtra") == null ? 0 : ((Number) f.get("horasExtra")).intValue();
            if (horas > 0) incluye.add(horas + (horas == 1 ? " hora adicional" : " horas adicionales"));
            f.put("incluye", incluye);
            out.add(f);
        }
        return ResponseEntity.ok(out);
    }

    private Map<Long, String> nombres(String tabla) {
        Map<Long, String> m = new HashMap<>();
        for (Map<String, Object> f : db.queryForList("SELECT id, nombre FROM " + tabla)) {
            m.put(((Number) f.get("id")).longValue(), (String) f.get("nombre"));
        }
        return m;
    }
}
