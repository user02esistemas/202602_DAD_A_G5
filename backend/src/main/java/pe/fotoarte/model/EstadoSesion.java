package pe.fotoarte.model;

/**
 * Estado de una Sesión de la agenda.
 *
 *  PENDIENTE    creada, aún sin confirmar con el cliente.
 *  CONFIRMADA   el cliente aceptó fecha y hora.
 *  COMPLETADA   la sesión se produjo (ya no se borra, se conserva el histórico).
 *  CANCELADA    no se hará.
 *  REPROGRAMADA sustituida por otra Sesión con `sesion_origen_id` apuntando aquí.
 */
public enum EstadoSesion {
    PENDIENTE,
    CONFIRMADA,
    COMPLETADA,
    CANCELADA,
    REPROGRAMADA
}
