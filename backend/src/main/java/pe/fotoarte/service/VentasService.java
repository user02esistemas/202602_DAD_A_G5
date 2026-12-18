package pe.fotoarte.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.dto.CobroDTO;
import pe.fotoarte.dto.CuotaDTO;
import pe.fotoarte.dto.PagoDTO;
import pe.fotoarte.dto.SesionVentaDTO;
import pe.fotoarte.dto.VentaDTO;
import pe.fotoarte.dto.VentaGuardarDTO;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Ventas: alta con PLAN DE PAGOS y cobros (totales o parciales).
 *
 * Tablas: `ventas` (la venta) y `venta_cuotas` (el plan: 1, 2 o 3
 * cuotas). Cada cuota guarda en `pagado` lo que ya se le ha cobrado:
 *
 *     saldo   = total − SUM(venta_cuotas.pagado)
 *     pendiente → pagado = 0
 *     parcial   → 0 < pagado < monto
 *     pagada    → pagado >= monto
 *
 * Un cobro se aplica de corrido empezando por la primera cuota viva:
 * si el cliente entrega sólo la mitad, esa cuota queda PARCIAL y el
 * resto (si alcanza para otra) va a la siguiente.
 */
@Service
public class VentasService {

    private static final BigDecimal CERO = new BigDecimal("0.00");
    /** Hasta este total la venta se paga en 1 o 2 cuotas; por encima, hasta en 3. */
    public static final BigDecimal TOPE_DOS_CUOTAS = new BigDecimal("300.00");
    private static final java.time.format.DateTimeFormatter HORA =
            java.time.format.DateTimeFormatter.ofPattern("HH:mm");
    private static final String BASE_SQL =
            "SELECT v.id, v.codigo, v.cliente_id, v.paquete_id, v.participantes, v.total, v.modalidad_pago, " +
            "v.estado, v.creado_en, v.fecha_entrega, c.nombre cliente, c.documento_numero documento, " +
            "c.telefono telefono, COALESCE(v.detalle, p.nombre) paquete, " +
            "v.horas_extra, v.horas_extra_monto, v.anulada_motivo, v.anulada_en " +
            "FROM ventas v JOIN clientes c ON c.id = v.cliente_id " +
            "LEFT JOIN paquetes p ON p.id = v.paquete_id ";

    private final JdbcTemplate db;

    private final CajaService caja;
    private final GaleriaNotificaciones avisos;

    private final FacturacionService facturacion;

    public VentasService(JdbcTemplate db, CajaService caja, GaleriaNotificaciones avisos, FacturacionService facturacion) {
        this.facturacion = facturacion;
        this.db = db;
        this.caja = caja;
        this.avisos = avisos;
    }

    // ── lectura ─────────────────────────────────────────────

    /** Listado con saldo; `buscar` filtra por cliente, documento o paquete. */
    @Transactional(readOnly = true)
    public List<VentaDTO> listar(String buscar, String estado) {
        StringBuilder sql = new StringBuilder(BASE_SQL).append("WHERE 1=1");
        List<Object> args = new ArrayList<>();

        if (buscar != null && !buscar.isBlank()) {
            String t = "%" + buscar.trim() + "%";
            sql.append(" AND (c.nombre LIKE ? OR c.documento_numero LIKE ? OR p.nombre LIKE ? OR v.codigo ILIKE ? "
                    + "OR EXISTS (SELECT 1 FROM sesiones s WHERE s.venta_id = v.id AND s.codigo ILIKE ?))");
            args.add(t);
            args.add(t);
            args.add(t);
            args.add(t);
            args.add(t);
        }
        if (estado != null && !estado.isBlank()) {
            sql.append(" AND v.estado = ?");
            args.add(estado.trim().toUpperCase(Locale.ROOT));
        }
        sql.append(" ORDER BY v.creado_en DESC, v.id DESC");

        List<Map<String, Object>> filas = db.queryForList(sql.toString(), args.toArray());
        if (filas.isEmpty()) return List.of();

        List<Long> ids = filas.stream().map(f -> numero(f.get("id")).longValue()).toList();
        Map<Long, List<CuotaDTO>> cuotas = cuotasDe(ids);
        Map<Long, List<SesionVentaDTO>> sesiones = sesionesDe(ids);

        List<VentaDTO> out = new ArrayList<>();
        for (Map<String, Object> f : filas) {
            Long id = numero(f.get("id")).longValue();
            out.add(aDTO(f, cuotas.getOrDefault(id, List.of()),
                    sesiones.getOrDefault(id, List.of()), List.of()));
        }
        return out;
    }

    /** Una sola venta (null si no existe), con su historial de pagos. */
    @Transactional(readOnly = true)
    public VentaDTO ver(Long id) {
        List<Map<String, Object>> filas =
                db.queryForList(BASE_SQL + "WHERE v.id = ?", id);
        if (filas.isEmpty()) return null;
        return aDTO(filas.get(0), cuotasDe(List.of(id)).getOrDefault(id, List.of()),
                sesionesDe(List.of(id)).getOrDefault(id, List.of()),
                pagosDe(List.of(id)).getOrDefault(id, List.of()));
    }

    // ── escritura ───────────────────────────────────────────

    /**
     * Alta de la venta + su plan de cuotas. El PAGO INICIAL es
     * obligatorio: sin él la venta no se confirma. Se registra como
     * primer cobro y como fila de `venta_pagos` (con su comprobante)
     * dentro de la misma transacción.
     */
    @Transactional
    public VentaDTO crear(VentaGuardarDTO datos) {
        return crear(datos, false);
    }

    /**
     * @param primeraCuota true en el módulo de Ventas: el cliente tiene que pagar
     *                     HOY al menos la primera cuota del plan (las reservas
     *                     en línea siguen con su propio adelanto mínimo).
     */
    @Transactional
    public VentaDTO crear(VentaGuardarDTO datos, boolean primeraCuota) {
        if (datos.clienteId() == null) {
            throw new IllegalArgumentException("El cliente es obligatorio");
        }
        if (!existe("clientes", datos.clienteId())) {
            throw new IllegalArgumentException("El cliente indicado no existe");
        }
        if (datos.paqueteId() != null && !existe("paquetes", datos.paqueteId())) {
            throw new IllegalArgumentException("El paquete indicado no existe");
        }

        BigDecimal total = datos.total().setScale(2, RoundingMode.HALF_UP);
        if (datos.sesiones() != null) {
            BigDecimal viaticos = datos.sesiones().stream().filter(java.util.Objects::nonNull)
                    .map(s -> lugar(s).viaticos()).reduce(CERO, BigDecimal::add);
            validarTotalViaticos(total, viaticos);
        }
        List<PlanPagos.Cuota> plan = "PAQUETE".equals(datos.modalidadPago()) && datos.paqueteId() != null
                ? PlanPagos.leer(db.queryForObject("SELECT cuotas_json FROM paquetes WHERE id = ?", String.class, datos.paqueteId()))
                : List.of();
        if ("PAQUETE".equals(datos.modalidadPago()) && plan.isEmpty()) {
            throw new IllegalArgumentException("El paquete ya no tiene cuotas definidas: vuelve a elegirlo");
        }
        String modalidad = plan.isEmpty() ? modalidad(datos.modalidadPago()) : modalidadDe(plan.size());
        // hasta S/ 300 se paga en 1 o 2 cuotas; más de S/ 300 permite 3
        if (plan.isEmpty() && "TRES".equals(modalidad) && total.compareTo(TOPE_DOS_CUOTAS) <= 0) {
            throw new IllegalArgumentException("Hasta S/ 300 se paga en 1 o 2 cuotas: 3 cuotas solo para ventas de más de S/ 300");
        }
        // El reparto a partes iguales deja los céntimos del redondeo en la
        // última cuota (100 / 3 = 33.33 · 33.33 · 33.34).
        List<BigDecimal> montos = plan.isEmpty() ? partesIguales(total, cuotasDeModalidad(modalidad)) : PlanPagos.montos(total, plan);
        if (datos.fechaEntrega() != null && datos.fechaEntrega().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("La fecha de entrega ya pasó");
        }
        int participantes = datos.participantes() == null || datos.participantes() < 1
                ? 1 : datos.participantes();

        if (datos.abonoInicial() == null || datos.abonoInicial().signum() <= 0) {
            throw new IllegalArgumentException(
                    "La venta necesita un pago inicial: anota lo que el cliente entrega hoy (S/ 0.01 o más)");
        }
        BigDecimal abono = datos.abonoInicial().setScale(2, RoundingMode.HALF_UP);
        if (abono.compareTo(total) > 0) {
            throw new IllegalArgumentException(
                    "El pago inicial (S/ " + abono + ") no puede superar el total de la venta (S/ " + total + ")");
        }
        if ((primeraCuota || !plan.isEmpty()) && abono.compareTo(montos.get(0)) < 0) {
            throw new IllegalArgumentException("Para reservar tiene que pagar al menos la primera cuota: S/ " + montos.get(0));
        }
        int horasExtra = datos.horasExtra() == null ? 0 : datos.horasExtra();
        BigDecimal horasMonto = CERO;
        if (horasExtra > 12) {
            throw new IllegalArgumentException("Se pueden agregar hasta 12 horas adicionales");
        }
        if (horasExtra > 0) {
            horasMonto = db.queryForList("SELECT precio FROM horas_adicionales WHERE horas = ?", BigDecimal.class, horasExtra)
                    .stream().findFirst()
                    // sin tarifa propia: cada hora al valor de 1 hora
                    .orElseGet(() -> db.queryForList("SELECT precio FROM horas_adicionales WHERE horas = 1", BigDecimal.class)
                            .stream().findFirst().map(p -> p.multiply(BigDecimal.valueOf(horasExtra)))
                            .orElseThrow(() -> new IllegalArgumentException("Falta la tarifa de 1 hora adicional")));
            if (total.compareTo(horasMonto) <= 0) {
                throw new IllegalArgumentException("El total debe incluir el paquete y las horas adicionales");
            }
        } else if (horasExtra < 0) {
            throw new IllegalArgumentException("Las horas adicionales no pueden ser negativas");
        }
        String comprobante = comprobanteValido(datos.comprobanteInicial());
        String metodoInicial = metodoValido(datos.metodoPagoInicial(), comprobante);

        Long id = insertarVenta(datos.clienteId(), datos.paqueteId(), participantes, total, modalidad);

        db.update("UPDATE ventas SET fecha_entrega = ?, horas_extra = ?, horas_extra_monto = ?, tematica = ? WHERE id = ?",
                datos.fechaEntrega() == null ? null : Date.valueOf(datos.fechaEntrega()), horasExtra, horasMonto,
                datos.tematica() == null || datos.tematica().isBlank() ? null : datos.tematica().strip(), id);

        List<LocalDate> vencimientos = datos.vencimientos() == null ? List.of() : datos.vencimientos();
        List<LocalDate> sugeridas = vencimientosSugeridos(montos.size(), primeraSesion(datos.sesiones()), datos.fechaEntrega());
        for (int i = 1; i <= montos.size(); i++) {
            BigDecimal monto = montos.get(i - 1);
            LocalDate vencimiento = i <= vencimientos.size() ? vencimientos.get(i - 1) : null;
            if (vencimiento == null && plan.isEmpty()) vencimiento = sugeridas.get(i - 1);
            db.update(
                    "INSERT INTO venta_cuotas (venta_id, numero, monto, pagado, vencimiento, estado) " +
                    "VALUES (?,?,?,?,?,?)",
                    id, i, monto, CERO, vencimiento == null ? null : Date.valueOf(vencimiento), "PENDIENTE");
        }

        LocalDate hoy = LocalDate.now();
        aplicarCobro(id, abono, hoy, metodoInicial, "Abono inicial");
        registrarPago(id, hoy, abono, metodoInicial, "Abono inicial", comprobante);

        // Las fechas de los servicios se guardan en la MISMA agenda
        // (`sesiones`): el Cronograma las muestra y permite editarlas,
        // y Ventas puede reprogramarlas después. Todo sincronizado.
        if (datos.sesiones() != null) {
            // sin hora de fin, cada sesión dura las horas del paquete
            int minutos = minutosDelPaquete(datos.paqueteId());
            for (SesionVentaDTO s : datos.sesiones()) {
                insertarSesion(id, datos.clienteId(), participantes, s, minutos);
            }
            // las horas adicionales alargan la última sesión: el fotógrafo queda ocupado ese tiempo
            if (horasExtra > 0) {
                db.update("""
                    UPDATE sesiones SET fin = fin + ? * INTERVAL '1 hour'
                     WHERE id = (SELECT id FROM sesiones WHERE venta_id = ? AND fin IS NOT NULL ORDER BY inicio DESC LIMIT 1)
                    """, horasExtra, id);
            }
            if (datos.fotografoId() != null) asignarFotografo(id, datos.fotografoId());
        // Las fotos del paquete se reparten entre sus sesiones (30 fotos en 2 sesiones = 15 + 15):
        // así el cliente sabe cuántas elegir en cada una.
        db.update("""
            UPDATE sesiones s SET galeria_limite = x.lim
              FROM (SELECT y.id, p.cantidad_fotos / y.cnt + CASE WHEN y.rn <= p.cantidad_fotos % y.cnt THEN 1 ELSE 0 END lim
                      FROM (SELECT id, venta_id,
                                   ROW_NUMBER() OVER (PARTITION BY venta_id ORDER BY inicio NULLS LAST, id) rn,
                                   COUNT(*) OVER (PARTITION BY venta_id) cnt
                              FROM sesiones WHERE venta_id IS NOT NULL AND estado NOT IN ('CANCELADA', 'REPROGRAMADA')) y
                      JOIN ventas v ON v.id = y.venta_id JOIN paquetes p ON p.id = v.paquete_id
                     WHERE COALESCE(p.cantidad_fotos, 0) > 0) x
             WHERE s.id = x.id AND s.venta_id = ?
            """, id);
        }
        entregaTrasSesiones(id, datos.fechaEntrega());
        return ver(id);
    }

    /**
     * Fechas de las cuotas según el tiempo entre la sesión y la entrega:
     *   1 cuota  → hoy
     *   2 cuotas → hoy · día de la entrega
     *   3 cuotas → hoy · a mitad de camino entre la sesión y la entrega · día de la entrega
     */
    static List<LocalDate> vencimientosSugeridos(int cuotas, LocalDate sesion, LocalDate entrega) {
        LocalDate hoy = LocalDate.now();
        LocalDate fin = entrega != null ? entrega : sesion;
        List<LocalDate> out = new ArrayList<>();
        for (int i = 0; i < cuotas; i++) {
            if (i == 0 || fin == null) out.add(i == 0 ? hoy : null);
            else if (i == cuotas - 1) out.add(fin);
            else {
                LocalDate desde = sesion != null && sesion.isAfter(hoy) ? sesion : hoy;
                long dias = Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(desde, fin));
                out.add(desde.plusDays(dias * i / (cuotas - 1)));
            }
        }
        return out;
    }

    private static LocalDate primeraSesion(List<SesionVentaDTO> sesiones) {
        if (sesiones == null) return null;
        return sesiones.stream().filter(java.util.Objects::nonNull).map(SesionVentaDTO::fecha)
                .filter(f -> f != null && !f.isBlank()).map(VentasService::fechaDe).min(LocalDate::compareTo).orElse(null);
    }

    /** ¿Es un plan de 3 cuotas con la cuota 2 sin terminar de pagar? */
    private boolean cuota2Pendiente(Long venta) {
        return db.queryForObject("""
            SELECT COUNT(*) FROM ventas v JOIN venta_cuotas q ON q.venta_id = v.id AND q.numero = 2
             WHERE v.id = ? AND v.modalidad_pago = 'TRES' AND q.pagado < q.monto
            """, Integer.class, venta) > 0;
    }

    /** La venta anulada queda de solo lectura. */
    private void viva(Long id) {
        String estado = db.queryForList("SELECT estado FROM ventas WHERE id = ?", String.class, id)
                .stream().findFirst().orElse(null);
        if ("ANULADA".equals(estado)) throw new IllegalArgumentException("La venta está anulada: ya no se puede cambiar");
    }

    /**
     * Anula una venta que no se llegó a realizar: no se borra, queda en gris con
     * su motivo, sus sesiones se cancelan (se libera la agenda) y lo que faltaba
     * cobrar deja de ser deuda. Lo ya cobrado queda registrado.
     */
    @Transactional
    public VentaDTO anular(Long id, String motivo, long usuario) {
        String texto = motivo == null ? "" : motivo.strip();
        if (texto.length() < 5) throw new IllegalArgumentException("Escribe el motivo de la anulación");
        if (texto.length() > 300) texto = texto.substring(0, 300);
        if (db.queryForList("SELECT id FROM ventas WHERE id = ? FOR UPDATE", id).isEmpty()) return null;
        viva(id);
        db.update("UPDATE sesiones SET estado = 'CANCELADA', modificada = TRUE, actualizado_en = NOW() "
                + "WHERE venta_id = ? AND estado <> 'COMPLETADA'", id);
        db.update("UPDATE venta_cuotas SET monto = pagado, estado = 'ANULADA' WHERE venta_id = ? AND pagado < monto", id);
        db.update("UPDATE ventas SET estado = 'ANULADA', anulada_motivo = ?, anulada_en = NOW(), anulada_por = ? WHERE id = ?",
                texto, usuario, id);
        return ver(id);
    }

    // ── reprogramación con su motivo ────────────────────────

    /** Lo que se cobra por reprogramar cuando el cliente no asistió sin avisar. */
    public static final BigDecimal PENALIDAD = new BigDecimal("50.00");

    public record Reprogramacion(String motivo, String detalle, List<SesionVentaDTO> sesiones) {}

    /**
     * Reprograma las sesiones de la venta aplicando la política del estudio:
     *   AVISO      avisó con 48 h o más → la primera vez gratis, después S/ 50
     *   NO_ASISTIO no asistió sin avisar → S/ 50
     *   EMERGENCIA justificada           → sin cargo, con su motivo (vendedor o administrador)
     *   ESTUDIO    la canceló el estudio → sin cargo
     * El cargo se suma al total como una cuota más, que vence el día de la nueva sesión.
     */
    @Transactional
    public VentaDTO reprogramar(Long id, Reprogramacion datos, long usuario, boolean administrador) {
        if (db.queryForList("SELECT id FROM ventas WHERE id = ? FOR UPDATE", id).isEmpty()) return null;
        viva(id);
        String motivo = datos.motivo() == null ? "" : datos.motivo().strip().toUpperCase(Locale.ROOT);
        String detalle = datos.detalle() == null ? null : datos.detalle().strip();
        if (detalle != null && detalle.length() > 300) detalle = detalle.substring(0, 300);
        List<SesionVentaDTO> sesiones = datos.sesiones() == null ? List.of()
                : datos.sesiones().stream().filter(s -> s != null && s.id() != null).toList();
        if (sesiones.isEmpty()) throw new IllegalArgumentException("Cambia la fecha o la hora de alguna sesión");

        // la sesión más próxima de las que se mueven decide si avisó con 48 h
        LocalDateTime antes = null;
        for (SesionVentaDTO s : sesiones) {
            Map<String, Object> f = db.queryForList("SELECT inicio, venta_id FROM sesiones WHERE id = ?", s.id())
                    .stream().findFirst().orElse(null);
            if (f == null || f.get("venta_id") == null || numero(f.get("venta_id")).longValue() != id) {
                throw new IllegalArgumentException("Esa sesión no es de esta venta");
            }
            LocalDateTime ini = ts(f.get("inicio"));
            if (ini != null && (antes == null || ini.isBefore(antes))) antes = ini;
        }

        BigDecimal cargo;
        switch (motivo) {
            case "AVISO" -> {
                if (antes != null && LocalDateTime.now().plusHours(48).isAfter(antes)) {
                    throw new IllegalArgumentException(
                            "Faltan menos de 48 horas para la sesión: no cuenta como aviso a tiempo (elige «No asistió sin avisar»)");
                }
                int previas = db.queryForObject("SELECT COUNT(*) FROM venta_reprogramaciones WHERE venta_id = ? AND motivo = 'AVISO'",
                        Integer.class, id);
                cargo = previas == 0 ? CERO : PENALIDAD;
            }
            case "NO_ASISTIO" -> cargo = PENALIDAD;
            case "EMERGENCIA" -> {
                if (detalle == null || detalle.length() < 5) throw new IllegalArgumentException("Escribe el motivo de la emergencia");
                cargo = CERO;
            }
            case "ESTUDIO" -> cargo = CERO;
            default -> throw new IllegalArgumentException("Elige el motivo de la reprogramación");
        }

        for (SesionVentaDTO s : sesiones) actualizarSesionVenta(s.id(), s);

        if (cargo.signum() > 0) {
            LocalDate vence = db.queryForList("SELECT MIN(inicio)::date FROM sesiones WHERE venta_id = ? AND inicio >= NOW()",
                    LocalDate.class, id).stream().filter(java.util.Objects::nonNull).findFirst().orElse(LocalDate.now());
            db.update("UPDATE ventas SET total = total + ? WHERE id = ?", cargo, id);
            db.update("""
                INSERT INTO venta_cuotas (venta_id, numero, monto, pagado, vencimiento, estado, observacion)
                VALUES (?, (SELECT COALESCE(MAX(numero), 0) + 1 FROM venta_cuotas WHERE venta_id = ?), ?, 0, ?, 'PENDIENTE', ?)
                """, id, id, cargo, Date.valueOf(vence), "Penalidad por reprogramación");
            refrescarEstado(id);
        }
        db.update("INSERT INTO venta_reprogramaciones (venta_id, motivo, cargo, detalle, usuario_id) VALUES (?,?,?,?,?)",
                id, motivo, cargo, detalle, usuario);
        return ver(id);
    }

    /** Historial de reprogramaciones de una venta (para saber si ya usó la gratuita). */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> reprogramaciones(Long id) {
        return db.queryForList("""
            SELECT r.id, r.motivo, r.cargo, r.detalle, r.creado_en "creadoEn", u.nombre usuario
              FROM venta_reprogramaciones r LEFT JOIN usuarios u ON u.id = r.usuario_id
             WHERE r.venta_id = ? ORDER BY r.id
            """, id);
    }

    /** Precios de las horas adicionales (1 h, 2 h, 3 h). */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> horasAdicionales() {
        return db.queryForList("SELECT horas, precio FROM horas_adicionales ORDER BY horas");
    }

    /** Cambia el día de entrega; la cuota que vencía ese día se mueve con él. */
    @Transactional
    public VentaDTO cambiarEntrega(Long id, LocalDate fecha) {
        if (fecha == null) throw new IllegalArgumentException("Elige la fecha de entrega");
        viva(id);
        List<Map<String, Object>> venta = db.queryForList("SELECT fecha_entrega FROM ventas WHERE id = ? FOR UPDATE", id);
        if (venta.isEmpty()) return null;
        entregaTrasSesiones(id, fecha);
        db.update("UPDATE venta_cuotas SET vencimiento = ? WHERE venta_id = ? AND pagado < monto AND vencimiento = ?",
                Date.valueOf(fecha), id, venta.get(0).get("fecha_entrega"));
        db.update("UPDATE ventas SET fecha_entrega = ? WHERE id = ?", Date.valueOf(fecha), id);
        return ver(id);
    }

    private void entregaTrasSesiones(Long venta, LocalDate entrega) {
        if (entrega != null && db.queryForObject("SELECT COUNT(*) FROM sesiones WHERE venta_id = ? AND inicio::date > ? "
                + "AND estado NOT IN ('CANCELADA', 'REPROGRAMADA')", Integer.class, venta, Date.valueOf(entrega)) > 0) {
            throw new IllegalArgumentException("La fecha de entrega no puede ser antes de la sesión");
        }
    }

    /** Pone al fotógrafo en las sesiones de la venta; no puede estar en dos a la vez. */
    private void asignarFotografo(Long venta, Long fotografo) {
        // se bloquea su fila: dos ventas a la misma hora no pueden entrar juntas
        if (db.queryForList("SELECT u.id FROM usuarios u JOIN roles r ON r.id = u.rol_id "
                + "WHERE u.id = ? AND u.activo AND r.nombre = 'fotógrafo' FOR UPDATE OF u", fotografo).isEmpty()) {
            throw new IllegalArgumentException("Elige un fotógrafo");
        }
        db.update("UPDATE sesiones SET fotografo_id = ? WHERE venta_id = ?", fotografo, venta);
        sinCruce(venta);
    }

    private void sinCruce(Long venta) {
        if (db.queryForObject("SELECT COUNT(*) FROM sesiones s JOIN sesiones o ON o.fotografo_id = s.fotografo_id "
                + "AND o.id <> s.id AND o.estado NOT IN ('CANCELADA', 'REPROGRAMADA') "
                + "AND o.inicio < s.fin + s.regreso_minutos * INTERVAL '1 minute' "
                + "AND o.fin + o.regreso_minutos * INTERVAL '1 minute' > s.inicio "
                + "WHERE s.venta_id = ? AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA')", Integer.class, venta) > 0) {
            throw new IllegalArgumentException("Ese fotógrafo ya tiene una sesión a esa hora");
        }
    }

    /**
     * Reprograma una sesión de venta: cambia la fecha y/o las horas.
     * Sólo acepta filas con `venta_id` (la agenda libre se edita desde
     * el Cronograma, que usa el JPA).
     */
    @Transactional
    public SesionVentaDTO actualizarSesionVenta(Long sesionId, SesionVentaDTO datos) {
        Map<String, Object> fila = db.queryForList(
                "SELECT id, asunto, inicio, fin FROM sesiones " +
                "WHERE id = ? AND venta_id IS NOT NULL", sesionId)
                .stream().findFirst().orElse(null);
        if (fila == null) {
            throw new IllegalArgumentException(
                    "La sesión no existe o no pertenece a ninguna venta");
        }
        viva(db.queryForObject("SELECT venta_id FROM sesiones WHERE id = ?", Long.class, sesionId));

        LocalDateTime iniActual = ts(fila.get("inicio"));
        LocalDateTime finActual = ts(fila.get("fin"));
        // Duración actual para conservarla si sólo cambia la fecha;
        // si la sesión todavía no tenía fecha, una hora por defecto.
        long duracionMin = (iniActual != null && finActual != null)
                ? Math.max(1, java.time.Duration.between(iniActual, finActual).toMinutes())
                : 60;

        String asunto = datos.servicio() != null && !datos.servicio().isBlank()
                ? datos.servicio().trim() : texto(fila.get("asunto"));
        if (asunto.length() > 150) asunto = asunto.substring(0, 150);

        // Sin fecha: la sesión vuelve a quedar PENDIENTE (no se pinta en el
        // calendario), igual que cuando se vendió sin fecha confirmada.
        if (datos.fecha() == null || datos.fecha().isBlank()) {
            db.update("UPDATE sesiones SET asunto = ?, inicio = NULL, fin = NULL, " +
                    "modificada = TRUE, actualizado_en = NOW() WHERE id = ?",
                    asunto, sesionId);
            return sesionVenta(sesionId);
        }

        LocalDate fecha = fechaDe(datos.fecha());

        LocalTime horaInicio;
        if (datos.inicio() != null && !datos.inicio().isBlank()) {
            horaInicio = hora(datos.inicio(), LocalTime.of(10, 0));
        } else {
            horaInicio = iniActual == null ? LocalTime.of(10, 0) : iniActual.toLocalTime();
        }

        LocalDateTime inicio = fecha.atTime(horaInicio);
        LocalDateTime fin = datos.fin() != null && !datos.fin().isBlank()
                ? fecha.atTime(hora(datos.fin(), horaInicio.plusMinutes(duracionMin)))
                : inicio.plusMinutes(duracionMin);
        if (!fin.isAfter(inicio)) {
            throw new IllegalArgumentException("La hora de fin debe ser posterior a la de inicio");
        }

        db.update("UPDATE sesiones SET asunto = ?, inicio = ?, fin = ?, " +
                "modificada = TRUE, actualizado_en = NOW() WHERE id = ?",
                asunto, Timestamp.valueOf(inicio), Timestamp.valueOf(fin), sesionId);
        // al moverla, su fotógrafo tampoco puede quedar en dos a la vez
        Map<String, Object> s = db.queryForMap("SELECT venta_id, fotografo_id FROM sesiones WHERE id = ?", sesionId);
        if (s.get("fotografo_id") != null) sinCruce(numero(s.get("venta_id")).longValue());

        return sesionVenta(sesionId);
    }

    /**
     * Pone fecha a una sesión que todavía no la tenía. Si ya tenía fecha, es una
     * REprogramación y pasa por {@link #reprogramar} (con su motivo y su cargo).
     */
    @Transactional
    public SesionVentaDTO programarSinFecha(Long sesionId, SesionVentaDTO datos) {
        Boolean conFecha = db.queryForList("SELECT inicio IS NOT NULL FROM sesiones WHERE id = ?", Boolean.class, sesionId)
                .stream().findFirst().orElse(false);
        if (conFecha) throw new IllegalArgumentException("Esa sesión ya tiene fecha: usa «Reprogramar» e indica el motivo");
        return actualizarSesionVenta(sesionId, datos);
    }

    /** Cobro libre: monto, fecha, método y concepto. Aplica a las cuotas en orden. */
    @Transactional
    public VentaDTO cobrar(Long id, CobroDTO datos, long usuario) {
        // de uno en uno: un doble clic no puede cobrar dos veces el mismo saldo
        db.queryForList("SELECT id FROM ventas WHERE id = ? FOR UPDATE", id);
        Map<String, Object> venta = ventaCruda(id);
        if (venta == null) throw new IllegalArgumentException("La venta no existe");
        viva(id);

        BigDecimal total = decimal(venta.get("total"));
        BigDecimal saldo = total.subtract(sumaPagado(id));
        BigDecimal monto = datos.monto().setScale(2, RoundingMode.HALF_UP);
        if (monto.compareTo(saldo) > 0) {
            throw new IllegalArgumentException(
                    "El monto supera la deuda de esta venta (S/ " + saldo + ")");
        }

        LocalDate fecha = datos.fecha() != null ? datos.fecha() : LocalDate.now();
        String comprobante = comprobanteValido(datos.comprobante());
        String metodo = metodoValido(datos.metodo(), comprobante);

        boolean cuota2Pendiente = cuota2Pendiente(id);
        aplicarCobro(id, monto, fecha, metodo, datos.concepto());
        registrarPago(id, fecha, monto, metodo, datos.concepto(), comprobante);
        // plan de 3 cuotas: al pagar la cuota 2 el cliente ya puede ver y elegir sus fotos
        if (cuota2Pendiente && !cuota2Pendiente(id)) {
            db.update("""
                INSERT INTO notificaciones (cliente_id, sesion_id, texto)
                SELECT s.cliente_id, s.id, 'Pagaste tu cuota 2: ya puedes ver y elegir las fotos de tu sesión ' || s.codigo || '.'
                  FROM sesiones s WHERE s.venta_id = ? AND s.galeria_estado = 'ABIERTA'
                """, id);
        }
        if (monto.compareTo(saldo) == 0) {
            // saldada: las fotos que el cliente ya eligió pasan a imprimirse
            for (var sesion : db.queryForList("""
                    UPDATE sesiones s SET galeria_estado = 'PAGADA' FROM clientes c
                     WHERE s.venta_id = ? AND s.galeria_estado = 'ENVIADA' AND c.id = s.cliente_id
                     RETURNING s.id, s.codigo, c.nombre cliente
                    """, id)) {
                long sesionId = ((Number) sesion.get("id")).longValue();
                db.update("INSERT INTO galeria_eventos (sesion_id, tipo, usuario_id) VALUES (?, 'PAGADA', ?)",
                        sesionId, usuario);
                avisos.pagada(sesionId, (String) sesion.get("codigo"), (String) sesion.get("cliente"));
                // lo físico ya se produjo y el vendedor lo aprobó: queda listo para recoger
                if (db.update("UPDATE sesiones SET galeria_estado = 'IMPRESA' WHERE id = ? AND produccion_estado = 'APROBADA'", sesionId) > 0) {
                    db.update("INSERT INTO galeria_eventos (sesion_id, tipo, usuario_id) VALUES (?, 'IMPRESA', ?)", sesionId, usuario);
                    db.update("INSERT INTO notificaciones (cliente_id, sesion_id, texto) SELECT cliente_id, id, ? FROM sesiones WHERE id = ?",
                            "Tus fotos de " + sesion.get("codigo") + " ya están listas. Puedes pasar a recogerlas.", sesionId);
                }
            }
        }
        return ver(id);
    }

    /** Baja de una venta SIN cobros (el dinero no se puede perder). */
    @Transactional
    public boolean eliminar(Long id) {
        if (db.queryForList("SELECT id FROM ventas WHERE id = ? FOR UPDATE", id).isEmpty()) return false;
        BigDecimal pagado = sumaPagado(id);
        if (pagado.signum() > 0) {
            throw new IllegalArgumentException(
                    "No se puede eliminar: la venta ya tiene cobros por S/ " + pagado);
        }
        if (db.queryForObject("SELECT COUNT(*) FROM galeria_fotos f JOIN sesiones s ON s.id = f.sesion_id "
                + "WHERE s.venta_id = ?", Integer.class, id) > 0) {
            throw new IllegalArgumentException("No se puede eliminar: sus sesiones ya tienen fotos");
        }
        db.update("DELETE FROM venta_cuotas WHERE venta_id = ?", id);
        db.update("DELETE FROM ventas WHERE id = ?", id);
        return true;
    }

    // ── internos ────────────────────────────────────────────

    /** El tipo de pago tiene que estar activo en Configuración, y llevar la foto si la pide. */
    private String metodoValido(String crudo, String comprobante) {
        String metodo = crudo == null || crudo.isBlank()
                ? "EFECTIVO" : crudo.trim().toUpperCase(Locale.ROOT);
        Boolean pide = db.queryForList("SELECT pide_comprobante FROM metodos_pago WHERE codigo = ? AND activo",
                Boolean.class, metodo).stream().findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Ese tipo de pago ya no está disponible: elige otro"));
        return ReglasPago.validarMetodo(metodo, pide, comprobante);
    }

    /**
     * La foto del comprobante llega como dataURL base64 del navegador
     * (mismo formato que las imágenes del catálogo). Devuelve null si
     * no la hay, y lanza si el formato o el tamaño no cuadran.
     */
    private String comprobanteValido(String crudo) {
        if (crudo == null) return null;
        String foto = crudo.trim();
        if (foto.isEmpty()) return null;
        if (!foto.startsWith("data:image/")) {
            throw new IllegalArgumentException("La foto del comprobante no es válida");
        }
        if (foto.length() > 4_000_000) {
            throw new IllegalArgumentException(
                    "La foto del comprobante pesa demasiado: reduce el tamaño e inténtalo otra vez");
        }
        return foto;
    }

    /** Deja constancia del pago en el historial (con su comprobante). */
    private void registrarPago(Long ventaId, LocalDate fecha, BigDecimal monto,
                               String metodo, String concepto, String comprobante) {
        Long turno = caja.bloquearTurnoAbierto();
        if (turno == null && "EFECTIVO".equals(metodo)) {
            throw new CajaException(HttpStatus.CONFLICT, "Abre la caja antes de cobrar en efectivo");
        }
        Long pago = db.queryForObject("""
            INSERT INTO venta_pagos (venta_id, fecha, monto, metodo, concepto, comprobante, turno_id)
            VALUES (?,?,?,?,?,?,?) RETURNING id
            """, Long.class, ventaId, Date.valueOf(fecha), monto, metodo, concepto, comprobante, turno);
        facturacion.emitir(pago, monto);
    }

    /** Reparte `monto` entre las cuotas vivas, en orden de número. */
    private void aplicarCobro(Long ventaId, BigDecimal monto, LocalDate fecha,
                              String metodo, String concepto) {
        List<Map<String, Object>> cuotas = db.queryForList(
                "SELECT id, monto, pagado FROM venta_cuotas " +
                "WHERE venta_id = ? AND pagado < monto ORDER BY numero", ventaId);

        BigDecimal restante = monto;
        for (Map<String, Object> q : cuotas) {
            if (restante.signum() <= 0) break;
            BigDecimal montoCuota = decimal(q.get("monto"));
            BigDecimal yaPagado = decimal(q.get("pagado"));
            BigDecimal aplicable = montoCuota.subtract(yaPagado).min(restante);
            if (aplicable.signum() <= 0) continue;

            BigDecimal nuevo = yaPagado.add(aplicable);
            restante = restante.subtract(aplicable);
            boolean completa = nuevo.compareTo(montoCuota) >= 0;

            db.update(
                    "UPDATE venta_cuotas SET pagado = ?, estado = ?, pagado_en = ?, " +
                    "metodo_pago = ?, observacion = COALESCE(?, observacion) WHERE id = ?",
                    nuevo, completa ? "PAGADA" : "PARCIAL", Date.valueOf(fecha),
                    metodo, concepto, q.get("id"));
        }
        if (restante.signum() > 0) {
            throw new IllegalArgumentException("El monto supera la deuda de las cuotas");
        }
        refrescarEstado(ventaId);
    }

    /** Sincroniza `ventas.estado` con lo realmente cobrado. */
    private void refrescarEstado(Long ventaId) {
        Map<String, Object> f = db.queryForList(
                "SELECT v.total, COALESCE(SUM(c.pagado), 0) pagado FROM ventas v " +
                "LEFT JOIN venta_cuotas c ON c.venta_id = v.id " +
                "WHERE v.id = ? GROUP BY v.id, v.total", ventaId).stream()
                .findFirst().orElse(null);
        if (f == null) return;

        BigDecimal total = decimal(f.get("total"));
        BigDecimal pagado = decimal(f.get("pagado"));
        String estado = total.compareTo(pagado) <= 0 ? "PAGADO"
                : pagado.signum() > 0 ? "PARCIAL" : "PENDIENTE";
        db.update("UPDATE ventas SET estado = ?, actualizado_en = NOW() WHERE id = ?", estado, ventaId);
    }

    private Long insertarVenta(Long clienteId, Long paqueteId, int participantes,
                               BigDecimal total, String modalidad) {
        KeyHolder llaves = new GeneratedKeyHolder();
        db.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO ventas (cliente_id, paquete_id, participantes, total, modalidad_pago, " +
                    "estado, creado_en, actualizado_en) VALUES (?,?,?,?,?,?,NOW(),NOW())",
                    new String[] { "id" });
            ps.setLong(1, clienteId);
            if (paqueteId == null) ps.setNull(2, Types.BIGINT); else ps.setLong(2, paqueteId);
            ps.setInt(3, participantes);
            ps.setBigDecimal(4, total);
            ps.setString(5, modalidad);
            ps.setString(6, "PENDIENTE");
            return ps;
        }, llaves);

        Number clave = llaves.getKey();
        if (clave == null) throw new IllegalStateException("No se pudo registrar la venta");
        return clave.longValue();
    }

    private Map<String, Object> ventaCruda(Long id) {
        return db.queryForList("SELECT id, total, estado FROM ventas WHERE id = ?", id)
                .stream().findFirst().orElse(null);
    }

    private boolean existe(String tabla, Long id) {
        return !db.queryForList("SELECT id FROM " + tabla + " WHERE id = ?", id).isEmpty();
    }

    private BigDecimal sumaPagado(Long ventaId) {
        return decimal(db.queryForObject(
                "SELECT COALESCE(SUM(pagado), 0) FROM venta_cuotas WHERE venta_id = ?",
                BigDecimal.class, ventaId));
    }

    private Map<Long, List<CuotaDTO>> cuotasDe(List<Long> ids) {
        if (ids.isEmpty()) return Map.of();
        String huecos = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        List<Map<String, Object>> filas = db.queryForList(
                "SELECT * FROM venta_cuotas WHERE venta_id IN (" + huecos + ") ORDER BY venta_id, numero",
                ids.toArray());

        Map<Long, List<CuotaDTO>> out = new java.util.LinkedHashMap<>();
        for (Map<String, Object> f : filas) {
            Long ventaId = numero(f.get("venta_id")).longValue();
            out.computeIfAbsent(ventaId, k -> new ArrayList<>()).add(new CuotaDTO(
                    numero(f.get("id")).longValue(),
                    numero(f.get("numero")).intValue(),
                    decimal(f.get("monto")),
                    decimal(f.get("pagado")),
                    fecha(f.get("vencimiento")),
                    fecha(f.get("pagado_en")),
                    texto(f.get("estado")),
                    texto(f.get("metodo_pago")),
                    texto(f.get("observacion"))));
        }
        return out;
    }

    /** Historial de pagos de esas ventas, en orden (con su comprobante). */
    private Map<Long, List<PagoDTO>> pagosDe(List<Long> ids) {
        if (ids.isEmpty()) return Map.of();
        String huecos = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        List<Map<String, Object>> filas = db.queryForList(
                "SELECT * FROM venta_pagos WHERE venta_id IN (" + huecos + ") ORDER BY venta_id, id",
                ids.toArray());

        Map<Long, List<PagoDTO>> out = new java.util.LinkedHashMap<>();
        for (Map<String, Object> f : filas) {
            Long ventaId = numero(f.get("venta_id")).longValue();
            out.computeIfAbsent(ventaId, k -> new ArrayList<>()).add(new PagoDTO(
                    numero(f.get("id")).longValue(),
                    fecha(f.get("fecha")),
                    decimal(f.get("monto")),
                    texto(f.get("metodo")),
                    texto(f.get("concepto")),
                    texto(f.get("comprobante")),
                    f.get("creado_en") == null ? null
                            : ((Timestamp) f.get("creado_en")).toLocalDateTime()));
        }
        return out;
    }

    private VentaDTO aDTO(Map<String, Object> f, List<CuotaDTO> cuotas,
                          List<SesionVentaDTO> sesiones, List<PagoDTO> pagos) {
        BigDecimal total = decimal(f.get("total"));
        BigDecimal pagado = cuotas.stream().map(CuotaDTO::pagado)
                .reduce(CERO, BigDecimal::add);
        boolean anulada = "ANULADA".equals(texto(f.get("estado")));
        BigDecimal saldo = anulada ? CERO : total.subtract(pagado);
        String estado = anulada ? "ANULADA" : saldo.compareTo(CERO) <= 0 ? "PAGADO"
                : pagado.signum() > 0 ? "PARCIAL" : "PENDIENTE";
        String paquete = texto(f.get("paquete"));
        LocalDateTime creado = f.get("creado_en") == null ? null
                : ((Timestamp) f.get("creado_en")).toLocalDateTime();

        return new VentaDTO(
                numero(f.get("id")).longValue(),
                texto(f.get("codigo")),
                numero(f.get("cliente_id")).longValue(),
                texto(f.get("cliente")),
                texto(f.get("documento")),
                texto(f.get("telefono")),
                f.get("paquete_id") == null ? null : numero(f.get("paquete_id")).longValue(),
                paquete == null || paquete.isBlank() ? "Venta" : paquete,
                f.get("participantes") == null ? 1 : numero(f.get("participantes")).intValue(),
                total,
                pagado,
                saldo,
                texto(f.get("modalidad_pago")),
                estado,
                creado,
                cuotas,
                sesiones,
                pagos,
                sesiones.stream().map(SesionVentaDTO::viaticos).reduce(CERO, BigDecimal::add),
                fecha(f.get("fecha_entrega")),
                f.get("horas_extra") == null ? 0 : numero(f.get("horas_extra")).intValue(),
                decimal(f.get("horas_extra_monto")),
                texto(f.get("anulada_motivo")),
                ts(f.get("anulada_en")));
    }

    // ── sesiones de la venta (la agenda compartida) ─────────

    /** Filas de `sesiones` que nacieron de estas ventas, por venta. */
    private Map<Long, List<SesionVentaDTO>> sesionesDe(List<Long> ids) {
        if (ids.isEmpty()) return Map.of();
        String huecos = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        List<Map<String, Object>> filas = db.queryForList(
                "SELECT " + COLUMNAS_SESION + " FROM sesiones " +
                "WHERE venta_id IN (" + huecos + ") ORDER BY venta_id, inicio NULLS FIRST",
                ids.toArray());

        Map<Long, List<SesionVentaDTO>> out = new java.util.LinkedHashMap<>();
        for (Map<String, Object> f : filas) {
            Long ventaId = numero(f.get("venta_id")).longValue();
            out.computeIfAbsent(ventaId, k -> new ArrayList<>()).add(aSesionVenta(f));
        }
        return out;
    }

    private static final String COLUMNAS_SESION = """
        id, venta_id, asunto, inicio, fin, estado, lugar, regreso_minutos, viaticos,
        CASE WHEN lugar <> 'ESTUDIO' THEN regexp_replace(notas, '^Dirección: ', '') END direccion
        """;

    private SesionVentaDTO sesionVenta(Long id) {
        return aSesionVenta(db.queryForMap("SELECT " + COLUMNAS_SESION + " FROM sesiones WHERE id = ?", id));
    }

    /** Fila de `sesiones` → DTO con fecha y horas en texto (AAAA-MM-DD · HH:mm). */
    private static SesionVentaDTO aSesionVenta(Map<String, Object> f) {
        LocalDateTime ini = ts(f.get("inicio"));
        LocalDateTime fin = ts(f.get("fin"));
        return new SesionVentaDTO(
                numero(f.get("id")).longValue(),
                texto(f.get("asunto")),
                ini == null ? null : ini.toLocalDate().toString(),
                ini == null ? null : HORA.format(ini.toLocalTime()),
                fin == null ? null : HORA.format(fin.toLocalTime()),
                texto(f.get("estado")),
                texto(f.get("lugar")),
                texto(f.get("direccion")),
                numero(f.get("regreso_minutos")).intValue(),
                decimal(f.get("viaticos")));
    }

    /**
     * Programa una sesión NUEVA de una venta (la fecha que se dejó en
     * blanco al vender, o una sesión que el paquete no traía).
     */
    @Transactional
    public SesionVentaDTO crearSesionVenta(Long ventaId, SesionVentaDTO datos) {
        Map<String, Object> v = db.queryForList(
                "SELECT id, cliente_id, paquete_id, participantes, total FROM ventas WHERE id = ?", ventaId)
                .stream().findFirst().orElse(null);
        if (v == null) throw new IllegalArgumentException("La venta no existe");
        viva(ventaId);
        if (db.queryForObject("SELECT COUNT(*) FROM sesiones WHERE venta_id = ?", Integer.class, ventaId) > 0) {
            throw new IllegalArgumentException("Esta venta ya tiene sus sesiones: para otra sesión registra otra venta");
        }
        if (datos == null || datos.fecha() == null || datos.fecha().isBlank()) {
            throw new IllegalArgumentException("Indica la fecha de la sesión");
        }

        validarTotalViaticos(decimal(v.get("total")), lugar(datos).viaticos());
        Long id = insertarSesion(ventaId, numero(v.get("cliente_id")).longValue(),
                v.get("participantes") == null ? 1 : numero(v.get("participantes")).intValue(),
                datos, minutosDelPaquete(v.get("paquete_id")));
        if (id == null) throw new IllegalArgumentException("No se pudo programar la sesión");
        return sesionVenta(id);
    }

    private int minutosDelPaquete(Object paquete) {
        return db.queryForList("SELECT (horas * 60)::int FROM paquetes WHERE id = ?", Integer.class, paquete)
                .stream().findFirst().orElse(60);
    }

    /**
     * Da de alta una sesión de la venta en `sesiones`. Si el cliente aún
     * no confirmado el día, la fila se crea SIN fecha (`inicio`/`fin` a
     * NULL): no aparece en el calendario hasta que se programe desde
     * «Ver sesiones» o desde Ventas.
     *
     * `personas` es el número de participantes de la venta: la sesión
     * nace con él para no volver a preguntar en el Cronograma.
     *
     * @return el id de la fila creada, o null si no vino ningún dato.
     */
    private Long insertarSesion(Long ventaId, Long clienteId, Integer personas, SesionVentaDTO s, int minutos) {
        if (s == null) return null;

        String asunto = s.servicio() != null && !s.servicio().isBlank()
                ? s.servicio().trim() : "Sesión de la venta";
        if (asunto.length() > 150) asunto = asunto.substring(0, 150);

        Timestamp inicioSql = null;
        Timestamp finSql = null;
        if (s.fecha() != null && !s.fecha().isBlank()) {
            LocalDate fecha;
            try {
                fecha = fechaDe(s.fecha());
            } catch (RuntimeException e) {
                throw new IllegalArgumentException(
                        "Fecha de sesión no válida (usa AAAA-MM-DD): " + s.fecha());
            }
            LocalTime horaInicio = hora(s.inicio(), LocalTime.of(10, 0));
            LocalDateTime inicio = fecha.atTime(horaInicio);
            LocalDateTime fin = s.fin() == null || s.fin().isBlank()
                    ? inicio.plusMinutes(minutos) : fecha.atTime(hora(s.fin(), horaInicio.plusHours(1)));
            if (!fin.isAfter(inicio)) {
                throw new IllegalArgumentException("La hora de fin debe ser posterior a la de inicio");
            }
            inicioSql = Timestamp.valueOf(inicio);
            finSql = Timestamp.valueOf(fin);
        }

        LugarSesion lugar = lugar(s);
        Number id = db.queryForObject("""
                INSERT INTO sesiones (cliente_id, asunto, personas, inicio, fin, estado, modificada,
                                      destino, tipo, venta_id, lugar, notas, regreso_minutos, viaticos)
                VALUES (?, ?, ?, ?, ?, 'PENDIENTE', FALSE, ?, 'TOMA', ?, ?, ?, ?, ?) RETURNING id
                """, Number.class, clienteId, asunto, personas == null ? 1 : personas, inicioSql, finSql,
                "ESTUDIO".equals(lugar.nombre()) ? "ESTUDIO" : "DOMICILIO", ventaId, lugar.nombre(),
                lugar.direccion() == null ? null : "Dirección: " + lugar.direccion(), lugar.regreso(), lugar.viaticos());
        return id == null ? null : id.longValue();
    }

    private record LugarSesion(String nombre, String direccion, int regreso, BigDecimal viaticos) {}

    private static LugarSesion lugar(SesionVentaDTO sesion) {
        String nombre = sesion.lugar() == null || sesion.lugar().isBlank()
                ? "ESTUDIO" : sesion.lugar().strip().toUpperCase(Locale.ROOT);
        if ("ESTUDIO".equals(nombre)) return new LugarSesion(nombre, null, 0, CERO);
        if (!"CIUDAD".equals(nombre) && !"FUERA".equals(nombre)) {
            throw new IllegalArgumentException("Elige estudio, ciudad o fuera de la ciudad");
        }
        String direccion = sesion.direccion() == null ? "" : sesion.direccion().strip();
        if (direccion.isEmpty() || direccion.length() > 480) throw new IllegalArgumentException("Indica una dirección válida");
        BigDecimal viaticos = decimal(sesion.viaticos());
        if (viaticos.signum() < 0 || viaticos.stripTrailingZeros().scale() > 2
                || viaticos.compareTo(new BigDecimal("9999999999.99")) > 0) {
            throw new IllegalArgumentException("Los viáticos deben ser un importe válido con hasta dos decimales");
        }
        int regreso = "CIUDAD".equals(nombre) || sesion.regresoMinutos() == null ? 0 : sesion.regresoMinutos();
        if ("FUERA".equals(nombre) && (regreso < 1 || regreso > 4320 || viaticos.signum() == 0)) {
            throw new IllegalArgumentException("Fuera de la ciudad indica tiempo de regreso y viáticos mayores que cero");
        }
        return new LugarSesion(nombre, direccion, regreso, viaticos.setScale(2));
    }

    private static void validarTotalViaticos(BigDecimal total, BigDecimal viaticos) {
        if (viaticos.signum() > 0 && total.compareTo(viaticos) <= 0) {
            throw new IllegalArgumentException("El total de la venta debe ser mayor que la suma de viáticos");
        }
    }

    /** "14:30" / "14:30:00" / "2:5" → LocalTime (si no viene, el valor por defecto). */
    private static LocalTime hora(String texto, LocalTime porDefecto) {
        if (texto == null || texto.isBlank()) return porDefecto;
        String t = texto.trim();
        try {
            return LocalTime.parse(t);
        } catch (RuntimeException ignorada) { }
        try {
            return LocalTime.parse(t, java.time.format.DateTimeFormatter.ofPattern("H:mm"));
        } catch (RuntimeException ignorada) { }
        throw new IllegalArgumentException("Hora no válida (usa HH:mm): " + texto);
    }

    private static LocalDate fechaDe(String texto) {
        return LocalDate.parse(texto.trim());
    }

    private static LocalDateTime ts(Object v) {
        if (v == null) return null;
        if (v instanceof Timestamp t) return t.toLocalDateTime();
        if (v instanceof LocalDateTime l) return l;
        return LocalDateTime.parse(v.toString().replace(' ', 'T'));
    }

    /** UNICO → 1 cuota · DOS → 2 · TRES → 3 (cualquier otra cosa, 1). */
    private static String modalidad(String valor) {
        String m = valor == null ? "" : valor.trim().toUpperCase(Locale.ROOT);
        return m.equals("DOS") || m.equals("TRES") ? m : "UNICO";
    }

    private static String modalidadDe(int cuotas) {
        return switch (cuotas) { case 1 -> "UNICO"; case 2 -> "DOS"; case 3 -> "TRES"; default -> "CUOTAS"; };
    }

    private static List<BigDecimal> partesIguales(BigDecimal total, int cantidad) {
        BigDecimal base = total.divide(BigDecimal.valueOf(cantidad), 2, RoundingMode.HALF_UP);
        List<BigDecimal> montos = new ArrayList<>(java.util.Collections.nCopies(cantidad - 1, base));
        montos.add(total.subtract(base.multiply(BigDecimal.valueOf(cantidad - 1))));
        return montos;
    }

    private static int cuotasDeModalidad(String modalidad) {
        return "DOS".equals(modalidad) ? 2 : "TRES".equals(modalidad) ? 3 : 1;
    }

    private static BigDecimal decimal(Object v) {
        if (v == null) return CERO;
        return v instanceof BigDecimal b ? b : new BigDecimal(v.toString());
    }

    private static Number numero(Object v) {
        return v == null ? 0 : (Number) v;
    }

    private static LocalDate fecha(Object v) {
        if (v == null) return null;
        if (v instanceof Date d) return d.toLocalDate();
        if (v instanceof LocalDate d) return d;
        return LocalDate.parse(v.toString().substring(0, 10));
    }

    private static String texto(Object v) {
        return v == null ? null : v.toString();
    }
}
