package pe.fotoarte.service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.concurrent.TimeUnit;
import javax.xml.crypto.dsig.CanonicalizationMethod;
import javax.xml.crypto.dsig.DigestMethod;
import javax.xml.crypto.dsig.Reference;
import javax.xml.crypto.dsig.SignatureMethod;
import javax.xml.crypto.dsig.Transform;
import javax.xml.crypto.dsig.XMLSignatureFactory;
import javax.xml.crypto.dsig.dom.DOMSignContext;
import javax.xml.crypto.dsig.keyinfo.KeyInfo;
import javax.xml.crypto.dsig.keyinfo.KeyInfoFactory;
import javax.xml.crypto.dsig.spec.C14NMethodParameterSpec;
import javax.xml.crypto.dsig.spec.TransformParameterSpec;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Node;

/**
 * El XML (UBL 2.1) de una boleta o factura, ya firmado.
 * Si no hay certificado configurado se genera uno propio al arrancar: el
 * servicio beta de SUNAT no pide un certificado registrado.
 */
@Component
public class ComprobanteXml {

    record Datos(String tipo, String serie, int numero, LocalDateTime emitido, String tipoDoc, String documento,
                 String cliente, String descripcion, BigDecimal base, BigDecimal igv, BigDecimal total) {
        String codigo() {
            return String.format("%s-%08d", serie, numero);
        }
    }

    record Firmado(String xml, String hash) {}

    private static final String EXT = "urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2";
    private static final String DSIG = "http://www.w3.org/2000/09/xmldsig#";

    private final String ruc;
    private final String razon;
    private final String direccion;
    private final String rutaCertificado;
    private final String claveCertificado;
    private KeyStore.PrivateKeyEntry llave;

    public ComprobanteXml(@Value("${facturacion.ruc}") String ruc,
                          @Value("${facturacion.razon-social}") String razon,
                          @Value("${facturacion.direccion}") String direccion,
                          @Value("${facturacion.certificado}") String rutaCertificado,
                          @Value("${facturacion.certificado-clave}") String claveCertificado) {
        this.ruc = ruc;
        this.razon = razon;
        this.direccion = direccion;
        this.rutaCertificado = rutaCertificado;
        this.claveCertificado = claveCertificado;
    }

    Firmado firmar(Datos d) throws Exception {
        DocumentBuilderFactory fabrica = fabrica();
        Document doc = fabrica.newDocumentBuilder().parse(new ByteArrayInputStream(ubl(d).getBytes(StandardCharsets.UTF_8)));
        Node destino = doc.getElementsByTagNameNS(EXT, "ExtensionContent").item(0);

        KeyStore.PrivateKeyEntry k = llave();
        XMLSignatureFactory f = XMLSignatureFactory.getInstance("DOM");
        Reference ref = f.newReference("", f.newDigestMethod(DigestMethod.SHA256, null),
                List.of(f.newTransform(Transform.ENVELOPED, (TransformParameterSpec) null)), null, null);
        KeyInfoFactory ki = f.getKeyInfoFactory();
        KeyInfo info = ki.newKeyInfo(List.of(ki.newX509Data(List.of((X509Certificate) k.getCertificate()))));
        DOMSignContext ctx = new DOMSignContext((PrivateKey) k.getPrivateKey(), destino);
        ctx.setDefaultNamespacePrefix("ds");
        f.newXMLSignature(f.newSignedInfo(
                f.newCanonicalizationMethod(CanonicalizationMethod.INCLUSIVE, (C14NMethodParameterSpec) null),
                f.newSignatureMethod(SignatureMethod.RSA_SHA256, null), List.of(ref)), info, null, "SignFotoArte", null).sign(ctx);

        String hash = doc.getElementsByTagNameNS(DSIG, "DigestValue").item(0).getTextContent();
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        Transformer t = TransformerFactory.newInstance().newTransformer();
        t.setOutputProperty(OutputKeys.ENCODING, "UTF-8");
        doc.setXmlStandalone(true);
        t.transform(new DOMSource(doc), new StreamResult(salida));
        return new Firmado(salida.toString(StandardCharsets.UTF_8), hash);
    }

    static DocumentBuilderFactory fabrica() throws Exception {
        DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
        f.setNamespaceAware(true);
        f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return f;
    }

    private synchronized KeyStore.PrivateKeyEntry llave() throws Exception {
        if (llave != null) return llave;
        boolean propio = rutaCertificado.isBlank();
        char[] clave = (propio ? "certificado-local" : claveCertificado).toCharArray();
        Path archivo = propio ? generar(new String(clave)) : Path.of(rutaCertificado);
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (InputStream in = Files.newInputStream(archivo)) {
            ks.load(in, clave);
        }
        for (String alias : java.util.Collections.list(ks.aliases())) {
            if (ks.isKeyEntry(alias)) {
                llave = (KeyStore.PrivateKeyEntry) ks.getEntry(alias, new KeyStore.PasswordProtection(clave));
                return llave;
            }
        }
        throw new IllegalStateException("El certificado no tiene una clave privada");
    }

    private Path generar(String clave) throws Exception {
        Path archivo = Files.createTempDirectory("certificado").resolve("fotoarte.p12");
        Process p = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "keytool").toString(),
                "-genkeypair", "-alias", "fotoarte", "-keyalg", "RSA", "-keysize", "2048", "-validity", "1095",
                "-dname", "CN=FotoArte, OU=" + ruc + ", O=FotoArte, C=PE", "-storetype", "PKCS12",
                "-keystore", archivo.toString(), "-storepass", clave)
                .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
        if (!p.waitFor(60, TimeUnit.SECONDS) || p.exitValue() != 0) {
            p.destroyForcibly();
            throw new IllegalStateException("No se pudo generar el certificado");
        }
        return archivo;
    }

    private String ubl(Datos d) {
        String pago = "01".equals(d.tipo())
                ? "<cac:PaymentTerms><cbc:ID>FormaPago</cbc:ID><cbc:PaymentMeansID>Contado</cbc:PaymentMeansID></cac:PaymentTerms>" : "";
        String impuesto = """
            <cac:TaxTotal><cbc:TaxAmount currencyID="PEN">%2$s</cbc:TaxAmount><cac:TaxSubtotal>
            <cbc:TaxableAmount currencyID="PEN">%1$s</cbc:TaxableAmount><cbc:TaxAmount currencyID="PEN">%2$s</cbc:TaxAmount>
            <cac:TaxCategory>%3$s<cac:TaxScheme><cbc:ID>1000</cbc:ID><cbc:Name>IGV</cbc:Name><cbc:TaxTypeCode>VAT</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory>
            </cac:TaxSubtotal></cac:TaxTotal>
            """;
        return """
            <?xml version="1.0" encoding="UTF-8"?>
            <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
            <ext:UBLExtensions><ext:UBLExtension><ext:ExtensionContent/></ext:UBLExtension></ext:UBLExtensions>
            <cbc:UBLVersionID>2.1</cbc:UBLVersionID><cbc:CustomizationID>2.0</cbc:CustomizationID>
            <cbc:ID>%s</cbc:ID><cbc:IssueDate>%s</cbc:IssueDate><cbc:IssueTime>%s</cbc:IssueTime>
            <cbc:InvoiceTypeCode listID="0101">%s</cbc:InvoiceTypeCode>
            <cbc:Note languageLocaleID="1000">%s</cbc:Note>
            <cbc:DocumentCurrencyCode>PEN</cbc:DocumentCurrencyCode>
            """.formatted(d.codigo(), d.emitido().toLocalDate(), d.emitido().format(DateTimeFormatter.ofPattern("HH:mm:ss")),
                    d.tipo(), MontoEnLetras.soles(d.total()))
            + """
            <cac:Signature><cbc:ID>%1$s</cbc:ID><cac:SignatoryParty><cac:PartyIdentification><cbc:ID>%1$s</cbc:ID></cac:PartyIdentification>
            <cac:PartyName><cbc:Name>%2$s</cbc:Name></cac:PartyName></cac:SignatoryParty>
            <cac:DigitalSignatureAttachment><cac:ExternalReference><cbc:URI>#SignFotoArte</cbc:URI></cac:ExternalReference></cac:DigitalSignatureAttachment></cac:Signature>
            <cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="6">%1$s</cbc:ID></cac:PartyIdentification>
            <cac:PartyName><cbc:Name>FotoArte</cbc:Name></cac:PartyName>
            <cac:PartyLegalEntity><cbc:RegistrationName>%2$s</cbc:RegistrationName><cac:RegistrationAddress><cbc:AddressTypeCode>0000</cbc:AddressTypeCode>
            <cac:AddressLine><cbc:Line>%3$s</cbc:Line></cac:AddressLine></cac:RegistrationAddress></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
            <cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="%4$s">%5$s</cbc:ID></cac:PartyIdentification>
            <cac:PartyLegalEntity><cbc:RegistrationName>%6$s</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
            """.formatted(ruc, e(razon), e(direccion), d.tipoDoc(), e(d.documento()), e(d.cliente()))
            + pago + impuesto.formatted(d.base(), d.igv(), "")
            + """
            <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="PEN">%1$s</cbc:LineExtensionAmount>
            <cbc:TaxInclusiveAmount currencyID="PEN">%2$s</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="PEN">%2$s</cbc:PayableAmount></cac:LegalMonetaryTotal>
            <cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="ZZ">1</cbc:InvoicedQuantity>
            <cbc:LineExtensionAmount currencyID="PEN">%1$s</cbc:LineExtensionAmount>
            <cac:PricingReference><cac:AlternativeConditionPrice><cbc:PriceAmount currencyID="PEN">%2$s</cbc:PriceAmount><cbc:PriceTypeCode>01</cbc:PriceTypeCode></cac:AlternativeConditionPrice></cac:PricingReference>
            """.formatted(d.base(), d.total())
            + impuesto.formatted(d.base(), d.igv(), "<cbc:Percent>18.00</cbc:Percent><cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode>")
            + """
            <cac:Item><cbc:Description>%s</cbc:Description></cac:Item>
            <cac:Price><cbc:PriceAmount currencyID="PEN">%s</cbc:PriceAmount></cac:Price></cac:InvoiceLine></Invoice>
            """.formatted(e(d.descripcion()), d.base());
    }

    private static String e(String s) {
        return org.springframework.web.util.HtmlUtils.htmlEscape(s.replaceAll("\\s+", " ").strip(), "UTF-8").replace("&#39;", "&apos;");
    }
}
