package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.fotoarte.dto.ConfiguracionDTO;
import pe.fotoarte.dto.FeriadoDTO;
import pe.fotoarte.dto.FeriadoGuardarDTO;
import pe.fotoarte.model.Configuracion;
import pe.fotoarte.model.Feriado;
import pe.fotoarte.repository.ConfiguracionRepository;
import pe.fotoarte.repository.FeriadoRepository;
import pe.fotoarte.security.AuthInterceptor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * Configuración general del sistema y feriados.
 *
 *   GET    /api/catalogo/configuracion        → claves clave-valor  → configuracion.gestionar
 *   PUT    /api/catalogo/configuracion/{clave}→ cambia un valor     → configuracion.gestionar
 *   GET    /api/catalogo/feriados             → feriados            → configuracion.gestionar
 *   POST   /api/catalogo/feriados             → alta                → configuracion.gestionar
 *   PUT    /api/catalogo/feriados/{fecha}     → edición             → configuracion.gestionar
 *   DELETE /api/catalogo/feriados/{fecha}     → baja                → configuracion.gestionar
 *
 * Las claves no se crean ni se borran desde aquí (viven en las
 * migraciones): sólo se les cambia el valor, y el servidor valida que
 * encaje con el tipo declarado (ENTERO, DECIMAL, FECHA o TEXTO).
 */
@Tag(name = "Catálogo", description = "Configuración y datos del catálogo.")
@RestController
@RequestMapping("/api/catalogo")
@CrossOrigin
public class ConfiguracionController {

    private final ConfiguracionRepository configuracion;
    private final FeriadoRepository feriados;

    public ConfiguracionController(ConfiguracionRepository configuracion,
                                   FeriadoRepository feriados) {
        this.configuracion = configuracion;
        this.feriados = feriados;
    }

    // ── preferencias generales ─────────────────────────────
    @GetMapping("/configuracion")
    public ResponseEntity<?> listar(HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para ver la configuración");
        List<Configuracion> lista = new ArrayList<>(configuracion.findAll());
        lista.sort(Comparator.comparing(Configuracion::getClave));
        List<ConfiguracionDTO> out = new ArrayList<>();
        for (Configuracion c : lista) out.add(aDTO(c));
        return ResponseEntity.ok(out);
    }

    /** Body: { "valor": "60" } */
    @PutMapping("/configuracion/{clave}")
    public ResponseEntity<?> guardar(@PathVariable String clave,
                                     @RequestBody(required = false) Map<String, Object> cuerpo,
                                     HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para cambiar la configuración");

        Configuracion c = configuracion.findByClave(clave).orElse(null);
        if (c == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Clave de configuración no encontrada"));
        }
        Object bruto = cuerpo == null ? null : cuerpo.get("valor");
        String valor = bruto == null ? null : String.valueOf(bruto).trim();
        if (valor == null || valor.isEmpty()) return bad("El valor es obligatorio");
        if (valor.length() > 50) return bad("El valor no puede pasar de 50 caracteres");

        String problema = valida(c, valor);
        if (problema != null) return bad(problema);

        c.setValor(valor);
        configuracion.save(c);
        return ResponseEntity.ok(aDTO(c));
    }

    // ── feriados ───────────────────────────────────────────
    @GetMapping("/feriados")
    public ResponseEntity<?> listarFeriados(HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para ver los feriados");
        List<FeriadoDTO> out = new ArrayList<>();
        for (Feriado f : feriados.findAllByOrderByFecha()) out.add(aDTO(f));
        return ResponseEntity.ok(out);
    }

    @PostMapping("/feriados")
    public ResponseEntity<?> crearFeriado(@Valid @RequestBody FeriadoGuardarDTO datos,
                                          HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para crear feriados");
        if (feriados.existsById(datos.fecha())) {
            return bad("Ya hay un feriado registrado en esa fecha");
        }
        Feriado f = new Feriado();
        f.setFecha(datos.fecha());
        f.setTipo(datos.tipo());
        f.setNombre(datos.nombre().trim());
        f.setNota(datos.nota() == null ? null : datos.nota().trim());
        feriados.save(f);
        return ResponseEntity.status(HttpStatus.CREATED).body(aDTO(f));
    }

    @PutMapping("/feriados/{fecha}")
    public ResponseEntity<?> editarFeriado(@PathVariable LocalDate fecha,
                                           @Valid @RequestBody FeriadoGuardarDTO datos,
                                           HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para editar feriados");
        if (!feriados.existsById(fecha)) return noEncontradoFeriado();
        if (datos.fecha() != null && !datos.fecha().equals(fecha)) {
            return bad("La fecha del formulario no coincide con la del feriado");
        }
        Feriado f = feriados.findById(fecha).orElseThrow();
        f.setTipo(datos.tipo());
        f.setNombre(datos.nombre().trim());
        f.setNota(datos.nota() == null ? null : datos.nota().trim());
        feriados.save(f);
        return ResponseEntity.ok(aDTO(f));
    }

    @DeleteMapping("/feriados/{fecha}")
    public ResponseEntity<?> borrarFeriado(@PathVariable LocalDate fecha, HttpServletRequest req) {
        if (!gestionar(req)) return denegado("No tienes permiso para eliminar feriados");
        if (!feriados.existsById(fecha)) return noEncontradoFeriado();
        feriados.deleteById(fecha);
        return ResponseEntity.ok(Map.of("ok", "true"));
    }

    // ── utilidades ─────────────────────────────────────────
    /** ¿El valor encaja con el tipo declarado de la clave? null = sí. */
    private static String valida(Configuracion c, String valor) {
        try {
            switch (c.getTipo()) {
                case ENTERO -> {
                    BigDecimal v = new BigDecimal(valor);
                    if (v.stripTrailingZeros().scale() > 0) {
                        return "«" + c.getClave() + "» sólo admite números enteros";
                    }
                }
                case DECIMAL -> new BigDecimal(valor);
                case FECHA -> LocalDate.parse(valor);
                case TEXTO -> { }
            }
        } catch (RuntimeException e) {
            return switch (c.getTipo()) {
                case ENTERO, DECIMAL -> "«" + c.getClave() + "» sólo admite números";
                case FECHA -> "«" + c.getClave() + "» admite fechas con el formato AAAA-MM-DD";
                default -> "Valor no válido";
            };
        }
        return null;
    }

    private static boolean gestionar(HttpServletRequest req) {
        return AuthInterceptor.puede(req, "configuracion.gestionar");
    }

    private static ConfiguracionDTO aDTO(Configuracion c) {
        return new ConfiguracionDTO(c.getClave(), c.getValor(),
                c.getTipo() == null ? "TEXTO" : c.getTipo().name(),
                c.getDescripcion());
    }

    private static FeriadoDTO aDTO(Feriado f) {
        return new FeriadoDTO(f.getFecha(),
                f.getTipo() == null ? "NACIONAL" : f.getTipo().name(),
                f.getNombre(), f.getNota());
    }

    private static ResponseEntity<Map<String, String>> noEncontradoFeriado() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", "Feriado no encontrado"));
    }

    private static ResponseEntity<Map<String, String>> denegado(String mensaje) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", mensaje));
    }

    private static ResponseEntity<Map<String, String>> bad(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of("error", mensaje));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> noValido(MethodArgumentNotValidException e) {
        String msg = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + ": " + f.getDefaultMessage())
                .findFirst()
                .orElse("Datos inválidos");
        return bad(msg);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> malFormada(Exception e) {
        return bad("Petición mal formada o valor no reconocido");
    }
}
