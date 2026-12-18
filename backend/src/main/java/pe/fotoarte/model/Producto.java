package pe.fotoarte.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "productos")
public class Producto {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 150) private String nombre;
    @Column(columnDefinition = "TEXT") private String descripcion;
    @Column(nullable = false, precision = 10, scale = 2) private BigDecimal precio;
    @Column(name = "imagenes_json", columnDefinition = "LONGTEXT") private String imagenesJson;
    @Column(nullable = false) private Boolean activo = true;
    @Column(name = "creado_en") private LocalDateTime creadoEn;
    @Column(name = "actualizado_en") private LocalDateTime actualizadoEn;
    @PrePersist void crearFechas() { creadoEn = actualizadoEn = LocalDateTime.now(); }
    @PreUpdate void actualizarFecha() { actualizadoEn = LocalDateTime.now(); }
    public Long getId(){return id;} public String getNombre(){return nombre;} public void setNombre(String v){nombre=v;}
    public String getDescripcion(){return descripcion;} public void setDescripcion(String v){descripcion=v;}
    public BigDecimal getPrecio(){return precio;} public void setPrecio(BigDecimal v){precio=v;}
    public String getImagenesJson(){return imagenesJson;} public void setImagenesJson(String v){imagenesJson=v;}
    public Boolean getActivo(){return activo;} public void setActivo(Boolean v){activo=v;}
}
