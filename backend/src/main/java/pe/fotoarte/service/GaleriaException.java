package pe.fotoarte.service;

import org.springframework.http.HttpStatus;

/** Error de galería con su código HTTP. */
public class GaleriaException extends RuntimeException {
    private final HttpStatus estado;

    public GaleriaException(HttpStatus estado, String mensaje) {
        super(mensaje);
        this.estado = estado;
    }

    public HttpStatus estado() {
        return estado;
    }

    static GaleriaException noEncontrada() {
        return new GaleriaException(HttpStatus.NOT_FOUND, "Sesión no encontrada");
    }

    static GaleriaException conflicto(String mensaje) {
        return new GaleriaException(HttpStatus.CONFLICT, mensaje);
    }
}
