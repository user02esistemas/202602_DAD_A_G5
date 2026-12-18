package pe.fotoarte.model;

import jakarta.persistence.*;

import java.time.LocalDate;

/**
 * Feriado — tabla `feriados` (clave primaria: la fecha).
 *
 *  · NACIONAL — los 16 feriados de 2026 verificados en gob.pe/feriados.
 *  · BLOQUEO  — días marcados por el cliente en su calendario (ej. 04/10/2026).
 *
 * Los dos se pintan en rojo en la agenda y se editan desde Configuración.
 */
@Entity
@Table(name = "feriados")
public class Feriado {

    @Id
    @Column(nullable = false)
    private LocalDate fecha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TipoFeriado tipo = TipoFeriado.NACIONAL;

    @Column(nullable = false, length = 120)
    private String nombre;

    @Column(length = 220)
    private String nota;

    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }

    public TipoFeriado getTipo() { return tipo; }
    public void setTipo(TipoFeriado tipo) { this.tipo = tipo; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getNota() { return nota; }
    public void setNota(String nota) { this.nota = nota; }
}
