package pe.fotoarte.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.fotoarte.dto.HorarioDTO;
import pe.fotoarte.dto.SesionDTO;
import pe.fotoarte.dto.SesionGuardarDTO;
import pe.fotoarte.dto.PersonalDTO;
import pe.fotoarte.dto.SugerenciaDTO;
import pe.fotoarte.model.*;
import pe.fotoarte.repository.SesionRepository;
import pe.fotoarte.repository.ClienteRepository;
import pe.fotoarte.repository.ConfiguracionRepository;
import pe.fotoarte.repository.UsuarioRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * CRONOGRAMA — la agenda del estudio (sub-fase D).
 *
 *  · Horario completo: `inicio` y `fin`; sin la hora final no se puede
 *    detectar un solape con otra Sesión del mismo fotógrafo.
 *  · Todo se valida AQUÍ, en el servidor: horario, destino, enlace de
 *    Meet y choques de agenda. La interfaz sólo pinta.
 *  · El CHOQUE de horario es un AVISO, no un muro: devuelve 409 con el
 *    motivo y sólo se guarda si el usuario lo confirma
 *    (`confirmarChoque = true`).
 *  · `duracion()` sugiere la hora de fin a partir de las personas
 *    (Meet 40 × 4,5 min = 3 h · Toma 10 × 6 min = 1 h); la propone la
 *    interfaz, pero manda lo que escriba el usuario.
 *  · `modificada` se enciende al editar o cancelar: el camarógrafo ve el
 *    aviso en su agenda aunque no pueda gestionar sesiones.
 *  · Reprogramar crea una SESIÓN NUEVA que apunta a la antigua
 *    (`sesion_origen_id`) y deja la antigua en REPROGRAMADA.
 *  · El rol `cliente` sólo ve las sesiones de su propia ficha
 *    (`clientes.usuario_id`); si su ficha no está enlazada, no ve nada.
 *  · No maneja ningún importe: es un módulo seguro para el camarógrafo.
 */
@Service
public class SesionesService {

    private final SesionRepository sesiones;
    private final ClienteRepository clientes;
    private final UsuarioRepository usuarios;
    private final ConfiguracionRepository configuraciones;

    public SesionesService(SesionRepository sesiones, ClienteRepository clientes,
                        UsuarioRepository usuarios, ConfiguracionRepository configuraciones) {
        this.sesiones = sesiones;
        this.clientes = clientes;
        this.usuarios = usuarios;
        this.configuraciones = configuraciones;
    }

    // ── lectura ─────────────────────────────────────────────

    /**
     * Agenda filtrada. `desde`/`hasta` son fechas «AAAA-MM-DD» opcionales;
     * `estado` y `clienteId` también. Quien sólo tiene `sesiones.ver` sin
     * ficha propia (rol cliente) recibe la lista vacía, nunca la ajena.
     */
    @Transactional(readOnly = true)
    public List<SesionDTO> listar(String desde, String hasta, String estado,
                                Long clienteId, Usuario yo) {
        LocalDateTime d = desde == null || desde.isBlank() ? null : aInstante(desde, true);
        LocalDateTime h = hasta == null || hasta.isBlank() ? null : aInstante(hasta, false);

        List<Sesion> lista = (d == null && h == null)
                ? sesiones.findAllByOrderByInicioAsc()
                : sesiones.findByInicioGreaterThanEqualAndInicioLessThanEqual(
                        d == null ? LocalDateTime.of(2000, 1, 1, 0, 0) : d,
                        h == null ? LocalDateTime.of(2100, 1, 1, 0, 0) : h);

        EstadoSesion e = null;
        if (estado != null && !estado.isBlank()) {
            try {
                e = EstadoSesion.valueOf(estado.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Estado de Sesión no reconocido");
            }
        }

        List<SesionDTO> out = new ArrayList<>();
        for (Sesion c : lista) {
            if (e != null && c.getEstado() != e) continue;
            if (clienteId != null && !clienteId.equals(c.getCliente().getId())) continue;
            if (!puedeVer(c, yo)) continue;
            out.add(aDTO(c));
        }
        out.sort((a, b) -> comparaInstantes(a.inicio(), b.inicio()));
        return out;
    }

    /**
     * «Ver sesiones»: lo que hay pendiente con los clientes.
     *
     *  · Sin fecha  → las que nacieron de una venta y el cliente todavía
     *                 no confirmó el día (`inicio` NULL).
     *  · Con fecha  → las PENDIENTE o CONFIRMADA, es decir, por completar.
     *
     * Canceladas, reprogramadas y completadas no salen: ya no están pendientes.
     */
    @Transactional(readOnly = true)
    public List<SesionDTO> pendientes(Usuario yo) {
        List<Sesion> lista = sesiones.findByEstadoInOrderByInicioAsc(
                java.util.List.of(EstadoSesion.PENDIENTE, EstadoSesion.CONFIRMADA));

        List<SesionDTO> out = new ArrayList<>();
        for (Sesion c : lista) {
            if (!puedeVer(c, yo)) continue;
            out.add(aDTO(c));
        }
        // sin fecha primero (lo que urge programar), después por orden de día
        out.sort((a, b) -> comparaInstantes(a.inicio(), b.inicio()));
        return out;
    }

    /**
     * Cambia sólo la FECHA y/o el HORARIO de una sesión («Ver sesiones»).
     * Sirve también para las que no tenían fecha: es la forma de
     * programarlas para que salgan en el calendario.
     */
    @Transactional
    public SesionDTO cambiarHorario(Long id, HorarioDTO d, Usuario yo) {
        Sesion c = sesiones.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Sesión no encontrada"));
        if (!puedeVer(c, yo)) {
            throw new NoSuchElementException("Sesión no encontrada");
        }
        if (c.getEstado() == EstadoSesion.COMPLETADA) {
            throw new IllegalArgumentException("Una sesión completada no se puede reprogramar");
        }

        LocalDateTime actualInicio = c.getInicio();
        LocalDateTime actualFin = c.getFin();
        long duracionMin = (actualInicio != null && actualFin != null)
                ? Math.max(1, java.time.Duration.between(actualInicio, actualFin).toMinutes())
                : 60;

        LocalDate fecha;
        if (d.fecha() != null && !d.fecha().isBlank()) {
            try {
                fecha = LocalDate.parse(d.fecha().trim());
            } catch (RuntimeException e) {
                throw new IllegalArgumentException("Fecha no válida: usa AAAA-MM-DD");
            }
        } else if (actualInicio != null) {
            fecha = actualInicio.toLocalDate();
        } else {
            throw new IllegalArgumentException("Indica la fecha de la sesión");
        }

        LocalTime horaInicio;
        if (d.inicio() != null && !d.inicio().isBlank()) {
            horaInicio = aHora(d.inicio());
        } else {
            horaInicio = actualInicio == null ? LocalTime.of(10, 0) : actualInicio.toLocalTime();
        }

        LocalDateTime inicio = fecha.atTime(horaInicio);
        LocalDateTime fin;
        if (d.fin() != null && !d.fin().isBlank()) {
            fin = fecha.atTime(aHora(d.fin()));
        } else {
            fin = inicio.plusMinutes(duracionMin);
        }
        if (!fin.isAfter(inicio)) {
            throw new IllegalArgumentException("La hora final debe ser posterior a la inicial");
        }

        // CHOQUE con el mismo fotógrafo: mismo aviso que al crear (409).
        if (c.getFotografo() != null
                && !sesiones.solapesDelFotografo(c.getFotografo().getId(), inicio, fin.plusMinutes(c.getRegresoMinutos()), id).isEmpty()) {
            throw new HorarioOcupadoException("Ese horario ya está ocupado para ese fotógrafo");
        }

        c.setInicio(inicio);
        c.setFin(fin);
        c.setModificada(true);              // aviso visible en la agenda
        return aDTO(sesiones.save(c));
    }

    /** Detalle de una Sesión; null si no existe o no le corresponde verla. */
    @Transactional(readOnly = true)
    public SesionDTO ver(Long id, Usuario yo) {
        Sesion c = sesiones.findById(id).orElse(null);
        if (c == null || !puedeVer(c, yo)) return null;
        return aDTO(c);
    }

    /** Personal que puede atender sesiones (desplegable del formulario). */
    @Transactional(readOnly = true)
    public List<PersonalDTO> personal() {
        return usuarios.findAll().stream()
                .filter(u -> Boolean.TRUE.equals(u.getActivo()))
                .filter(u -> u.getRol() != null && !"cliente".equals(u.getRol().getNombre()))
                .sorted((a, b) -> a.getNombre().compareToIgnoreCase(b.getNombre()))
                .map(u -> new PersonalDTO(u.getId(), u.getNombre(), u.getRol().getNombre()))
                .toList();
    }

    /**
     * DURACIÓN SUGERIDA para la hora de fin (la propone la interfaz y el
     * usuario la puede cambiar):
     *
     *   minutos = base + (personas - 1) x extra
     *
     *   base  = minutos_toma (60 min en el local) o minutos_meet (45 min
     *           por videollamada); la ficha del cliente manda si la trae
     *   extra = minutos_extra (15 min por cada persona adicional)
     *
     *   1 persona en el local ->  60 min  ·  6 -> 135 min
     *   1 persona online      ->  45 min
     *
     * Sólo una propuesta: lo que escriba el usuario manda.
     */
    @Transactional(readOnly = true)
    public SugerenciaDTO duracion(Long clienteId, Integer personas,
                                  DestinoSesion destino, LocalDateTime inicio) {
        if (inicio == null) {
            throw new IllegalArgumentException("Indica la fecha y hora de inicio");
        }
        DestinoSesion d = destino == null ? DestinoSesion.ESTUDIO : destino;
        int n = personas == null || personas < 1 ? 1 : personas;
        int minutos = minutosBase(clienteId, d) + Math.max(0, n - 1) * minutosExtra();
        if (minutos < 15) minutos = 15;          // nada de sesiones de cuatro minutos
        return new SugerenciaDTO(inicio.plusMinutes(minutos), minutos);
    }

    /** Minutos BASE de la sesión (una persona): manda la ficha del cliente. */
    private int minutosBase(Long clienteId, DestinoSesion destino) {
        boolean online = destino == DestinoSesion.ONLINE;
        if (clienteId != null) {
            Cliente cl = clientes.findById(clienteId).orElse(null);
            if (cl != null) {
                BigDecimal propio = online
                        ? cl.getMinutosMeetAlumno()
                        : (cl.getMinutosTomaAlumno() == null
                            ? null : new BigDecimal(cl.getMinutosTomaAlumno()));
                if (propio != null && propio.signum() > 0) {
                    return propio.setScale(0, RoundingMode.CEILING).intValue();
                }
            }
        }
        return entero(online ? "minutos_meet" : "minutos_toma", online ? 45 : 60);
    }

    /** Minutos que se suman por cada persona ADICIONAL (`minutos_extra`). */
    private int minutosExtra() {
        return entero("minutos_extra", 15);
    }

    /** Configuración global numérica, con el valor por defecto si no está. */
    private int entero(String clave, int porDefecto) {
        return configuraciones.findByClave(clave)
                .map(Configuracion::getValor)
                .map(v -> {
                    try {
                        return new BigDecimal(v.trim());
                    } catch (Exception e) {
                        return null;
                    }
                })
                .filter(v -> v != null && v.signum() > 0)
                .map(v -> v.setScale(0, RoundingMode.CEILING).intValue())
                .orElse(porDefecto);
    }

    // ── escritura ───────────────────────────────────────────

    @Transactional
    public SesionDTO crear(SesionGuardarDTO d, Usuario yo) {
        Sesion c = new Sesion();
        aplicar(c, d, null);
        if (yo != null) c.setCreadoPor(yo.getId());
        return aDTO(sesiones.save(c));
    }

    @Transactional
    public SesionDTO editar(Long id, SesionGuardarDTO d) {
        Sesion c = sesiones.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Sesión no encontrada"));
        aplicar(c, d, id);
        c.setModificada(true);          // aviso visible en la agenda
        return aDTO(sesiones.save(c));
    }

    /** Cambiar el estado (confirmar, completar, cancelar…). */
    @Transactional
    public SesionDTO cambiarEstado(Long id, String estado) {
        Sesion c = sesiones.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Sesión no encontrada"));
        if (estado == null || estado.isBlank()) {
            throw new IllegalArgumentException("Indica el nuevo estado");
        }
        EstadoSesion nuevo;
        try {
            nuevo = EstadoSesion.valueOf(estado.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Estado de Sesión no reconocido");
        }
        c.setEstado(nuevo);
        // cancelar es una modificación que el camarógrafo debe ver venir;
        // confirmar o completar es el curso normal de la agenda
        if (nuevo == EstadoSesion.CANCELADA) c.setModificada(true);
        return aDTO(sesiones.save(c));
    }

    /**
     * Reprogramar: nace una Sesión NUEVA con el horario nuevo y
     * `sesion_origen_id` apuntando a la de origen, que pasa a REPROGRAMADA.
     * Si en el cuerpo no se indica algo (cliente, asunto, destino…), se
     * conserva el de la Sesión original.
     */
    @Transactional
    public SesionDTO reprogramar(Long id, SesionGuardarDTO d, Usuario yo) {
        Sesion original = sesiones.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Sesión no encontrada"));
        if (original.getEstado() == EstadoSesion.COMPLETADA) {
            throw new IllegalArgumentException("Una sesión completada no se puede reprogramar");
        }

        // lo que no venga en el cuerpo se hereda de la Sesión original
        Long fotografoId = d.fotografoId() != null ? d.fotografoId()
                : (original.getFotografo() == null ? null : original.getFotografo().getId());

        SesionGuardarDTO datos = new SesionGuardarDTO(
                d.clienteId() == null ? original.getCliente().getId() : d.clienteId(),
                fotografoId,
                d.asunto() == null || d.asunto().isBlank() ? original.getAsunto() : d.asunto(),
                d.personas() != null ? d.personas() : original.getPersonas(),
                d.inicio() == null ? original.getInicio() : d.inicio(),
                d.fin() == null ? original.getFin() : d.fin(),
                d.destino() == null ? original.getDestino() : d.destino(),
                d.tipo() != null ? d.tipo() : original.getTipo(),
                d.enlaceMeet() == null ? original.getEnlaceMeet() : d.enlaceMeet(),
                EstadoSesion.PENDIENTE,
                d.notas() == null ? original.getNotas() : d.notas(),
                d.confirmarChoque());

        Sesion nueva = new Sesion();
        nueva.setLugar(original.getLugar());
        nueva.setRegresoMinutos(original.getRegresoMinutos());
        nueva.setViaticos(original.getViaticos());
        aplicar(nueva, datos, id);
        nueva.setSesionOrigen(original);
        if (yo != null) nueva.setCreadoPor(yo.getId());

        original.setEstado(EstadoSesion.REPROGRAMADA);
        original.setModificada(true);      // el camarógrafo ve que se movió
        sesiones.save(original);
        return aDTO(sesiones.save(nueva));
    }

    /** Baja física. Una sesión COMPLETADA no se borra: es histórico. */
    @Transactional
    public void eliminar(Long id) {
        Sesion c = sesiones.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Sesión no encontrada"));
        if (c.getEstado() == EstadoSesion.COMPLETADA) {
            throw new IllegalArgumentException(
                    "Una sesión completada no se puede borrar: cancela en su lugar");
        }
        if (sesiones.contarFotos(id) > 0) {
            throw new IllegalArgumentException("La sesión ya tiene fotos: cancélala en lugar de borrarla");
        }
        sesiones.delete(c);
    }

    // ── internos ────────────────────────────────────────────

    /** Validación + carga de campos. `excluida` evita chocar consigo misma. */
    private void aplicar(Sesion c, SesionGuardarDTO d, Long excluida) {
        if (d.clienteId() == null) throw new IllegalArgumentException("Indica el cliente");
        Cliente cl = clientes.findById(d.clienteId()).orElse(null);
        if (cl == null || !Boolean.TRUE.equals(cl.getActivo())) {
            throw new IllegalArgumentException("Cliente no encontrado");
        }

        Usuario fotografo = null;
        if (d.fotografoId() != null) {
            fotografo = usuarios.findById(d.fotografoId()).orElse(null);
            if (fotografo == null || !Boolean.TRUE.equals(fotografo.getActivo())) {
                throw new IllegalArgumentException("Fotógrafo no encontrado");
            }
        }

        String asunto = d.asunto() == null ? "" : d.asunto().trim();
        if (asunto.isEmpty()) throw new IllegalArgumentException("Indica el asunto de la Sesión");

        if (d.personas() != null && d.personas() < 1) {
            throw new IllegalArgumentException("El número de personas no puede ser 0");
        }

        if (d.inicio() == null || d.fin() == null) {
            throw new IllegalArgumentException("Indica la fecha y la hora de la Sesión");
        }
        if (!d.fin().isAfter(d.inicio())) {
            throw new IllegalArgumentException("La hora final debe ser posterior a la inicial");
        }

        DestinoSesion destino = d.destino();
        if (destino == null) throw new IllegalArgumentException("Indica el destino de la sesión");

        String enlace = d.enlaceMeet() == null || d.enlaceMeet().isBlank()
                ? null : d.enlaceMeet().trim();
        if (destino == DestinoSesion.ONLINE && enlace == null) {
            throw new IllegalArgumentException("La Sesión en línea necesita el enlace de Meet");
        }

        // CHOQUE de agenda con el mismo fotógrafo: es un AVISO, no un muro.
        // Si el usuario todavía no lo ha confirmado, el servidor contesta
        // 409 con el motivo; cuando lo confirma (confirmarChoque = true)
        // guarda igual, porque es él quien decide.
        if (fotografo != null
                && !Boolean.TRUE.equals(d.confirmarChoque())
                && !sesiones.solapesDelFotografo(
                    fotografo.getId(), d.inicio(), d.fin().plusMinutes(c.getRegresoMinutos()), excluida).isEmpty()) {
            throw new HorarioOcupadoException(
                    "Ese horario ya está ocupado para ese fotógrafo");
        }

        c.setCliente(cl);
        c.setFotografo(fotografo);
        c.setAsunto(asunto);
        c.setPersonas(d.personas());
        c.setInicio(d.inicio());
        c.setFin(d.fin());
        if (!"FUERA".equals(c.getLugar())) {
            c.setLugar(destino == DestinoSesion.DOMICILIO ? "CIUDAD" : "ESTUDIO");
        }
        c.setDestino(destino);
        c.setEnlaceMeet(enlace);
        c.setNotas(d.notas() == null || d.notas().isBlank() ? null : d.notas().trim());
        // el estado sólo cambia si lo traen puesto (o si es una Sesión nueva)
        if (d.estado() != null) c.setEstado(d.estado());
        else if (c.getEstado() == null) c.setEstado(EstadoSesion.PENDIENTE);
        // color de la barra: TOMA es el que ya trae la entidad
        if (d.tipo() != null) c.setTipo(d.tipo());
        else if (c.getTipo() == null) c.setTipo(TipoSesion.TOMA);
    }

    /** ¿Puede este usuario ver esta Sesión? El rol cliente sólo ve lo suyo. */
    private boolean puedeVer(Sesion c, Usuario yo) {
        if (yo == null || yo.getRol() == null) return false;
        if (yo.soloSesionesAsignadas()) {
            return c.getFotografo() != null && yo.getId().equals(c.getFotografo().getId());
        }
        if (!"cliente".equals(yo.getRol().getNombre())) return true;
        Long enlace = c.getCliente().getUsuarioId();
        return enlace != null && enlace.equals(yo.getId());
    }

    /** Orden para las listas: las SESIONES SIN FECHA van primero. */
    private static int comparaInstantes(LocalDateTime a, LocalDateTime b) {
        if (a == null && b == null) return 0;
        if (a == null) return -1;
        if (b == null) return 1;
        return a.compareTo(b);
    }

    /** "14:30" / "14:30:00" / "2:5" → LocalTime (24 h). */
    private static LocalTime aHora(String texto) {
        if (texto == null || texto.isBlank()) {
            throw new IllegalArgumentException("Indica la hora (HH:mm)");
        }
        String t = texto.trim();
        try {
            return LocalTime.parse(t);
        } catch (RuntimeException ignorada) { }
        try {
            return LocalTime.parse(t, java.time.format.DateTimeFormatter.ofPattern("H:mm"));
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Hora no válida (usa HH:mm): " + texto);
        }
    }

    /** «AAAA-MM-DD» → inicio (o fin) de ese día. */
    private static LocalDateTime aInstante(String texto, boolean esInicio) {
        try {
            LocalDate f = LocalDate.parse(texto.trim());
            return esInicio ? f.atStartOfDay() : f.atTime(23, 59, 59);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Fecha no válida: usa AAAA-MM-DD");
        }
    }

    private SesionDTO aDTO(Sesion c) {
        return new SesionDTO(
                c.getId(),
                c.getCodigo(),
                c.getCliente().getId(),
                c.getCliente().getNombre(),
                c.getFotografo() == null ? null : c.getFotografo().getId(),
                c.getFotografo() == null ? null : c.getFotografo().getNombre(),
                c.getAsunto(),
                c.getPersonas(),
                c.getInicio(),
                c.getFin(),
                c.getEstado(),
                Boolean.TRUE.equals(c.getModificada()),
                c.getDestino(),
                c.getTipo() == null ? TipoSesion.TOMA : c.getTipo(),
                c.getEnlaceMeet(),
                c.getSesionOrigen() == null ? null : c.getSesionOrigen().getId(),
                c.getNotas(),
                c.getCreadoEn(),
                c.getVentaId(),
                c.getLugar(),
                c.getRegresoMinutos());
    }
}
