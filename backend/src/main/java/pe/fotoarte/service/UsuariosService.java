package pe.fotoarte.service;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.dto.UsuarioDTO;
import pe.fotoarte.dto.UsuarioGuardarDTO;
import pe.fotoarte.model.Rol;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.repository.RolRepository;
import pe.fotoarte.repository.UsuarioRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Cuentas de usuario y su rol (RBAC).
 *
 *   · alta con contraseña obligatoria y hash bcrypt para autenticación
 *   · edición sin contraseña = no se toca
 *   · la baja es LÓGICA: el histórico de ventas y sesiones se conserva
 *   · protecciones: no desactivarse a uno mismo y no dejar el sistema
 *     sin ningún administrador activo
 *
 * Todo lo pide el controller, que comprueba `usuarios.ver` /
 * `usuarios.gestionar` antes de llamar.
 */
@Service
public class UsuariosService {

    private final UsuarioRepository usuarios;
    private final RolRepository roles;
    private final ClavesClientes claves;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public UsuariosService(UsuarioRepository usuarios, RolRepository roles, ClavesClientes claves) {
        this.usuarios = usuarios;
        this.roles = roles;
        this.claves = claves;
    }

    /** Listado completo (pocos cientos de filas) con búsqueda y filtro de rol. */
    @Transactional(readOnly = true)
    public List<UsuarioDTO> buscar(String texto, Long rolId) {
        String q = texto == null ? "" : texto.trim().toLowerCase(Locale.ROOT);
        List<Usuario> lista = new ArrayList<>();
        for (Usuario u : usuarios.findAll()) {
            if (rolId != null && (u.getRol() == null || !rolId.equals(u.getRol().getId().longValue()))) continue;
            if (!q.isEmpty()
                    && !(contiene(u.getNombre(), q) || contiene(u.getUsuario(), q)
                         || contiene(u.getEmail(), q))) continue;
            lista.add(u);
        }
        lista.sort(Comparator.comparing(Usuario::getNombre, String.CASE_INSENSITIVE_ORDER));
        List<UsuarioDTO> out = new ArrayList<>();
        for (Usuario u : lista) out.add(aDTO(u));
        return out;
    }

    /** null si no existe (el controller responde 404). */
    @Transactional(readOnly = true)
    public UsuarioDTO ver(Long id) {
        return usuarios.findById(id).map(UsuariosService::aDTO).orElse(null);
    }

    @Transactional
    public UsuarioDTO crear(UsuarioGuardarDTO datos) {
        String nombre = texto(datos.nombre());
        String usuario = texto(datos.usuario());
        String email = texto(datos.email());

        if (datos.password() == null || datos.password().length() < 6) {
            throw new IllegalArgumentException("La contraseña debe tener al menos 6 caracteres");
        }
        if (usuarios.findByUsuario(usuario).isPresent()) {
            throw new IllegalArgumentException("Ya existe una cuenta con ese nombre de usuario");
        }
        if (usuarios.findByEmail(email).isPresent()) {
            throw new IllegalArgumentException("Ya existe una cuenta con ese correo");
        }
        Rol rol = rol(datos.rolId());

        Usuario u = new Usuario();
        u.setNombre(nombre);
        u.setUsuario(usuario);
        u.setEmail(email);
        u.setTelefono(Celular.validar(datos.telefono()));
        u.setRol(rol);
        guardarClave(u, datos.password());
        u.setActivo(true);
        return aDTO(usuarios.save(u));
    }

    /**
     * @param yoId id de quien hace el cambio: no puede desactivarse a sí
     *             mismo ni dejar el sistema sin administrador.
     * @return null si la cuenta no existe.
     */
    @Transactional
    public UsuarioDTO editar(Long id, UsuarioGuardarDTO datos, Long yoId) {
        Usuario u = usuarios.bloquear(id).orElse(null);
        if (u == null) return null;

        String nombre = texto(datos.nombre());
        String usuario = texto(datos.usuario());
        String email = texto(datos.email());

        usuarios.findByUsuario(usuario)
                .filter(duplicado -> !duplicado.getId().equals(id))
                .ifPresent(x -> { throw new IllegalArgumentException("Ya existe una cuenta con ese nombre de usuario"); });
        usuarios.findByEmail(email)
                .filter(duplicado -> !duplicado.getId().equals(id))
                .ifPresent(x -> { throw new IllegalArgumentException("Ya existe una cuenta con ese correo"); });

        boolean eraAdmin = esAdmin(u);
        Rol nuevoRol = rol(datos.rolId());

        // se comprueba ANTES de tocar nada: la cuenta sigue con su rol y
        // su estado actuales, que son los que miden las protecciones
        boolean dejaDeSerAdmin = eraAdmin && !"administrador".equals(nuevoRol.getNombre());
        boolean quedaInactiva = datos.activo() != null ? !datos.activo() : !Boolean.TRUE.equals(u.getActivo());
        if (quedaInactiva || dejaDeSerAdmin) validarSalida(u, yoId);

        u.setNombre(nombre);
        u.setUsuario(usuario);
        u.setEmail(email);
        u.setTelefono(Celular.validar(datos.telefono()));
        u.setRol(nuevoRol);
        if (!esCliente(u)) u.setClaveCifrada(null);

        // contraseña en blanco o ausente → se conserva la que hay
        if (datos.password() != null && !datos.password().isBlank()) {
            if (datos.password().length() < 6) {
                throw new IllegalArgumentException("La contraseña debe tener al menos 6 caracteres");
            }
            guardarClave(u, datos.password());
        }

        if (datos.activo() != null) u.setActivo(datos.activo());
        return aDTO(usuarios.save(u));
    }

    @Transactional(readOnly = true)
    public Map<String, String> claveCliente(long id) {
        Usuario u = cliente(id);
        return Map.of("usuario", u.getUsuario(), "clave", claves.ver(u.getClaveCifrada()));
    }

    @Transactional
    public Map<String, String> cambiarClaveCliente(long id, String solicitada) {
        Usuario u = usuarios.bloquear(id).filter(UsuariosService::esCliente)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró esa cuenta cliente"));
        String clave = solicitada == null || solicitada.isBlank() ? claves.generar() : solicitada;
        guardarClave(u, clave);
        return Map.of("usuario", u.getUsuario(), "clave", clave);
    }

    /** La propia cuenta: nombre, correo y celular. Cambiar el correo (con el que se entra) pide la contraseña. */
    @Transactional
    public Usuario cambiarMiContacto(Long id, String nombreNuevo, String correo, String numero, String clave) {
        Usuario u = usuarios.bloquear(id).orElseThrow();
        String nombre = nombreNuevo == null || nombreNuevo.isBlank() ? u.getNombre() : nombreNuevo.strip().replaceAll("\\s+", " ");
        if (nombre.length() < 3 || nombre.length() > 100) throw new IllegalArgumentException("Escribe tu nombre completo (3 a 100 letras)");
        String email = texto(correo);
        String telefono = texto(numero);
        if (!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+") || email.length() > 150) {
            throw new IllegalArgumentException("El correo no es válido");
        }
        Celular.validar(telefono);
        if (!email.equals(u.getEmail())) {
            // el correo sirve para entrar: cambiarlo pide la contraseña
            comprobar(u, clave);
            usuarios.findByEmail(email).filter(otro -> !otro.getId().equals(id)).ifPresent(x -> {
                throw new IllegalArgumentException("Ya existe una cuenta con ese correo");
            });
        }
        u.setNombre(nombre);
        u.setEmail(email);
        u.setTelefono(telefono);
        usuarios.saveAndFlush(u);
        // la ficha del cliente guarda los mismos datos de contacto
        usuarios.actualizarFicha(id, nombre, email, telefono);
        return usuarios.findById(id).orElseThrow();
    }

    @Transactional
    public void cambiarMiClave(Long id, String actual, String nueva) {
        Usuario u = usuarios.bloquear(id).orElseThrow();
        comprobar(u, actual);
        if (nueva == null || nueva.length() < 8) {
            throw new IllegalArgumentException("La contraseña nueva debe tener al menos 8 caracteres");
        }
        if (nueva.equals(actual)) throw new IllegalArgumentException("La contraseña nueva es igual a la actual");
        guardarClave(u, nueva);
    }

    private void comprobar(Usuario u, String clave) {
        if (clave == null || !encoder.matches(clave, u.getPassword())) {
            throw new IllegalArgumentException("Tu contraseña actual no es correcta");
        }
    }

    private Usuario cliente(long id) {
        return usuarios.findById(id).filter(UsuariosService::esCliente)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró esa cuenta cliente"));
    }

    private void guardarClave(Usuario u, String clave) {
        if (clave.length() < 6 || clave.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("La clave debe tener al menos 6 caracteres y no superar 72 bytes");
        }
        u.setPassword(encoder.encode(clave));
        u.setClaveCifrada(esCliente(u) ? claves.cifrar(clave) : null);
    }

    private static boolean esCliente(Usuario u) {
        return u.getRol() != null && "cliente".equals(u.getRol().getNombre());
    }

    /** Baja lógica: la fila se queda con `activo = 0`. */
    @Transactional
    public boolean baja(Long id, Long yoId) {
        Usuario u = usuarios.findById(id).orElse(null);
        if (u == null) return false;
        validarSalida(u, yoId);
        u.setActivo(false);
        usuarios.save(u);
        return true;
    }

    // ── comprobaciones ──────────────────────────────────────
    /**
     * Quien sale del sistema (baja o cambio de rol) no puede ser la propia
     * cuenta que está firmando, ni el último administrador activo.
     */
    private void validarSalida(Usuario u, Long yoId) {
        if (yoId != null && u.getId().equals(yoId)) {
            throw new IllegalArgumentException("No puedes desactivar tu propia cuenta");
        }
        if (!Boolean.TRUE.equals(u.getActivo()) || !esAdmin(u)) return;

        boolean quedaOtro = false;
        for (Usuario o : usuarios.findAll()) {
            if (!o.getId().equals(u.getId()) && esAdmin(o) && Boolean.TRUE.equals(o.getActivo())) {
                quedaOtro = true;
                break;
            }
        }
        if (!quedaOtro) {
            throw new IllegalArgumentException("Debe quedar al menos un administrador activo");
        }
    }

    private Rol rol(Long rolId) {
        return roles.findById(rolId.intValue())
                .orElseThrow(() -> new IllegalArgumentException("El rol elegido no existe"));
    }

    private static boolean esAdmin(Usuario u) {
        return u.getRol() != null && "administrador".equals(u.getRol().getNombre());
    }

    private static String texto(String v) {
        return v == null ? "" : v.trim();
    }

    private static boolean contiene(String valor, String q) {
        return valor != null && valor.toLowerCase(Locale.ROOT).contains(q);
    }

    private static UsuarioDTO aDTO(Usuario u) {
        Rol r = u.getRol();
        return new UsuarioDTO(
                u.getId(),
                u.getNombre(),
                u.getUsuario(),
                u.getEmail(),
                u.getTelefono(),
                r == null ? null : r.getId().longValue(),
                r == null ? null : r.getNombre(),
                r == null ? null : r.getDescripcion(),
                u.getActivo(),
                u.getCreadoEn());
    }
}
