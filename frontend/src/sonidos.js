/**
 * Sonidos de FotoArte (traídos de un kit de interfaz externo, licencia MIT).
 * Suenan al registrar un cobro, en los avisos de error y de éxito y cuando
 * llega una notificación. Cada quien los apaga o sube el volumen en Mi perfil.
 */
const ARCHIVOS = { error: 'error', exito: 'exito', caja: 'caja', notificacion: 'notificacion' }
const CLAVE = 'fotoarte_sonidos'

function leer() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) || '{}')
    return { activos: p.activos !== false, volumen: typeof p.volumen === 'number' ? Math.min(1, Math.max(0, p.volumen)) : 0.6 }
  } catch { return { activos: true, volumen: 0.6 } }
}
let prefs = leer()
let ultimo = 0
// El sonido de cobro es solo de quien cobra en Caja (administrador, vendedor…)
let cobra = false
export const permitirCobro = (si) => { cobra = Boolean(si) }
export const puedeCobrar = () => cobra

export const preferenciasSonido = () => ({ ...prefs })
export function guardarSonido(cambios) {
  prefs = { ...prefs, ...cambios }
  try { localStorage.setItem(CLAVE, JSON.stringify(prefs)) } catch { /* sin almacenamiento */ }
}

/** sonar('caja') · dos sonidos seguidos (cobro + «Listo») no se pisan: suena solo el primero. */
export function sonar(nombre, { forzar = false } = {}) {
  if ((!prefs.activos && !forzar) || typeof Audio === 'undefined' || !ARCHIVOS[nombre]) return
  if (nombre === 'caja' && !cobra) return
  const ahora = Date.now()
  if (!forzar && ahora - ultimo < 700) return
  ultimo = ahora
  const audio = new Audio(`/sonidos/${ARCHIVOS[nombre]}.wav`)
  audio.volume = prefs.volumen
  audio.play().catch(() => {}) // el navegador lo bloquea si aún no se tocó la página
}
