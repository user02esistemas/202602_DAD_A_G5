package pe.fotoarte.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.dto.VentaDTO;
import pe.fotoarte.dto.VentaGuardarDTO;
import pe.fotoarte.service.GaleriasService.ClienteNuevo;
import pe.fotoarte.service.GaleriasService.Quien;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reserva en el mostrador: qué quiere el cliente, qué día, dónde, cuánto
 * adelanta y quién lo atiende. Todo se guarda junto o no se guarda nada.
 */
@Service
public class ReservasService {
    private final JdbcTemplate db;
    private final VentasService ventas;
    private final GaleriasService galerias;

    public ReservasService(JdbcTemplate db, VentasService ventas, GaleriasService galerias) {
        this.db = db;
        this.ventas = ventas;
        this.galerias = galerias;
    }

    public record Reserva(Long clienteId, ClienteNuevo cliente, String tipo, long itemId, LocalDate fecha,
                          LocalTime hora, int minutos, int personas, String destino, String direccion, Integer limite,
                          BigDecimal total, BigDecimal abono, String metodo, String comprobante, long fotografoId) {}

    /** Lo que el vendedor necesita para armar la reserva, en una sola consulta. */
    @Transactional(readOnly = true)
    public Map<String, Object> opciones() {
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("adelanto", adelanto());
        o.put("items", db.queryForList("""
            SELECT 'paquetes' tipo, id, nombre, precio, cantidad_fotos fotos FROM paquetes WHERE activo
            UNION ALL SELECT 'servicios', id, nombre, precio, cantidad_fotos FROM servicios WHERE activo
            UNION ALL SELECT 'productos', id, nombre, precio, cantidad_fotos FROM productos WHERE activo
            ORDER BY 1, 3
            """));
        o.put("fotografos", db.queryForList("""
            SELECT u.id, u.nombre, r.nombre rol FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre <> 'cliente' ORDER BY r.nombre <> 'fotógrafo', u.nombre
            """));
        return o;
    }

    @Transactional
    public Map<String, Object> crear(Reserva r, Quien quien) {
        LocalDateTime inicio = r.fecha().atTime(r.hora());
        LocalDateTime fin = inicio.plusMinutes(r.minutos());
        if (inicio.isBefore(LocalDateTime.now())) throw malo("Ese día y hora ya pasaron");
        boolean exterior = "DOMICILIO".equals(r.destino());
        String direccion = r.direccion() == null ? "" : r.direccion().trim();
        if (exterior && direccion.isEmpty()) throw malo("Indica la dirección de la sesión en exterior");
        if (db.queryForObject("SELECT COUNT(*) FROM feriados WHERE fecha = ? AND tipo = 'BLOQUEO'", Integer.class, r.fecha()) > 0) {
            throw malo("Ese día el estudio no atiende");
        }

        BigDecimal total = r.total().setScale(2, RoundingMode.HALF_UP);
        BigDecimal abono = r.abono().setScale(2, RoundingMode.HALF_UP);
        BigDecimal minimo = total.multiply(BigDecimal.valueOf(adelanto()))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.CEILING);
        if (abono.compareTo(minimo) < 0) throw malo("El adelanto mínimo es S/ " + minimo);

        // bloquea al fotógrafo: dos reservas a la misma hora no pueden entrar a la vez
        if (db.queryForList("""
                SELECT u.id FROM usuarios u JOIN roles x ON x.id = u.rol_id
                 WHERE u.id = ? AND u.activo AND x.nombre <> 'cliente' FOR UPDATE OF u
                """, r.fotografoId()).isEmpty()) {
            throw malo("Elige un fotógrafo");
        }
        if (db.queryForObject("""
                SELECT COUNT(*) FROM sesiones WHERE fotografo_id = ? AND estado NOT IN ('CANCELADA', 'REPROGRAMADA')
                   AND inicio < ? AND fin + regreso_minutos * INTERVAL '1 minute' > ?
                """, Integer.class, r.fotografoId(), fin, inicio) > 0) {
            throw GaleriaException.conflicto("Ese fotógrafo ya tiene una sesión a esa hora");
        }

        String item = switch (r.tipo()) {
            case "paquetes", "servicios", "productos" -> db.queryForList(
                    "SELECT nombre FROM " + r.tipo() + " WHERE id = ? AND activo", String.class, r.itemId())
                    .stream().findFirst().orElseThrow(() -> malo("Lo que eligió el cliente ya no está disponible"));
            default -> throw malo("Elige un paquete, servicio o producto");
        };

        long cliente = galerias.cliente(r.clienteId(), r.cliente());
        Map<String, Object> credenciales = galerias.cuenta(cliente);
        boolean todo = abono.compareTo(total) == 0;
        VentaDTO venta = ventas.crear(new VentaGuardarDTO(cliente, "paquetes".equals(r.tipo()) ? r.itemId() : null,
                total, todo ? "UNICO" : "DOS", abono, r.metodo(), r.comprobante(),
                todo ? List.of() : List.of(LocalDate.now(), r.fecha()), r.personas(), List.of(), null, null));
        db.update("UPDATE ventas SET detalle = ? WHERE id = ?", item, venta.id());
        db.update("UPDATE venta_pagos SET concepto = ? WHERE venta_id = ?",
                (todo ? "Pago total · " : "Adelanto · ") + item, venta.id());

        Long id = db.queryForObject("""
            INSERT INTO sesiones (cliente_id, fotografo_id, asunto, personas, inicio, fin, estado, destino, notas,
                                  venta_id, galeria_limite, creado_por, lugar)
            VALUES (?, ?, ?, ?, ?, ?, 'CONFIRMADA', ?, ?, ?, ?, ?, ?) RETURNING id
            """, Long.class, cliente, r.fotografoId(), item, r.personas(), inicio, fin, r.destino(),
            exterior ? "Dirección: " + direccion : null, venta.id(), r.limite(), quien.usuario().getId(), exterior ? "CIUDAD" : "ESTUDIO");

        Map<String, Object> salida = new LinkedHashMap<>();
        salida.put("galeria", galerias.ver(id, quien));
        salida.put("credenciales", credenciales);
        salida.put("total", total);
        salida.put("abono", abono);
        salida.put("saldo", total.subtract(abono));
        return salida;
    }

    /** Porcentaje mínimo que se paga al reservar (Configuración). */
    private int adelanto() {
        return db.queryForList("SELECT valor FROM configuracion WHERE clave = 'adelanto_porcentaje'", String.class)
                .stream().findFirst().map(Integer::valueOf).orElse(50);
    }

    private static GaleriaException malo(String mensaje) {
        return new GaleriaException(HttpStatus.BAD_REQUEST, mensaje);
    }
}
