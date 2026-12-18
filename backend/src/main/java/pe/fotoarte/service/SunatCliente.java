package pe.fotoarte.service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.NodeList;

/** Envía un comprobante firmado al servicio web de SUNAT (sendBill) y lee su respuesta. */
@Component
public class SunatCliente {

    /** codigo 0 = aceptado. Con 4000 o más está aceptado con observaciones. */
    record Respuesta(int codigo, String mensaje, byte[] cdr) {
        boolean aceptado() {
            return cdr != null && (codigo == 0 || codigo >= 4000);
        }

        /** 0100-0999: el servicio está caído u ocupado, o no dejó entrar. Se reintenta. */
        boolean temporal() {
            return cdr == null && codigo < 1000;
        }
    }

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    private final String url;
    private final String ruc;
    private final String usuario;
    private final String clave;

    public SunatCliente(@Value("${facturacion.url}") String url, @Value("${facturacion.ruc}") String ruc,
                        @Value("${facturacion.usuario}") String usuario, @Value("${facturacion.clave}") String clave) {
        this.url = url;
        this.ruc = ruc;
        this.usuario = usuario;
        this.clave = clave;
    }

    Respuesta enviar(String tipo, String codigo, String xml) throws Exception {
        String nombre = ruc + "-" + tipo + "-" + codigo;
        String sobre = """
            <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
            <soapenv:Header><wsse:Security><wsse:UsernameToken><wsse:Username>%s</wsse:Username><wsse:Password>%s</wsse:Password></wsse:UsernameToken></wsse:Security></soapenv:Header>
            <soapenv:Body><ser:sendBill><fileName>%s.zip</fileName><contentFile>%s</contentFile></ser:sendBill></soapenv:Body></soapenv:Envelope>
            """.formatted(xmlSeguro(ruc + usuario), xmlSeguro(clave), nombre,
                Base64.getEncoder().encodeToString(zip(nombre + ".xml", xml)));
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(45))
                .header("Content-Type", "text/xml; charset=utf-8").header("SOAPAction", "urn:sendBill")
                .POST(HttpRequest.BodyPublishers.ofString(sobre)).build(), HttpResponse.BodyHandlers.ofByteArray());

        Document doc;
        try {
            doc = leer(r.body());
        } catch (org.xml.sax.SAXException e) {
            throw new java.io.IOException("SUNAT respondió " + r.statusCode());
        }
        String cdr = texto(doc, "applicationResponse");
        if (cdr != null) {
            byte[] archivo = Base64.getMimeDecoder().decode(cdr);
            Document respuesta = leer(xmlDe(archivo));
            return new Respuesta(numero(texto(respuesta, "ResponseCode")), texto(respuesta, "Description"), archivo);
        }
        String falla = texto(doc, "faultcode");
        if (falla == null) throw new java.io.IOException("SUNAT respondió " + r.statusCode());
        String mensaje = texto(doc, "faultstring");
        int n = numero(falla);
        // a veces el código llega en el texto y no en faultcode
        if (n == 0 && mensaje != null && mensaje.strip().matches("\\d{3,4}")) n = Integer.parseInt(mensaje.strip());
        return new Respuesta(n, mensaje, null);
    }

    private static int numero(String s) {
        String n = s == null ? "" : s.replaceAll("\\D", "");
        return n.isEmpty() ? 0 : Integer.parseInt(n);
    }

    private static String texto(Document d, String etiqueta) {
        NodeList n = d.getElementsByTagNameNS("*", etiqueta);
        return n.getLength() == 0 ? null : n.item(0).getTextContent();
    }

    private static Document leer(byte[] xml) throws Exception {
        var lector = ComprobanteXml.fabrica().newDocumentBuilder();
        lector.setErrorHandler(null);
        return lector.parse(new ByteArrayInputStream(xml));
    }

    private static byte[] zip(String nombre, String xml) throws Exception {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(salida)) {
            z.putNextEntry(new ZipEntry(nombre));
            z.write(xml.getBytes(StandardCharsets.UTF_8));
        }
        return salida.toByteArray();
    }

    private static byte[] xmlDe(byte[] zip) throws Exception {
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip))) {
            for (ZipEntry e = z.getNextEntry(); e != null; e = z.getNextEntry()) {
                if (e.getName().toLowerCase().endsWith(".xml")) return z.readAllBytes();
            }
        }
        throw new java.io.IOException("SUNAT respondió sin constancia");
    }

    private static String xmlSeguro(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;");
    }
}
