package pe.fotoarte.model;

/**
 * Dónde se hace la sesión fotográfica.
 *
 *  ESTUDIO   en el local del estudio («En nuestro local»).
 *  DOMICILIO fuera del local: lugar elegido por el cliente
 *            («Fuera del local (a convenir)»): playa, colegio, casa…
 *  ONLINE    por videollamada → exige `enlace_meet`
 *            (lo comprueba el servidor, no la interfaz).
 */
public enum DestinoSesion {
    ESTUDIO,
    DOMICILIO,
    ONLINE
}
