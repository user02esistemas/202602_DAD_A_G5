import { useEffect, useState } from 'react'
import Aviso from './Aviso.jsx'
import { cambiarClaveRecuperar, canalesRecuperar, pedirCodigoRecuperar } from '../api.js'

/**
 * «¿Olvidaste tu contraseña?» — sirve para TODAS las cuentas: personal del
 * estudio y clientes a los que el estudio les creó la cuenta.
 *   Paso 1: usuario o correo + por dónde recibir el código (correo o celular).
 *   Paso 2: código de 6 dígitos + contraseña nueva.
 */
export default function Recuperar({ usuarioInicial = '', onVolver }) {
  const [paso, setPaso] = useState(1)
  const [usuario, setUsuario] = useState(usuarioInicial)
  const [canal, setCanal] = useState('CORREO')
  const [canales, setCanales] = useState({ correo: true, celular: false })
  const [codigo, setCodigo] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    canalesRecuperar()
      .then((c) => { setCanales(c); if (!c.correo && c.celular) setCanal('CELULAR') })
      .catch(() => {})
  }, [])

  const pedirCodigo = async (e) => {
    e?.preventDefault()
    setError(''); setAviso(''); setCargando(true)
    try {
      const r = await pedirCodigoRecuperar(usuario.trim(), canal)
      setAviso(`${r.ok} Revisa tu ${canal === 'CORREO' ? 'correo' : 'celular'}: vence en 3 minutos.`)
      setPaso(2)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }

  const cambiar = async (e) => {
    e.preventDefault()
    setError('')
    if (nueva.length < 8) { setError('La contraseña nueva debe tener al menos 8 caracteres.'); return }
    if (nueva !== repetida) { setError('Las dos contraseñas no coinciden.'); return }
    setCargando(true)
    try {
      await cambiarClaveRecuperar(usuario.trim(), codigo.trim(), nueva)
      onVolver(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <form className="acceso-tarjeta" onSubmit={paso === 1 ? pedirCodigo : cambiar}>
      <h2>Recuperar contraseña</h2>
      {paso === 1 ? (
        <>
          <p className="acceso-bajada">Te enviamos un código de 6 dígitos para crear una contraseña nueva.</p>
          <label className="campo">
            <span>Usuario o correo</span>
            <input type="text" required autoComplete="username" value={usuario} spellCheck="false" autoCapitalize="none"
              onChange={(e) => setUsuario(e.target.value)} placeholder="Escribe tu usuario" />
          </label>
          <fieldset className="campo recuperar-canal">
            <span>¿Dónde quieres recibir el código?</span>
            <label className={canales.correo ? '' : 'deshabilitado'}>
              <input type="radio" name="canal" value="CORREO" checked={canal === 'CORREO'} disabled={!canales.correo}
                onChange={() => setCanal('CORREO')} /> Correo electrónico
            </label>
            <label className={canales.celular ? '' : 'deshabilitado'}>
              <input type="radio" name="canal" value="CELULAR" checked={canal === 'CELULAR'} disabled={!canales.celular}
                onChange={() => setCanal('CELULAR')} /> Número de celular (SMS){!canales.celular && ' · aún no activado'}
            </label>
          </fieldset>
        </>
      ) : (
        <>
          <p className="acceso-bajada">Escribe el código que te llegó y tu contraseña nueva.</p>
          <label className="campo">
            <span>Código de 6 dígitos</span>
            <input required inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code"
              value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
          </label>
          <label className="campo">
            <span>Contraseña nueva</span>
            <input type="password" required minLength={8} autoComplete="new-password" value={nueva}
              onChange={(e) => setNueva(e.target.value)} placeholder="Mínimo 8 caracteres" />
          </label>
          <label className="campo">
            <span>Repite la contraseña nueva</span>
            <input type="password" required minLength={8} autoComplete="new-password" value={repetida}
              onChange={(e) => setRepetida(e.target.value)} />
          </label>
        </>
      )}

      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      <Aviso titulo="No se pudo" texto={error} onCerrar={() => setError('')} />

      <button className="boton boton-grande" type="submit" disabled={cargando}>
        {cargando ? 'Un momento…' : paso === 1 ? 'Enviar código' : 'Cambiar contraseña'}
      </button>
      {paso === 2 && (
        <button className="enlace acceso-volver" type="button" disabled={cargando} onClick={pedirCodigo}>
          No me llegó: enviar otro código
        </button>
      )}
      <button className="enlace acceso-volver" type="button" onClick={() => onVolver(false)}>
        ← Volver a ingresar
      </button>
    </form>
  )
}
