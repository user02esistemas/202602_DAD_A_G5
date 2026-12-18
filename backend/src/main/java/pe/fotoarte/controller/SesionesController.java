package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.dto.HorarioDTO;
import pe.fotoarte.dto.SesionDTO;
import pe.fotoarte.dto.SesionGuardarDTO;
import pe.fotoarte.dto.SugerenciaDTO;
import pe.fotoarte.model.DestinoSesion;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.dto.FeriadoDTO;
import pe.fotoarte.repository.FeriadoRepository;
import pe.fotoarte.service.SesionesService;
import pe.fotoarte.service.HorarioOcupadoException;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * CRONOGRAMA — la agenda del estudio (sub-fase D).
 *
 *   GET    /api/sesiones                    agenda    sesiones.ver
 *   GET    /api/sesiones/pendientes         ver sesiones  sesiones.ver
 *   GET    /api/sesiones/{id}               detalle   sesiones.ver
 *   GET    /api/sesiones/feriados           feriados  sesiones.ver
 *   GET    /api/sesiones/personal           personal  sesiones.gestionar
 *   GET    /api/sesiones/duracion           fin sugerido  sesiones.gestionar
 *   POST   /api/sesiones                    alta      sesiones.gestionar
 *   PUT    /api/sesiones/{id}               edición   sesiones.gestionar
 *   PUT    /api/sesiones/{id}/horario       nueva fecha   sesiones.gestionar
 *   DELETE /api/sesiones/{id}               baja      sesiones.gestionar
 *   PUT    /api/sesiones/{id}/estado        estado    sesiones.gestionar
 *   POST   /api/sesiones/{id}/reprogramar   nueva     sesiones.gestionar
 *
 * PERMISOS (matriz de la fase 1, sin cambios):
 *   administrador y vendedor → ves y gestionas;
 *   fotógrafo                → sólo `sesiones.ver`: el calendario se le abre,
 *                               pero POST/PUT/DELETE le devuelven 403;
 *   cliente                  → `sesiones.ver` de SU ficha, nunca la ajena
 *                               (el corte lo hace el servidor).
 * La Sesión no lleva ningún importe, así que el camarógrafo puede leerla
 * entera sin riesgo de filtrar precios.
 */
@Tag(name = "Sesiones", description = "Cronograma y sesiones.")
@RestController
@RequestMapping("/api/sesiones")
@CrossOrigin
public class SesionesController {

    private final SesionesService servicio;
    private final FeriadoRepository feriados;

    public SesionesController(SesionesService servicio, FeriadoRepository feriados) {
        this.servicio = servicio;
        this.feriados = feriados;
    }

    // ── lectura ─────────────────────────────────────────────
    @GetMapping
    public ResponseEntity<?> listar(@RequestParam(required = false) String desde,
                                    @RequestParam(required = false) String hasta,
                                    @RequestParam(required = false) String estado,
                                    @RequestParam(required = false) Long cliente,
                                    HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.ver")) {
            return denegado("No tienes permiso para ver la agenda de sesiones");
        }
        try {
            return ResponseEntity.ok(servicio.listar(desde, hasta, estado, cliente,
                    AuthInterceptor.usuario(req)));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    /**
     * «Ver sesiones»: lo pendiente con los clientes (sesiones.ver).
     * Sale lo que aún no se ha realizado: SIN FECHA lo que se vendió y
     * todavía no se ha programado, y con fecha las PENDIENTE/CONFIRMADA.
     */
    @GetMapping("/pendientes")
    public ResponseEntity<?> pendientes(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.ver")) {
            return denegado("No tienes permiso para ver la agenda de sesiones");
        }
        return ResponseEntity.ok(servicio.pendientes(AuthInterceptor.usuario(req)));
    }

    /** Personal disponible para asignar a una Sesión (el desplegable). */
    @GetMapping("/personal")
    public ResponseEntity<?> personal(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.gestionar")) {
            return denegado("No tienes permiso para ver el personal del estudio");
        }
        return ResponseEntity.ok(servicio.personal());
    }

    /**
     * Feriados para pintar el calendario. Se piden con `sesiones.ver` (la
     * agenda es de todos los que ven sesiones); guardarlos sigue pidiendo
     * `configuracion.gestionar` como hasta ahora.
     * Rojo en la celda del día, por encima de sábado y domingo.
     */
    @GetMapping("/feriados")
    public ResponseEntity<?> feriados(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.ver")) {
            return denegado("No tienes permiso para ver la agenda de sesiones");
        }
        return ResponseEntity.ok(feriados.findAllByOrderByFecha().stream()
                .map(f -> new FeriadoDTO(f.getFecha(),
                        f.getTipo() == null ? null : f.getTipo().name(),
                        f.getNombre(), f.getNota()))
                .toList());
    }

    /**
     * Hora de fin SUGERIDA a partir de las personas:
     *   base 60 min en estudio (45 por videollamada)
     *   + 15 min por cada persona adicional
     * Sólo una propuesta: lo que escriba el usuario manda.
     */
    @GetMapping("/duracion")
    public ResponseEntity<?> duracion(@RequestParam(required = false) Long clienteId,
                                      @RequestParam(required = false) Integer personas,
                                      @RequestParam(required = false) DestinoSesion destino,
                                      @RequestParam(required = false) String inicio,
                                      HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.gestionar")) {
            return denegado("No tienes permiso para preparar sesiones");
        }
        LocalDateTime ini = null;
        if (inicio != null && !inicio.isBlank()) {
            try {
                ini = LocalDateTime.parse(inicio);      // ISO: 2026-10-14T09:00
            } catch (Exception e) {
                return bad("La fecha de inicio no es válida");
            }
        }
        try {
            SugerenciaDTO s = servicio.duracion(clienteId, personas, destino, ini);
            return ResponseEntity.ok(Map.of("fin", s.fin(), "minutos", s.minutos()));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> ver(@PathVariable Long id, HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "sesiones.ver")) {
            return denegado("No tienes permiso para ver la agenda de sesiones");
        }
        SesionDTO c = servicio.ver(id, AuthInterceptor.usuario(req));
        return c == null ? noEncontrado() : ResponseEntity.ok(c);
    }

    // ── escritura (vendedor y administrador) ────────────────
    @PostMapping
    public ResponseEntity<?> crear(@RequestBody SesionGuardarDTO cuerpo,
                                   HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para crear sesiones");
        try {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(servicio.crear(cuerpo, yo(req)));
        } catch (IllegalArgumentException e) {
            return bad(e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> editar(@PathVariable Long id,
                                    @RequestBody SesionGuardarDTO cuerpo,
                                    HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para modificar sesiones");
        try {
            return ResponseEntity.ok(servicio.editar(id, cuerpo));
        } catch (IllegalArgumentException | NoSuchElementException e) {
            return e instanceof NoSuchElementException ? noEncontrado() : bad(e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id, HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para eliminar sesiones");
        try {
            servicio.eliminar(id);
            return ResponseEntity.ok(Map.of("ok", "true"));
        } catch (IllegalArgumentException | NoSuchElementException e) {
            return e instanceof NoSuchElementException ? noEncontrado() : bad(e.getMessage());
        }
    }

    /**
     * Cambiar sólo la FECHA y/o el HORARIO de una sesión («Ver sesiones»).
     * Sirve también para programar las que llegaron de una venta sin
     * fecha: en cuanto se guarda, salen en el calendario.
     */
    @PutMapping("/{id}/horario")
    public ResponseEntity<?> cambiarHorario(@PathVariable Long id,
                                            @RequestBody HorarioDTO cuerpo,
                                            HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para modificar sesiones");
        try {
            return ResponseEntity.ok(servicio.cambiarHorario(id, cuerpo, yo(req)));
        } catch (IllegalArgumentException | NoSuchElementException e) {
            return e instanceof NoSuchElementException ? noEncontrado() : bad(e.getMessage());
        }
    }

    /** Confirmar, realizar o cancelar la Sesión. */
    @PutMapping("/{id}/estado")    public ResponseEntity<?> cambiarEstado(@PathVariable Long id,
                                           @RequestBody Map<String, String> cuerpo,
                                           HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para modificar sesiones");
        try {
            return ResponseEntity.ok(servicio.cambiarEstado(id, cuerpo.get("estado")));
        } catch (IllegalArgumentException | NoSuchElementException e) {
            return e instanceof NoSuchElementException ? noEncontrado() : bad(e.getMessage());
        }
    }

    /**
     * Reprogramar: nace una Sesión nueva con `sesion_origen_id` apuntando a
     * ésta, que queda en REPROGRAMADA. Se contesta 201 con la nueva.
     */
    @PostMapping("/{id}/reprogramar")
    public ResponseEntity<?> reprogramar(@PathVariable Long id,
                                         @RequestBody SesionGuardarDTO cuerpo,
                                         HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para reprogramar sesiones");
        try {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(servicio.reprogramar(id, cuerpo, yo(req)));
        } catch (IllegalArgumentException | NoSuchElementException e) {
            return e instanceof NoSuchElementException ? noEncontrado() : bad(e.getMessage());
        }
    }

    // ── respuestas de error ─────────────────────────────────
    private static boolean gestionar(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "sesiones.gestionar");
    }

    private static Usuario yo(HttpServletRequest req) {
        return AuthInterceptor.usuario(req);
    }

    private static ResponseEntity<Map<String, String>> denegado(String mensaje) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> noEncontrado() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", "Sesión no encontrada"));
    }

    /** El horario elegido ya está ocupado: 409, no un 400 genérico. */
    @ExceptionHandler(HorarioOcupadoException.class)
    public ResponseEntity<Map<String, String>> horarioOcupado(HorarioOcupadoException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> noValido(MethodArgumentNotValidException e) {
        String msg = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + ": " + f.getDefaultMessage())
                .findFirst()
                .orElse("Datos inválidos");
        return bad(msg);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
                       MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Map<String, String>> malasPeticiones(Exception e) {
        return bad("Petición mal formada o valor no reconocido");
    }
}
