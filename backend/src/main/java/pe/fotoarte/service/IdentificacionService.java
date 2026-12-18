package pe.fotoarte.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import pe.fotoarte.repository.ClienteRepository;

import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class IdentificacionService {
    private final RestClient http;
    private final ClienteRepository clientes;
    private final String apiKey;

    public IdentificacionService(ClienteRepository clientes,
                                  @Value("${decolecta.url:https://api.decolecta.com/v1}") String url,
                                  @Value("${decolecta.api-key:}") String apiKey) {
        this.clientes = clientes;
        this.apiKey = apiKey;
        var transporte = new SimpleClientHttpRequestFactory();
        transporte.setConnectTimeout(5000);
        transporte.setReadTimeout(5000);
        this.http = RestClient.builder().baseUrl(url).requestFactory(transporte).build();
    }

    public record Identificacion(String origen, Long id, String documentoTipo, String documentoNumero,
                                  String nombre, String telefono, String email, String direccion) {}

    public static class ConsultaException extends RuntimeException {
        private final HttpStatus estado;

        ConsultaException(HttpStatus estado, String mensaje) {
            super(mensaje);
            this.estado = estado;
        }

        public HttpStatus estado() {
            return estado;
        }
    }

    public Identificacion buscar(String numero) {
        String n = numero == null ? "" : numero.strip();
        if (!n.matches("[0-9]{8}|[0-9]{11}")) {
            throw new IllegalArgumentException("Escribe un DNI de 8 dígitos o un RUC de 11 dígitos");
        }
        boolean dni = n.length() == 8;
        String tipo = dni ? "DNI" : "RUC";
        var local = clientes.buscarDocumentoActivo(n).stream().findFirst();
        if (local.isPresent()) {
            var cliente = local.get();
            return new Identificacion("LOCAL", cliente.getId(), tipo, n, cliente.getNombre(),
                    cliente.getTelefono(), cliente.getEmail(), null);
        }

        String origen = dni ? "RENIEC" : "SUNAT";
        String noDisponible = "No se pudo consultar " + origen + ". Escribe los datos a mano.";
        if (apiKey.isBlank()) throw new ConsultaException(HttpStatus.SERVICE_UNAVAILABLE, noDisponible);
        String noEncontrado = "No se encontró ese " + tipo;
        JsonNode datos;
        try {
            datos = http.get()
                    .uri((dni ? "/reniec/dni" : "/sunat/ruc") + "?numero={numero}", n)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .onStatus(estado -> !estado.is2xxSuccessful(), (req, res) -> {
                        int codigo = res.getStatusCode().value();
                        if (codigo == 404 || codigo == 422) throw new ConsultaException(HttpStatus.NOT_FOUND, noEncontrado);
                        throw new ConsultaException(codigo == 429 || codigo == 503
                                ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY, noDisponible);
                    })
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            throw new ConsultaException(HttpStatus.BAD_GATEWAY, noDisponible);
        }

        if (datos == null || !datos.isObject() || datos.hasNonNull("error")) {
            throw new ConsultaException(HttpStatus.BAD_GATEWAY, noDisponible);
        }
        String nombre = texto(datos, dni ? "full_name" : "razon_social");
        if (dni && nombre == null) {
            nombre = Stream.of(texto(datos, "first_name"), texto(datos, "first_last_name"),
                            texto(datos, "second_last_name"))
                    .filter(Objects::nonNull).collect(Collectors.joining(" "));
        }
        if (nombre == null || nombre.isBlank()) throw new ConsultaException(HttpStatus.NOT_FOUND, noEncontrado);
        return new Identificacion(origen, null, tipo, n, nombre, null, null,
                dni ? null : texto(datos, "direccion"));
    }

    private static String texto(JsonNode datos, String campo) {
        JsonNode valor = datos.path(campo);
        return valor.isTextual() && !valor.asText().isBlank() ? valor.asText().strip() : null;
    }
}
