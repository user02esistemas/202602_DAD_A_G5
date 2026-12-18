package pe.fotoarte.model;

import jakarta.persistence.*;

/**
 * Docente de un colegio — tabla `cliente_docentes`.
 * Sólo aplican a los clientes de tipo INSTITUCION.
 */
@Entity
@Table(name = "cliente_docentes")
public class ClienteDocente {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cliente_id")
    private Cliente cliente;

    @Column(nullable = false, length = 150)
    private String nombre;

    /** Teléfono o correo del docente. */
    @Column(length = 100)
    private String contacto;

    public ClienteDocente() { }

    public ClienteDocente(String nombre, String contacto) {
        this.nombre = nombre;
        this.contacto = contacto;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Cliente getCliente() { return cliente; }
    public void setCliente(Cliente cliente) { this.cliente = cliente; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getContacto() { return contacto; }
    public void setContacto(String contacto) { this.contacto = contacto; }
}
