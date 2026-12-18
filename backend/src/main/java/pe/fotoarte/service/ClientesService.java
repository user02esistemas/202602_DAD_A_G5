package pe.fotoarte.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.dto.ClienteDTO;
import pe.fotoarte.dto.ClienteDocenteDTO;
import pe.fotoarte.dto.ClienteGradoDTO;
import pe.fotoarte.dto.ClienteGuardarDTO;
import pe.fotoarte.model.Cliente;
import pe.fotoarte.model.ClienteDocente;
import pe.fotoarte.model.ClienteGrado;
import pe.fotoarte.model.TipoCliente;
import pe.fotoarte.model.Usuario;
import pe.fotoarte.repository.ClienteRepository;
import pe.fotoarte.repository.UsuarioRepository;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Clientes: alta, edición, búsqueda por nombre y filtro por tipo.
 * No maneja ningún importe → es un módulo seguro para el camarógrafo.
 */
@Service
public class ClientesService {

    private final ClienteRepository clientes;
    private final UsuarioRepository usuarios;

    /**
     * Se usa sólo para forzar el orden de escritura al editar: los borrados
     * de los hijos (docentes y grados) tienen que salir ANTES que los
     * inserts nuevos, o la base revienta con la clave única
     * (cliente_id, grado, sección) si Hibernate inserta antes de borrar.
     */
    @PersistenceContext
    private EntityManager em;

    public ClientesService(ClienteRepository clientes, UsuarioRepository usuarios) {
        this.clientes = clientes;
        this.usuarios = usuarios;
    }

    /** Búsqueda combinada: texto (nombre) + tipo. Ambos opcionales. */
    @Transactional(readOnly = true)
    public List<ClienteDTO> buscar(String texto, TipoCliente tipo) {
        String t = (texto == null || texto.isBlank()) ? null : texto.trim();

        List<Cliente> lista;
        if (tipo != null && t != null && t.matches("\\d+")) {
            lista = clientes.findByActivoTrueAndTipoAndDocumentoNumero(tipo, t);
        } else if (tipo == null && t != null && t.matches("\\d+")) {
            lista = clientes.findByActivoTrueAndDocumentoNumero(t);
        } else if (tipo != null && t != null) {
            lista = clientes.findByActivoTrueAndTipoAndNombreContainingIgnoreCase(tipo, t);
        } else if (tipo != null) {
            lista = clientes.findByActivoTrueAndTipo(tipo);
        } else if (t != null) {
            lista = clientes.findByActivoTrueAndNombreContainingIgnoreCase(t);
        } else {
            lista = clientes.findByActivoTrue();
        }

        List<ClienteDTO> out = new ArrayList<>();
        for (Cliente c : lista) out.add(aDTO(c));
        return out;
    }

    /** Detalle de un cliente; null si no existe o está dado de baja. */
    @Transactional(readOnly = true)
    public ClienteDTO ver(Long id) {
        return clientes.findById(id)
                .filter(c -> Boolean.TRUE.equals(c.getActivo()))
                .map(this::aDTO)
                .orElse(null);
    }

    @Transactional
    public ClienteDTO crear(ClienteGuardarDTO datos) {
        validarDocumento(datos.documentoNumero(), null);
        validarNombre(datos.nombre(), null);
        Cliente c = new Cliente();
        aplicar(c, datos);
        return aDTO(clientes.save(c));
    }

    @Transactional
    public ClienteDTO editar(Long id, ClienteGuardarDTO datos) {
        Cliente c = clientes.findById(id).orElse(null);
        if (c == null || !Boolean.TRUE.equals(c.getActivo())) return null;

        validarDocumento(datos.documentoNumero(), id);
        validarNombre(datos.nombre(), id);
        aplicar(c, datos);
        return aDTO(clientes.save(c));
    }

    /** Baja lógica: se conserva el histórico. */
    @Transactional
    public boolean baja(Long id) {
        Cliente c = clientes.findById(id).orElse(null);
        if (c == null || !Boolean.TRUE.equals(c.getActivo())) return false;
        c.setActivo(false);
        clientes.save(c);
        return true;
    }

    // ── internos ────────────────────────────────────────────
    private void validarDocumento(String documento, Long propioId) {
        String numero = documento.replaceAll("\\s+", "");
        em.createNativeQuery("SELECT 1 FROM pg_advisory_xact_lock(17130, hashtext(:numero))")
                .setParameter("numero", numero).getSingleResult();
        if (clientes.buscarDocumentoActivo(numero).stream().anyMatch(c -> !c.getId().equals(propioId))) {
            throw new IllegalArgumentException("Ya existe un cliente con ese documento");
        }
    }

    private void validarNombre(String nombre, Long propioId) {
        String n = nombre == null ? "" : nombre.trim();
        boolean repetido = propioId == null
                ? clientes.existsByNombreIgnoreCaseAndActivoTrue(n)
                : clientes.existsByNombreIgnoreCaseAndActivoTrueAndIdNot(n, propioId);
        if (repetido) {
            throw new IllegalArgumentException("Ya existe un cliente con ese nombre");
        }
    }

    private void aplicar(Cliente c, ClienteGuardarDTO d) {
        c.setTipo(d.tipo());
        c.setDocumentoTipo(d.documentoTipo().trim().toUpperCase());
        c.setDocumentoNumero(d.documentoNumero().trim());
        c.setNombre(d.nombre().trim());
        c.setTelefono(Celular.validar(d.telefono()));
        c.setEmail(vacio(d.email()) ? null : d.email().trim());
        c.setNotas(vacio(d.notas()) ? null : d.notas().trim());
        c.setMinutosTomaAlumno(d.minutosTomaAlumno());
        c.setMinutosMeetAlumno(d.minutosMeetAlumno());

        // enlace con la cuenta del cliente (rol cliente):
        //   null → no se toca · 0 → se quita · número → se enlaza
        if (d.usuarioId() != null) {
            if (d.usuarioId() == 0L) {
                c.setUsuarioId(null);
            } else {
                Usuario u = usuarios.findById(d.usuarioId()).orElse(null);
                if (u == null || !Boolean.TRUE.equals(u.getActivo())
                        || u.getRol() == null || !"cliente".equals(u.getRol().getNombre())) {
                    throw new IllegalArgumentException(
                            "La cuenta de usuario no existe o no pertenece al rol cliente");
                }
                c.setUsuarioId(u.getId());
            }
        }

        // docentes y grados sólo aplican a los colegios
        c.limpiarHijas();
        // …y hay que vaciarlos ANTES en la base: si Hibernate inserta los
        // hijos nuevos antes de borrar los viejos, revienta la clave única
        // (cliente_id, grado, sección) y la edición acaba en 500.
        em.flush();

        if (d.tipo() != TipoCliente.INSTITUCION) return;

        if (d.docentes() != null) {
            for (ClienteDocenteDTO dto : d.docentes()) {
                if (dto == null || dto.nombre() == null || dto.nombre().isBlank()) continue;
                String contacto = dto.contacto() == null || dto.contacto().isBlank()
                        ? null : dto.contacto().trim();
                c.agregarDocente(new ClienteDocente(dto.nombre().trim(), contacto));
            }
        }

        if (d.grados() != null) {
            Set<String> vistos = new LinkedHashSet<>();
            for (ClienteGradoDTO dto : d.grados()) {
                if (dto == null || dto.grado() == null || dto.grado().isBlank()) continue;
                String seccion = dto.seccion() == null || dto.seccion().isBlank()
                        ? "A" : dto.seccion().trim();
                String llave = dto.grado().trim().toLowerCase() + "|" + seccion.toLowerCase();
                if (!vistos.add(llave)) continue;      // la clave única lo impediría
                c.agregarGrado(new ClienteGrado(dto.grado().trim(), seccion));
            }
        }
    }

    private static boolean vacio(String s) {
        return s == null || s.isBlank();
    }

    private ClienteDTO aDTO(Cliente c) {
        List<ClienteDocenteDTO> docentes = c.getDocentes().stream()
                .map(d -> new ClienteDocenteDTO(d.getId(), d.getNombre(), d.getContacto()))
                .toList();
        List<ClienteGradoDTO> grados = c.getGrados().stream()
                .map(g -> new ClienteGradoDTO(g.getId(), g.getGrado(), g.getSeccion()))
                .toList();

        return new ClienteDTO(
                c.getId(), c.getDocumentoTipo(), c.getDocumentoNumero(), c.getTipo(), c.getNombre(), c.getTelefono(), c.getEmail(), c.getNotas(),
                c.getMinutosTomaAlumno(), c.getMinutosMeetAlumno(),
                c.getUsuarioId(),
                docentes, grados, c.getCreadoEn());
    }
}
