package pe.fotoarte.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.AlphaComposite;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Iterator;
import java.util.Locale;
import java.util.UUID;

/**
 * Archivos de las fotos en disco. De cada una se guardan tres: el original
 * intacto (para imprimir) y dos copias con marca de agua, que son lo único
 * que llega al cliente: vista (1400 px) y miniatura (480 px).
 */
@Component
public class FotosAlmacen {
    private static final Logger LOG = LoggerFactory.getLogger(FotosAlmacen.class);
    private static final long MB = 1024L * 1024;
    private static final byte[] ZIP = {'P', 'K', 3, 4};
    private static final byte[] ZIP_VACIO = {'P', 'K', 5, 6};
    private static final byte[] RAR4 = {'R', 'a', 'r', '!', 26, 7, 0};
    private static final byte[] RAR5 = {'R', 'a', 'r', '!', 26, 7, 1, 0};
    private static final int VISTA = 1400;
    private static final int MINIATURA = 480;
    private final Path carpeta;

    public FotosAlmacen(@Value("${FOTOARTE_ALMACEN:/datos/fotoarte}") String almacen) {
        this.carpeta = Path.of(almacen).resolve("galerias");
    }

    /** Valida y guarda la foto; devuelve el nombre de su original. */
    String guardar(MultipartFile foto) {
        if (foto.getSize() > 20 * MB) {
            throw new GaleriaException(HttpStatus.PAYLOAD_TOO_LARGE, "La foto pesa más de 20 MB");
        }
        BufferedImage base;
        String extension;
        try (InputStream entrada = foto.getInputStream();
             ImageInputStream imagen = ImageIO.createImageInputStream(entrada)) {
            Iterator<ImageReader> lectores = ImageIO.getImageReaders(imagen);
            if (!lectores.hasNext()) throw invalida();
            ImageReader lector = lectores.next();
            try {
                String formato = lector.getFormatName().toLowerCase(Locale.ROOT);
                if (!formato.equals("jpeg") && !formato.equals("png")) throw invalida();
                extension = formato.equals("png") ? ".png" : ".jpg";
                lector.setInput(imagen, true, true);
                int ancho = lector.getWidth(0);
                int alto = lector.getHeight(0);
                if ((long) ancho * alto > 100_000_000L) {
                    throw new GaleriaException(HttpStatus.BAD_REQUEST, "La foto tiene demasiados píxeles");
                }
                var parametros = lector.getDefaultReadParam();
                int salto = Math.max(1, Math.max(ancho, alto) / VISTA);
                parametros.setSourceSubsampling(salto, salto, 0, 0);
                base = lector.read(0, parametros);
            } finally {
                lector.dispose();
            }
        } catch (IOException | IllegalArgumentException e) {
            throw invalida();
        }

        String archivo = UUID.randomUUID() + extension;
        try {
            BufferedImage vista = reducir(base, VISTA, orientacion(foto));
            BufferedImage mini = reducir(vista, MINIATURA, 1);
            marcar(vista);
            marcar(mini);
            Files.createDirectories(carpeta);
            try (InputStream entrada = foto.getInputStream()) {
                Files.copy(entrada, carpeta.resolve(archivo));
            }
            ImageIO.write(vista, "jpeg", copia(archivo, "vista").toFile());
            ImageIO.write(mini, "jpeg", copia(archivo, "miniatura").toFile());
            return archivo;
        } catch (IOException e) {
            borrar(archivo);
            LOG.error("No se pudo guardar una foto en {}", carpeta, e);
            throw new GaleriaException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo guardar la foto en el servidor");
        }
    }

    String guardarComprimido(MultipartFile parte, String nombre) {
        if (parte.getSize() > 500 * MB) {
            throw new GaleriaException(HttpStatus.PAYLOAD_TOO_LARGE, "El archivo pesa más de 500 MB");
        }
        String minusculas = nombre.toLowerCase(Locale.ROOT);
        boolean zip = minusculas.endsWith(".zip");
        boolean rar = minusculas.endsWith(".rar");
        if (!zip && !rar) throw comprimidoInvalido();
        String archivo = UUID.randomUUID() + (zip ? ".zip" : ".rar");
        try (InputStream entrada = parte.getInputStream()) {
            byte[] firma = entrada.readNBytes(8);
            boolean valida = zip ? iniciaCon(firma, ZIP) || iniciaCon(firma, ZIP_VACIO)
                    : iniciaCon(firma, RAR4) || iniciaCon(firma, RAR5);
            if (!valida) throw comprimidoInvalido();
            Files.createDirectories(carpeta);
            try (var salida = Files.newOutputStream(carpeta.resolve(archivo))) {
                salida.write(firma);
                entrada.transferTo(salida);
            }
            return archivo;
        } catch (IOException e) {
            borrarComprimido(archivo);
            LOG.error("No se pudo guardar un archivo de galería", e);
            throw new GaleriaException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo guardar el archivo");
        }
    }

    private static boolean iniciaCon(byte[] datos, byte[] firma) {
        return datos.length >= firma.length && Arrays.equals(datos, 0, firma.length, firma, 0, firma.length);
    }

    private static GaleriaException comprimidoInvalido() {
        return new GaleriaException(HttpStatus.BAD_REQUEST, "Sube un archivo ZIP o RAR válido");
    }

    void borrarComprimido(String archivo) {
        try {
            Files.deleteIfExists(carpeta.resolve(archivo));
        } catch (IOException e) {
            LOG.warn("No se pudo borrar un archivo de galería", e);
        }
    }

    Path original(String archivo) {
        return existente(carpeta.resolve(archivo));
    }

    /** tamano: vista · miniatura */
    Path copiaMarcada(String archivo, String tamano) {
        return existente(copia(archivo, tamano));
    }

    void borrar(String archivo) {
        for (Path p : new Path[] {carpeta.resolve(archivo), copia(archivo, "vista"), copia(archivo, "miniatura")}) {
            try {
                Files.deleteIfExists(p);
            } catch (IOException e) {
                LOG.warn("No se pudo borrar {}", p, e);
            }
        }
    }

    private Path copia(String archivo, String tamano) {
        return carpeta.resolve(archivo.substring(0, archivo.lastIndexOf('.')) + "-" + tamano + ".jpg");
    }

    private static Path existente(Path p) {
        if (!Files.isRegularFile(p)) throw new GaleriaException(HttpStatus.NOT_FOUND, "No se encontró el archivo de la foto");
        return p;
    }

    /** Reduce al lado mayor indicado y endereza según la orientación EXIF. */
    private static BufferedImage reducir(BufferedImage origen, int lado, int orientacion) {
        int w = origen.getWidth();
        int h = origen.getHeight();
        double f = Math.min(1, (double) lado / Math.max(w, h));
        boolean girada = orientacion >= 5;
        int ancho = Math.max(1, (int) Math.round((girada ? h : w) * f));
        int alto = Math.max(1, (int) Math.round((girada ? w : h) * f));
        AffineTransform t = switch (orientacion) {
            case 2 -> new AffineTransform(-f, 0, 0, f, ancho, 0);
            case 3 -> new AffineTransform(-f, 0, 0, -f, ancho, alto);
            case 4 -> new AffineTransform(f, 0, 0, -f, 0, alto);
            case 5 -> new AffineTransform(0, f, f, 0, 0, 0);
            case 6 -> new AffineTransform(0, f, -f, 0, ancho, 0);
            case 7 -> new AffineTransform(0, -f, -f, 0, ancho, alto);
            case 8 -> new AffineTransform(0, -f, f, 0, 0, alto);
            default -> AffineTransform.getScaleInstance(f, f);
        };
        BufferedImage salida = new BufferedImage(ancho, alto, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = salida.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, ancho, alto);
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(origen, t, null);
        g.dispose();
        return salida;
    }

    private static void marcar(BufferedImage imagen) {
        Graphics2D g = imagen.createGraphics();
        int ancho = imagen.getWidth();
        int alto = imagen.getHeight();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, Math.max(8, Math.min(ancho, alto) / 8)));
        String marca = "FotoArte";
        int x = (ancho - g.getFontMetrics().stringWidth(marca)) / 2;
        int y = (alto + g.getFontMetrics().getAscent()) / 2;
        g.setComposite(AlphaComposite.SrcOver.derive(0.45f));
        g.setColor(Color.BLACK);
        g.drawString(marca, x + 1, y + 1);
        g.setColor(Color.WHITE);
        g.drawString(marca, x, y);
        g.dispose();
    }

    /** Etiqueta EXIF 0x0112: cómo sostuvieron el celular (1 = derecha). */
    private static int orientacion(MultipartFile foto) {
        try (DataInputStream in = new DataInputStream(foto.getInputStream())) {
            if (in.readUnsignedShort() != 0xFFD8) return 1;
            while (true) {
                int marca = in.readUnsignedShort();
                int largo = in.readUnsignedShort() - 2;
                if (marca == 0xFFDA || (marca & 0xFF00) != 0xFF00 || largo < 0) return 1;
                byte[] datos = in.readNBytes(largo);
                if (marca != 0xFFE1 || largo < 14 || datos[0] != 'E' || datos[1] != 'x') continue;
                ByteBuffer b = ByteBuffer.wrap(datos, 6, largo - 6).slice();
                b.order(b.get(0) == 'I' ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
                int ifd = b.getInt(4);
                int campos = b.getShort(ifd) & 0xFFFF;
                for (int i = 0; i < campos; i++) {
                    int campo = ifd + 2 + i * 12;
                    if ((b.getShort(campo) & 0xFFFF) == 0x0112) {
                        int valor = b.getShort(campo + 8);
                        return valor >= 1 && valor <= 8 ? valor : 1;
                    }
                }
                return 1;
            }
        } catch (IOException | IndexOutOfBoundsException e) {
            return 1;  // sin EXIF legible se deja como vino
        }
    }

    private static GaleriaException invalida() {
        return new GaleriaException(HttpStatus.BAD_REQUEST, "Sube una foto JPG o PNG válida");
    }
}
