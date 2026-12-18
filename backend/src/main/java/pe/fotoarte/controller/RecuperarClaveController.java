package pe.fotoarte.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.MailException;
import org.springframework.web.bind.annotation.*;
import pe.fotoarte.service.RecuperarClaveService;

import java.util.Map;

/**
 * Recuperar la contraseña (rutas públicas, sin token):
 *
 *   GET  /api/auth/recuperar/canales  → { correo: true, celular: false }
 *   POST /api/auth/recuperar/codigo   { usuario, canal }           → envía el código
 *   POST /api/auth/recuperar/cambiar  { usuario, codigo, nueva }   → cambia la contraseña
 */
@RestController
@RequestMapping("/api/auth/recuperar")
public class RecuperarClaveController {

    private final RecuperarClaveService servicio;

    public RecuperarClaveController(RecuperarClaveService servicio) {
        this.servicio = servicio;
    }

    public record Pedido(String usuario, String canal) {}

    public record Cambio(String usuario, String codigo, String nueva) {}

    @GetMapping("/canales")
    public Map<String, Boolean> canales() {
        return servicio.canales();
    }

    @PostMapping("/codigo")
    public ResponseEntity<?> codigo(@RequestBody Pedido p) {
        try {
            if (!servicio.pedirCodigo(p.usuario(), p.canal())) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body(Map.of("error", "Ese medio de envío todavía no está activado: usa el otro"));
            }
            return ResponseEntity.ok(Map.of("ok", "Si la cuenta existe, te enviamos un código de 6 dígitos."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (MailException | IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "No se pudo enviar el código. Inténtalo más tarde."));
        }
    }

    @PostMapping("/cambiar")
    public ResponseEntity<?> cambiar(@RequestBody Cambio c) {
        try {
            servicio.cambiar(c.usuario(), c.codigo(), c.nueva());
            return ResponseEntity.ok(Map.of("ok", "Listo: ya puedes entrar con tu contraseña nueva."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
