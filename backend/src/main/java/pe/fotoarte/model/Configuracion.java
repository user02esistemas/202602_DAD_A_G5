package pe.fotoarte.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Configuración general (clave-valor) — tabla `configuracion`.
 *
 * Claves sembradas: minutos_toma, minutos_meet, adelanto_porcentaje y
 * minimo_alumnos. `tipo` sólo sirve para validar la edición en pantalla.
 */
@Entity
@Table(name = "configuracion")
public class Configuracion {

    @Id
    @Column(length = 50)
    private String clave;

    @Column(nullable = false, length = 50)
    private String valor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ConfigTipo tipo = ConfigTipo.TEXTO;

    @Column(length = 180)
    private String descripcion;

    private LocalDateTime actualizadoEn;

    /** Tipos de valor admitidos. */
    public enum ConfigTipo {
        ENTERO, DECIMAL, TEXTO, FECHA
    }

    @PrePersist
    @PreUpdate
    void antesDeGuardar() {
        actualizadoEn = LocalDateTime.now();
    }

    public String getClave() { return clave; }
    public void setClave(String clave) { this.clave = clave; }

    public String getValor() { return valor; }
    public void setValor(String valor) { this.valor = valor; }

    public ConfigTipo getTipo() { return tipo; }
    public void setTipo(ConfigTipo tipo) { this.tipo = tipo; }

    public String getDescripcion() { return descripcion; }
    public void setDescripcion(String descripcion) { this.descripcion = descripcion; }

    public LocalDateTime getActualizadoEn() { return actualizadoEn; }
}
