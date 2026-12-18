package pe.fotoarte;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import pe.fotoarte.controller.AuthController;
import pe.fotoarte.dto.LoginRequest;
import pe.fotoarte.repository.UsuarioRepository;
import pe.fotoarte.security.JwtService;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AuthControllerTest {
    @Test
    void bloqueaEnElTercerIntentoSinCrearContextoSpring() {
        UsuarioRepository usuarios = mock(UsuarioRepository.class);
        when(usuarios.findByEmailOrUsuario(anyString(), anyString())).thenReturn(Optional.empty());
        AuthController controller = new AuthController(usuarios, mock(JwtService.class));
        var login = new LoginRequest("no-existe", "incorrecta", false);

        assertThat(controller.login(login).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(controller.login(login).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(controller.login(login).getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    }
}
