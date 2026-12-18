package pe.fotoarte.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Map;

/**
 * Emisión y lectura de tokens JWT.
 * La clave secreta viene de la variable JWT_SECRET ( nunca en el código ).
 */
@Service
public class JwtService {

    private final SecretKey clave;
    private final long expiracionMs;

    public JwtService(
            @Value("${jwt.secret}") String secreto,
            @Value("${jwt.expiracion-ms:28800000}") long expiracionMs) {
        // HMAC-SHA requiere mínimo 32 bytes
        if (secreto == null || secreto.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("jwt.secret debe tener al menos 32 caracteres");
        }
        this.clave = Keys.hmacShaKeyFor(secreto.getBytes(StandardCharsets.UTF_8));
        this.expiracionMs = expiracionMs;
    }

    /** Genera el token para un usuario autenticado. */
    public String generar(String email, String nombre, String rol) {
        return generar(email, nombre, rol, false);
    }

    /** Con «mantener la sesión iniciada» el token dura 30 días. */
    public static final long TREINTA_DIAS_MS = 30L * 24 * 60 * 60 * 1000;

    public String generar(String email, String nombre, String rol, boolean recordar) {
        Date ahora = new Date();
        Date vence = new Date(ahora.getTime() + (recordar ? Math.max(expiracionMs, TREINTA_DIAS_MS) : expiracionMs));

        return Jwts.builder()
                .subject(email)
                .claims(Map.of("nombre", nombre, "rol", rol))
                .issuedAt(ahora)
                .expiration(vence)
                .signWith(clave)
                .compact();
    }

    /** ¿El token de esta cabecera se pidió con «mantener la sesión iniciada»? (dura más de un día) */
    public boolean esRecordado(String cabecera) {
        try {
            Claims c = leer(cabecera.replaceFirst("^Bearer\\s+", ""));
            return c.getExpiration().getTime() - c.getIssuedAt().getTime() > 24L * 60 * 60 * 1000;
        } catch (Exception e) {
            return false;
        }
    }

    /** Lee el payload del token (lo usaremos en los endpoints protegidos). */
    public Claims leer(String token) {
        return Jwts.parser()
                .verifyWith(clave)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /** Devuelve el email contenido en el token, o null si es inválido. */
    public String emailDe(String token) {
        try {
            return leer(token).getSubject();
        } catch (Exception e) {
            return null;
        }
    }
}
