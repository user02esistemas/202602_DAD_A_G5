package pe.fotoarte.service;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * RECORDATORIO UN DÍA ANTES de cada sesión de fotos, para que nadie se olvide:
 *   · al CLIENTE: día, hora, lugar y que llegue 10 minutos antes;
 *   · al FOTÓGRAFO asignado: con quién, a qué hora y dónde.
 * Revisa cada 15 minutos y avisa una sola vez por fecha (si la sesión cambia
 * de día, vuelve a avisar para la nueva fecha). La hora es la de Lima.
 */
@Service
public class RecordatoriosSesiones {

    private static final Logger LOG = LoggerFactory.getLogger(RecordatoriosSesiones.class);
    private static final String[] DIAS = {"lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"};

    private final JdbcTemplate db;

    public RecordatoriosSesiones(JdbcTemplate db) {
        this.db = db;
    }

    @Scheduled(initialDelay = 30_000, fixedDelay = 15 * 60_000)
    public void revisar() {
        try {
            int n = enviarPendientes();
            if (n > 0) LOG.info("Recordatorios de sesión enviados: {}", n);
        } catch (RuntimeException e) {
            LOG.warn("No se pudieron enviar los recordatorios de sesión: {}", e.getMessage());
        }
    }

    /** Las sesiones de MAÑANA (hora de Lima) que aún no tienen su recordatorio. */
    @Transactional
    public int enviarPendientes() {
        List<Map<String, Object>> manana = db.queryForList("""
            SELECT s.id, s.codigo, s.cliente_id "clienteId", c.nombre cliente, s.fotografo_id "fotografoId",
                   s.inicio, s.lugar, CASE WHEN s.lugar <> 'ESTUDIO' THEN regexp_replace(s.notas, '^Dirección: ', '') END direccion
              FROM sesiones s JOIN clientes c ON c.id = s.cliente_id
             WHERE s.inicio IS NOT NULL
               AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA', 'COMPLETADA')
               AND s.inicio::date = (NOW() AT TIME ZONE 'America/Lima')::date + 1
               AND (s.recordatorio_para IS NULL OR s.recordatorio_para <> s.inicio::date)
             ORDER BY s.inicio
            """);
        for (Map<String, Object> s : manana) {
            long id = ((Number) s.get("id")).longValue();
            LocalDateTime inicio = ((Timestamp) s.get("inicio")).toLocalDateTime();
            String cuando = DIAS[inicio.getDayOfWeek().getValue() - 1] + " " + String.format("%02d/%02d", inicio.getDayOfMonth(), inicio.getMonthValue())
                    + " a las " + hora(inicio);
            String lugar = "ESTUDIO".equals(s.get("lugar"))
                    ? "en el Estudio FotoArte (Atahualpa 483)"
                    : "en " + (s.get("direccion") == null ? "el lugar acordado" : s.get("direccion"));
            db.update("INSERT INTO notificaciones (cliente_id, sesion_id, texto) VALUES (?, ?, LEFT(?, 300))",
                    s.get("clienteId"), id,
                    "⏰ Recordatorio: mañana es tu sesión de fotos, " + cuando + ", " + lugar
                            + ". Llega 10 minutos antes y trae tus cambios de ropa.");
            if (s.get("fotografoId") != null) {
                db.update("INSERT INTO notificaciones (usuario_id, sesion_id, texto) VALUES (?, ?, LEFT(?, 300))",
                        s.get("fotografoId"), id,
                        "⏰ Recordatorio: mañana tienes la sesión " + s.get("codigo") + " con " + s.get("cliente")
                                + ", " + cuando + ", " + lugar + ".");
            }
            db.update("UPDATE sesiones SET recordatorio_en = NOW(), recordatorio_para = inicio::date WHERE id = ?", id);
        }
        return manana.size();
    }

    private static String hora(LocalDateTime t) {
        int h = t.getHour() % 12 == 0 ? 12 : t.getHour() % 12;
        return h + ":" + String.format("%02d", t.getMinute()) + (t.getHour() < 12 ? " a. m." : " p. m.");
    }
}
