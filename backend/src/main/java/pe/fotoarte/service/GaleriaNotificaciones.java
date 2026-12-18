package pe.fotoarte.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class GaleriaNotificaciones {
    private final JdbcTemplate db;

    public GaleriaNotificaciones(JdbcTemplate db) {
        this.db = db;
    }

    void alRol(String rol, long sesion, String texto) {
        db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT u.id, ?, LEFT(?, 300) FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre = ?
            """, sesion, texto, rol);
    }

    /** Al editor asignado a la sesión; si aún no tiene, a todos los editores. */
    void alEditor(long sesion, String texto) {
        int n = db.update("""
            INSERT INTO notificaciones (usuario_id, sesion_id, texto)
            SELECT s.editor_id, s.id, LEFT(?, 300) FROM sesiones s WHERE s.id = ? AND s.editor_id IS NOT NULL
            """, texto, sesion);
        if (n == 0) alRol("editor", sesion, texto);
    }

    void pagada(long sesion, String codigo, String cliente) {
        db.update("""
            INSERT INTO notificaciones (cliente_id, sesion_id, texto)
            SELECT cliente_id, id, ? FROM sesiones WHERE id = ?
            """, "Ya puedes ver tus fotos editadas de " + codigo + ".", sesion);
        boolean fisicas = Boolean.TRUE.equals(db.queryForObject("""
            SELECT s.venta_id IS NULL OR EXISTS (SELECT 1 FROM ventas vp JOIN paquetes pq ON pq.id = vp.paquete_id
                 WHERE vp.id = s.venta_id AND pq.componentes_json LIKE '%"PRODUCTO"%')
              FROM sesiones s WHERE s.id = ?
            """, Boolean.class, sesion));
        // con la producción ya aprobada no hay nada que imprimir: el cobro la deja lista para recoger
        String produccion = db.queryForObject("SELECT produccion_estado FROM sesiones WHERE id = ?", String.class, sesion);
        if (fisicas && !"APROBADA".equals(produccion)) alEditor(sesion, codigo + " de " + cliente + " ya está pagada. Imprime sus fotos.");
    }
}
