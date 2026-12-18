package pe.fotoarte.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Cliente — tabla `clientes` de fotoarte_db.
 *
 *  · tipo INSTITUCION  → colegio: lleva docentes y grados/secciones.
 *  · tipo PARTICULAR   → persona: teléfono y notas.
 *
 * `minutosTomaAlumno` / `minutosMeetAlumno` son overrides OPCIONALES:
 * cuando son NULL manda la configuración global (minutos por alumno).
 */
@Entity
@Table(name = "clientes")
public class Cliente {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoCliente tipo = TipoCliente.PARTICULAR;

    @Column(name = "documento_tipo", length = 3)
    private String documentoTipo = "DNI";

    @Column(name = "documento_numero", length = 20)
    private String documentoNumero;

    @Column(nullable = false, length = 150)
    private String nombre;

    @Column(length = 30)
    private String telefono;

    @Column(length = 150)
    private String email;

    @Column(columnDefinition = "TEXT")
    private String notas;

    /**
     * Cuenta de usuario de este cliente (rol `cliente`).
     * Con el enlace puesto, al iniciar sesión sólo ve SUS sesiones:
     * la agenda de los demás no le llega ni en pantalla ni en el JSON.
     */
    @Column(name = "usuario_id")
    private Long usuarioId;

    /** Override de minutos de TOMA por alumno (NULL = configuración global). */
    @Column(name = "minutos_toma_alumno")
    private Integer minutosTomaAlumno;

    /** Override de minutos de SELECCIÓN por Meet (NULL = configuración global). */
    @Column(name = "minutos_meet_alumno", precision = 4, scale = 1)
    private java.math.BigDecimal minutosMeetAlumno;

    @Column(nullable = false)
    private Boolean activo = true;

    private java.time.LocalDateTime creadoEn;
    private java.time.LocalDateTime actualizadoEn;

    /** Docentes del colegio (tabla `cliente_docentes`). */
    @Transient
    private List<ClienteDocente> docentes = new ArrayList<>();

    /** Grados y secciones (tabla `cliente_grados`). */
    @Transient
    private List<ClienteGrado> grados = new ArrayList<>();

    @PrePersist
    void antesDeInsertar() {
        LocalDateTime ahora = LocalDateTime.now();
        if (creadoEn == null) creadoEn = ahora;
        actualizadoEn = ahora;
        if (activo == null) activo = true;
    }

    @PreUpdate
    void antesDeActualizar() {
        actualizadoEn = LocalDateTime.now();
    }

    // ── helpers ─────────────────────────────────────────────
    /** Agrega un docente (lo mantiene sincronizado con la fila hija). */
    public void agregarDocente(ClienteDocente d) {
        d.setCliente(this);
        docentes.add(d);
    }

    public void agregarGrado(ClienteGrado g) {
        g.setCliente(this);
        grados.add(g);
    }

    /** Vacía las listas hijas (para reemplazarlas en la edición). */
    public void limpiarHijas() {
        docentes.clear();
        grados.clear();
    }

    // ── getters / setters ───────────────────────────────────
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public TipoCliente getTipo() { return tipo; }
    public void setTipo(TipoCliente tipo) { this.tipo = tipo; }
    public String getDocumentoTipo() { return documentoTipo; }
    public void setDocumentoTipo(String v) { this.documentoTipo = v; }
    public String getDocumentoNumero() { return documentoNumero; }
    public void setDocumentoNumero(String v) { this.documentoNumero = v; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getTelefono() { return telefono; }
    public void setTelefono(String telefono) { this.telefono = telefono; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getNotas() { return notas; }
    public void setNotas(String notas) { this.notas = notas; }

    public Long getUsuarioId() { return usuarioId; }
    public void setUsuarioId(Long usuarioId) { this.usuarioId = usuarioId; }

    public Integer getMinutosTomaAlumno() { return minutosTomaAlumno; }
    public void setMinutosTomaAlumno(Integer v) { this.minutosTomaAlumno = v; }

    public java.math.BigDecimal getMinutosMeetAlumno() { return minutosMeetAlumno; }
    public void setMinutosMeetAlumno(java.math.BigDecimal v) { this.minutosMeetAlumno = v; }

    public Boolean getActivo() { return activo; }
    public void setActivo(Boolean activo) { this.activo = activo; }

    public java.time.LocalDateTime getCreadoEn() { return creadoEn; }
    public java.time.LocalDateTime getActualizadoEn() { return actualizadoEn; }

    public List<ClienteDocente> getDocentes() { return docentes; }
    public List<ClienteGrado> getGrados() { return grados; }
}
