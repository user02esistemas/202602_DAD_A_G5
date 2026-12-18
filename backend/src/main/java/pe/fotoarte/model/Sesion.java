package pe.fotoarte.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Sesion de la agenda — tabla `sesiones`.
 *
 *  · `inicio` y `fin` son el HORARIO COMPLETO: sin la hora final no se
 *    puede saber si choca con otra Sesión del mismo fotógrafo.
 *  · `estado` vive en la propia fila: PENDIENTE → CONFIRMADA → COMPLETADA.
 *  · `sesion_origen_id` encadena las reprogramaciones: la Sesión nueva apunta
 *    a la que sustituye y ésta pasa a REPROGRAMADA, así nada se pierde.
 *  · `enlace_meet` sólo es obligatorio con destino ONLINE.
 *  · NINGÚN campo económico: el camarógrafo puede leerla entera.
 */
@Entity
@Table(name = "sesiones")
public class Sesion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Código público (S-1001); lo pone la base de datos. */
    @org.hibernate.annotations.Generated
    @Column(name = "codigo", insertable = false, updatable = false)
    private String codigo;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    /** Quién atiende la sesión (puede quedar sin asignar). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fotografo_id")
    private Usuario fotografo;

    @Column(nullable = false, length = 150)
    private String asunto;

    /** Personas que participan: manda la duración que sugiere el formulario. */
    @Column
    private Integer personas;

    /**
     * Horario completo. `NULL` cuando la sesión nació de una venta y el
     * cliente todavía no confirmó el día: no sale en el calendario, sólo
     * en «Ver sesiones», hasta que se le pone fecha.
     */
    @Column
    private LocalDateTime inicio;

    @Column
    private LocalDateTime fin;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 13)
    private EstadoSesion estado = EstadoSesion.PENDIENTE;

    /**
     * Aviso de «modificada»: 1 en cuanto la Sesión se edita o se cancela.
     * Se pinta en la agenda para que el camarógrafo sepa que la Sesión que
     * ve ya no es la que se apuntó al principio.
     */
    @Column(nullable = false)
    private Boolean modificada = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private DestinoSesion destino = DestinoSesion.ESTUDIO;

    /** Clase de sesión: manda el color de la barra en el calendario. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TipoSesion tipo = TipoSesion.TOMA;

    @Column(name = "enlace_meet", length = 255)
    private String enlaceMeet;

    /** La Sesión a la que sustituye (reprogramación). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sesion_origen_id")
    private Sesion sesionOrigen;

    @Column(length = 500)
    private String notas;

    private String lugar = "ESTUDIO";

    @Column(name = "regreso_minutos")
    private int regresoMinutos;

    private java.math.BigDecimal viaticos = java.math.BigDecimal.ZERO;

    @Column(name = "creado_por")
    private Long creadoPor;

    /** Venta que originó esta sesión (null = agenda manual). */
    @Column(name = "venta_id")
    private Long ventaId;

    private LocalDateTime creadoEn;
    private LocalDateTime actualizadoEn;

    @PrePersist
    void antesDeInsertar() {
        LocalDateTime ahora = LocalDateTime.now();
        if (creadoEn == null) creadoEn = ahora;
        actualizadoEn = ahora;
    }

    @PreUpdate
    void antesDeActualizar() {
        actualizadoEn = LocalDateTime.now();
    }

    /** ¿Choca esta Sesión con un tramo horario? (canceladas no ocupan). */
    public boolean ocupa(LocalDateTime de, LocalDateTime hasta) {
        if (inicio == null || fin == null) return false;   // sin fecha: no ocupa nada
        if (estado == EstadoSesion.CANCELADA || estado == EstadoSesion.REPROGRAMADA) {
            return false;
        }
        return inicio.isBefore(hasta) && fin.isAfter(de);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Cliente getCliente() { return cliente; }
    public void setCliente(Cliente cliente) { this.cliente = cliente; }

    public Usuario getFotografo() { return fotografo; }
    public void setFotografo(Usuario fotografo) { this.fotografo = fotografo; }

    public String getAsunto() { return asunto; }
    public void setAsunto(String asunto) { this.asunto = asunto; }

    public Integer getPersonas() { return personas; }
    public void setPersonas(Integer personas) { this.personas = personas; }

    public LocalDateTime getInicio() { return inicio; }
    public void setInicio(LocalDateTime inicio) { this.inicio = inicio; }

    public LocalDateTime getFin() { return fin; }
    public void setFin(LocalDateTime fin) { this.fin = fin; }

    public EstadoSesion getEstado() { return estado; }
    public void setEstado(EstadoSesion estado) { this.estado = estado; }

    public Boolean getModificada() { return modificada; }
    public void setModificada(Boolean modificada) { this.modificada = modificada; }

    public DestinoSesion getDestino() { return destino; }
    public void setDestino(DestinoSesion destino) { this.destino = destino; }

    public TipoSesion getTipo() { return tipo; }
    public void setTipo(TipoSesion tipo) { this.tipo = tipo; }

    public String getEnlaceMeet() { return enlaceMeet; }
    public void setEnlaceMeet(String enlaceMeet) { this.enlaceMeet = enlaceMeet; }

    public Sesion getSesionOrigen() { return sesionOrigen; }
    public void setSesionOrigen(Sesion sesionOrigen) { this.sesionOrigen = sesionOrigen; }

    public String getLugar() { return lugar; }
    public void setLugar(String lugar) { this.lugar = lugar; }
    public int getRegresoMinutos() { return regresoMinutos; }
    public void setRegresoMinutos(int regresoMinutos) { this.regresoMinutos = regresoMinutos; }
    public java.math.BigDecimal getViaticos() { return viaticos; }
    public void setViaticos(java.math.BigDecimal viaticos) { this.viaticos = viaticos; }

    public String getNotas() { return notas; }
    public void setNotas(String notas) { this.notas = notas; }

    public Long getCreadoPor() { return creadoPor; }
    public void setCreadoPor(Long creadoPor) { this.creadoPor = creadoPor; }

    public String getCodigo() { return codigo; }
    public Long getVentaId() { return ventaId; }
    public void setVentaId(Long ventaId) { this.ventaId = ventaId; }

    public LocalDateTime getCreadoEn() { return creadoEn; }
    public LocalDateTime getActualizadoEn() { return actualizadoEn; }
}
