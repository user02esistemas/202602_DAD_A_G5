package pe.fotoarte.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.model.Permiso;
import pe.fotoarte.model.Rol;
import pe.fotoarte.repository.PermisoRepository;
import pe.fotoarte.repository.RolRepository;
import pe.fotoarte.repository.UsuarioRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Roles: lectura, alta/edición/baja y matriz de permisos (`roles_permisos`).
 *
 * Los permisos se reemplazan ENTEROS con la lista que manda la interfaz:
 * hace falta la transacción porque la colección vive en la tabla
 * intermedia y se modifica con `clear()` + `addAll()`.
 */
@Service
public class RolesService {

    private final RolRepository roles;
    private final PermisoRepository permisos;
    private final UsuarioRepository usuarios;

    public RolesService(RolRepository roles, PermisoRepository permisos,
                        UsuarioRepository usuarios) {
        this.roles = roles;
        this.permisos = permisos;
        this.usuarios = usuarios;
    }

    @Transactional(readOnly = true)
    public List<Rol> listar() {
        return roles.findAll();
    }

    /** null si no existe. */
    @Transactional(readOnly = true)
    public Rol ver(Integer id) {
        return roles.findById(id).orElse(null);
    }

    /** Catálogo entero de permisos, ordenado por código. */
    @Transactional(readOnly = true)
    public List<Permiso> catalogoPermisos() {
        List<Permiso> lista = new ArrayList<>(permisos.findAll());
        lista.sort(Comparator.comparing(Permiso::getCodigo));
        return lista;
    }

    /**
     * Sustituye los permisos del rol por los códigos enviados.
     *
     * @return el rol guardado, o null si no existe.
     * @throws IllegalArgumentException si algún código no existe en la BD.
     */
    @Transactional
    public Rol guardarPermisos(Integer id, List<String> codigos) {
        Rol r = roles.findById(id).orElse(null);
        if (r == null) return null;

        Set<String> pedidos = new LinkedHashSet<>();
        if (codigos != null) {
            for (String c : codigos) {
                if (c != null && !c.isBlank()) pedidos.add(c.trim());
            }
        }

        List<Permiso> encontrados = pedidos.isEmpty()
                ? List.of()
                : permisos.findByCodigoIn(pedidos);
        if (encontrados.size() != pedidos.size()) {
            Set<String> conocidos = new LinkedHashSet<>();
            for (Permiso p : encontrados) conocidos.add(p.getCodigo());
            for (String c : pedidos) {
                if (!conocidos.contains(c)) {
                    throw new IllegalArgumentException("Permiso no reconocido: " + c);
                }
            }
        }

        r.getPermisos().clear();
        r.getPermisos().addAll(encontrados);
        return roles.save(r);
    }

    // ── alta, edición y baja del rol ───────────────────────

    /**
     * Alta de un rol nuevo (sus permisos, si vienen, se guardan a continuación).
     *
     * @throws IllegalArgumentException si el nombre está vacío, es demasiado
     *         largo o ya hay otro rol con ese nombre.
     */
    @Transactional
    public Rol crear(String nombre, String descripcion, List<String> codigos) {
        String n = nombreLimpio(nombre);
        if (roles.findByNombre(n).isPresent()) {
            throw new IllegalArgumentException("Ya existe un rol llamado «" + n + "»");
        }
        Rol r = roles.save(new Rol(n, textoLimpio(descripcion)));
        if (codigos == null || codigos.isEmpty()) return r;
        return guardarPermisos(r.getId(), codigos);
    }

    /**
     * Cambia el nombre y la descripción de un rol existente.
     *
     * @return el rol editado, o null si no existe.
     * @throws IllegalArgumentException si el nombre no es válido o lo usa ya otro rol.
     */
    @Transactional
    public Rol editar(Integer id, String nombre, String descripcion) {
        Rol r = roles.findById(id).orElse(null);
        if (r == null) return null;
        String n = nombreLimpio(nombre);
        Rol repetido = roles.findByNombre(n).orElse(null);
        if (repetido != null && !repetido.getId().equals(id)) {
            throw new IllegalArgumentException("Ya existe un rol llamado «" + n + "»");
        }
        r.setNombre(n);
        r.setDescripcion(textoLimpio(descripcion));
        return roles.save(r);
    }

    /**
     * Baja del rol: la BD borra en cascada sus permisos (`roles_permisos`).
     * Antes hay que comprobar con {@link #cuentasEnElRol} que ninguna
     * cuenta lo esté usando (`usuarios.rol_id` no permite el borrado).
     *
     * @return false si el rol no existe.
     */
    @Transactional
    public boolean borrar(Integer id) {
        if (!roles.existsById(id)) return false;
        roles.deleteById(id);
        return true;
    }

    /** Cuántas cuentas tienen este rol. */
    @Transactional(readOnly = true)
    public long cuentasEnElRol(Integer id) {
        return usuarios.countByRolId(id);
    }

    private static String nombreLimpio(String nombre) {
        String n = nombre == null ? "" : nombre.trim();
        if (n.isEmpty()) throw new IllegalArgumentException("El nombre del rol es obligatorio");
        if (n.length() > 50) {
            throw new IllegalArgumentException("El nombre del rol no puede pasar de 50 caracteres");
        }
        return n;
    }

    private static String textoLimpio(String descripcion) {
        String d = descripcion == null ? "" : descripcion.trim();
        if (d.isEmpty()) return null;
        return d.length() > 255 ? d.substring(0, 255) : d;
    }
}
