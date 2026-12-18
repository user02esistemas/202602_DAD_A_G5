package pe.fotoarte.dto;

/** Respuesta del login: token JWT + datos básicos del usuario. */
public record LoginResponse(
        String token,
        String tokenType,
        Long id,
        String nombre,
        String email,
        String rol
) {
    public LoginResponse {
        tokenType = "Bearer";
    }
}
