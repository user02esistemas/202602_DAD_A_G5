package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import pe.fotoarte.service.GaleriasService;
import pe.fotoarte.service.GaleriaException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.dto.ClienteDTO;
import pe.fotoarte.dto.ClienteGuardarDTO;
import pe.fotoarte.model.TipoCliente;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.ClientesService;
import pe.fotoarte.service.IdentificacionService;

import java.util.List;
import java.util.Map;

/**
 * Clientes (colegios y particulares).
 *
 *   GET    /api/clientes?buscar=&tipo=   lista   → clientes.ver
 *   GET    /api/clientes/{id}            detalle → clientes.ver
 *   POST   /api/clientes                 alta    → clientes.gestionar
 *   PUT    /api/clientes/{id}            edición → clientes.gestionar
 *   DELETE /api/clientes/{id}            baja    → clientes.gestionar
 *
 * El módulo no tiene ningún importe, así que el camarógrafo (clientes.ver)
 * puede consultarlo sin riesgo de filtrar precios.
 */
@Tag(name = "Clientes", description = "Fichas y cuentas de clientes.")
@RestController
@RequestMapping("/api/clientes")
@CrossOrigin
public class ClientesController {

    private final ClientesService servicio;
    private final IdentificacionService identificacion;
    private final GaleriasService galerias;

    public ClientesController(ClientesService servicio, IdentificacionService identificacion, GaleriasService galerias) {
        this.servicio = servicio;
        this.identificacion = identificacion;
        this.galerias = galerias;
    }

    @PostMapping("/{id}/cuenta")
    public ResponseEntity<?> cuenta(@PathVariable long id, HttpServletRequest req) {
        if (!AuthInterceptor.puedeGestionarClaves(req)) {
            return denegado("No tienes permiso para crear cuentas de clientes");
        }
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(galerias.crearCuentaCliente(id));
        } catch (GaleriaException e) {
            return ResponseEntity.status(e.estado()).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/identificar")
    public ResponseEntity<?> identificar(@RequestParam String numero, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            return denegado("No tienes permiso para consultar identificaciones");
        }
        try {
            return ResponseEntity.ok(identificacion.buscar(numero));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        } catch (IdentificacionService.ConsultaException e) {
            return ResponseEntity.status(e.estado()).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> listar(
            @RequestParam(required = false) String buscar,
            @RequestParam(required = false) TipoCliente tipo,
            HttpServletRequest req) {

        if (!AuthInterceptor.puede(req, "clientes.ver")) {
            return denegado("No tienes permiso para ver clientes");
        }
        List<ClienteDTO> lista = servicio.buscar(buscar, tipo);
        return ResponseEntity.ok(lista);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "clientes.ver")) {
            return denegado("No tienes permiso para ver clientes");
        }
        ClienteDTO c = servicio.ver(id);
        if (c == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Cliente no encontrado"));
        }
        return ResponseEntity.ok(c);
    }

    @PostMapping
    public ResponseEntity<?> crear(@Valid @RequestBody ClienteGuardarDTO datos,
                                   HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "clientes.gestionar")) {
            return denegado("No tienes permiso para crear clientes");
        }
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crear(datos));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> editar(@PathVariable Long id,
                                    @Valid @RequestBody ClienteGuardarDTO datos,
                                    HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "clientes.gestionar")) {
            return denegado("No tienes permiso para editar clientes");
        }
        try {
            ClienteDTO c = servicio.editar(id, datos);
            if (c == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Cliente no encontrado"));
            }
            return ResponseEntity.ok(c);
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> baja(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "clientes.gestionar")) {
            return denegado("No tienes permiso para eliminar clientes");
        }
        if (!servicio.baja(id)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Cliente no encontrado"));
        }
        return ResponseEntity.ok(Map.of("ok", "true"));
    }

    // ── respuestas de error ─────────────────────────────────
    private static ResponseEntity<Map<String, String>> denegado(String mensaje) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    /** Mensajes de validación en español y con la primera incidencia. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> noValido(MethodArgumentNotValidException e) {
        String msg = e.getBindingResult().getFieldErrors().stream()
                .map(f -> switch (f.getField()) {
                    case "email", "telefono" -> f.getDefaultMessage();
                    default -> f.getField() + ": " + f.getDefaultMessage();
                })
                .findFirst()
                .orElse("Datos inválidos");
        return bad(msg);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
                       MethodArgumentTypeMismatchException.class,
                       MissingServletRequestParameterException.class})
    public ResponseEntity<Map<String, String>> malasPeticiones(Exception e) {
        return bad("Petición mal formada o valor no reconocido");
    }
}
