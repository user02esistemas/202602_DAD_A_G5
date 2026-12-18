package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.PlanPagos;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Tag(name = "Catálogo", description = "Productos, servicios y paquetes.")
@RestController
public class ProductosServiciosPaquetesController {
    private final JdbcTemplate db;

    public ProductosServiciosPaquetesController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping("/api/{modulo:productos|servicios|paquetes}")
    public Object listar(@PathVariable String modulo, HttpServletRequest req) {
      if (!puedeConfigurar(req) && !AuthInterceptor.puede(req, "ventas.gestionar")) return denegado();
      return db.queryForList("SELECT * FROM " + tabla(modulo) + " WHERE activo ORDER BY id DESC");
    }

    @PostMapping("/api/{modulo:productos|servicios|paquetes}")
    public Object crear(@PathVariable String modulo, @RequestBody Map<String, Object> b, HttpServletRequest req) {
      if (!puedeConfigurar(req)) return denegado();
      String t = tabla(modulo);
      if ("paquetes".equals(modulo)) {
        return db.queryForMap("INSERT INTO paquetes (nombre, descripcion, precio, componentes_json, imagenes_json, "
                + "cantidad_fotos, cuotas_json, fotos_tomar, horas, activo, creado_en, actualizado_en) VALUES (?,?,?,?,?,?,?,?,COALESCE(?, 1),TRUE,NOW(),NOW()) RETURNING *",
            b.get("nombre"), b.get("descripcion"), precio(b), texto(b.getOrDefault("componentes", "[]")),
            texto(b.get("imagenes")), entero(b.get("cantidadFotos")), cuotas(b), entero(b.get("fotosTomar")), horas(b));
      }
      return db.queryForMap("INSERT INTO " + t + " (nombre, descripcion, precio, imagenes_json, "
              + "cantidad_fotos, activo, creado_en, actualizado_en) VALUES (?,?,?,?,?,TRUE,NOW(),NOW()) RETURNING *",
          b.get("nombre"), b.get("descripcion"), precio(b), texto(b.get("imagenes")), entero(b.get("cantidadFotos")));
    }

    @PutMapping("/api/{modulo:productos|servicios|paquetes}/{id}")
    public ResponseEntity<?> editar(@PathVariable String modulo, @PathVariable Long id,
                                    @RequestBody Map<String, Object> b, HttpServletRequest req) {
      if (!puedeConfigurar(req)) return denegado();
      String t = tabla(modulo);
      List<Map<String, Object>> fila = "paquetes".equals(modulo)
          ? db.queryForList("UPDATE paquetes SET nombre=?, descripcion=?, precio=?, componentes_json=?, "
                  + "imagenes_json=COALESCE(?, imagenes_json), cantidad_fotos=CASE WHEN ? THEN ? ELSE cantidad_fotos END, "
                  + "cuotas_json=CASE WHEN ? THEN ? ELSE cuotas_json END, "
                  + "fotos_tomar=CASE WHEN ? THEN ? ELSE fotos_tomar END, horas=COALESCE(?, horas), "
                  + "actualizado_en=NOW() WHERE id=? RETURNING *",
              b.get("nombre"), b.get("descripcion"), precio(b), texto(b.get("componentes")),
              texto(b.get("imagenes")), b.containsKey("cantidadFotos"), entero(b.get("cantidadFotos")),
              b.containsKey("cuotas"), cuotas(b), b.containsKey("fotosTomar"), entero(b.get("fotosTomar")), horas(b), id)
          : db.queryForList("UPDATE " + t + " SET nombre=?, descripcion=?, precio=?, cantidad_fotos=?, "
                  + "imagenes_json=?, actualizado_en=NOW() WHERE id=? RETURNING *",
              b.get("nombre"), b.get("descripcion"), precio(b), entero(b.get("cantidadFotos")),
              texto(b.get("imagenes")), id);
      return fila.isEmpty() ? ResponseEntity.notFound().build() : ResponseEntity.ok(fila.get(0));
    }

    @DeleteMapping("/api/{modulo:productos|servicios|paquetes}/{id}")
    public ResponseEntity<?> borrar(@PathVariable String modulo, @PathVariable Long id, HttpServletRequest req) {
      if (!puedeConfigurar(req)) return denegado();
      int n = db.update("UPDATE " + tabla(modulo) + " SET activo=FALSE, actualizado_en=NOW() WHERE id=?", id);
      return n == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    // El formulario manda los números como texto y PostgreSQL no los convierte solo.
    private static BigDecimal precio(Map<String, Object> b) {
      try {
        return new BigDecimal(String.valueOf(b.get("precio")).trim());
      } catch (NumberFormatException e) {
        throw new IllegalArgumentException("El precio no es válido");
      }
    }

    /** Lo que dura cada sesión del paquete: de media en media hora. null = no se indicó. */
    private static BigDecimal horas(Map<String, Object> b) {
      Object v = b.get("horas");
      if (v == null || v.toString().isBlank()) return null;
      try {
        BigDecimal h = new BigDecimal(v.toString().trim());
        if (h.signum() > 0 && h.compareTo(BigDecimal.valueOf(24)) <= 0 && h.remainder(new BigDecimal("0.5")).signum() == 0) return h;
      } catch (NumberFormatException e) {
        // cae en el aviso de abajo
      }
      throw new IllegalArgumentException("Las horas de la sesión van de media en media hora, hasta 24: por ejemplo 1 o 1.5");
    }

    private static Integer entero(Object v) {
      if (v == null || v.toString().isBlank()) return null;
      try {
        return new BigDecimal(v.toString().trim()).intValueExact();
      } catch (ArithmeticException | NumberFormatException e) {
        throw new IllegalArgumentException("La cantidad de fotos no es válida");
      }
    }

    /** null = sin cuotas definidas: se eligen al vender. */
    private static String cuotas(Map<String, Object> b) {
      String json = texto(b.get("cuotas"));
      return PlanPagos.leer(json).isEmpty() ? null : json;
    }

    /** Las listas (fotos) se guardan como JSON, para poder leerlas después. */
    private static String texto(Object v) {
        if (!(v instanceof java.util.Collection<?>)) return v == null ? null : v.toString();
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(v);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("Las fotos no son válidas");
        }
    }

    /** Paquetes, servicios y productos los mantienen el administrador y el vendedor. */
    private static boolean puedeConfigurar(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "configuracion.gestionar") || AuthInterceptor.puede(req, "ventas.gestionar");
    }

    private static ResponseEntity<Map<String, String>> denegado() {
        return ResponseEntity.status(403).body(Map.of("error", "No tienes permiso para acceder al catálogo"));
    }

    private static String tabla(String modulo) {
        return switch (modulo) {
            case "productos" -> "productos";
            case "servicios" -> "servicios";
            case "paquetes" -> "paquetes";
            default -> throw new IllegalArgumentException("Módulo no disponible");
        };
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> noValido(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
}
