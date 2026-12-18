package pe.fotoarte.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;

/**
 * Cuerpo del POST /api/auth/login.
 *
 * `usuario` admite DOS formas (el campo `email` también funciona, por compatibilidad):
 *   { "usuario": "admin",            "password": "…" }
 *   { "usuario": "admin@fotoarte.pe",  "password": "…" }
 */
public record LoginRequest(
        @NotBlank @JsonAlias("email") String usuario,
        @NotBlank String password,
        /** «Mantener la sesión iniciada»: 30 días en vez de 8 horas. */
        Boolean recordar
) {}
