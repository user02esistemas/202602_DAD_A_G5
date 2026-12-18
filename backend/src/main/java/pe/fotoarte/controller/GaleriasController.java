package pe.fotoarte.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import pe.fotoarte.security.AuthInterceptor;
import pe.fotoarte.service.GaleriaException;
import pe.fotoarte.service.GaleriasService;
import pe.fotoarte.service.GaleriasService.Archivo;
import pe.fotoarte.service.GaleriasService.ClienteNuevo;
import pe.fotoarte.service.GaleriasService.Quien;
import pe.fotoarte.service.ReservasService;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Fotos de cada sesión. El cliente sólo alcanza las suyas (las ajenas
 * responden 404) y nunca recibe originales ni importes.
 */
@Tag(name = "Galerías", description = "Sesiones fotográficas y selección de imágenes.")
@RestController
@RequestMapping("/api/galerias")
public class GaleriasController {
    private static final String GESTIONAR = "pedidos.gestionar";
    private static final String SUBIR = "fotos.subir";

    private final GaleriasService galerias;
    private final ReservasService reservas;

    public GaleriasController(GaleriasService galerias, ReservasService reservas) {
        this.galerias = galerias;
        this.reservas = reservas;
    }

    record DatosCliente(@NotBlank(message = "El nombre es obligatorio") @Size(max = 150) String nombre,
                        @NotBlank(message = "El teléfono es obligatorio") @Size(max = 30) String telefono,
                        @NotBlank(message = "El correo es obligatorio")
                        @Email(message = "El correo no es válido") @Size(max = 150) String email,
                        @Pattern(regexp = "|\\d{8}|\\d{11}", message = "El DNI tiene 8 dígitos y el RUC 11")
                        String documentoNumero) {}
    record Alta(Long clienteId, @Valid DatosCliente cliente, @Size(max = 150) String asunto,
                @Min(value = 1, message = "El límite debe ser al menos 1") Integer limite) {}
    record Favorita(@NotNull Boolean favorita) {}
    record Nota(@Size(max = 500) String nota) {}
    record Cobro(@NotNull(message = "Indica el total")
                 @DecimalMin(value = "0.01", message = "El total debe ser mayor que cero")
                 @Digits(integer = 8, fraction = 2, message = "El total no es válido") BigDecimal total,
                 @Size(max = 30) String metodo,
                 @Size(max = 4000000, message = "La foto del comprobante pesa demasiado") String comprobante) {}

    record Pedido(Long clienteId, @Valid DatosCliente cliente,
                  @NotBlank(message = "Elige qué quiere el cliente") String tipo,
                  @NotNull(message = "Elige qué quiere el cliente") Long itemId,
                  @NotNull(message = "Elige el día") LocalDate fecha, @NotNull(message = "Elige la hora") LocalTime hora,
                  @NotNull @Min(15) @Max(720) Integer minutos, @NotNull @Min(1) @Max(1000) Integer personas,
                  @NotNull @Pattern(regexp = "ESTUDIO|DOMICILIO", message = "Elige estudio o exterior") String destino,
                  @Size(max = 300) String direccion, @Min(value = 1, message = "El límite debe ser al menos 1") Integer limite,
                  @NotNull(message = "Indica el costo") @DecimalMin(value = "0.01", message = "El costo debe ser mayor que cero")
                  @Digits(integer = 8, fraction = 2, message = "El costo no es válido") BigDecimal total,
                  @NotNull(message = "Indica el adelanto") @DecimalMin(value = "0.01", message = "El adelanto debe ser mayor que cero")
                  @Digits(integer = 8, fraction = 2, message = "El adelanto no es válido") BigDecimal abono,
                  @Size(max = 30) String metodo,
                  @Size(max = 4000000, message = "La foto del comprobante pesa demasiado") String comprobante,
                  @NotNull(message = "Elige un fotógrafo") Long fotografoId) {}

    @GetMapping("/reservas/opciones")
    public Map<String, Object> opciones(HttpServletRequest req) {
        exigir(req, GESTIONAR);
        return reservas.opciones();
    }

    @PostMapping("/reservas")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> reservar(@Valid @RequestBody Pedido p, HttpServletRequest req) {
        exigir(req, GESTIONAR);
        exigir(req, "ventas.gestionar");
        return reservas.crear(new ReservasService.Reserva(p.clienteId(), nuevo(p.cliente()), p.tipo(), p.itemId(), p.fecha(),
                p.hora(), p.minutos(), p.personas(), p.destino(), p.direccion(), p.limite(), p.total(), p.abono(),
                p.metodo(), p.comprobante(), p.fotografoId()), quien(req));
    }

    private static ClienteNuevo nuevo(DatosCliente c) {
        return c == null ? null : new ClienteNuevo(c.nombre(), c.telefono(), c.email(), c.documentoNumero());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> crear(@Valid @RequestBody Alta a, HttpServletRequest req) {
        exigir(req, GESTIONAR);
        return galerias.crear(a.clienteId(), nuevo(a.cliente()), a.asunto(), a.limite(), quien(req));
    }

    @PostMapping("/{id}/credenciales")
    public Map<String, Object> credenciales(@PathVariable long id, HttpServletRequest req) {
        exigir(req, GESTIONAR);
        return galerias.nuevaClave(id);
    }

    @GetMapping
    public List<Map<String, Object>> listar(@RequestParam(required = false) String buscar,
                                            @RequestParam(required = false) String estado, HttpServletRequest req) {
        exigirEstudio(req);
        return galerias.listar(buscar, estado, quien(req));
    }

    @GetMapping("/mias")
    public List<Map<String, Object>> mias(HttpServletRequest req) {
        return galerias.mias(quien(req));
    }

    @GetMapping("/{id}")
    public Map<String, Object> ver(@PathVariable long id, HttpServletRequest req) {
        return galerias.ver(id, quien(req));
    }

    @GetMapping("/{id}/fotos")
    public List<Map<String, Object>> fotos(@PathVariable long id, HttpServletRequest req) {
        return galerias.fotos(id, quien(req));
    }

    @PostMapping(value = "/{id}/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> subir(@PathVariable long id, HttpServletRequest req,
                                     @RequestParam("fotos") List<MultipartFile> fotos) {
        galerias.subir(id, fotos, quien(req));
        return Map.of("subidas", fotos.size());
    }

    @DeleteMapping("/{id}/fotos/{foto}")
    public Map<String, Object> borrar(@PathVariable long id, @PathVariable long foto, HttpServletRequest req) {
        galerias.borrar(id, foto, quien(req));
        return Map.of("ok", true);
    }

    @GetMapping("/{id}/fotos/{foto}/{tamano:miniatura|vista}")
    public ResponseEntity<Resource> copia(@PathVariable long id, @PathVariable long foto,
                                          @PathVariable String tamano, HttpServletRequest req) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                // por cuenta: en un equipo compartido, otra sesión no reutiliza la copia
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
                .varyBy(HttpHeaders.AUTHORIZATION)
                .body(new FileSystemResource(galerias.copiaMarcada(id, foto, tamano, quien(req))));
    }

    @GetMapping("/{id}/fotos/{foto}/original")
    public ResponseEntity<Resource> original(@PathVariable long id, @PathVariable long foto, HttpServletRequest req) {
        return descarga(galerias.original(id, foto, quien(req)));
    }

    private static ResponseEntity<Resource> descarga(Archivo a) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(a.nombre(), StandardCharsets.UTF_8).build().toString())
                .body(new FileSystemResource(a.ruta()));
    }

    @GetMapping("/{id}/favoritas.zip")
    public void zip(@PathVariable long id, @RequestParam(required = false) String etapa,
                    HttpServletRequest req, HttpServletResponse res) throws IOException {
        List<Archivo> elegidas = galerias.elegidas(id, etapa, quien(req));
        res.setContentType("application/zip");
        res.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        res.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"fotos-" + id + ".zip\"");
        try (ZipOutputStream zip = new ZipOutputStream(res.getOutputStream())) {
            zip.setLevel(Deflater.NO_COMPRESSION);  // las fotos ya vienen comprimidas
            for (Archivo a : elegidas) {
                zip.putNextEntry(new ZipEntry(a.nombre()));
                Files.copy(a.ruta(), zip);
                zip.closeEntry();
            }
        }
    }

    @PostMapping(value = "/{id}/archivos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> subirArchivo(@PathVariable long id, @RequestParam("archivo") MultipartFile archivo,
                                           HttpServletRequest req) {
        return galerias.subirArchivo(id, archivo, quien(req));
    }

    @GetMapping("/{id}/archivos/{archivo}")
    public ResponseEntity<Resource> archivo(@PathVariable long id, @PathVariable long archivo, HttpServletRequest req) {
        return descarga(galerias.descargarArchivo(id, archivo, quien(req)));
    }

    @DeleteMapping("/{id}/archivos/{archivo}")
    public Map<String, Object> borrarArchivo(@PathVariable long id, @PathVariable long archivo, HttpServletRequest req) {
        galerias.borrarArchivo(id, archivo, quien(req));
        return Map.of("ok", true);
    }

    record Enlace(@Size(max = 2048) String enlace) {}

    @PutMapping("/{id}/enlace")
    public Map<String, Object> enlace(@PathVariable long id, @Valid @RequestBody Enlace enlace, HttpServletRequest req) {
        return galerias.enlace(id, enlace.enlace(), quien(req));
    }

    @PostMapping("/{id}/entregar")
    public Map<String, Object> entregar(@PathVariable long id, HttpServletRequest req) {
        return galerias.entregar(id, quien(req));
    }

    @PostMapping("/{id}/publicar")
    public Map<String, Object> publicar(@PathVariable long id, HttpServletRequest req) {
        return galerias.publicar(id, quien(req));
    }

    @PutMapping("/{id}/fotos/{foto}/favorita")
    public Map<String, Object> favorita(@PathVariable long id, @PathVariable long foto,
                                        @Valid @RequestBody Favorita f, HttpServletRequest req) {
        return galerias.favorita(id, foto, f.favorita(), quien(req));
    }

    public record Comentario(String comentario) {}

    @PutMapping("/{id}/fotos/{foto}/comentario")
    public Map<String, Object> comentario(@PathVariable long id, @PathVariable long foto,
                                          @RequestBody Comentario c, HttpServletRequest req) {
        return galerias.comentar(id, foto, c.comentario(), quien(req));
    }

    @PostMapping("/{id}/enviar")
    public Map<String, Object> enviar(@PathVariable long id, HttpServletRequest req) {
        return galerias.enviar(id, quien(req));
    }

    public record EditorAsignado(Long editorId) {}

    /** Sólo el administrador elige o cambia el editor de una sesión. */
    @PutMapping("/{id}/editor")
    public Map<String, Object> editor(@PathVariable long id, @RequestBody EditorAsignado datos, HttpServletRequest req) {
        exigir(req, "configuracion.gestionar");
        return galerias.asignarEditor(id, datos.editorId(), quien(req));
    }

    @PostMapping("/{id}/reabrir")
    public Map<String, Object> reabrir(@PathVariable long id, @Valid @RequestBody(required = false) Nota n,
                                       HttpServletRequest req) {
        return galerias.reabrir(id, n == null ? null : n.nota(), quien(req));
    }

    @PostMapping("/{id}/cobrar")
    public Map<String, Object> cobrar(@PathVariable long id, @Valid @RequestBody Cobro c, HttpServletRequest req) {
        exigir(req, "ventas.gestionar");
        return galerias.cobrar(id, c.total(), c.metodo(), c.comprobante(), quien(req));
    }

    @PostMapping("/{id}/impresa")
    public Map<String, Object> impresa(@PathVariable long id, HttpServletRequest req) {
        return galerias.impresa(id, quien(req));
    }

    record Entrega(String foto, String observaciones) {}

    @PostMapping("/{id}/entrega-final")
    public Map<String, Object> entregaFinal(@PathVariable long id, @RequestBody Entrega e, HttpServletRequest req) {
        return galerias.entregaFinal(id, e.foto(), e.observaciones(), quien(req));
    }

    // ── permisos y errores ──────────────────────────────────

    private static Quien quien(HttpServletRequest req) {
        boolean gestiona = AuthInterceptor.puede(req, GESTIONAR);
        boolean sube = AuthInterceptor.puede(req, SUBIR);
        return new Quien(AuthInterceptor.usuario(req), gestiona || sube, gestiona,
                sube, AuthInterceptor.puede(req, "fotos.publicar"));
    }

    private static void exigir(HttpServletRequest req, String permiso) {
        if (!AuthInterceptor.puede(req, permiso)) throw denegado();
    }

    private static void exigirEstudio(HttpServletRequest req) {
        if (!quien(req).estudio()) throw denegado();
    }

    private static GaleriaException denegado() {
        return new GaleriaException(HttpStatus.FORBIDDEN, "No tienes permiso para esta acción");
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).contentType(MediaType.APPLICATION_JSON).body(Map.of("error", mensaje));
    }

    @ExceptionHandler
    public ResponseEntity<Map<String, String>> galeria(GaleriaException e) {
        return error(e.estado(), e.getMessage());
    }

    /** Validaciones de la venta (por ejemplo, falta el comprobante). */
    @ExceptionHandler
    public ResponseEntity<Map<String, String>> venta(IllegalArgumentException e) {
        return error(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    @ExceptionHandler
    public ResponseEntity<Map<String, String>> datos(MethodArgumentNotValidException e) {
        return error(HttpStatus.BAD_REQUEST, e.getBindingResult().getAllErrors().getFirst().getDefaultMessage());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestPartException.class})
    public ResponseEntity<Map<String, String>> peticion() {
        return error(HttpStatus.BAD_REQUEST, "Faltan datos o hay un valor no válido");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> peso() {
        return error(HttpStatus.PAYLOAD_TOO_LARGE, "La subida supera el tamaño máximo permitido");
    }

    @ExceptionHandler(DuplicateKeyException.class)
    public ResponseEntity<Map<String, String>> duplicado() {
        return error(HttpStatus.CONFLICT, "Alguien guardó lo mismo a la vez: inténtalo de nuevo");
    }
}
