package pe.fotoarte.model;

import jakarta.persistence.*;

/**
 * Grado y sección de un colegio — tabla `cliente_grados`.
 * La pareja (cliente, grado, sección) es única.
 */
@Entity
@Table(name = "cliente_grados")
public class ClienteGrado {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cliente_id")
    private Cliente cliente;

    /** ej. «5.° primaria», «3.° secundaria». */
    @Column(nullable = false, length = 20)
    private String grado;

    /** ej. «A», «B». */
    @Column(nullable = false, length = 10)
    private String seccion;

    public ClienteGrado() { }

    public ClienteGrado(String grado, String seccion) {
        this.grado = grado;
        this.seccion = seccion;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Cliente getCliente() { return cliente; }
    public void setCliente(Cliente cliente) { this.cliente = cliente; }

    public String getGrado() { return grado; }
    public void setGrado(String grado) { this.grado = grado; }

    public String getSeccion() { return seccion; }
    public void setSeccion(String seccion) { this.seccion = seccion; }
}
