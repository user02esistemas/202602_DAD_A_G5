package pe.fotoarte.service;

import org.springframework.http.HttpStatus;

public class CajaException extends RuntimeException {
    private final HttpStatus estado;

    public CajaException(HttpStatus estado, String mensaje) {
        super(mensaje);
        this.estado = estado;
    }

    public HttpStatus estado() {
        return estado;
    }
}
