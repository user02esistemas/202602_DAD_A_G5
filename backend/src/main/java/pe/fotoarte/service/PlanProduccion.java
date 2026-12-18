package pe.fotoarte.service;

import java.text.Normalizer;
import java.util.List;
import java.util.Map;

/** Preparación por defecto del catálogo: una impresión suelta nunca exige armado. */
public final class PlanProduccion {
    private PlanProduccion() {}

    public record Preparacion(boolean imprimir, boolean armar, String proceso) {}

    public static Preparacion producto(String nombre) {
        String texto = Normalizer.normalize(nombre == null ? "" : nombre, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").toLowerCase(java.util.Locale.ROOT);
        if (texto.matches(".*\\b(album|anuario|fotolibro)\\b.*")) {
            return new Preparacion(true, true, "Impresión y encuadernado");
        }
        if (texto.matches(".*\\b(cuadro|enmarcado|lienzo)\\b.*")) {
            return new Preparacion(true, true, "Impresión y armado");
        }
        if (texto.matches(".*\\bmarco\\b.*")) {
            return new Preparacion(false, true, "Armado");
        }
        return new Preparacion(true, false, "Impresión");
    }

    public static List<String> estados(boolean imprimir, boolean armar) {
        var estados = new java.util.ArrayList<String>();
        if (imprimir) estados.addAll(List.of("POR_IMPRIMIR", "EN_IMPRESION"));
        if (armar) estados.add("EN_ARMADO");
        if (imprimir || armar) estados.add("LISTO_REVISION");
        return List.copyOf(estados);
    }

    public static void completar(Map<String, Object> trabajo, List<Map<String, Object>> productos) {
        boolean imprimir = productos.stream().anyMatch(p -> Boolean.TRUE.equals(p.get("requiereImpresion")));
        boolean armar = productos.stream().anyMatch(p -> Boolean.TRUE.equals(p.get("requiereArmado")));
        trabajo.put("conFisicas", !productos.isEmpty());
        trabajo.put("requiereImpresion", imprimir);
        trabajo.put("requiereArmado", armar);
        trabajo.put("estadosProduccion", estados(imprimir, armar));
    }
}
