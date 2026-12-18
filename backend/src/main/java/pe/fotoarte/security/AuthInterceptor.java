package pe.fotoarte.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.repository.UsuarioRepository;

/**
 * Autenticación de la API — SIN spring-boot-starter-security.
 *
 * Todas las rutas /api/** exigen un token JWT válido salvo:
 *   · GET  /api/salud
 *   · POST /api/auth/login
 *
 * El usuario autenticado se deja en el atributo `fotoarte.usuario` para que
 * cada controlador consulte rol y permisos:
 *
 *     Usuario yo = AuthInterceptor.usuario(req);
 *     if (!AuthInterceptor.puede(req, "clientes.gestionar")) return 403;
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    public static final String ATRIBUTO = "fotoarte.usuario";

    private final JwtService jwt;
    private final UsuarioRepository usuarios;

    public AuthInterceptor(JwtService jwt, UsuarioRepository usuarios) {
        this.jwt = jwt;
        this.usuarios = usuarios;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object h)
            throws Exception {

        String ruta = req.getRequestURI();
        if (ruta.equals("/api/salud") || ruta.equals("/api/auth/login") || ruta.startsWith("/api/auth/recuperar/")) {
            return true;
        }

        String cabecera = req.getHeader("Authorization");
        String token = cabecera != null && cabecera.startsWith("Bearer ")
                ? cabecera.substring(7) : null;
        String email = token == null ? null : jwt.emailDe(token);

        Usuario u = email == null ? null : usuarios.findByEmail(email).orElse(null);

        if (u == null || !Boolean.TRUE.equals(u.getActivo())) {
            res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            res.setContentType("application/json");
            res.setCharacterEncoding("UTF-8");
            res.getWriter().write("{\"error\":\"Token no válido o ausente\",\"estado\":401}");
            return false;
        }

        req.setAttribute(ATRIBUTO, u);
        return true;
    }

    /** Usuario autenticado de la petición actual (ya validado). */
    public static Usuario usuario(HttpServletRequest req) {
        return (Usuario) req.getAttribute(ATRIBUTO);
    }

    /** ¿Tiene el rol ese permiso? (la matriz vive en `roles_permisos`) */
    public static boolean puede(HttpServletRequest req, String permiso) {
        Usuario u = usuario(req);
        return u != null && u.getRol() != null && u.getRol().puede(permiso);
    }
    public static boolean puedeGestionarClaves(HttpServletRequest req) {
        Usuario u = usuario(req);
        return puede(req, "usuarios.gestionar") && "administrador".equals(u.getRol().getNombre());
    }
}
