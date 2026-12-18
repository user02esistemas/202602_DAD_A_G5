package pe.fotoarte.service;

/** El horario pedido ya está ocupado por otra Sesión del mismo fotógrafo (HTTP 409). */
public class HorarioOcupadoException extends RuntimeException {
    public HorarioOcupadoException(String mensaje) {
        super(mensaje);
    }
}
