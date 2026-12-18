package pe.fotoarte.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import pe.fotoarte.dto.CobroDTO;
import pe.fotoarte.dto.VentaDTO;
import pe.fotoarte.dto.VentaGuardarDTO;
import pe.fotoarte.model.Usuario;

import java.math.BigDecimal;
import java.net.URI;
import java.nio.file.Path;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Las fotos de cada sesión: el estudio las sube, el cliente marca las que
 * quiere imprimir, paga y el estudio las imprime.
 *
 *   TOMA → ABIERTA → EDICION → ENVIADA → PAGADA → IMPRESA → ENTREGADA
 */
@Service
public class GaleriasService {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(GaleriasService.class);
    private static final String GALERIA = """
        SELECT s.id, s.codigo, va.codigo "ventaCodigo", s.cliente_id "clienteId", c.nombre cliente, s.asunto, s.inicio, s.fin,
               (SELECT MIN(e.creado_en) FROM galeria_eventos e
                 WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA') "entregadaEn",
               s.galeria_estado estado, s.galeria_limite limite,
               s.destino, s.notas, s.lugar, s.regreso_minutos "regresoMinutos",
               CASE WHEN s.lugar <> 'ESTUDIO' THEN regexp_replace(s.notas, '^Dirección: ', '') END direccion,
               fo.nombre fotografo, s.venta_id IS NOT NULL "conVenta",
               s.editor_id "editorId", ed.nombre editor, va.fecha_entrega "fechaEntrega",
               to_char(plazo_elegir(COALESCE(s.inicio::date, (SELECT MIN(e.creado_en)::date FROM galeria_eventos e WHERE e.sesion_id = s.id AND e.tipo = 'ABIERTA')),
                       va.fecha_entrega, EXISTS (SELECT 1 FROM paquetes pq WHERE pq.id = va.paquete_id AND pq.componentes_json LIKE '%"PRODUCTO"%')),
                       'YYYY-MM-DD') "limiteElegir",
               (SELECT MAX(e.creado_en) FROM galeria_eventos e
                 WHERE e.sesion_id = s.id AND e.tipo = 'EDICION') "enviadaEdicion",
               c.telefono, c.documento_numero documento, u.usuario, v.total cobrado,
               c.usuario_id IS NOT NULL "tieneCuenta",
               (s.venta_id IS NULL OR EXISTS (SELECT 1 FROM ventas vp JOIN paquetes pq ON pq.id = vp.paquete_id
                 WHERE vp.id = s.venta_id AND pq.componentes_json LIKE '%"PRODUCTO"%')) "conFisicas",
               (SELECT SUM(q.monto - q.pagado) FROM venta_cuotas q WHERE q.venta_id = s.venta_id) saldo,
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA') "totalFotos",
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.favorita) favoritas,
               (SELECT f.id FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA' ORDER BY f.orden LIMIT 1) portada,
               (SELECT COUNT(*) FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'EDICION'
                 AND f.seleccion_version = s.seleccion_version) "totalEditadas",
               (SELECT f.id FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'EDICION'
                  AND f.seleccion_version = s.seleccion_version ORDER BY f.orden LIMIT 1) "portadaEditada"
          FROM sesiones s
          JOIN clientes c ON c.id = s.cliente_id
          LEFT JOIN usuarios u ON u.id = c.usuario_id
          LEFT JOIN usuarios fo ON fo.id = s.fotografo_id
          LEFT JOIN usuarios ed ON ed.id = s.editor_id
          LEFT JOIN ventas v ON v.id = s.venta_impresion_id
          LEFT JOIN ventas va ON va.id = s.venta_id
        """;
    /** Las que ya tienen fecha; una cancelada sólo aparece si llegó a tener fotos. */
    private static final String VISIBLES = """
         WHERE s.inicio IS NOT NULL
           AND (s.estado NOT IN ('CANCELADA', 'REPROGRAMADA')
                OR EXISTS (SELECT 1 FROM galeria_fotos f WHERE f.sesion_id = s.id))
        """;
    private final JdbcTemplate db;
    private final FotosAlmacen almacen;
    private final VentasService ventas;
    private final GaleriaNotificaciones avisos;
    private final TransactionTemplate transaccion;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final ClavesClientes claves;

    public GaleriasService(JdbcTemplate db, FotosAlmacen almacen, VentasService ventas,
                           TransactionTemplate transaccion, GaleriaNotificaciones avisos, ClavesClientes claves) {
        this.db = db;
        this.almacen = almacen;
        this.ventas = ventas;
        this.avisos = avisos;
        this.claves = claves;
        this.transaccion = transaccion;
    }

    /** Quién pregunta y qué puede ver. */
    public record Quien(Usuario usuario, boolean estudio, boolean gestiona, boolean sube, boolean publica) {}
    public record ClienteNuevo(String nombre, String telefono, String email, String documentoNumero) {}
    public record Archivo(Path ruta, String nombre) {}
    private record Estado(String estado, Integer limite, Long dueno, Long cliente, Long venta, Long fotografo, long seleccionVersion, Long editor) {}
    private record Foto(String archivo, String nombre, boolean favorita, String etapa, long seleccionVersion) {}

    // ── alta ────────────────────────────────────────────────

    /** Llega el cliente: ficha, cuenta y sesión de ahora, en un solo paso. */
    @Transactional
    public Map<String, Object> crear(Long clienteId, ClienteNuevo nuevo, String asunto, Integer limite, Quien quien) {
        long cliente = cliente(clienteId, nuevo);
        Map<String, Object> credenciales = cuenta(cliente);
        LocalDateTime ahora = LocalDateTime.now().truncatedTo(ChronoUnit.MINUTES);
        long yo = quien.usuario().getId();
        Long id = db.queryForObject("""
            INSERT INTO sesiones (cliente_id, fotografo_id, asunto, personas, inicio, fin, estado, galeria_limite, creado_por)
            VALUES (?, ?, ?, 1, ?, ?, 'CONFIRMADA', ?, ?) RETURNING id
            """, Long.class, cliente, yo, asunto == null || asunto.isBlank() ? "Sesión de fotos" : asunto.trim(),
            ahora, ahora.plusHours(1), limite, yo);
        Map<String, Object> salida = new LinkedHashMap<>();
        salida.put("galeria", ver(id, quien));
        salida.put("credenciales", credenciales);
        return salida;
    }

    /** El cliente indicado, el que ya tenga ese documento o uno nuevo. */
    long cliente(Long id, ClienteNuevo nuevo) {
        if (id == null && nuevo == null) throw new GaleriaException(HttpStatus.BAD_REQUEST, "Indica el cliente");
        return id != null ? clienteActivo(id) : ficha(nuevo);
    }

    private long clienteActivo(long id) {
        return db.queryForList("SELECT id FROM clientes WHERE id = ? AND activo FOR UPDATE", Long.class, id).stream()
                .findFirst().orElseThrow(() -> new GaleriaException(HttpStatus.BAD_REQUEST, "El cliente no existe"));
    }

    private long ficha(ClienteNuevo c) {
        String documento = limpio(c.documentoNumero());
        String telefono = limpio(c.telefono());
        String email = limpio(c.email());
        if (documento != null) {
            // Usa el mismo bloqueo por documento que el alta y edición de Clientes.
            db.queryForObject("SELECT 1 FROM pg_advisory_xact_lock(17130, hashtext(?))", Integer.class, documento);
            List<Long> conocido = db.queryForList("""
                    SELECT id FROM clientes
                     WHERE regexp_replace(documento_numero COLLATE "C", '[[:space:]]', '', 'g') = ? AND activo
                     ORDER BY id LIMIT 1 FOR UPDATE
                    """, Long.class, documento);
            if (!conocido.isEmpty()) {
                db.update("""
                    UPDATE clientes SET telefono = COALESCE(NULLIF(BTRIM(telefono), ''), ?),
                                        email = COALESCE(NULLIF(BTRIM(email), ''), ?)
                    WHERE id = ?
                    """, telefono, email, conocido.getFirst());
                return conocido.getFirst();
            }
        }
        return db.queryForObject("""
            INSERT INTO clientes (documento_tipo, documento_numero, nombre, telefono, email) VALUES (?, ?, ?, ?, ?) RETURNING id
            """, Long.class, documento == null ? null : documento.length() == 11 ? "RUC" : "DNI",
            documento, c.nombre().trim(), telefono, email);
    }

    /** Crea la cuenta del cliente si no tiene; null si ya tenía. */
    Map<String, Object> cuenta(long cliente) {
        Map<String, Object> c = db.queryForMap("SELECT nombre, documento_numero, usuario_id, telefono, email FROM clientes WHERE id = ? FOR UPDATE", cliente);
        if (c.get("usuario_id") != null) return null;
        String nombre = (String) c.get("nombre");
        String email = limpio((String) c.get("email"));
        String telefono = limpio((String) c.get("telefono"));
        if (email == null) throw new GaleriaException(HttpStatus.BAD_REQUEST, "El correo es obligatorio");
        if (telefono == null) throw new GaleriaException(HttpStatus.BAD_REQUEST, "El teléfono es obligatorio");
        String base = limpio((String) c.get("documento_numero"));
        if (base == null) {
            String[] partes = Normalizer.normalize(nombre, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                    .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]", "").trim().split(" +");
            base = partes.length > 1 ? partes[0] + "." + partes[1] : partes[0].isEmpty() ? "cliente" : partes[0];
            if (base.length() > 40) base = base.substring(0, 40);
        }
        String usuario = base;
        for (int n = 2; db.queryForObject("SELECT COUNT(*) FROM usuarios WHERE usuario = ?", Integer.class, usuario) > 0; n++) {
            usuario = base + n;
        }
        String clave = claves.generar();
        Long cuenta = db.queryForList("""
            INSERT INTO usuarios (nombre, usuario, email, telefono, password, clave_cifrada, rol_id)
            VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM roles WHERE nombre = 'cliente'))
            ON CONFLICT (email) DO NOTHING RETURNING id
            """, Long.class, nombre.length() > 100 ? nombre.substring(0, 100) : nombre, usuario,
            email, telefono, encoder.encode(clave), claves.cifrar(clave))
                .stream().findFirst().orElseThrow(() -> GaleriaException.conflicto("Ya existe una cuenta con ese correo"));
        db.update("UPDATE clientes SET usuario_id = ? WHERE id = ?", cuenta, cliente);
        return Map.of("usuario", usuario, "clave", clave);
    }

    @Transactional
    public Map<String, Object> nuevaClave(long id) {
        Estado e = estado(id, true);
        Map<String, Object> creada = cuenta(e.cliente());
        if (creada != null) return creada;
        String clave = claves.generar();
        // nunca se toca la cuenta de alguien del estudio, aunque esté enlazada a una ficha
        List<String> usuario = db.queryForList("""
            UPDATE usuarios SET password = ?, clave_cifrada = ?, activo = TRUE
             WHERE id = ? AND rol_id = (SELECT id FROM roles WHERE nombre = 'cliente') RETURNING usuario
            """, String.class, encoder.encode(clave), claves.cifrar(clave), e.dueno());
        if (usuario.isEmpty()) throw GaleriaException.conflicto("La cuenta enlazada es del estudio: cámbiala desde Usuarios");
        return Map.of("usuario", usuario.getFirst(), "clave", clave);
    }

    @Transactional
    public Map<String, Object> crearCuentaCliente(long id) {
        long cliente = clienteActivo(id);
        Map<String, Object> creada = cuenta(cliente);
        if (creada != null) return creada;
        return db.queryForList("""
            SELECT u.usuario FROM clientes c JOIN usuarios u ON u.id = c.usuario_id
              JOIN roles r ON r.id = u.rol_id WHERE c.id = ? AND r.nombre = 'cliente'
            """, cliente).stream().findFirst().orElseThrow(() ->
                GaleriaException.conflicto("La ficha está vinculada a una cuenta del estudio"));
    }

    private static String limpio(String t) {
        return t == null || t.isBlank() ? null : t.trim();
    }

    // ── lectura ─────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listar(String buscar, String estado, Quien quien) {
        StringBuilder sql = new StringBuilder(GALERIA).append(VISIBLES);
        List<Object> p = new ArrayList<>();
        if (quien.usuario().soloSesionesAsignadas()) {
            sql.append(" AND s.fotografo_id = ?");
            p.add(quien.usuario().getId());
        }
        if (quien.usuario().soloEdicionAsignada()) {
            sql.append(" AND s.editor_id = ?");
            p.add(quien.usuario().getId());
        }
        if (limpio(estado) != null) {
            sql.append(" AND s.galeria_estado = ?");
            p.add(estado.trim());
        }
        if (limpio(buscar) != null) {
            sql.append(" AND (c.nombre LIKE ? OR c.documento_numero LIKE ? OR s.codigo ILIKE ? OR va.codigo ILIKE ?)");
            p.add("%" + buscar.trim() + "%");
            p.add("%" + buscar.trim() + "%");
            p.add("%" + buscar.trim() + "%");
            p.add("%" + buscar.trim() + "%");
        }
        List<Map<String, Object>> filas = db.queryForList(sql + " ORDER BY s.creado_en DESC, s.id DESC LIMIT 200", p.toArray());
        filas.forEach(f -> { recortar(f, quien); pagoParaElegir(f, quien); });
        return filas;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> mias(Quien quien) {
        String filtro = quien.usuario().soloSesionesAsignadas()
                ? " AND c.usuario_id = ? AND s.fotografo_id = ?" : " AND c.usuario_id = ?";
        Object[] ids = quien.usuario().soloSesionesAsignadas()
                ? new Object[]{quien.usuario().getId(), quien.usuario().getId()} : new Object[]{quien.usuario().getId()};
        List<Map<String, Object>> filas = db.queryForList(
                GALERIA + VISIBLES + filtro + " ORDER BY s.inicio DESC, s.id DESC", ids);
        filas.forEach(f -> { recortar(f, quien); pagoParaElegir(f, quien); });
        return filas;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> ver(long id, Quien quien) {
        Estado e = estadoAutorizado(id, false, quien);
        Map<String, Object> g = db.queryForMap(GALERIA + " WHERE s.id = ?", id);
        recortar(g, quien);
        pagoParaElegir(g, quien);
        List<Map<String, Object>> eventos = db.queryForList("""
            SELECT e.tipo, u.nombre usuario, e.nota, e.creado_en fecha
              FROM galeria_eventos e JOIN usuarios u ON u.id = e.usuario_id WHERE e.sesion_id = ? ORDER BY e.id
            """, id);
        if (!quien.estudio()) eventos.forEach(evento -> evento.remove("usuario"));
        g.put("eventos", eventos);
        if (quien.sube()) {
            g.put("archivos", db.queryForList("""
                SELECT a.id, a.nombre, a.bytes, a.etapa, u.nombre usuario, a.creado_en "creadoEn"
                  FROM galeria_archivos a JOIN usuarios u ON u.id = a.usuario_id
                 WHERE a.sesion_id = ? ORDER BY a.id
                """, id));
        }
        boolean duenoPagado = !quien.estudio() && Objects.equals(e.dueno(), quien.usuario().getId())
                && editadasVisibles((String) g.get("estado"), Boolean.TRUE.equals(g.get("conFisicas")));
        if (quien.sube() || duenoPagado) agregarEnlaces(g, id, quien.sube());
        if (quien.estudio() && "ENTREGADA".equals(g.get("estado"))) {
            g.put("entrega", db.queryForMap("""
                SELECT n.foto, n.observaciones, n.creado_en fecha, u.nombre usuario
                  FROM galeria_entregas n JOIN usuarios u ON u.id = n.usuario_id WHERE n.sesion_id = ?
                """, id));
        }
        return g;
    }

    private void agregarEnlaces(Map<String, Object> galeria, long id, boolean estudio) {
        Map<String, Object> enlaces = new LinkedHashMap<>();
        Map<String, Object> info = new LinkedHashMap<>();
        // el cliente solo llega aquí con todo pagado: ahí recibe también las originales
        enlaces.put("TOMA", null);
        info.put("TOMA", null);
        enlaces.put("EDICION", null);
        info.put("EDICION", null);
        for (var fila : db.queryForList("""
            SELECT e.etapa, e.url, e.actualizado_en fecha, u.nombre usuario
              FROM galeria_enlaces e JOIN usuarios u ON u.id = e.usuario_id
             WHERE e.sesion_id = ?
            """, id)) {
            String etapa = (String) fila.get("etapa");
            enlaces.put(etapa, fila.get("url"));
            info.put(etapa, estudio ? Map.of("fecha", fila.get("fecha"), "usuario", fila.get("usuario"))
                    : Map.of("fecha", fila.get("fecha")));
        }
        galeria.put("enlaces", enlaces);
        galeria.put("enlacesInfo", info);
    }

    /**
     * Con un plan de 3 cuotas, el cliente ve (y elige) sus fotos recién cuando
     * terminó de pagar la cuota 2. Con 1 o 2 cuotas, apenas el fotógrafo las sube.
     * Devuelve lo que falta de la cuota 2, o null si no hay bloqueo.
     */
    BigDecimal cuotaParaElegir(long sesion) {
        return db.queryForList("""
            SELECT q.monto - q.pagado FROM sesiones s JOIN ventas v ON v.id = s.venta_id
              JOIN venta_cuotas q ON q.venta_id = v.id AND q.numero = 2
             WHERE s.id = ? AND v.modalidad_pago = 'TRES' AND v.estado <> 'ANULADA' AND q.pagado < q.monto
            """, BigDecimal.class, sesion).stream().findFirst().orElse(null);
    }

    /** Al cliente con la cuota 2 pendiente no le llegan las fotos: sólo cuánto le falta. */
    private void pagoParaElegir(Map<String, Object> g, Quien quien) {
        if (quien.estudio() || g.get("id") == null) return;
        BigDecimal falta = cuotaParaElegir(((Number) g.get("id")).longValue());
        if (falta == null) return;
        g.put("pagoParaElegir", falta);
        g.put("totalFotos", 0);
        g.put("portada", null);
    }

    /** Datos de contacto e importes: sólo para quien gestiona pedidos. */
    private static void recortar(Map<String, Object> g, Quien quien) {
        Object portadaEditada = g.remove("portadaEditada");
        String estado = (String) g.get("estado");
        if (!quien.sube() && "TOMA".equals(estado)) {
            g.put("totalFotos", 0);
            g.put("portada", null);
            g.put("favoritas", 0);
        }
        boolean fisicas = Boolean.TRUE.equals(g.get("conFisicas"));
        if (!quien.sube() && !editadasVisibles(estado, fisicas)) g.put("totalEditadas", 0);
        if ((quien.sube() || editadasVisibles(estado, fisicas)) && portadaEditada != null) g.put("portada", portadaEditada);
        if (!quien.estudio()) {
            g.remove("regresoMinutos");
            g.remove("tieneCuenta");
        }
        if (!quien.gestiona()) List.of("telefono", "documento", "usuario", "cobrado").forEach(g::remove);
        // el cliente sí ve cuánto debe de su propia sesión
        if (!quien.gestiona() && quien.estudio()) g.remove("saldo");
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> fotos(long id, Quien quien) {
        Estado e = estadoAutorizado(id, false, quien);
        if (!quien.sube() && "TOMA".equals(e.estado())) return List.of();
        if (!quien.estudio() && cuotaParaElegir(id) != null) return List.of();
        // el cliente ve el mismo código de archivo que puso el fotógrafo (IMG_6343.JPG)
        String columnas = ", nombre, UPPER(COALESCE(substring(nombre from '\\.([A-Za-z0-9]+)$'), 'JPG')) formato";
        return db.queryForList("SELECT id, orden, favorita, etapa, comentario" + columnas
                + " FROM galeria_fotos WHERE sesion_id = ? AND (etapa = 'TOMA' OR (? AND seleccion_version = ?))"
                + " ORDER BY orden", id, quien.sube() || editadasVisibles(id, e.estado()), e.seleccionVersion());
    }

    @Transactional(readOnly = true)
    public Path copiaMarcada(long id, long foto, String tamano, Quien quien) {
        return almacen.copiaMarcada(fotoVisible(id, foto, quien).archivo(), tamano);
    }

    @Transactional(readOnly = true)
    public Archivo original(long id, long foto, Quien quien) {
        Foto f = fotoVisible(id, foto, quien);
        permiso(quien.estudio());
        return new Archivo(almacen.original(f.archivo()), f.nombre());
    }

    private Foto fotoVisible(long id, long foto, Quien quien) {
        Estado e = estadoAutorizado(id, false, quien);
        Foto f = foto(id, foto);
        exigirEdicionVigente(e, f);
        if (!quien.sube() && ("TOMA".equals(e.estado())
                || ("EDICION".equals(f.etapa()) && !editadasVisibles(id, e.estado())))) throw fotoNoEncontrada();
        if (!quien.estudio() && "TOMA".equals(f.etapa()) && cuotaParaElegir(id) != null) throw fotoNoEncontrada();
        return f;
    }

    private static void exigirEdicionVigente(Estado e, Foto f) {
        if ("EDICION".equals(f.etapa()) && f.seleccionVersion() != e.seleccionVersion()) {
            throw fotoNoEncontrada();
        }
    }

    /** El cliente ve las editadas recién cuando ya no debe nada. */
    /**
     * Las fotos digitales se entregan al final y sólo con todo pagado:
     * solo digital, desde PAGADA; con productos físicos, junto con la entrega
     * en el local (IMPRESA: lista para recoger, o ENTREGADA).
     */
    private static boolean editadasVisibles(String estado, boolean fisicas) {
        return fisicas ? List.of("IMPRESA", "ENTREGADA").contains(estado) : editadasVisibles(estado);
    }

    private boolean editadasVisibles(long id, String estado) {
        Boolean fisicas = db.queryForObject("""
            SELECT s.venta_id IS NULL OR EXISTS (SELECT 1 FROM ventas vp JOIN paquetes pq ON pq.id = vp.paquete_id
                 WHERE vp.id = s.venta_id AND pq.componentes_json LIKE '%"PRODUCTO"%')
              FROM sesiones s WHERE s.id = ?
            """, Boolean.class, id);
        return editadasVisibles(estado, Boolean.TRUE.equals(fisicas));
    }

    private static boolean editadasVisibles(String estado) {
        return List.of("PAGADA", "IMPRESA", "ENTREGADA").contains(estado);
    }

    /** Los originales de las elegidas, con su orden delante para que no choquen. */
    @Transactional(readOnly = true)
    public List<Archivo> elegidas(long id, String etapa, Quien quien) {
        Estado e = estadoAutorizado(id, false, quien);
        if (!quien.sube() && "TOMA".equals(e.estado())) throw fotoNoEncontrada();
        permiso(quien.estudio());
        if (etapa != null && !"TOMA".equals(etapa)) {
            throw new GaleriaException(HttpStatus.BAD_REQUEST, "La etapa del ZIP debe ser TOMA");
        }
        boolean puedeVerEditadas = quien.sube() || editadasVisibles(id, e.estado());
        List<Archivo> lista = db.query("""
            SELECT archivo, nombre, orden FROM galeria_fotos
             WHERE sesion_id = ? AND (etapa = 'TOMA' OR seleccion_version = ?) AND CASE
                 WHEN ? THEN etapa = 'TOMA' AND favorita
                 WHEN ? AND EXISTS (SELECT 1 FROM galeria_fotos f WHERE f.sesion_id = ? AND f.etapa = 'EDICION'
                                     AND f.seleccion_version = ?)
                    THEN etapa = 'EDICION'
                 ELSE favorita AND (etapa = 'TOMA' OR ?)
             END ORDER BY orden
            """, (rs, i) -> new Archivo(almacen.original(rs.getString("archivo")),
                String.format("%03d-%s", rs.getInt("orden"), rs.getString("nombre"))),
                id, e.seleccionVersion(), etapa != null, puedeVerEditadas, id, e.seleccionVersion(), puedeVerEditadas);
        if (lista.isEmpty()) throw GaleriaException.conflicto("El cliente todavía no eligió fotos");
        return lista;
    }

    // ── fotos ───────────────────────────────────────────────

    /** La imagen se procesa antes de bloquear: el cliente puede seguir eligiendo. */
    public void subir(long id, List<MultipartFile> partes, Quien quien) {
        Estado inicial = estadoAutorizado(id, false, quien);
        String etapa = etapaEditable(inicial, quien);
        List<String> guardadas = new ArrayList<>();
        try {
            for (MultipartFile parte : partes) guardadas.add(almacen.guardar(parte));
            transaccion.executeWithoutResult(t -> {
                Estado vigente = comprobarEtapa(id, quien, etapa);
                if (vigente.seleccionVersion() != inicial.seleccionVersion()) {
                    throw GaleriaException.conflicto("La selección cambió durante la subida");
                }
                int orden = db.queryForObject("SELECT COALESCE(MAX(orden), 0) FROM galeria_fotos WHERE sesion_id = ?",
                        Integer.class, id);
                for (int i = 0; i < guardadas.size(); i++) {
                    db.update("""
                        INSERT INTO galeria_fotos (sesion_id, nombre, archivo, orden, etapa, seleccion_version)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """, id, nombre(partes.get(i)), guardadas.get(i), ++orden, etapa, vigente.seleccionVersion());
                }
                // el fotógrafo subió la sesión: el sistema le da el trabajo al editor con menos carga
                if ("TOMA".equals(etapa) && vigente.editor() == null) asignarEditorAutomatico(id);
            });
        } catch (RuntimeException e) {
            guardadas.forEach(almacen::borrar);
            throw e;
        }
    }

    private static String nombre(MultipartFile parte) {
        String n = parte.getOriginalFilename() == null ? "" : parte.getOriginalFilename().replace('\\', '/');
        n = n.substring(n.lastIndexOf('/') + 1).replaceAll("\\p{Cntrl}", "");
        if (n.isBlank()) return "foto.jpg";
        return n.length() > 200 ? n.substring(n.length() - 200) : n;
    }

    public void borrar(long id, long foto, Quien quien) {
        String archivo = transaccion.execute(t -> {
            Estado e = estadoAutorizado(id, true, quien);
            String etapa = etapaEditable(e, quien);
            Foto f = foto(id, foto);
            exigirEdicionVigente(e, f);
            if (!etapa.equals(f.etapa())) throw fotoNoEncontrada();
            db.update("DELETE FROM galeria_fotos WHERE id = ?", foto);
            return f.archivo();
        });
        almacen.borrar(archivo);
    }

    /** La indicación del cliente sobre una foto elegida («en blanco y negro»…). */
    @Transactional
    public Map<String, Object> comentar(long id, long foto, String texto, Quien quien) {
        Estado e = estado(id, true);
        soloDueno(e, quien);
        exigir(e, "ABIERTA");
        foto(id, foto);
        String limpio = texto == null || texto.isBlank() ? null : texto.strip();
        if (limpio != null && limpio.length() > 300) limpio = limpio.substring(0, 300);
        db.update("UPDATE galeria_fotos SET comentario = ? WHERE id = ? AND sesion_id = ?", limpio, foto, id);
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> favorita(long id, long foto, boolean favorita, Quien quien) {
        Estado e = estado(id, true);
        soloDueno(e, quien);
        exigir(e, "ABIERTA");
        BigDecimal falta = cuotaParaElegir(id);
        if (falta != null) throw GaleriaException.conflicto("Para elegir tus fotos paga tu cuota 2 (S/ " + falta + ")");
        int elegidas = favoritas(id);
        Foto f = foto(id, foto);
        if (!"TOMA".equals(f.etapa())) throw fotoNoEncontrada();
        if (f.favorita() != favorita) {
            if (favorita && e.limite() != null && elegidas >= e.limite()) {
                throw GaleriaException.conflicto("Ya elegiste " + e.limite() + ". Quita una para cambiarla por otra.");
            }
            db.update("UPDATE galeria_fotos SET favorita = ? WHERE id = ?", favorita, foto);
            elegidas += favorita ? 1 : -1;
        }
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("favoritas", elegidas);
        r.put("limite", e.limite());
        return r;
    }

    private static String etapaEditable(Estado e, Quien quien) {
        return switch (e.estado()) {
            case "TOMA" -> {
                permiso(quien.sube());
                yield "TOMA";
            }
            case "EDICION", "ENVIADA" -> {
                permiso(quien.publica());
                yield "EDICION";
            }
            default -> throw GaleriaException.conflicto("La galería ya no admite cambios");
        };
    }

    private Estado comprobarEtapa(long id, Quien quien, String etapa) {
        Estado vigente = estadoAutorizado(id, true, quien);
        if (!etapa.equals(etapaEditable(vigente, quien))) {
            throw GaleriaException.conflicto("La galería cambió de etapa durante la subida");
        }
        return vigente;
    }

    private static void permiso(boolean tiene) {
        if (!tiene) throw new GaleriaException(HttpStatus.FORBIDDEN, "No tienes permiso para esta acción");
    }

    private static GaleriaException fotoNoEncontrada() {
        return new GaleriaException(HttpStatus.NOT_FOUND, "Foto no encontrada");
    }

    public Map<String, Object> subirArchivo(long id, MultipartFile parte, Quien quien) {
        permiso(quien.sube());
        String etapa = etapaEditable(estadoAutorizado(id, false, quien), quien);
        String nombre = nombre(parte);
        String archivo = almacen.guardarComprimido(parte, nombre);
        try {
            Long creado = transaccion.execute(t -> {
                comprobarEtapa(id, quien, etapa);
                return db.queryForObject("""
                    INSERT INTO galeria_archivos (sesion_id, etapa, nombre, archivo, bytes, usuario_id)
                    VALUES (?, ?, ?, ?, ?, ?) RETURNING id
                    """, Long.class, id, etapa, nombre, archivo, parte.getSize(), quien.usuario().getId());
            });
            return Map.of("id", creado, "nombre", nombre, "bytes", parte.getSize(), "etapa", etapa);
        } catch (RuntimeException e) {
            almacen.borrarComprimido(archivo);
            throw e;
        }
    }

    @Transactional(readOnly = true)
    public Archivo descargarArchivo(long id, long archivo, Quien quien) {
        permiso(quien.sube());
        estadoAutorizado(id, false, quien);
        var fila = archivo(id, archivo);
        return new Archivo(almacen.original((String) fila.get("archivo")), (String) fila.get("nombre"));
    }

    public void borrarArchivo(long id, long archivo, Quien quien) {
        permiso(quien.sube());
        String guardado = transaccion.execute(t -> {
            String etapa = etapaEditable(estadoAutorizado(id, true, quien), quien);
            var fila = archivo(id, archivo);
            if (!etapa.equals(fila.get("etapa"))) throw archivoNoEncontrado();
            db.update("DELETE FROM galeria_archivos WHERE sesion_id = ? AND id = ?", id, archivo);
            return (String) fila.get("archivo");
        });
        almacen.borrarComprimido(guardado);
    }

    private Map<String, Object> archivo(long id, long archivo) {
        return db.queryForList("SELECT etapa, nombre, archivo FROM galeria_archivos WHERE sesion_id = ? AND id = ?",
                id, archivo).stream().findFirst().orElseThrow(GaleriasService::archivoNoEncontrado);
    }

    private static GaleriaException archivoNoEncontrado() {
        return new GaleriaException(HttpStatus.NOT_FOUND, "Archivo no encontrado");
    }

    @Transactional
    public Map<String, Object> enlace(long id, String enlace, Quien quien) {
        permiso(quien.sube());
        String etapa = etapaEditable(estadoAutorizado(id, true, quien), quien);
        String url = limpio(enlace);
        if (url == null) {
            db.update("DELETE FROM galeria_enlaces WHERE sesion_id = ? AND etapa = ?", id, etapa);
        } else {
            validarEnlace(url);
            db.update("""
                INSERT INTO galeria_enlaces (sesion_id, etapa, url, usuario_id) VALUES (?, ?, ?, ?)
                ON CONFLICT (sesion_id, etapa) DO UPDATE SET url = EXCLUDED.url,
                       usuario_id = EXCLUDED.usuario_id, actualizado_en = CURRENT_TIMESTAMP
                """, id, etapa, url, quien.usuario().getId());
        }
        return ver(id, quien);
    }

    private static void validarEnlace(String url) {
        try {
            URI uri = URI.create(url);
            if ("https".equalsIgnoreCase(uri.getScheme()) && "drive.google.com".equalsIgnoreCase(uri.getHost())
                    && uri.getRawUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443)
                    && uri.getRawPath() != null && uri.getRawPath().startsWith("/")) return;
        } catch (IllegalArgumentException e) {
            // El mensaje de la API no depende del analizador de URI.
        }
        throw new GaleriaException(HttpStatus.BAD_REQUEST, "Usa un enlace HTTPS de Google Drive");
    }

    @Transactional
    public Map<String, Object> entregar(long id, Quien quien) {
        permiso(quien.sube());
        Estado e = estadoAutorizado(id, true, quien);
        exigir(e, "TOMA");
        int minimo = e.limite() == null ? 1 : e.limite();
        int fotos = db.queryForObject("""
            SELECT COUNT(*) FROM galeria_fotos WHERE sesion_id = ? AND etapa = 'TOMA'
            """, Integer.class, id);
        if (fotos < minimo) throw GaleriaException.conflicto("Sube al menos " + minimo + " fotos sueltas antes de entregar");
        Map<String, Object> g = pasar(id, "ABIERTA", null, quien);
        String eleccion = e.limite() == null ? "Elige las que quieras para editarlas."
                : "Elige tus " + minimo + " favoritas para editarlas.";
        BigDecimal falta = cuotaParaElegir(id);
        notificarCliente(e.cliente(), id, falta == null
                ? "Ya están las fotos de tu sesión " + g.get("codigo") + ". " + eleccion
                : "Ya están las fotos de tu sesión " + g.get("codigo") + ". Para verlas y elegirlas, paga tu cuota 2 (S/ " + falta + ").");
        if (e.dueno() == null) {
            avisos.alRol("vendedor", id, "Las fotos de " + g.get("cliente") + " (" + g.get("codigo")
                    + ") están listas, pero todavía no tiene usuario. Dale su clave.");
        }
        return g;
    }

    @Transactional
    public Map<String, Object> publicar(long id, Quien quien) {
        permiso(quien.publica());
        return publicarSinPermiso(id, quien);
    }

    /**
     * El vendedor aprobó el trabajo: se publica al cliente (ENVIADA si debe,
     * PAGADA si no). Si además ya se produjo lo físico y no debe nada, queda
     * IMPRESA: lista para recoger.
     */
    @Transactional
    public Map<String, Object> aprobarYPublicar(long id, Quien quien) {
        Map<String, Object> g = publicarSinPermiso(id, quien);
        String produccion = db.queryForObject("SELECT produccion_estado FROM sesiones WHERE id = ?", String.class, id);
        if ("APROBADA".equals(produccion) && "PAGADA".equals(g.get("estado"))) {
            Estado e = estado(id, true);
            g = pasar(id, "IMPRESA", null, quien);
            notificarCliente(e.cliente(), id, "Tus fotos de " + g.get("codigo") + " ya están listas. Puedes pasar a recogerlas.");
        }
        return g;
    }

    private Map<String, Object> publicarSinPermiso(long id, Quien quien) {
        Estado e = estado(id, true);
        exigir(e, "EDICION");
        int editadas = db.queryForObject("""
            SELECT COUNT(*) FROM galeria_fotos WHERE sesion_id = ? AND etapa = 'EDICION' AND seleccion_version = ?
            """, Integer.class, id, e.seleccionVersion());
        if (editadas < Math.max(1, favoritas(id))) {
            throw GaleriaException.conflicto("Sube al menos tantas fotos editadas como favoritas antes de publicar");
        }
        BigDecimal deuda = e.venta() == null ? null : saldo(e.venta());
        Map<String, Object> g = pasar(id, deuda != null && deuda.signum() <= 0 ? "PAGADA" : "ENVIADA", null, quien);
        // sin deuda ya quedó PAGADA, y ese paso avisa que puede verlas
        if ("ENVIADA".equals(g.get("estado"))) {
            String monto = deuda == null ? "" : " S/ " + deuda.setScale(2);
            notificarCliente(e.cliente(), id, "Tus fotos editadas de " + g.get("codigo") + " ya están listas. "
                    + (Boolean.TRUE.equals(g.get("conFisicas"))
                        ? "Acércate al local a pagar" + monto + " y ahí mismo se habilita tu acceso."
                        : "Paga tu deuda de" + monto + " y se habilita tu acceso para verlas."));
        }
        return g;
    }

    private void notificarCliente(long cliente, long sesion, String texto) {
        db.update("INSERT INTO notificaciones (cliente_id, sesion_id, texto) VALUES (?, ?, ?)", cliente, sesion, texto);
    }

    // ── pasos ───────────────────────────────────────────────

    @Transactional
    public Map<String, Object> enviar(long id, Quien quien) {
        Estado e = estado(id, true);
        soloDueno(e, quien);
        exigir(e, "ABIERTA");
        int elegidas = favoritas(id);
        if (elegidas == 0) throw GaleriaException.conflicto("Elige al menos una foto");
        if (e.limite() != null && elegidas != e.limite()) {
            throw GaleriaException.conflicto("Debes elegir " + e.limite() + " fotos: llevas " + elegidas);
        }
        db.update("UPDATE sesiones SET seleccion_version = seleccion_version + 1 WHERE id = ?", id);
        Map<String, Object> g = pasar(id, "EDICION", null, quien);
        Long editor = e.editor() != null ? e.editor() : editorConMenosTrabajo();
        if (editor != null) {
            db.update("UPDATE sesiones SET editor_id = ? WHERE id = ?", editor, id);
            g.put("editorId", editor);
        }
        avisos.alEditor(id, g.get("cliente") + " eligió " + elegidas + " fotos de "
                + g.get("codigo") + ". Ya puedes editarlas.");
        return g;
    }

    /**
     * El editor activo con MENOS trabajos pendientes: todas las sesiones que
     * tiene asignadas y que aún no se entregan (por elegir, en edición,
     * corrección o producción). Empate: el que tenga menos en total.
     */
    private Long editorConMenosTrabajo() {
        return db.queryForList("""
            SELECT u.id FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre = 'editor'
             ORDER BY (SELECT COUNT(*) FROM sesiones s WHERE s.editor_id = u.id
                        AND s.galeria_estado IN ('TOMA', 'ABIERTA', 'EDICION', 'ENVIADA', 'PAGADA')
                        AND COALESCE(s.produccion_estado, '') <> 'APROBADA'),
                      (SELECT COUNT(*) FROM sesiones s WHERE s.editor_id = u.id), u.id
             LIMIT 1
            """, Long.class).stream().findFirst().orElse(null);
    }

    /**
     * Al arrancar: las sesiones que ya tienen fotos pero se quedaron sin editor
     * (subidas antes de la asignación automática) se reparten, una por una,
     * al editor con menos carga en ese momento.
     */
    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    public void asignarSinEditor() {
        try {
            // sesiones de una venta que se quedaron sin cuántas fotos elegir
            int limites = db.update("""
                UPDATE sesiones s SET galeria_limite = x.lim
              FROM (SELECT y.id, p.cantidad_fotos / y.cnt + CASE WHEN y.rn <= p.cantidad_fotos % y.cnt THEN 1 ELSE 0 END lim
                      FROM (SELECT id, venta_id,
                                   ROW_NUMBER() OVER (PARTITION BY venta_id ORDER BY inicio NULLS LAST, id) rn,
                                   COUNT(*) OVER (PARTITION BY venta_id) cnt
                              FROM sesiones WHERE venta_id IS NOT NULL AND estado NOT IN ('CANCELADA', 'REPROGRAMADA')) y
                      JOIN ventas v ON v.id = y.venta_id JOIN paquetes p ON p.id = v.paquete_id
                     WHERE COALESCE(p.cantidad_fotos, 0) > 0) x
             WHERE s.id = x.id AND s.galeria_limite IS NULL
                """);
            if (limites > 0) LOG.info("Se fijó cuántas fotos elegir en {} sesiones", limites);
            List<Long> sueltas = db.queryForList("""
                SELECT s.id FROM sesiones s
                 WHERE s.editor_id IS NULL AND s.estado NOT IN ('CANCELADA', 'REPROGRAMADA')
                   AND s.galeria_estado IN ('TOMA', 'ABIERTA', 'EDICION')
                   AND EXISTS (SELECT 1 FROM galeria_fotos f WHERE f.sesion_id = s.id AND f.etapa = 'TOMA')
                 ORDER BY s.inicio NULLS LAST, s.id
                """, Long.class);
            for (Long id : sueltas) asignarEditorAutomatico(id);
            if (!sueltas.isEmpty()) LOG.info("Se asignó editor a {} sesiones que tenían fotos y no tenían editor", sueltas.size());
        } catch (RuntimeException e) {
            LOG.warn("No se pudieron asignar editores pendientes: {}", e.getMessage());
        }
    }

    /** Al subir el fotógrafo las fotos: asigna el editor con menos carga y le avisa. */
    private void asignarEditorAutomatico(long id) {
        Long editor = editorConMenosTrabajo();
        if (editor == null) return;
        int cambiadas = db.update("UPDATE sesiones SET editor_id = ? WHERE id = ? AND editor_id IS NULL", editor, id);
        if (cambiadas == 0) return;
        Map<String, Object> s = db.queryForMap("""
            SELECT s.codigo, c.nombre cliente FROM sesiones s JOIN clientes c ON c.id = s.cliente_id WHERE s.id = ?
            """, id);
        avisos.alEditor(id, "Te asignaron " + s.get("codigo") + " · " + s.get("cliente")
                + ": el fotógrafo ya subió las fotos. Te avisaremos cuando el cliente elija.");
    }

    /** El administrador elige (o cambia) el editor de una sesión. */
    @Transactional
    public Map<String, Object> asignarEditor(long id, Long editor, Quien quien) {
        estado(id, true);
        if (editor != null && db.queryForObject("""
                SELECT COUNT(*) FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ? AND u.activo AND r.nombre = 'editor'
                """, Integer.class, editor) == 0) {
            throw GaleriaException.conflicto("Elige un editor activo");
        }
        db.update("UPDATE sesiones SET editor_id = ? WHERE id = ?", editor, id);
        if (editor != null) avisos.alEditor(id, "Te asignaron la sesión " + db.queryForObject(
                "SELECT codigo FROM sesiones WHERE id = ?", String.class, id) + " para editar.");
        return ver(id, quien);
    }

    @Transactional
    public Map<String, Object> reabrir(long id, String nota, Quien quien) {
        permiso(quien.gestiona() || quien.publica());
        Estado e = estado(id, true);
        exigir(e, "EDICION");
        Map<String, Object> g = pasar(id, "ABIERTA", limpio(nota), quien);
        notificarCliente(e.cliente(), id, "Puedes cambiar tu elección de fotos de " + g.get("codigo") + ".");
        return g;
    }

    private BigDecimal saldo(long venta) {
        return db.queryForObject("SELECT COALESCE(SUM(monto - pagado), 0) FROM venta_cuotas WHERE venta_id = ?",
                BigDecimal.class, venta);
    }

    /**
     * Con reserva se cobra el saldo de esa misma venta; sin ella, las fotos
     * son una venta nueva. En los dos casos sale en Ventas, Caja y Reportes.
     */
    @Transactional
    public Map<String, Object> cobrar(long id, BigDecimal total, String metodo, String comprobante, Quien quien) {
        Estado e = estado(id, true);
        exigir(e, "ENVIADA");
        if (e.venta() != null) {
            BigDecimal saldo = saldo(e.venta());
            if (saldo.compareTo(total) != 0) throw GaleriaException.conflicto("La deuda es S/ " + saldo);
            ventas.cobrar(e.venta(), new CobroDTO(LocalDate.now(), total, metodo, "Pago de la deuda", comprobante, null),
                    quien.usuario().getId());
            return ver(id, quien);
        }
        VentaDTO venta = ventas.crear(new VentaGuardarDTO(e.cliente(), null, total, "UNICO", total, metodo,
                comprobante, List.<LocalDate>of(), 1, List.of(), null, null));
        int elegidas = favoritas(id);
        String detalle = "Impresión de " + elegidas + (elegidas == 1 ? " foto" : " fotos");
        db.update("UPDATE ventas SET detalle = ? WHERE id = ?", detalle, venta.id());
        db.update("UPDATE venta_pagos SET concepto = ? WHERE venta_id = ?", detalle, venta.id());
        db.update("UPDATE sesiones SET venta_impresion_id = ? WHERE id = ?", venta.id(), id);
        return pasar(id, "PAGADA", null, quien);
    }

    @Transactional
    public Map<String, Object> impresa(long id, Quien quien) {
        permiso(quien.publica());
        Estado e = estado(id, true);
        exigir(e, "PAGADA");
        if (!Boolean.TRUE.equals(ver(id, quien).get("conFisicas"))) {
            throw GaleriaException.conflicto("Esta venta no incluye fotos físicas: no hay nada que imprimir");
        }
        Map<String, Object> g = pasar(id, "IMPRESA", null, quien);
        notificarCliente(e.cliente(), id, "Tus fotos de " + g.get("codigo")
                + " ya están impresas. Puedes pasar a recogerlas.");
        return g;
    }

    /** El cliente recoge sus fotos físicas: queda la foto y, si hubo, las observaciones. */
    @Transactional
    public Map<String, Object> entregaFinal(long id, String foto, String observaciones, Quien quien) {
        permiso(quien.gestiona());
        exigir(estado(id, true), "IMPRESA");
        if (foto == null || !foto.startsWith("data:image/")) {
            throw new GaleriaException(HttpStatus.BAD_REQUEST, "Sube la foto de la entrega");
        }
        if (foto.length() > 4_000_000) throw new GaleriaException(HttpStatus.BAD_REQUEST, "La foto pesa demasiado");
        String nota = limpio(observaciones);
        if (nota != null && nota.length() > 500) {
            throw new GaleriaException(HttpStatus.BAD_REQUEST, "Las observaciones no pueden pasar de 500 caracteres");
        }
        db.update("INSERT INTO galeria_entregas (sesion_id, foto, observaciones, usuario_id) VALUES (?, ?, ?, ?)",
                id, foto, nota, quien.usuario().getId());
        return pasar(id, "ENTREGADA", nota, quien);
    }

    private Map<String, Object> pasar(long id, String estado, String nota, Quien quien) {
        db.update("UPDATE sesiones SET galeria_estado = ? WHERE id = ?", estado, id);
        db.update("INSERT INTO galeria_eventos (sesion_id, tipo, usuario_id, nota) VALUES (?, ?, ?, ?)",
                id, estado, quien.usuario().getId(), nota);
        Map<String, Object> g = ver(id, quien);
        if ("PAGADA".equals(estado)) avisos.pagada(id, (String) g.get("codigo"), (String) g.get("cliente"));
        return g;
    }

    // ── internos ────────────────────────────────────────────

    /** Con `bloquear`, los cambios sobre una misma sesión van de uno en uno. */
    private Estado estado(long id, boolean bloquear) {
        return db.query("""
                SELECT s.galeria_estado, s.galeria_limite, c.usuario_id, c.id, s.venta_id, s.fotografo_id, s.seleccion_version, s.editor_id
                  FROM sesiones s JOIN clientes c ON c.id = s.cliente_id WHERE s.id = ?
                """ + (bloquear ? " FOR UPDATE OF s" : ""),
                (rs, i) -> new Estado(rs.getString(1), rs.getObject(2, Integer.class),
                        rs.getObject(3, Long.class), rs.getLong(4), rs.getObject(5, Long.class), rs.getObject(6, Long.class), rs.getLong(7),
                        rs.getObject(8, Long.class)), id)
                .stream().findFirst().orElseThrow(GaleriaException::noEncontrada);
    }

    private Estado estadoAutorizado(long id, boolean bloquear, Quien quien) {
        Estado e = estado(id, bloquear);
        autorizar(e, quien);
        return e;
    }

    private static void autorizar(Estado e, Quien quien) {
        if (quien.usuario().soloSesionesAsignadas() && !Objects.equals(e.fotografo(), quien.usuario().getId())) {
            throw GaleriaException.noEncontrada();
        }
        if (quien.usuario().soloEdicionAsignada() && !Objects.equals(e.editor(), quien.usuario().getId())) {
            throw GaleriaException.noEncontrada();
        }
        if (!quien.estudio()) soloDueno(e, quien);
    }

    private static void soloDueno(Estado e, Quien quien) {
        if (!Objects.equals(e.dueno(), quien.usuario().getId())) throw GaleriaException.noEncontrada();
    }

    private static void exigir(Estado e, String estado) {
        if (e.estado().equals(estado)) return;
        throw GaleriaException.conflicto(switch (e.estado()) {
            case "TOMA" -> "La galería sigue en toma";
            case "EDICION" -> "La galería sigue en edición";
            case "ABIERTA" -> "El cliente todavía está eligiendo";
            case "ENVIADA" -> "La selección ya se envió";
            case "PAGADA" -> "La selección ya está pagada";
            case "IMPRESA" -> "Las fotos ya están impresas";
            default -> "Las fotos ya se entregaron";
        });
    }

    private int favoritas(long id) {
        return db.queryForObject("SELECT COUNT(*) FROM galeria_fotos WHERE sesion_id = ? AND favorita", Integer.class, id);
    }

    private Foto foto(long id, long foto) {
        return db.query("SELECT archivo, nombre, favorita, etapa, seleccion_version FROM galeria_fotos WHERE sesion_id = ? AND id = ?",
                (rs, i) -> new Foto(rs.getString(1), rs.getString(2), rs.getBoolean(3), rs.getString(4), rs.getLong(5)), id, foto)
                .stream().findFirst()
                .orElseThrow(GaleriasService::fotoNoEncontrada);
    }
}
