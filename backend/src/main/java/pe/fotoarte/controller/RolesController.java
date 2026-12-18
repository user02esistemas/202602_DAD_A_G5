package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.fotoarte.model.Permiso;
import pe.fotoarte.model.Rol;
import pe.fotoarte.dto.RolGuardarDTO;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.RolesService;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Roles y permisos (RBAC).
 *
 *   GET    /api/roles                → los roles con sus permisos  → usuarios.ver
 *   GET    /api/roles/{id}           → un rol en concreto          → usuarios.ver
 *   GET    /api/roles/permisos       → catálogo entero de permisos → usuarios.ver
 *   POST   /api/roles                → alta de rol                 → roles.gestionar
 *   PUT    /api/roles/{id}           → nombre y descripción        → roles.gestionar
 *   DELETE /api/roles/{id}           → baja del rol                → roles.gestionar
 *   PUT    /api/roles/{id}/permisos  → guarda la matriz del rol    → roles.gestionar
 *
 * La edición manda la lista de códigos vigente y el servidor la
 * reemplaza entera en `roles_permisos`. Un rol que esté asignado a
 * alguna cuenta no se puede eliminar (la clave foránea lo impediría).
 */
@Tag(name = "Roles", description = "Roles y permisos.")
@RestController
@RequestMapping("/api/roles")
@CrossOrigin
public class RolesController {

    private final RolesService servicio;

    public RolesController(RolesService servicio) {
        this.servicio = servicio;
    }

    @GetMapping
    public ResponseEntity<?> listar(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.ver")) {
            return denegado("No tienes permiso para ver los roles");
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Rol r : servicio.listar()) out.add(aMapa(r));
        return ResponseEntity.ok(out);
    }

    /** Catálogo de permisos: [{ codigo, descripcion }], uno por permiso. */
    @GetMapping("/permisos")
    public ResponseEntity<?> catalogoPermisos(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.ver")) {
            return denegado("No tienes permiso para ver los permisos");
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Permiso p : servicio.catalogoPermisos()) {
            Map<String, Object> fila = new LinkedHashMap<>();
            fila.put("codigo", p.getCodigo());
            fila.put("descripcion", p.getDescripcion());
            out.add(fila);
        }
        return ResponseEntity.ok(out);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Integer id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "usuarios.ver")) {
            return denegado("No tienes permiso para ver los roles");
        }
        Rol r = servicio.ver(id);
        if (r == null) return noEncontrado();
        return ResponseEntity.ok(aMapa(r));
    }

    /** Body: { "nombre": "...", "descripcion": "...", "permisos": [...] } */
    @PostMapping
    public ResponseEntity<?> crear(@RequestBody(required = false) RolGuardarDTO datos,
                                   HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "roles.gestionar")) {
            return denegado("No tienes permiso para crear roles");
        }
        if (datos == null) return bad("Falta el cuerpo con los datos del rol");
        try {
            Rol r = servicio.crear(datos.nombre(), datos.descripcion(), datos.permisos());
            return ResponseEntity.status(HttpStatus.CREATED).body(aMapa(r));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /** Body: { "nombre": "...", "descripcion": "..." } */
    @PutMapping("/{id}")
    public ResponseEntity<?> editar(@PathVariable Integer id,
                                    @RequestBody(required = false) RolGuardarDTO datos,
                                    HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "roles.gestionar")) {
            return denegado("No tienes permiso para editar roles");
        }
        if (datos == null) return bad("Falta el cuerpo con los datos del rol");
        try {
            Rol r = servicio.editar(id, datos.nombre(), datos.descripcion());
            if (r == null) return noEncontrado();
            return ResponseEntity.ok(aMapa(r));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /** Baja: sólo si ninguna cuenta está dada de alta con ese rol. */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> borrar(@PathVariable Integer id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "roles.gestionar")) {
            return denegado("No tienes permiso para eliminar roles");
        }
        Rol r = servicio.ver(id);
        if (r == null) return noEncontrado();
        long enUso = servicio.cuentasEnElRol(id);
        if (enUso > 0) {
            return bad("El rol «" + r.getNombre() + "» lo usan " + enUso
                    + " cuenta(s): cámbiales de rol antes de eliminarlo");
        }
        servicio.borrar(id);
        return ResponseEntity.ok(Map.of("ok", "true"));
    }

    /** Body: { "permisos": ["clientes.ver", "ventas.gestionar", …] } */
    @PutMapping("/{id}/permisos")
    public ResponseEntity<?> guardarPermisos(@PathVariable Integer id,
                                             @RequestBody(required = false) Map<String, Object> cuerpo,
                                             HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "roles.gestionar")) {
            return denegado("No tienes permiso para modificar los permisos");
        }
        Object bruto = cuerpo == null ? null : cuerpo.get("permisos");
        if (bruto != null && !(bruto instanceof List<?>)) {
            return bad("La lista de permisos no tiene un formato válido");
        }
        List<String> codigos = bruto == null
                ? List.of()
                : ((List<?>) bruto).stream().map(o -> o == null ? null : o.toString()).toList();
        try {
            Rol r = servicio.guardarPermisos(id, codigos);
            if (r == null) return noEncontrado();
            return ResponseEntity.ok(aMapa(r));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    // ── utilidades ─────────────────────────────────────────
    private static Map<String, Object> aMapa(Rol r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("nombre", r.getNombre());
        m.put("descripcion", r.getDescripcion());
        m.put("permisos", r.getPermisosComoLista());
        return m;
    }

    private static ResponseEntity<Map<String, String>> noEncontrado() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", "Rol no encontrado"));
    }

    private static ResponseEntity<Map<String, String>> denegado(String mensaje) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> malFormada(Exception e) {
        return bad("Petición mal formada o valor no reconocido");
    }
}
