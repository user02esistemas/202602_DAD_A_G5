import { useEffect, useState } from 'react'

/**
 * Pantalla de carga al ENTRAR AL SISTEMA, justo después de iniciar sesión
 * (adaptada del SplashScreen de un kit de interfaz externo, MIT): el logo en un anillo dorado
 * que se dibuja, el nombre, el lema y una barra de carga.
 * Nunca sale en la web pública. Con «reducir movimiento» del sistema no se anima.
 */
const DURACION = 1700
const EVENTO = 'fotoarte-entrando'

/** Se llama al iniciar sesión con éxito. */
export const mostrarCarga = () => window.dispatchEvent(new Event(EVENTO))

export default function PantallaCarga() {
  const [fase, setFase] = useState('fuera')
  useEffect(() => {
    const abrir = () => setFase('dentro')
    window.addEventListener(EVENTO, abrir)
    return () => window.removeEventListener(EVENTO, abrir)
  }, [])
  useEffect(() => {
    if (fase === 'fuera') return undefined
    // dentro → (se ve) → saliendo → (se desvanece) → fuera
    const espera = fase === 'saliendo' ? 450
      : window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 600 : DURACION
    const t = setTimeout(() => setFase(fase === 'dentro' ? 'saliendo' : 'fuera'), espera)
    return () => clearTimeout(t)
  }, [fase])
  if (fase === 'fuera') return null
  return (
    <div className={'carga' + (fase === 'saliendo' ? ' saliendo' : '')} role="status" aria-live="polite" aria-label="Entrando a Foto Arte Piñin"
      style={{ '--carga-ms': `${DURACION - 200}ms` }}>
      <div className="carga-logo">
        <svg viewBox="0 0 128 128" aria-hidden="true">
          <circle cx="64" cy="64" r="60" fill="none" stroke="#2a2618" strokeWidth="2" />
          <circle className="carga-anillo" cx="64" cy="64" r="60" fill="none" stroke="url(#carga-oro)" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 64 64)" />
          <defs><linearGradient id="carga-oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3dc8a" /><stop offset="1" stopColor="#b8892a" /></linearGradient></defs>
        </svg>
        <img className="carga-centro" src="/logo-sin-letras.svg" alt="" />
      </div>
      <p className="carga-nombre">Foto Arte Piñin</p>
      <p className="carga-lema">Momentos que perduran</p>
      <div className="carga-barra"><i /></div>
    </div>
  )
}
