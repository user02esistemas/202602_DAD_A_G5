package pe.fotoarte.config;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.filter.CorsFilter;

/**
 * CORS para la app Android (Capacitor), cuya interfaz se sirve desde
 * http(s)://localhost dentro del propio teléfono.
 *
 * La web no lo necesita (mismo origen, por nginx): para cualquier origen que
 * no esté en la lista el filtro no interviene y todo sigue como siempre.
 * Es un filtro, y no un CorsRegistry, para que la consulta previa (OPTIONS,
 * sin token) se conteste antes de llegar a AuthInterceptor.
 */
@Configuration
public class CorsConfig {

    @Bean
    public CorsFilter corsApp(
            @Value("${fotoarte.cors.origenes:http://localhost,https://localhost}") List<String> origenes) {
        CorsConfiguration app = new CorsConfiguration();
        app.setAllowedOrigins(origenes);
        app.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
        app.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        app.setMaxAge(3600L);
        return new CorsFilter(req -> origenes.contains(req.getHeader("Origin")) ? app : null);
    }
}
