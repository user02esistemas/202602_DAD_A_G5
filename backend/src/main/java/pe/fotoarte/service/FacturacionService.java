package pe.fotoarte.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * BOLETAS Y FACTURAS ELECTRÓNICAS. Cada pago emite la suya: factura si el
 * cliente tiene RUC, boleta en los demás casos. El cobro solo la deja
 * PENDIENTE; aquí se firma y se envía a SUNAT. Si SUNAT no responde, el cobro
 * ya está hecho y el envío se reintenta solo, cada vez más espaciado.
 */
@Service
public class FacturacionService {

    private static final Logger LOG = LoggerFactory.getLogger(FacturacionService.class);
    /** El precio del estudio ya incluye el IGV: se separa dividiendo entre 1.18. */
    private static final BigDecimal CON_IGV = new BigDecimal("1.18");
    private static final int[] ESPERAS = {10, 30, 60, 300, 900, 3600};

    private final JdbcTemplate db;
    private final ComprobanteXml xml;
    private final SunatCliente sunat;
    private final boolean activa;

    public FacturacionService(JdbcTemplate db, ComprobanteXml xml, SunatCliente sunat,
                              @Value("${facturacion.activa}") boolean activa) {
        this.db = db;
        this.xml = xml;
        this.sunat = sunat;
        this.activa = activa;
    }

    /** Dentro de la transacción del cobro: si el cobro se deshace, el número también. */
    public void emitir(long pagoId, BigDecimal total) {
        if (!activa || total.signum() <= 0) return;
        Map<String, Object> c = db.queryForMap("""
            SELECT c.nombre, upper(btrim(COALESCE(c.documento_tipo, ''))) tipo, btrim(COALESCE(c.documento_numero, '')) documento
              FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id JOIN clientes c ON c.id = v.cliente_id WHERE p.id = ?
            """, pagoId);
        String documento = (String) c.get("documento");
        String tipoDoc = documento.isEmpty() ? "-" : switch ((String) c.get("tipo")) {
            case "RUC" -> "6";
            case "DNI" -> "1";
            case "CE" -> "4";
            case "PAS" -> "7";
            default -> "0";
        };
        String tipo = "6".equals(tipoDoc) ? "01" : "03";
        BigDecimal base = total.divide(CON_IGV, 2, RoundingMode.HALF_UP);
        Map<String, Object> s = db.queryForMap(
                "UPDATE comprobante_series SET ultimo = ultimo + 1 WHERE tipo = ? RETURNING serie, ultimo", tipo);
        db.update("""
            INSERT INTO comprobantes (pago_id, tipo, serie, numero, cliente_tipo_doc, cliente_documento, cliente_nombre, base, igv, total)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            """, pagoId, tipo, s.get("serie"), s.get("ultimo"), tipoDoc, documento.isEmpty() ? "-" : documento,
                c.get("nombre"), base, total.subtract(base), total);
    }

    @Scheduled(initialDelay = 10_000, fixedDelay = 3_000)
    public void enviarPendientes() {
        if (!activa) return;
        try {
            for (Map<String, Object> c = siguiente(); c != null; c = siguiente()) enviar(c);
        } catch (RuntimeException e) {
            LOG.warn("No se pudieron enviar los comprobantes: {}", e.getMessage());
        }
    }

    /** Toma uno y lo aparta dos minutos: si el equipo se apaga a medias, vuelve a salir solo. */
    private Map<String, Object> siguiente() {
        List<Map<String, Object>> filas = db.queryForList("""
            UPDATE comprobantes SET intentos = intentos + 1, proximo_intento = LOCALTIMESTAMP + INTERVAL '2 minutes'
             WHERE id = (SELECT id FROM comprobantes WHERE estado = 'PENDIENTE' AND proximo_intento <= LOCALTIMESTAMP
                          ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
            RETURNING *
            """);
        return filas.isEmpty() ? null : filas.get(0);
    }

    private void enviar(Map<String, Object> c) {
        long id = ((Number) c.get("id")).longValue();
        int intento = ((Number) c.get("intentos")).intValue();
        String codigo = String.format("%s-%08d", c.get("serie"), ((Number) c.get("numero")).intValue());
        try {
            String firmado = (String) c.get("xml");
            if (firmado == null) firmado = preparar(id, c);
            SunatCliente.Respuesta r = sunat.enviar((String) c.get("tipo"), codigo, firmado);
            // 1033 = ya registrado: en un reintento significa que el envío anterior sí llegó
            boolean yaEstaba = r.codigo() == 1033 && intento > 1;
            if (r.temporal()) {
                reintentar(id, intento, codigo, r.mensaje());
            } else {
                String estado = r.aceptado() || yaEstaba ? "ACEPTADO" : "RECHAZADO";
                db.update("UPDATE comprobantes SET estado = ?, cdr = ?, mensaje = LEFT(?, 500), respondido_en = LOCALTIMESTAMP WHERE id = ?",
                        estado, r.cdr(), r.codigo() == 0 ? r.mensaje() : r.codigo() + " · " + r.mensaje(), id);
                LOG.info("Comprobante {} {}: {} {}", codigo, estado, r.codigo(), r.mensaje());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            reintentar(id, intento, codigo, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
        }
    }

    private void reintentar(long id, int intento, String codigo, String motivo) {
        int espera = ESPERAS[Math.min(intento, ESPERAS.length) - 1];
        db.update("UPDATE comprobantes SET mensaje = LEFT(?, 500), proximo_intento = LOCALTIMESTAMP + make_interval(secs => ?) WHERE id = ?",
                motivo, espera, id);
        LOG.warn("Comprobante {} sin enviar (intento {}), se reintenta en {} s: {}", codigo, intento, espera, motivo);
    }

    /** Firma una sola vez: los reintentos mandan exactamente el mismo documento. */
    private String preparar(long id, Map<String, Object> c) throws Exception {
        String descripcion = db.queryForObject("SELECT " + DESCRIPCION + """
              FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id LEFT JOIN paquetes pq ON pq.id = v.paquete_id WHERE p.id = ?
            """, String.class, c.get("pago_id"));
        ComprobanteXml.Firmado f = xml.firmar(new ComprobanteXml.Datos((String) c.get("tipo"), (String) c.get("serie"),
                ((Number) c.get("numero")).intValue(), ((Timestamp) c.get("emitido_en")).toLocalDateTime(),
                (String) c.get("cliente_tipo_doc"), (String) c.get("cliente_documento"), (String) c.get("cliente_nombre"),
                descripcion, (BigDecimal) c.get("base"), (BigDecimal) c.get("igv"), (BigDecimal) c.get("total")));
        db.update("UPDATE comprobantes SET descripcion = ?, xml = ?, hash = ? WHERE id = ?", descripcion, f.xml(), f.hash(), id);
        return f.xml();
    }

    /** Qué se pagó: el concepto o «Cuota 1 de 2 · Paquete (20 fotos)». Usa p (pago), v (venta) y pq (paquete). */
    public static final String DESCRIPCION = """
         COALESCE(NULLIF(NULLIF(btrim(p.concepto), ''), 'Abono inicial'),
             CASE WHEN (SELECT COUNT(*) FROM venta_cuotas q WHERE q.venta_id = v.id) > 1
                  THEN 'Cuota ' || (SELECT COUNT(*) FROM venta_pagos x WHERE x.venta_id = v.id AND x.id <= p.id)
                       || ' de ' || (SELECT COUNT(*) FROM venta_cuotas q WHERE q.venta_id = v.id)
                  ELSE 'Pago' END
             || ' · ' || COALESCE(v.detalle, pq.nombre, 'Pedido')
             || COALESCE(' (' || pq.cantidad_fotos || ' fotos)', '')) descripcion
        """;
}
