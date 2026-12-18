package pe.fotoarte.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reportes del estudio: ventas, sesiones atendidas y actividad.
 *
 * Todo son consultas de agregación sobre las tablas que ya existen
 * (`ventas`, `venta_cuotas`, `sesiones`, `clientes`), nunca se guarda
 * nada: el módulo sólo lee, así que trabaja en sólo lectura.
 *
 * Periodo: [desde, hasta) — `hasta` es EXCLUSIVA, igual que en el resto
 * del panel. Las sesiones se cuentan por su fecha de inicio; las que
 * todavía no tienen día entran por su fecha de creación.
 */
@Service
public class ReportesService {

    private static final DateTimeFormatter MES = DateTimeFormatter.ofPattern("yyyy-MM");

    /** Condición de periodo sobre `sesiones` (incluye las sin fecha). */
    private static final String PERIODO_SESION =
            "((s.inicio IS NOT NULL AND s.inicio >= ? AND s.inicio < ?) "
          + " OR (s.inicio IS NULL AND s.creado_en >= ? AND s.creado_en < ?))";

    private final JdbcTemplate db;

    public ReportesService(JdbcTemplate db) {
        this.db = db;
    }

    /** Cifras grandes del periodo: lo que se vendió, lo cobrado y la agenda. */
    @Transactional(readOnly = true)
    public Map<String, Object> resumen(LocalDate desde, LocalDate hasta) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("desde", desde.toString());
        out.put("hasta", hasta.toString());

        Map<String, Object> fila = db.queryForMap(
                "SELECT COUNT(*) cantidad, "
              + " COALESCE(SUM(v.total), 0) total, "
              + " COALESCE(SUM(c.cobrado), 0) cobrado "
              + "FROM ventas v "
              + "LEFT JOIN (SELECT venta_id, SUM(pagado) cobrado FROM venta_cuotas GROUP BY venta_id) c "
              + "       ON c.venta_id = v.id "
              + "WHERE v.estado <> 'ANULADA' AND v.creado_en >= ? AND v.creado_en < ?",
                ts(desde), ts(hasta));

        BigDecimal total = decimal(fila.get("total"));
        BigDecimal cobrado = decimal(fila.get("cobrado"));
        out.put("ventas", mapa(
                "cantidad", entero(fila.get("cantidad")),
                "total", total,
                "cobrado", cobrado,
                "pendiente", total.subtract(cobrado),
                "ticketMedio", promedio(total, entero(fila.get("cantidad")))));

        Map<String, Object> sesiones = db.queryForMap(
                "SELECT COUNT(*) total, "
              + " COUNT(*) FILTER (WHERE s.estado = 'COMPLETADA') completadas, "
              + " COUNT(*) FILTER (WHERE s.estado = 'CONFIRMADA') confirmadas, "
              + " COUNT(*) FILTER (WHERE s.estado = 'PENDIENTE') pendientes, "
              + " COUNT(*) FILTER (WHERE s.estado = 'CANCELADA') canceladas, "
              + " COUNT(*) FILTER (WHERE s.inicio IS NULL) sinFecha, "
              + " COALESCE(SUM(EXTRACT(EPOCH FROM s.fin - s.inicio) / 60), 0) minutos, "
              + " AVG(s.personas) personas "
              + "FROM sesiones s WHERE " + PERIODO_SESION,
                ts(desde), ts(hasta), ts(desde), ts(hasta));

        out.put("sesiones", mapa(
                "total", entero(sesiones.get("total")),
                "completadas", entero(sesiones.get("completadas")),
                "confirmadas", entero(sesiones.get("confirmadas")),
                "pendientes", entero(sesiones.get("pendientes")),
                "canceladas", entero(sesiones.get("canceladas")),
                "sinFecha", entero(sesiones.get("sinFecha")),
                "horas", horas(sesiones.get("minutos")),
                "personasMedia", media(sesiones.get("personas"))));

        Map<String, Object> clientes = db.queryForMap(
                "SELECT (SELECT COUNT(*) FROM clientes WHERE activo) total, "
              + " (SELECT COUNT(*) FROM clientes WHERE creado_en >= ? AND creado_en < ?) nuevos",
                ts(desde), ts(hasta));
        out.put("clientes", mapa(
                "total", entero(clientes.get("total")),
                "nuevos", entero(clientes.get("nuevos"))));

        return out;
    }

    /** Serie mensual, reparto por estado y modalidad, paquetes y clientes. */
    @Transactional(readOnly = true)
    public Map<String, Object> ventas(LocalDate desde, LocalDate hasta) {
        Map<String, Object> out = new LinkedHashMap<>();

        // serie mensual con los meses vacíos rellenos para poder dibujarla
        Map<String, Map<String, Object>> porMes = new LinkedHashMap<>();
        for (Map<String, Object> fila : db.queryForList(
                "SELECT TO_CHAR(v.creado_en, 'YYYY-MM') mes, COUNT(*) cantidad, "
              + " SUM(v.total) total, COALESCE(SUM(c.cobrado), 0) cobrado "
              + "FROM ventas v "
              + "LEFT JOIN (SELECT venta_id, SUM(pagado) cobrado FROM venta_cuotas GROUP BY venta_id) c "
              + "       ON c.venta_id = v.id "
              + "WHERE v.estado <> 'ANULADA' AND v.creado_en >= ? AND v.creado_en < ? "
              + "GROUP BY mes ORDER BY mes",
                ts(desde), ts(hasta))) {
            porMes.put(String.valueOf(fila.get("mes")), fila);
        }
        List<Map<String, Object>> meses = new ArrayList<>();
        for (String mes : rangoMensuales(desde, hasta)) {
            Map<String, Object> fila = porMes.get(mes);
            meses.add(mapa(
                    "mes", mes,
                    "cantidad", fila == null ? 0 : entero(fila.get("cantidad")),
                    "total", fila == null ? BigDecimal.ZERO : decimal(fila.get("total")),
                    "cobrado", fila == null ? BigDecimal.ZERO : decimal(fila.get("cobrado"))));
        }
        out.put("meses", meses);

        out.put("estados", tabular(
                "SELECT estado clave, COUNT(*) cantidad, SUM(total) total "
              + "FROM ventas WHERE creado_en >= ? AND creado_en < ? "
              + "GROUP BY estado ORDER BY total DESC", desde, hasta));

        out.put("modalidades", tabular(
                "SELECT modalidad_pago clave, COUNT(*) cantidad, SUM(total) total "
              + "FROM ventas WHERE estado <> 'ANULADA' AND creado_en >= ? AND creado_en < ? "
              + "GROUP BY modalidad_pago ORDER BY total DESC", desde, hasta));

        out.put("paquetes", tabular(
                "SELECT COALESCE(p.nombre, 'Sin paquete') clave, COUNT(*) cantidad, SUM(v.total) total "
              + "FROM ventas v LEFT JOIN paquetes p ON p.id = v.paquete_id "
              + "WHERE v.estado <> 'ANULADA' AND v.creado_en >= ? AND v.creado_en < ? "
              + "GROUP BY COALESCE(p.nombre, 'Sin paquete') ORDER BY total DESC LIMIT 5",
                desde, hasta));

        out.put("topClientes", tabular(
                "SELECT c.nombre clave, COUNT(*) cantidad, SUM(v.total) total, "
              + " COALESCE(SUM(cu.cobrado), 0) cobrado "
              + "FROM ventas v "
              + "JOIN clientes c ON c.id = v.cliente_id "
              + "LEFT JOIN (SELECT venta_id, SUM(pagado) cobrado FROM venta_cuotas GROUP BY venta_id) cu "
              + "       ON cu.venta_id = v.id "
              + "WHERE v.estado <> 'ANULADA' AND v.creado_en >= ? AND v.creado_en < ? "
              + "GROUP BY c.id, c.nombre ORDER BY total DESC LIMIT 5",
                desde, hasta));

        return out;
    }

    /** Sesiones atendidas: estados, destinos, serie mensual y días de la semana. */
    @Transactional(readOnly = true)
    public Map<String, Object> sesiones(LocalDate desde, LocalDate hasta) {
        Map<String, Object> out = new LinkedHashMap<>();
        Object[] args = { ts(desde), ts(hasta), ts(desde), ts(hasta) };

        List<Map<String, Object>> estados = new ArrayList<>();
        Map<String, Integer> vistos = new LinkedHashMap<>();
        for (Map<String, Object> fila : db.queryForList(
                "SELECT estado, COUNT(*) cantidad FROM sesiones s WHERE " + PERIODO_SESION
              + " GROUP BY estado", args)) {
            vistos.put(String.valueOf(fila.get("estado")), entero(fila.get("cantidad")));
        }
        for (String estado : List.of("PENDIENTE", "CONFIRMADA", "COMPLETADA", "CANCELADA")) {
            estados.add(mapa("estado", estado, "cantidad", vistos.getOrDefault(estado, 0)));
        }
        out.put("estados", estados);

        List<Map<String, Object>> destinos = new ArrayList<>();
        Map<String, Integer> vistosDestino = new LinkedHashMap<>();
        for (Map<String, Object> fila : db.queryForList(
                "SELECT COALESCE(destino, 'ESTUDIO') destino, COUNT(*) cantidad "
              + "FROM sesiones s WHERE " + PERIODO_SESION
              + " GROUP BY COALESCE(destino, 'ESTUDIO')", args)) {
            vistosDestino.put(String.valueOf(fila.get("destino")), entero(fila.get("cantidad")));
        }
        for (String destino : List.of("ESTUDIO", "DOMICILIO", "ONLINE")) {
            destinos.add(mapa("destino", destino, "cantidad", vistosDestino.getOrDefault(destino, 0)));
        }
        out.put("destinos", destinos);

        // serie mensual (sólo las que ya tienen día)
        Map<String, Map<String, Object>> porMes = new LinkedHashMap<>();
        for (Map<String, Object> fila : db.queryForList(
                "SELECT TO_CHAR(inicio, 'YYYY-MM') mes, COUNT(*) total, "
              + " COUNT(*) FILTER (WHERE estado = 'COMPLETADA') completadas "
              + "FROM sesiones WHERE inicio >= ? AND inicio < ? GROUP BY mes ORDER BY mes",
                ts(desde), ts(hasta))) {
            porMes.put(String.valueOf(fila.get("mes")), fila);
        }
        List<Map<String, Object>> meses = new ArrayList<>();
        for (String mes : rangoMensuales(desde, hasta)) {
            Map<String, Object> fila = porMes.get(mes);
            meses.add(mapa(
                    "mes", mes,
                    "total", fila == null ? 0 : entero(fila.get("total")),
                    "completadas", fila == null ? 0 : entero(fila.get("completadas"))));
        }
        out.put("meses", meses);

        // 1 = lunes … 7 = domingo
        Map<Integer, Integer> porDia = new LinkedHashMap<>();
        for (int d = 1; d <= 7; d++) porDia.put(d, 0);
        for (Map<String, Object> fila : db.queryForList(
                "SELECT EXTRACT(ISODOW FROM inicio) dia, COUNT(*) cantidad "
              + "FROM sesiones WHERE inicio >= ? AND inicio < ? GROUP BY EXTRACT(ISODOW FROM inicio)",
                ts(desde), ts(hasta))) {
            porDia.put(entero(fila.get("dia")), entero(fila.get("cantidad")));
        }
        List<Map<String, Object>> dias = new ArrayList<>();
        porDia.forEach((dia, cantidad) -> dias.add(mapa("dia", dia, "cantidad", cantidad)));
        out.put("dias", dias);

        Map<String, Object> global = db.queryForMap(
                "SELECT COUNT(*) total, AVG(personas) personas, "
              + " COALESCE(SUM(EXTRACT(EPOCH FROM fin - inicio) / 60), 0) minutos "
              + "FROM sesiones s WHERE " + PERIODO_SESION, args);
        out.put("horas", horas(global.get("minutos")));
        out.put("personasMedia", media(global.get("personas")));
        out.put("sinFecha", entero(db.queryForObject(
                "SELECT COUNT(*) FROM sesiones s WHERE s.inicio IS NULL AND " + PERIODO_SESION,
                Integer.class, args)));

        return out;
    }

    // ── utilidades ─────────────────────────────────────────
    /** [{ clave, cantidad, total, cobrado? }] — `cobrado` sólo si la consulta lo trae. */
    private List<Map<String, Object>> tabular(String sql, LocalDate desde, LocalDate hasta) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> fila : db.queryForList(sql, ts(desde), ts(hasta))) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("clave", String.valueOf(fila.get("clave")));
            item.put("cantidad", entero(fila.get("cantidad")));
            item.put("total", decimal(fila.get("total")));
            if (fila.containsKey("cobrado")) item.put("cobrado", decimal(fila.get("cobrado")));
            out.add(item);
        }
        return out;
    }

    /** Meses del periodo (máximo 24) para rellenar los huecos de la gráfica. */
    private static List<String> rangoMensuales(LocalDate desde, LocalDate hasta) {
        List<String> out = new ArrayList<>();
        LocalDate m = desde.withDayOfMonth(1);
        LocalDate fin = hasta.withDayOfMonth(1);
        while (!m.isAfter(fin) && out.size() < 24) {
            out.add(m.format(MES));
            m = m.plusMonths(1);
        }
        return out;
    }

    private static java.sql.Timestamp ts(LocalDate fecha) {
        return java.sql.Timestamp.valueOf(fecha.atStartOfDay());
    }

    private static BigDecimal decimal(Object v) {
        BigDecimal d = v == null ? null : new BigDecimal(String.valueOf(v));
        return d == null ? BigDecimal.ZERO : d;
    }

    private static Integer entero(Object v) {
        if (v == null) return 0;
        return new BigDecimal(String.valueOf(v)).intValue();
    }

    private static Object horas(Object minutos) {
        if (minutos == null) return 0;
        return new BigDecimal(String.valueOf(minutos))
                .divide(BigDecimal.valueOf(60), 1, RoundingMode.HALF_UP);
    }

    private static Object media(Object v) {
        if (v == null) return null;
        return new BigDecimal(String.valueOf(v)).setScale(1, RoundingMode.HALF_UP);
    }

    private static BigDecimal promedio(BigDecimal total, int cantidad) {
        if (cantidad <= 0) return BigDecimal.ZERO;
        return total.divide(BigDecimal.valueOf(cantidad), 2, RoundingMode.HALF_UP);
    }

    private static Map<String, Object> mapa(Object... claves) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < claves.length; i += 2) m.put((String) claves[i], claves[i + 1]);
        return m;
    }
}
