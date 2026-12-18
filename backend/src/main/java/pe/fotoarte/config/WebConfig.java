package pe.fotoarte.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import pe.fotoarte.security.AuthInterceptor;

/**
 * Registra el interceptor de autenticación en TODA la API.
 * Sin esto, cada controlador tendría que repetir la validación del token.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AuthInterceptor auth;

    public WebConfig(AuthInterceptor auth) {
        this.auth = auth;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registro) {
        registro.addInterceptor(auth).addPathPatterns("/api/**");
    }
}
