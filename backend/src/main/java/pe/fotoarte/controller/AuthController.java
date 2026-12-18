package pe.fotoarte.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.fotoarte.dto.LoginRequest;
import pe.fotoarte.dto.LoginResponse;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.repository.UsuarioRepository;
import pe.fotoarte.security.JwtService;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Autenticación.
 *  · POST /api/auth/login  → usuario o correo + contraseña → token JWT
 *  · GET  /api/salud       → comprobación de vida de la API
 */
@Tag(name = "Autenticación", description = "Inicio de sesión y permisos.")
@RestController
@RequestMapping("/api")
@CrossOrigin
public class AuthController {

    private final UsuarioRepository usuarios;
    private final JwtService jwt;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    /** Bloqueo por intentos fallidos: al 3.er error la cuenta espera 15 minutos. */
    static final int MAX_INTENTOS = 3;
    static final Duration BLOQUEO = Duration.ofMinutes(15);
    private record Fallos(int veces, Instant hasta) {}
    private final Map<String, Fallos> fallos = new ConcurrentHashMap<>();

    public AuthController(UsuarioRepository usuarios, JwtService jwt) {
        this.usuarios = usuarios;
        this.jwt = jwt;
    }

    /** Comprobación de vida — la usa el frontend para saber si la API responde. */
    @GetMapping("/salud")
    public Map<String, Object> salud() {
        return Map.of("estado", "ok", "servicio", "fotoarte-api");
    }

    /**
     * Login con usuario y contraseña.
     * El campo `usuario` acepta indistintamente el nombre de acceso o el correo:
     *   { "usuario": "admin",           "password": "…" }
     *   { "usuario": "admin@fotoarte.pe", "password": "…" }
     */
    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest datos) {

        String identificador = datos.usuario().trim();
        String clave = identificador.toLowerCase(Locale.ROOT);

        Fallos previo = fallos.get(clave);
        if (previo != null && previo.hasta() != null) {
            if (Instant.now().isBefore(previo.hasta())) return bloqueado(previo.hasta());
            fallos.remove(clave);
        }

        Usuario u = usuarios.findByEmailOrUsuario(identificador, identificador).orElse(null);

        // Mismo mensaje para "no existe" y "contraseña mala" → no revelamos qué falla
        if (u == null || !encoder.matches(datos.password(), u.getPassword())) {
            Fallos f = fallos.merge(clave, new Fallos(1, null), (a, b) -> new Fallos(a.veces() + 1, null));
            if (f.veces() >= MAX_INTENTOS) {
                Instant hasta = Instant.now().plus(BLOQUEO);
                fallos.put(clave, new Fallos(f.veces(), hasta));
                return bloqueado(hasta);
            }
            int quedan = MAX_INTENTOS - f.veces();
            return error(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos. Te queda"
                    + (quedan == 1 ? " 1 intento." : "n " + quedan + " intentos."));
        }
        fallos.remove(clave);

        if (!Boolean.TRUE.equals(u.getActivo())) {
            return error(HttpStatus.FORBIDDEN, "La cuenta está desactivada");
        }

        String nombreRol = u.getRol().getNombre();
        String token = jwt.generar(u.getEmail(), u.getNombre(), nombreRol, Boolean.TRUE.equals(datos.recordar()));

        return ResponseEntity.ok(new LoginResponse(
                token, "Bearer", u.getId(), u.getNombre(), u.getEmail(), nombreRol));
    }

    /**
     * Devuelve el rol y los permisos del usuario del token.
     * El frontend usa esto para mostrar u ocultar botones según el rol.
     */
    @GetMapping("/auth/permisos")
    public ResponseEntity<?> permisos(
            @RequestHeader(value = "Authorization", required = false) String autorizacion) {

        String token = autorizacion != null && autorizacion.startsWith("Bearer ")
                ? autorizacion.substring(7) : null;
        String email = token == null ? null : jwt.emailDe(token);
        if (email == null) {
            return error(HttpStatus.UNAUTHORIZED, "Token no válido o ausente");
        }

        Usuario u = usuarios.findByEmail(email).orElse(null);
        if (u == null) {
            return error(HttpStatus.UNAUTHORIZED, "Usuario no encontrado");
        }

        return ResponseEntity.ok(Map.of(
                "email", u.getEmail(),
                "nombre", u.getNombre(),
                "rol", u.getRol().getNombre(),
                "descripcionRol", u.getRol().getDescripcion() == null ? "" : u.getRol().getDescripcion(),
                "permisos", u.getRol().getPermisosComoLista()));
    }

    private ResponseEntity<Map<String, Object>> bloqueado(Instant hasta) {
        long min = Math.max(1, (Duration.between(Instant.now(), hasta).getSeconds() + 59) / 60);
        return error(HttpStatus.TOO_MANY_REQUESTS, "Cuenta bloqueada por " + MAX_INTENTOS
                + " intentos fallidos. Vuelve a intentar en " + min + (min == 1 ? " minuto." : " minutos."));
    }

    private ResponseEntity<Map<String, Object>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado)
                .body(Map.of("error", mensaje, "estado", estado.value()));
    }
}
