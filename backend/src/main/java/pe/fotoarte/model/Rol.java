package pe.fotoarte.model;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Un rol del sistema — tabla `roles` (nombre único).
 *
 *   administrador · fotógrafo · editor · vendedor · cliente
 *
 * Cada rol tiene un conjunto de permisos en la tabla intermedia
 * `roles_permisos`.
 */
@Entity
@Table(name = "roles")
public class Rol {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, unique = true, length = 50)
    private String nombre;

    @Column(length = 255)
    private String descripcion;

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "roles_permisos",
        joinColumns = @JoinColumn(name = "rol_id"),
        inverseJoinColumns = @JoinColumn(name = "permiso_id")
    )
    private Set<Permiso> permisos = new LinkedHashSet<>();

    protected Rol() {}   // JPA

    public Rol(String nombre, String descripcion) {
        this.nombre = nombre;
        this.descripcion = descripcion;
    }

    public Integer getId() { return id; }
    public String getNombre() { return nombre; }
    public String getDescripcion() { return descripcion; }
    public Set<Permiso> getPermisos() { return permisos; }

    public void setNombre(String nombre) { this.nombre = nombre; }
    public void setDescripcion(String descripcion) { this.descripcion = descripcion; }

    /** Lista de códigos de permiso, p. ej. ['fotos.subir', 'sesiones.ver']. */
    public List<String> getPermisosComoLista() {
        List<String> out = new ArrayList<>();
        for (Permiso p : permisos) out.add(p.getCodigo());
        return out;
    }

    /** ¿Tiene el permiso? */
    public boolean puede(String codigo) {
        for (Permiso p : permisos) {
            if (p.getCodigo().equals(codigo)) return true;
        }
        return false;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Rol r)) return false;
        return id != null && id.equals(r.id);
    }

    @Override
    public int hashCode() { return id == null ? 0 : id.hashCode(); }
}
