package pe.fotoarte.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

@Component
public class ClavesClientes {
    private static final String MAYUSCULAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String MINUSCULAS = "abcdefghijkmnopqrstuvwxyz";
    private static final String NUMEROS = "23456789";
    private static final String ALFABETO = MAYUSCULAS + MINUSCULAS + NUMEROS;
    private static final int IV_BYTES = 12;
    private final SecureRandom azar = new SecureRandom();
    private final SecretKeySpec llave;

    public ClavesClientes(@Value("${CLAVES_SECRETO:}") String configurada) {
        SecretKeySpec valida = null;
        try {
            byte[] bytes = Base64.getDecoder().decode(configurada.strip());
            if (bytes.length == 32) valida = new SecretKeySpec(bytes, "AES");
        } catch (IllegalArgumentException e) {
            // Una configuración inválida no bloquea autenticación ni altas.
        }
        llave = valida;
    }

    public String generar() {
        char[] clave = new char[15];
        clave[0] = elegir(MAYUSCULAS);
        clave[1] = elegir(MINUSCULAS);
        clave[2] = elegir(NUMEROS);
        for (int i = 3; i < clave.length; i++) clave[i] = elegir(ALFABETO);
        for (int i = clave.length - 1; i > 0; i--) {
            int j = azar.nextInt(i + 1);
            char temporal = clave[i];
            clave[i] = clave[j];
            clave[j] = temporal;
        }
        return new String(clave, 0, 5) + "-" + new String(clave, 5, 5) + "-" + new String(clave, 10, 5);
    }

    private char elegir(String caracteres) {
        return caracteres.charAt(azar.nextInt(caracteres.length()));
    }

    String cifrar(String clave) {
        if (llave == null) return null;
        byte[] iv = new byte[IV_BYTES];
        azar.nextBytes(iv);
        try {
            byte[] datos = cifrador(Cipher.ENCRYPT_MODE, iv).doFinal(clave.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + datos.length).put(iv).put(datos).array());
        } catch (GeneralSecurityException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo proteger la clave");
        }
    }

    String ver(String cifrada) {
        if (llave == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "La consulta de claves no está configurada");
        if (cifrada == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                "Esta clave es anterior: genera una nueva para poder verla");
        try {
            ByteBuffer datos = ByteBuffer.wrap(Base64.getDecoder().decode(cifrada));
            byte[] iv = new byte[IV_BYTES];
            datos.get(iv);
            byte[] contenido = new byte[datos.remaining()];
            datos.get(contenido);
            return new String(cifrador(Cipher.DECRYPT_MODE, iv).doFinal(contenido), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException | java.nio.BufferUnderflowException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No se pudo recuperar la clave. Genera una nueva.");
        }
    }

    private Cipher cifrador(int modo, byte[] iv) throws GeneralSecurityException {
        Cipher cifrador = Cipher.getInstance("AES/GCM/NoPadding");
        cifrador.init(modo, llave, new GCMParameterSpec(128, iv));
        return cifrador;
    }
}
