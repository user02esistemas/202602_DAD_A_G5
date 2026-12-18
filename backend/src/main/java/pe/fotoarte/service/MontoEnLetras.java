package pe.fotoarte.service;

import java.math.BigDecimal;

/** «QUINIENTOS CON 00/100 SOLES», como lo piden los comprobantes. */
final class MontoEnLetras {

    private static final String[] UNIDADES = {"", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
        "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE",
        "VEINTE", "VEINTIUNO", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE",
        "VEINTIOCHO", "VEINTINUEVE"};
    private static final String[] DECENAS = {"", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"};
    private static final String[] CENTENAS = {"", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS",
        "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"};

    private MontoEnLetras() {}

    static String soles(BigDecimal monto) {
        long entero = monto.longValue();
        int centimos = monto.subtract(BigDecimal.valueOf(entero)).movePointRight(2).intValue();
        return (entero == 0 ? "CERO" : numero(entero)) + String.format(" CON %02d/100 SOLES", centimos);
    }

    private static String numero(long n) {
        if (n >= 1_000_000) {
            long m = n / 1_000_000;
            return unir(m == 1 ? "UN MILLÓN" : corto(numero(m)) + " MILLONES", n % 1_000_000);
        }
        if (n >= 1000) {
            long m = n / 1000;
            return unir(m == 1 ? "MIL" : corto(numero(m)) + " MIL", n % 1000);
        }
        if (n == 100) return "CIEN";
        if (n > 100) return unir(CENTENAS[(int) (n / 100)], n % 100);
        if (n < 30) return UNIDADES[(int) n];
        return DECENAS[(int) (n / 10)] + (n % 10 == 0 ? "" : " Y " + UNIDADES[(int) (n % 10)]);
    }

    private static String unir(String inicio, long resto) {
        return resto == 0 ? inicio : inicio + " " + numero(resto);
    }

    /** Delante de MIL y MILLONES: «VEINTIÚN MIL», «TREINTA Y UN MIL». */
    private static String corto(String s) {
        if (s.endsWith("VEINTIUNO")) return s.substring(0, s.length() - 3) + "ÚN";
        return s.endsWith("UNO") ? s.substring(0, s.length() - 1) : s;
    }
}
