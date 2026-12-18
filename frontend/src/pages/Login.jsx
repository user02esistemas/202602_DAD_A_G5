import Icono from '../components/Icono.jsx'
import Aviso from '../components/Aviso.jsx'
import { useState } from 'react'
import { enApp, useTecladoAbierto } from '../movil.js'
import { iniciarSesion } from '../api.js'
import Recuperar from '../components/Recuperar.jsx'

/**
 * Pantalla de acceso: usuario o correo + contraseña → token JWT.
 */
const ULTIMO_USUARIO = 'fotoarte_ultimo_usuario'

/**
 * Ofrece guardar el usuario y la contraseña en el gestor del navegador
 * (Google, Chrome, Edge…), así la próxima vez se llenan solos.
 * En el celular, el «Autocompletar» de Google hace lo mismo gracias a los
 * autoComplete="username" y "current-password" de los campos.
 */
function guardarEnNavegador(id, password, name) {
  try {
    if (window.PasswordCredential && navigator.credentials?.store) {
      navigator.credentials.store(new window.PasswordCredential({ id, password, name: name || id })).catch(() => {})
    }
  } catch { /* el navegador no lo admite */ }
}

export default function Login({ onEntrado, onVolver }) {
  const [usuario, setUsuario] = useState(() => { try { return localStorage.getItem(ULTIMO_USUARIO) || '' } catch { return '' } })
  const [recordar, setRecordar] = useState(true)
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [recuperando, setRecuperando] = useState(false)
  const [listo, setListo] = useState('')
  // en el celular: con el teclado abierto el formulario sube; al cerrarlo, baja
  const escribiendo = useTecladoAbierto()

  async function enviar(e) {
    e.preventDefault()
    setError('')
    setCargando(true)

    try {
      const datos = await iniciarSesion(usuario.trim(), password, recordar)
      try { localStorage.setItem(ULTIMO_USUARIO, usuario.trim()) } catch { /* sin almacenamiento */ }
      guardarEnNavegador(usuario.trim(), password, datos.nombre)
      onEntrado(datos)          // guarda la sesión y entra al panel
    } catch (e) {
      setError(e.message)
    } finally {
      setCargando(false)
    }
  }

  if (recuperando) {
    return (
      <div className={'acceso' + (escribiendo ? ' escribiendo' : '')}>
        {enApp() && <img className="acceso-logo" src="/logo-con-letras.svg" alt="Foto Arte" />}
        <Recuperar usuarioInicial={usuario}
          onVolver={(hecho) => { setRecuperando(false); setPassword(''); setListo(hecho ? 'Contraseña cambiada: ya puedes ingresar con la nueva.' : '') }} />
      </div>
    )
  }

  return (
    <div className={'acceso' + (escribiendo ? ' escribiendo' : '')}>
      {enApp() && <img className="acceso-logo" src="/logo-con-letras.svg" alt="Foto Arte" />}
      <form className="acceso-tarjeta" onSubmit={enviar}>
        <h2>{enApp() ? 'Bienvenido' : 'Acceder'}</h2>
        <p className="acceso-bajada">Ingresa con tu usuario o tu correo</p>

        <label className="campo">
          <span>Usuario o correo</span>
          <input
            type="text"
            name="username"
            id="acceso-usuario"
            autoComplete="username"
            required
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            placeholder="Escribe tu usuario"
            spellCheck="false"
            autoCapitalize="none"
            autoCorrect="off"
          />
        </label>

        <label className="campo campo-password">
          <span>Contraseña</span>
          <span className="campo-password-control">
          <input
            type={mostrarPassword ? 'text' : 'password'}
            name="password"
            id="acceso-clave"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
          <button className="campo-password-ojo" type="button" onClick={() => setMostrarPassword((v) => !v)} aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={mostrarPassword}>
            <Icono nombre={mostrarPassword ? 'ojoTachado' : 'ojo'} />
          </button>
          </span>
        </label>

        <div className="acceso-opciones">
          <label className="acceso-recordar">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            Recordarme
          </label>
        <button className="enlace acceso-olvido" type="button" onClick={() => { setError(''); setListo(''); setRecuperando(true) }}>
          ¿Olvidaste tu contraseña?
        </button>
        </div>

        <Aviso texto={listo} tipo="ok" onCerrar={() => setListo('')} />
        <Aviso titulo="No pudiste entrar" texto={error} onCerrar={() => setError('')} />

        <span className="cta acceso-cta">
          <button className="boton boton-grande sheen" type="submit" disabled={cargando}>
            {cargando ? 'Verificando…' : 'Ingresar'}
          </button>
          <span className="star" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" /></svg></span>
        </span>

        {!enApp() && (
          <button className="enlace acceso-volver" type="button" onClick={onVolver}>
            ← Volver al inicio
          </button>
        )}
      </form>
    </div>
  )
}
