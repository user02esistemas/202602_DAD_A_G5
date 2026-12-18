package pe.fotoarte.model;

/**
 * Qué clase de sesión es una Sesión — define el COLOR en el calendario.
 *
 *  TOMA        sesión de fotografía: el color por defecto.
 *  SALIDA      sesión fuera del estudio (colegio, domicilio, campo):
 *              barra AMARILLA, y si ocupa varios días es UNA sola barra
 *              continua de un extremo a otro del trayecto.
 *  SELECCION   selección de fotos / Meet con el cliente: barra NARANJA.
 *  TENTATIVA   aún sin cerrar: mismo color por defecto pero con el
 *              BORDE PUNTEADO para no confundirla con una confirmada.
 */
public enum TipoSesion {
    TOMA,
    SALIDA,
    SELECCION,
    TENTATIVA
}
