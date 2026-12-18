package pe.fotoarte.service;

import java.util.Locale;

/** Reglas independientes de la base para el nombre del método y su comprobante. */
public final class ReglasPago {
    private ReglasPago() {}

    public static String validarMetodo(String crudo, Boolean pideComprobante, String comprobante) {
        String metodo = crudo == null || crudo.isBlank()
                ? "EFECTIVO" : crudo.trim().toUpperCase(Locale.ROOT);
        boolean billetera = metodo.equals("YAPE") || metodo.equals("PLIN");
        if (billetera && comprobante == null) {
            throw new IllegalArgumentException("Adjunta la captura del "
                    + (metodo.equals("YAPE") ? "Yape" : "Plin") + ": es obligatoria");
        }
        if (Boolean.TRUE.equals(pideComprobante) && comprobante == null) {
            throw new IllegalArgumentException("Adjunta la foto del comprobante de pago");
        }
        return metodo;
    }
}
