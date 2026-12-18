package pe.fotoarte.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * «¿Olvidaste tu contraseña?» para TODAS las cuentas: personal del estudio y
 * clientes a los que el estudio les creó la cuenta.
 *
 *  1. La persona escribe su usuario o correo y elige CORREO o CELULAR.
 *  2. Se genera un código de 6 dígitos (se guarda cifrado, vence en 3 min).
 *  3. Con el código y una contraseña nueva, la cambia.
 *
 * Nunca se dice si la cuenta existe: la respuesta es la misma en los dos casos.
 *
 * Envío: el correo sale por SMTP (variables SPRING_MAIL_*). El SMS necesita
 * contratar un proveedor; mientras no exista, el canal CELULAR no está activo.
 * En la PC de desarrollo (FOTOARTE_CODIGO_EN_LOG=true) el código se escribe en
 * el registro del backend para poder probar sin enviar nada.
 */
@Service
public class RecuperarClaveService {

    private static final Logger log = LoggerFactory.getLogger(RecuperarClaveService.class);
    private static final int MINUTOS = 3;   // por seguridad, el código dura poco
    private static final int INTENTOS = 5;

    private final JdbcTemplate db;
    private final ObjectProvider<JavaMailSender> correo;
    private final String hostCorreo;
    private final String remitente;
    private final boolean codigoEnLog;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final SecureRandom azar = new SecureRandom();

    public RecuperarClaveService(JdbcTemplate db, ObjectProvider<JavaMailSender> correo,
                                 @Value("${spring.mail.host:}") String hostCorreo,
                                 @Value("${FOTOARTE_CORREO_REMITENTE:${spring.mail.username:}}") String remitente,
                                 @Value("${FOTOARTE_CODIGO_EN_LOG:false}") boolean codigoEnLog) {
        this.db = db;
        this.correo = correo;
        this.hostCorreo = hostCorreo == null ? "" : hostCorreo.strip();
        this.remitente = remitente;
        this.codigoEnLog = codigoEnLog;
    }

    /** Qué canales puede usar la pantalla de acceso. */
    public Map<String, Boolean> canales() {
        Map<String, Boolean> out = new LinkedHashMap<>();
        out.put("correo", !hostCorreo.isEmpty() || codigoEnLog);
        out.put("celular", codigoEnLog);
        return out;
    }

    /** Genera y envía el código. Devuelve false sólo si el canal no está activo. */
    @Transactional
    public boolean pedirCodigo(String identificador, String canalPedido) {
        String canal = canalPedido == null ? "CORREO" : canalPedido.strip().toUpperCase(Locale.ROOT);
        if (!canal.equals("CORREO") && !canal.equals("CELULAR")) throw new IllegalArgumentException("Elige correo o celular");
        if (!Boolean.TRUE.equals(canales().get(canal.equals("CORREO") ? "correo" : "celular"))) return false;
        if (identificador == null || identificador.isBlank()) throw new IllegalArgumentException("Escribe tu usuario o correo");

        Map<String, Object> u = db.queryForList("""
            SELECT u.id, u.nombre, u.email, COALESCE(NULLIF(u.telefono, ''), c.telefono) telefono
              FROM usuarios u LEFT JOIN clientes c ON c.usuario_id = u.id
             WHERE u.activo AND (u.usuario = ? OR u.email = ?) LIMIT 1
            """, identificador.strip(), identificador.strip()).stream().findFirst().orElse(null);
        if (u == null) return true;   // misma respuesta: no se revela si existe
        long id = ((Number) u.get("id")).longValue();

        // uno por minuto: nadie puede llenar el correo de otro de códigos
        if (db.queryForObject("SELECT COUNT(*) FROM recuperaciones_clave WHERE usuario_id = ? "
                + "AND creado_en > NOW() - INTERVAL '1 minute'", Integer.class, id) > 0) {
            throw new IllegalArgumentException("Espera un minuto antes de pedir otro código");
        }
        String destino = canal.equals("CORREO") ? (String) u.get("email") : (String) u.get("telefono");
        if (destino == null || destino.isBlank()) return true;

        String codigo = String.format("%06d", azar.nextInt(1_000_000));
        db.update("UPDATE recuperaciones_clave SET usado = TRUE WHERE usuario_id = ? AND NOT usado", id);
        db.update("INSERT INTO recuperaciones_clave (usuario_id, canal, codigo_hash, vence_en) VALUES (?,?,?,?)",
                id, canal, encoder.encode(codigo), Timestamp.valueOf(LocalDateTime.now().plusMinutes(MINUTOS)));

        String texto = "Foto Arte: tu código para cambiar la contraseña es " + codigo
                + ". Vence en " + MINUTOS + " minutos. Si no lo pediste, ignora este mensaje.";
        if (canal.equals("CORREO") && !hostCorreo.isEmpty()) {
            JavaMailSender envio = correo.getIfAvailable();
            if (envio == null) throw new IllegalStateException("El envío de correos no está configurado");
            SimpleMailMessage m = new SimpleMailMessage();
            if (remitente != null && !remitente.isBlank()) m.setFrom(remitente);
            m.setTo(destino);
            m.setSubject("Código para cambiar tu contraseña");
            m.setText("Hola " + u.get("nombre") + ",\n\n" + texto + "\n");
            envio.send(m);
        }
        if (codigoEnLog) {
            log.warn("[SOLO DESARROLLO] Código de recuperación por {} para el usuario {}: {}", canal, id, codigo);
        }
        return true;
    }

    /** Comprueba el código y cambia la contraseña (el intento fallido se cuenta igual). */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void cambiar(String identificador, String codigo, String nueva) {
        if (nueva == null || nueva.length() < 8) throw new IllegalArgumentException("La contraseña nueva debe tener al menos 8 caracteres");
        if (nueva.length() > 72) throw new IllegalArgumentException("La contraseña nueva es demasiado larga");
        String id = identificador == null ? "" : identificador.strip();
        Map<String, Object> r = db.queryForList("""
            SELECT r.id, r.usuario_id, r.codigo_hash, r.intentos
              FROM recuperaciones_clave r JOIN usuarios u ON u.id = r.usuario_id
             WHERE u.activo AND (u.usuario = ? OR u.email = ?) AND NOT r.usado AND r.vence_en > NOW()
             ORDER BY r.id DESC LIMIT 1 FOR UPDATE OF r
            """, id, id).stream().findFirst().orElse(null);
        String malo = "El código no es válido o ya venció: pide uno nuevo";
        if (r == null) throw new IllegalArgumentException(malo);
        int intentos = ((Number) r.get("intentos")).intValue();
        if (intentos >= INTENTOS) throw new IllegalArgumentException("Demasiados intentos: pide un código nuevo");
        if (codigo == null || !codigo.strip().matches("\\d{6}") || !encoder.matches(codigo.strip(), (String) r.get("codigo_hash"))) {
            db.update("UPDATE recuperaciones_clave SET intentos = intentos + 1 WHERE id = ?", r.get("id"));
            throw new IllegalArgumentException(malo);
        }
        db.update("UPDATE recuperaciones_clave SET usado = TRUE WHERE id = ?", r.get("id"));
        // la clave que el estudio podía consultar deja de valer: ahora sólo la sabe su dueño
        db.update("UPDATE usuarios SET password = ?, clave_cifrada = NULL WHERE id = ?",
                encoder.encode(nueva), r.get("usuario_id"));
    }
}
