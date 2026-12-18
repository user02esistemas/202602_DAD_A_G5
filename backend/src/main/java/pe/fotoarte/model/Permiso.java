package pe.fotoarte.model;

import jakarta.persistence.*;

/**
 * Un permiso concreto del sistema — tabla `permisos`.
 * Ej.: 'fotos.subir', 'ventas.gestionar'.
 */
@Entity
@Table(name = "permisos")
public class Permiso {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    /** Nombre técnico único, usado en el código: punto.seccion.accion */
    @Column(nullable = false, unique = true, length = 80)
    private String codigo;

    /** Texto legible para mostrar en el panel. */
    @Column(nullable = false, length = 255)
    private String descripcion;

    protected Permiso() {}   // JPA

    public Permiso(String codigo, String descripcion) {
        this.codigo = codigo;
        this.descripcion = descripcion;
    }

    public Integer getId() { return id; }
    public String getCodigo() { return codigo; }
    public String getDescripcion() { return descripcion; }

    // Hibernate usa el Set en colecciones: la igualdad va por el id
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Permiso p)) return false;
        return id != null && id.equals(p.id);
    }

    @Override
    public int hashCode() { return id == null ? 0 : id.hashCode(); }
}
