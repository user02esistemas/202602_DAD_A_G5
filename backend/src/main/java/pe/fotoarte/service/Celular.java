package pe.fotoarte.service;

/** El número de celular en todo el sistema: 9 dígitos, sólo números. */
public final class Celular {

    private Celular() {}

    /** Devuelve el número limpio o lanza con un mensaje claro. */
    public static String validar(String numero) {
        String n = numero == null ? "" : numero.strip();
        if (!n.matches("\\d{9}")) {
            throw new IllegalArgumentException("El celular debe tener 9 dígitos (solo números)");
        }
        return n;
    }
}
