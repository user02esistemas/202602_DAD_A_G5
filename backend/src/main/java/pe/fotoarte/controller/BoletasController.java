package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.FacturacionService;

/**
 * COMPROBANTE de un pago (boleta o factura electrónica; los pagos anteriores a
 * la facturación solo tienen constancia) — el mismo para el vendedor (al cobrar, en la venta y en
 * Caja) y para el cliente (en Mis pagos). Sale de cualquier método: efectivo,
 * Yape o transferencia. El cliente solo puede ver las de sus propios pagos.
 */
@RestController
@RequestMapping("/api/boletas")
public class BoletasController {

    private final JdbcTemplate db;

    private final String ruc;
    private final String razon;
    private final String url;

    public BoletasController(JdbcTemplate db, @Value("${facturacion.ruc}") String ruc,
                             @Value("${facturacion.razon-social}") String razon, @Value("${facturacion.url}") String url) {
        this.ruc = ruc;
        this.razon = razon;
        this.url = url;
        this.db = db;
    }

    @GetMapping("/{pagoId}")
    public ResponseEntity<?> ver(@PathVariable long pagoId, HttpServletRequest req) {
        Usuario yo = AuthInterceptor.usuario(req);
        if (yo == null) return error(HttpStatus.UNAUTHORIZED, "Inicia sesión");
        boolean personal = AuthInterceptor.puede(req, "ventas.gestionar") || AuthInterceptor.puede(req, "pedidos.gestionar");
        boolean cliente = "cliente".equals(yo.getRol().getNombre());
        if (!personal && !cliente) return error(HttpStatus.FORBIDDEN, "No tienes permiso para ver boletas");

        List<Map<String, Object>> filas = db.queryForList("""
            SELECT p.id, p.monto, p.metodo, p.concepto, p.comprobante IS NOT NULL "tieneComprobante",
                   to_char(p.fecha, 'YYYY-MM-DD') fecha, to_char(p.creado_en, 'HH24:MI') hora,
                   v.id "ventaId", v.codigo pedido, v.total, COALESCE(v.detalle, pq.nombre, 'Pedido') paquete,
                   pq.cantidad_fotos fotos,
                   c.nombre cliente, c.documento_tipo "documentoTipo", c.documento_numero documento, c.telefono, c.usuario_id "clienteUsuario",
                   co.tipo, co.serie || '-' || lpad(co.numero::text, 8, '0') numero, co.base, co.igv, co.estado, co.mensaje, co.hash,
                   co.cliente_tipo_doc "tipoDoc", co.cliente_documento "docEmitido", co.cliente_nombre "clienteEmitido",
                   to_char(co.emitido_en, 'YYYY-MM-DD') "fechaEmision", co.total "totalEmitido",
                   """ + FacturacionService.DESCRIPCION + """
                   ,
                   (SELECT COALESCE(SUM(x.monto), 0) FROM venta_pagos x WHERE x.venta_id = v.id AND x.id <= p.id) acumulado
              FROM venta_pagos p
              JOIN ventas v ON v.id = p.venta_id
              JOIN clientes c ON c.id = v.cliente_id
              LEFT JOIN paquetes pq ON pq.id = v.paquete_id
              LEFT JOIN comprobantes co ON co.pago_id = p.id
             WHERE p.id = ?
            """, pagoId);
        if (filas.isEmpty()) return error(HttpStatus.NOT_FOUND, "No se encontró ese pago");
        Map<String, Object> b = filas.get(0);
        // el cliente: solo sus propios pagos
        if (!personal && !yo.getId().equals(((Number) b.getOrDefault("clienteUsuario", -1)).longValue())) {
            return error(HttpStatus.NOT_FOUND, "No se encontró ese pago");
        }
        b.remove("clienteUsuario");
        BigDecimal total = (BigDecimal) b.get("total");
        BigDecimal acumulado = (BigDecimal) b.get("acumulado");
        b.put("saldo", total.subtract(acumulado).max(BigDecimal.ZERO));
        if (b.get("tipo") == null) {
            b.put("numero", String.format("CP-%06d", pagoId));
        } else {
            b.put("ruc", ruc);
            b.put("razonSocial", razon);
            b.put("sinValor", url.contains("beta"));
            b.put("cliente", b.get("clienteEmitido"));
            b.put("documento", b.get("docEmitido"));
            // lo que pide SUNAT en el QR
            b.put("qr", String.join("|", ruc, (String) b.get("tipo"), ((String) b.get("numero")).replace('-', '|'),
                    b.get("igv").toString(), b.get("totalEmitido").toString(), (String) b.get("fechaEmision"),
                    (String) b.get("tipoDoc"), (String) b.get("docEmitido"), b.get("hash") == null ? "" : (String) b.get("hash")));
            if (cliente) b.remove("mensaje");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(b);
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("error", mensaje));
    }
}
