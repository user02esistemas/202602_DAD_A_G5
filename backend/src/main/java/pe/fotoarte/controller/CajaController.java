package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.CajaException;
import pe.fotoarte.service.CajaService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;

@Tag(name = "Caja", description = "Caja diaria, turnos y movimientos.")
@RestController
@RequestMapping("/api/caja")
public class CajaController {
    private final CajaService caja;

    public CajaController(CajaService caja) {
        this.caja = caja;
    }

    record Apertura(@NotNull @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal montoInicial) {}
    record Movimiento(@NotNull @Pattern(regexp = "INGRESO|GASTO") String tipo,
                      @NotBlank @Size(max = 250) String concepto,
                      @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal monto) {}
    record Cierre(@NotNull @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal contado,
                  @Size(max = 500) String nota) {}

    @GetMapping
    public Map<String, Object> dia(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha,
                                   HttpServletRequest req) {
        exigir(req);
        return caja.dia(fecha == null ? LocalDate.now() : fecha);
    }

    @PostMapping("/abrir")
    public Map<String, Object> abrir(@Valid @RequestBody Apertura apertura, HttpServletRequest req) {
        return caja.abrir(exigir(req), apertura.montoInicial());
    }

    @PostMapping("/movimientos")
    public Map<String, Object> mover(@Valid @RequestBody Movimiento movimiento, HttpServletRequest req) {
        return caja.mover(exigir(req), movimiento.tipo(), movimiento.concepto(), movimiento.monto());
    }

    @PostMapping("/cerrar")
    public Map<String, Object> cerrar(@Valid @RequestBody Cierre cierre, HttpServletRequest req) {
        return caja.cerrar(exigir(req), cierre.contado(), cierre.nota());
    }

    private static long exigir(HttpServletRequest req) {
        if (!AuthInterceptor.puede(req, "ventas.gestionar")) {
            throw new CajaException(HttpStatus.FORBIDDEN, "No tienes permiso para gestionar la caja");
        }
        return AuthInterceptor.usuario(req).getId();
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<?> fechaInvalida() {
        return ResponseEntity.badRequest().body(Map.of("error", "La fecha no es válida"));
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<?> datosInvalidos() {
        return ResponseEntity.badRequest().body(Map.of("error", "Revisa el tipo, concepto o importe indicado"));
    }
}
