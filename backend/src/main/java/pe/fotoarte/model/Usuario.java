package pe.fotoarte.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Usuario del sistema — tabla `usuarios` de fotoarte_db.
 */
@Entity
@Table(name = "usuarios")
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String nombre;

    /** Nombre de acceso único — permite entrar con usuario o con correo. */
    @Column(nullable = false, length = 50, unique = true)
    private String usuario;

    @Column(nullable = false, length = 150, unique = true)
    private String email;

    /** Hash bcrypt — nunca la contraseña en claro. */
    @Column(nullable = false, length = 255)
    private String password;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "clave_cifrada")
    private String claveCifrada;

    @Column(length = 20)
    private String telefono;

    /** Rol asignado — tabla `roles` (FK rol_id). */
    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "rol_id")
    private Rol rol;

    @Column(nullable = false)
    private Boolean activo = true;

    private LocalDateTime creadoEn;

    private LocalDateTime actualizadoEn;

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

    // ── getters / setters ──────────────────────────────
    /** El editor sólo ve y trabaja las sesiones que tiene asignadas. */
    public boolean soloEdicionAsignada() {
        return rol != null && rol.puede("fotos.publicar") && !rol.puede("pedidos.gestionar");
    }

    public boolean soloSesionesAsignadas() {
        return rol != null && rol.puede("fotos.subir") && !rol.puede("fotos.publicar")
                && !rol.puede("pedidos.gestionar");
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getUsuario() { return usuario; }
    public void setUsuario(String usuario) { this.usuario = usuario; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPassword() { return password; }
    @com.fasterxml.jackson.annotation.JsonIgnore
    public String getClaveCifrada() { return claveCifrada; }
    public void setClaveCifrada(String claveCifrada) { this.claveCifrada = claveCifrada; }
    public void setPassword(String password) { this.password = password; }

    public String getTelefono() { return telefono; }
    public void setTelefono(String telefono) { this.telefono = telefono; }

    public Rol getRol() { return rol; }
    public void setRol(Rol rol) { this.rol = rol; }

    public Boolean getActivo() { return activo; }
    public void setActivo(Boolean activo) { this.activo = activo; }

    public LocalDateTime getCreadoEn() { return creadoEn; }
    public void setCreadoEn(LocalDateTime creadoEn) { this.creadoEn = creadoEn; }

    public LocalDateTime getActualizadoEn() { return actualizadoEn; }
    public void setActualizadoEn(LocalDateTime actualizadoEn) { this.actualizadoEn = actualizadoEn; }
}
