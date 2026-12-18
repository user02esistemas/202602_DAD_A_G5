package pe.fotoarte.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    OpenAPI fotoArteOpenApi() {
        return new OpenAPI()
                // misma dirección desde la que se abre Swagger (https en producción, detrás del proxy)
                .servers(List.of(new Server().url("/").description("Este servidor")))
                .addSecurityItem(new SecurityRequirement().addList("Bearer JWT"))
                .info(new Info()
                        .title("API FotoArte")
                        .description("API REST del ERP Foto Arte: ventas, cobros y caja, sesiones, galerías de fotos, "
                                + "catálogo, clientes y usuarios. Inicie sesión en POST /api/auth/login y pegue el token en «Authorize».")
                        .version("1.0.0"))
                .components(new Components().addSecuritySchemes("Bearer JWT",
                        new SecurityScheme()
                                .name("Authorization")
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")));
    }
}
