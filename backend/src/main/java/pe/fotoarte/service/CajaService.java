package pe.fotoarte.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Caja del día: lo que falta cobrar y lo cobrado, por método de pago. */
@Service
public class CajaService {
    private final JdbcTemplate db;

    public CajaService(JdbcTemplate db) {
        this.db = db;
    }

    /** La misma fila serializa pagos, movimientos y cierre. */
    public Long bloquearTurnoAbierto() {
        return db.queryForList("SELECT id FROM caja_turnos WHERE cerrado_en IS NULL FOR UPDATE", Long.class)
                .stream().findFirst().orElse(null);
    }

    @Transactional
    public Map<String, Object> abrir(long usuario, BigDecimal montoInicial) {
        if (db.update("""
            INSERT INTO caja_turnos (abierto_por, monto_inicial) VALUES (?, ?)
            ON CONFLICT ((1)) WHERE cerrado_en IS NULL DO NOTHING
            """, usuario, montoInicial) == 0) {
            throw conflicto("La caja ya está abierta");
        }
        return dia(LocalDate.now());
    }

    @Transactional
    public Map<String, Object> mover(long usuario, String tipo, String concepto, BigDecimal monto) {
        long id = exigirTurno();
        if ("GASTO".equals(tipo) && monto.compareTo(esperado(id)) > 0) {
            throw conflicto("No hay tanto efectivo en caja");
        }
        db.update("""
            INSERT INTO caja_movimientos (turno_id, tipo, concepto, monto, usuario_id) VALUES (?, ?, ?, ?, ?)
            """, id, tipo, concepto.strip(), monto, usuario);
        return dia(LocalDate.now());
    }

    @Transactional
    public Map<String, Object> cerrar(long usuario, BigDecimal contado, String nota) {
        long id = exigirTurno();
        BigDecimal esperado = esperado(id);
        if (contado.compareTo(esperado) != 0 && (nota == null || nota.isBlank())) {
            throw new CajaException(HttpStatus.BAD_REQUEST, "Explica la diferencia");
        }
        db.update("""
            UPDATE caja_turnos SET cerrado_por = ?, cerrado_en = clock_timestamp(),
                   esperado = ?, contado = ?, nota = ? WHERE id = ?
            """, usuario, esperado, contado, nota == null || nota.isBlank() ? null : nota.strip(), id);
        return dia(LocalDate.now());
    }

    private long exigirTurno() {
        Long id = bloquearTurnoAbierto();
        if (id == null) throw conflicto("Abre la caja primero");
        return id;
    }

    private static CajaException conflicto(String mensaje) {
        return new CajaException(HttpStatus.CONFLICT, mensaje);
    }

    private static final String TOTALES = """
        SELECT t.id, t.abierto_en "abiertoEn", u.nombre "abiertoPor", t.monto_inicial "montoInicial",
               COALESCE((SELECT SUM(p.monto) FROM venta_pagos p
                          WHERE p.turno_id = t.id AND p.metodo = 'EFECTIVO'), 0.00) efectivo,
               COALESCE(m.ingresos, 0.00) ingresos, COALESCE(m.gastos, 0.00) gastos
          FROM caja_turnos t JOIN usuarios u ON u.id = t.abierto_por
          LEFT JOIN LATERAL (
              SELECT SUM(monto) FILTER (WHERE tipo = 'INGRESO') ingresos,
                     SUM(monto) FILTER (WHERE tipo = 'GASTO') gastos
                FROM caja_movimientos WHERE turno_id = t.id
          ) m ON TRUE
        """;

    private Map<String, Object> turno(String filtro, Object... args) {
        return db.queryForList(TOTALES + filtro, args).stream().findFirst().map(t -> {
            BigDecimal esperado = ((BigDecimal) t.get("montoInicial")).add((BigDecimal) t.get("efectivo"))
                    .add((BigDecimal) t.get("ingresos")).subtract((BigDecimal) t.get("gastos"));
            t.put("esperado", esperado);
            return t;
        }).orElse(null);
    }

    private BigDecimal esperado(long id) {
        return (BigDecimal) turno("WHERE t.id = ?", id).get("esperado");
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dia(LocalDate fecha) {
        List<Map<String, Object>> metodos = db.queryForList("""
            SELECT metodo, COUNT(*) cantidad, SUM(monto) total
              FROM venta_pagos WHERE fecha = ? GROUP BY metodo ORDER BY total DESC
            """, fecha);
        Map<String, Object> caja = new LinkedHashMap<>();
        caja.put("fecha", fecha);
        caja.put("total", metodos.stream().map(m -> (BigDecimal) m.get("total")).reduce(BigDecimal.ZERO, BigDecimal::add));
        caja.put("metodos", metodos);
        caja.put("pagos", db.queryForList("""
            SELECT p.id, p.venta_id "ventaId", v.codigo, c.nombre cliente, p.concepto, p.metodo, p.monto, p.creado_en "creadoEn",
                   co.serie || '-' || lpad(co.numero::text, 8, '0') numero, co.estado "estadoSunat"
              FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id JOIN clientes c ON c.id = v.cliente_id
              LEFT JOIN comprobantes co ON co.pago_id = p.id
             WHERE p.fecha = ? ORDER BY p.id DESC
            """, fecha));
        caja.put("fotos", db.queryForList("""
            SELECT s.id, s.codigo, c.nombre cliente, s.inicio, COUNT(f.id) elegidas, s.venta_id IS NOT NULL "conVenta",
                   (SELECT SUM(q.monto - q.pagado) FROM venta_cuotas q WHERE q.venta_id = s.venta_id) saldo
              FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
              JOIN galeria_fotos f ON f.sesion_id = s.id AND f.favorita
             WHERE s.galeria_estado = 'ENVIADA' GROUP BY s.id, c.nombre ORDER BY s.inicio
            """));
        caja.put("ventas", db.queryForList("""
            SELECT v.id, v.codigo, c.nombre cliente, COALESCE(v.detalle, p.nombre, 'Venta') detalle,
                   SUM(q.monto - q.pagado) saldo, MIN(q.vencimiento) vence
              FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN paquetes p ON p.id = v.paquete_id
              JOIN venta_cuotas q ON q.venta_id = v.id AND q.pagado < q.monto
             WHERE NOT EXISTS (SELECT 1 FROM sesiones s WHERE s.venta_id = v.id AND s.galeria_estado = 'ENVIADA')
             GROUP BY v.id, c.nombre, p.nombre ORDER BY vence NULLS LAST, v.id
            """));
        Map<String, Object> turno = turno("WHERE t.cerrado_en IS NULL");
        if (turno != null) {
            turno.put("movimientos", db.queryForList("""
                SELECT m.id, m.tipo, m.concepto, m.monto, u.nombre usuario, m.creado_en "creadoEn"
                  FROM caja_movimientos m JOIN usuarios u ON u.id = m.usuario_id
                 WHERE m.turno_id = ? ORDER BY m.id
                """, turno.get("id")));
        }
        caja.put("turno", turno);
        caja.put("cierres", db.queryForList("""
            SELECT t.id, t.abierto_en "abiertoEn", a.nombre "abiertoPor", t.cerrado_en "cerradoEn",
                   c.nombre "cerradoPor", t.monto_inicial "montoInicial", t.esperado, t.contado,
                   t.contado - t.esperado diferencia, t.nota
              FROM caja_turnos t JOIN usuarios a ON a.id = t.abierto_por
              JOIN usuarios c ON c.id = t.cerrado_por
             WHERE t.cerrado_en IS NOT NULL ORDER BY t.cerrado_en DESC, t.id DESC LIMIT 10
            """));
        return caja;
    }
}
