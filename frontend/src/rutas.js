/**
 * Rutas por hash + guard de acceso.
 *
 * El guard se ejecuta ANTES del primer render (lo llama main.jsx), de modo que
 * con sesión vigente nunca se pinta la pantalla pública y sin sesión nunca se
 * pinta el panel: la raíz cambia de hash con history.replaceState, que es
 * síncrono y no provoca parpadeo ni entrada nueva en el historial.
 *
 *   (vacío)      → portal público        (sólo sin sesión)
 *   #acceso      → pantalla de acceso     (sólo sin sesión)
 *   #panel/<id>  → panel del ERP          (sólo con sesión)
 *   #panel/<id>/<n>  → ficha n de esa sección
 *   #panel/catalogo/<submódulo>  → paquetes, servicios o productos
 */

const RUTA_PANEL = /^#panel\/([a-z-]+)(?:\/(\d+|V-\d+|paquetes|servicios|productos))?$/

export const CLAVE_SESION = 'fotoarte_sesion'

/** ¿El JWT guardado sigue vigente? («exp» en segundos) */
function tokenVigente(token) {
  if (!token || typeof token !== 'string' || token.split('.').length !== 3) {
    return false
  }
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const datos = JSON.parse(
      atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)),
    )
    return typeof datos.exp === 'number' && datos.exp * 1000 > Date.now()
  } catch {
    return false
  }
}

/** Devuelve la sesión sólo si es válida y el token no ha caducado. */
export function leerSesion() {
  try {
    const sesion = JSON.parse(localStorage.getItem(CLAVE_SESION))
    if (!sesion || !tokenVigente(sesion.token)) return null
    return sesion
  } catch {
    return null
  }
}

export function borrarSesion() {
  try {
    localStorage.removeItem(CLAVE_SESION)
  } catch {
    /* almacenamiento no disponible */
  }
}

export function leerRuta() {
  const h = window.location.hash
  if (h === '#acceso') return { pagina: 'login', seccion: 'inicio' }

  const m = RUTA_PANEL.exec(h)
  if (m) return { pagina: 'panel', seccion: m[1], detalle: m[2] || '' }

  return { pagina: 'inicio', seccion: 'inicio' }
}

/** Cambia el hash sin recargar ni crear entrada en el historial. */
export function fijarHash(hash) {
  history.replaceState(
    null,
    '',
    window.location.pathname + window.location.search + hash,
  )
}

/**
 * Guard de rutas: se llama antes de renderizar.
 *  · con sesión  → nunca el portal ni la pantalla de acceso
 *  · sin sesión  → nunca el panel (va al acceso)
 */
export function aplicarGuardDeRutas() {
  const guardado = (() => {
    try {
      return localStorage.getItem(CLAVE_SESION)
    } catch {
      return null
    }
  })()

  const sesion = leerSesion()

  // token caducado o corrupto: se destruye para que no vuelva a enganchar
  if (guardado && !sesion) borrarSesion()

  const hash = window.location.hash
  const enPanel = RUTA_PANEL.test(hash)

  if (sesion) {
    if (!enPanel) fijarHash('#panel/inicio')
  } else if (enPanel) {
    fijarHash('#acceso')
  }
}
