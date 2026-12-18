import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { conToken, pedir } from '../../api.js'
import { CAMPO_CELULAR, soloCelular } from '../../celular.js'
import { guardarSonido, preferenciasSonido, puedeCobrar, sonar } from '../../sonidos.js'

const guardar = (token, ruta, datos) =>
  pedir(`/api/perfil${ruta}`, { method: 'PUT', headers: conToken(token), body: JSON.stringify(datos) })

/** Recorta al centro y reduce a 640 × 640: nítida al verla en grande y aún liviana. */
const cuadrada = (archivo) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(archivo)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('El archivo no es una imagen válida.')) }
  img.onload = () => {
    const lado = Math.min(img.width, img.height)
    const lienzo = document.createElement('canvas')
    lienzo.width = 640
    lienzo.height = 640
    const dibujo = lienzo.getContext('2d')
    dibujo.fillStyle = '#fff'
    dibujo.fillRect(0, 0, 640, 640)
    dibujo.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 640, 640)
    URL.revokeObjectURL(url)
    resolve(lienzo.toDataURL('image/jpeg', 0.85))
  }
  img.src = url
})

/** MI PERFIL — quién soy y mi foto. */
export function Perfil({ token, perfil, inicial, onPerfil }) {
  const [ocupado, setOcupado] = useState(false)
  const [fallo, setFallo] = useState('')
  if (!perfil) return <p className="modulo-estado">Cargando tu perfil…</p>

  async function cambiar(archivo) {
    setOcupado(true)
    try {
      onPerfil(await guardar(token, '/foto', { foto: archivo ? await cuadrada(archivo) : null }))
    } catch (e) {
      setFallo(e.message)
    }
    setOcupado(false)
  }

  return (
    <div className="ficha">
      <div className="ficha-cabecera">
        <span className="avatar avatar-grande">{perfil.foto ? <img src={perfil.foto} alt="Tu foto" /> : inicial}</span>
        <div>
          <h2>{perfil.nombre}</h2>
          <span className="etiqueta">{perfil.rol}</span>
          <div className="cuenta-foto">
            <label className={'boton boton-secundario' + (ocupado ? ' ocupado' : '')}>
              {ocupado ? 'Guardando…' : perfil.foto ? 'Cambiar foto' : 'Subir foto'}
              <input type="file" accept="image/*" disabled={ocupado}
                onChange={(e) => { const a = e.target.files[0]; e.target.value = ''; if (a) cambiar(a) }} />
            </label>
            {perfil.foto && <button type="button" className="enlace" disabled={ocupado} onClick={() => cambiar(null)}>Quitar foto</button>}
          </div>
        </div>
      </div>
      <dl className="cuenta-datos">
        <div><dt>Usuario</dt><dd>{perfil.usuario}</dd></div>
        <div><dt>Correo</dt><dd>{perfil.email}</dd></div>
        <div><dt>Teléfono</dt><dd>{perfil.telefono || 'Sin teléfono'}</dd></div>
      </dl>
      <p className="campo-ayuda">Actualiza tu correo, tu teléfono y tu contraseña aquí abajo. Tu nombre y tu usuario los cambia el administrador.</p>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
    </div>
  )
}

function Clave({ rotulo, ver, ...resto }) {
  return <label className="campo"><span>{rotulo}</span><input type={ver ? 'text' : 'password'} required maxLength={72} {...resto} /></label>
}

/** CONFIGURACIÓN de la cuenta propia: correo, teléfono y contraseña. */
export function MiCuenta({ token, perfil, onPerfil, onToken }) {
  const [f, setF] = useState(null)
  const [c, setC] = useState({ actual: '', nueva: '', otra: '' })
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [ocupado, setOcupado] = useState('')
  const [fallo, setFallo] = useState('')
  const [ok, setOk] = useState('')
  if (!perfil) return <p className="modulo-estado">Cargando tu cuenta…</p>
  const datos = f || { email: perfil.email || '', telefono: perfil.telefono || '' }
  const cambiaCorreo = datos.email.trim() !== perfil.email

  async function contacto(e) {
    e.preventDefault()
    setOcupado('contacto')
    try {
      const { token: nuevo, ...p } = await guardar(token, '/contacto', { ...datos, clave })
      onToken(nuevo, p.email)
      onPerfil(p)
      setF(null)
      setClave('')
      setOk('Tus datos se guardaron.')
    } catch (err) { setFallo(err.message) }
    setOcupado('')
  }

  async function contrasena(e) {
    e.preventDefault()
    if (c.nueva !== c.otra) { setFallo('Las dos contraseñas nuevas no coinciden.'); return }
    setOcupado('clave')
    try {
      await guardar(token, '/clave', { actual: c.actual, nueva: c.nueva })
      setC({ actual: '', nueva: '', otra: '' })
      setVer(false)
      setOk('Tu contraseña se cambió. Úsala la próxima vez que entres.')
    } catch (err) { setFallo(err.message) }
    setOcupado('')
  }

  const poner = (k) => (e) => setC({ ...c, [k]: e.target.value })
  // los avisos del navegador también salen en el emergente
  const invalido = (e) => { e.preventDefault(); setFallo(e.target.validity.valueMissing ? 'Completa todos los campos.' : e.target.validationMessage) }

  return (
    <div className="pagina cuenta">
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />

      <h3 className="bloque-titulo">Mis datos</h3>
      <form className="cuenta-caja" onSubmit={contacto} onInvalid={invalido}>
        <div className="formulario-rejilla">
          <label className="campo"><span>Correo *</span>
            <input type="email" required maxLength={150} autoComplete="email" value={datos.email} onChange={(e) => setF({ ...datos, email: e.target.value })} /></label>
          <label className="campo"><span>Teléfono *</span>
            <input type="tel" required maxLength={20} autoComplete="tel" value={datos.telefono} onChange={(e) => setF({ ...datos, telefono: e.target.value })} /></label>
          {cambiaCorreo && <Clave rotulo="Tu contraseña, para cambiar el correo *" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />}
        </div>
        <div className="formulario-pie"><button className="boton" disabled={!f || Boolean(ocupado)}>{ocupado === 'contacto' ? 'Guardando…' : 'Guardar mis datos'}</button></div>
      </form>

      <h3 className="bloque-titulo">Cambiar contraseña</h3>
      <form className="cuenta-caja" onSubmit={contrasena} onInvalid={invalido}>
        <div className="formulario-rejilla">
          <Clave rotulo="Contraseña actual *" ver={ver} autoComplete="current-password" value={c.actual} onChange={poner('actual')} />
          <Clave rotulo="Contraseña nueva *" ver={ver} autoComplete="new-password" value={c.nueva} onChange={poner('nueva')} />
          <Clave rotulo="Repite la nueva *" ver={ver} autoComplete="new-password" value={c.otra} onChange={poner('otra')} />
        </div>
        <p className="campo-ayuda">
          Mínimo 8 caracteres.{perfil.rol === 'cliente' && ' El administrador del estudio puede ver esta clave para ayudarte a entrar: no uses la de otra cuenta tuya.'}
        </p>
        <div className="formulario-pie">
          <button className="boton" disabled={Boolean(ocupado)}>{ocupado === 'clave' ? 'Guardando…' : 'Cambiar contraseña'}</button>
          <button type="button" className="boton boton-secundario" aria-pressed={ver} onClick={() => setVer(!ver)}>
            <Icono nombre={ver ? 'ojoTachado' : 'ojo'} tamano={18} /> {ver ? 'Ocultar' : 'Ver'}
          </button>
        </div>
      </form>
    </div>
  )
}

/**
 * MI PERFIL en dos columnas: «Datos personales» (foto, teléfono y correo)
 * y «Seguridad» (contraseña y rol). Reemplaza al antiguo módulo Configuración
 * para quien no administra el estudio.
 */
export function MiPerfil({ token, perfil, inicial, onPerfil, onToken }) {
  const [f, setF] = useState(null)
  const [claveCorreo, setClaveCorreo] = useState('')
  const [c, setC] = useState({ actual: '', nueva: '', otra: '' })
  const [ocupado, setOcupado] = useState('')
  const [fallo, setFallo] = useState('')
  const [ok, setOk] = useState('')
  // resultado de cada formulario, a la vista junto a su botón
  const [estadoDatos, setEstadoDatos] = useState(null)
  const [estadoClave, setEstadoClave] = useState(null)
  const [verClave, setVerClave] = useState({})
  const [visor, setVisor] = useState(false)
  if (!perfil) return <p className="modulo-estado">Cargando tu perfil…</p>
  const datos = f || { nombre: perfil.nombre || '', email: perfil.email || '', telefono: perfil.telefono || '' }
  const cambiaCorreo = datos.email.trim() !== (perfil.email || '')

  async function foto(archivo) {
    setOcupado('foto')
    try { onPerfil(await guardar(token, '/foto', { foto: archivo ? await cuadrada(archivo) : null })) } catch (e) { setFallo(e.message) }
    setOcupado('')
  }

  async function contacto(e) {
    e.preventDefault()
    setEstadoDatos(null)
    if (!f) { setEstadoDatos({ mal: true, texto: 'No cambiaste ningún dato.' }); return }
    if (cambiaCorreo && !claveCorreo) { setEstadoDatos({ mal: true, texto: 'Para cambiar el correo escribe tu contraseña actual.' }); return }
    setOcupado('contacto')
    try {
      if (!/^\d{9}$/.test(datos.telefono)) throw new Error('El celular debe tener 9 dígitos (solo números).')
      const { token: nuevo, ...p } = await guardar(token, '/contacto', { ...datos, clave: claveCorreo })
      onToken(nuevo, p.email)
      onPerfil(p)
      setF(null)
      setClaveCorreo('')
      setEstadoDatos({ texto: 'Listo: tus datos se guardaron.' })
    } catch (err) { setEstadoDatos({ mal: true, texto: err.message }) }
    setOcupado('')
  }

  async function contrasena(e) {
    e.preventDefault()
    setEstadoClave(null)
    if (c.nueva !== c.otra) { setEstadoClave({ mal: true, texto: 'Las dos contraseñas nuevas no coinciden.' }); return }
    setOcupado('clave')
    try {
      await guardar(token, '/clave', { actual: c.actual, nueva: c.nueva })
      setC({ actual: '', nueva: '', otra: '' })
      setEstadoClave({ texto: 'Listo: tu contraseña se cambió. Úsala la próxima vez que entres.' })
    } catch (err) { setEstadoClave({ mal: true, texto: err.message }) }
    setOcupado('')
  }
  const poner = (k) => (e) => setC({ ...c, [k]: e.target.value })
  const invalido = (e) => { e.preventDefault(); setFallo(e.target.validity.valueMissing ? 'Completa todos los campos.' : e.target.validationMessage) }

  const ojo = (k) => (
    <button type="button" className="perfil-ojo" aria-label={verClave[k] ? 'Ocultar' : 'Mostrar'} onClick={() => setVerClave({ ...verClave, [k]: !verClave[k] })}>
      <Icono nombre="ojo" tamano={18} /></button>
  )
  const rol = String(perfil.rol || '')
  return (
    <div className="pagina mi-perfil">
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />
      <section className="perfil-cabecera">
        <span className="mi-perfil-icono grande"><Icono nombre="perfil" tamano={30} /></span>
        <div><h2>Mi perfil</h2><p>Gestiona tus datos personales y la seguridad de tu cuenta.</p></div>
        <span className="perfil-rol"><Icono nombre="catalogo" tamano={20} /> Rol: <strong>{rol.charAt(0).toUpperCase() + rol.slice(1)}</strong></span>
      </section>
      {visor && <VisorFoto perfil={perfil} inicial={inicial} ocupado={ocupado === 'foto'} onCerrar={() => setVisor(false)}
        onCambiar={(a) => foto(a)} onQuitar={async () => { await foto(null) }} />}
      <div className="mi-perfil-rejilla">
        <form className="mi-perfil-tarjeta" onSubmit={contacto} onInvalid={(e) => {
          e.preventDefault()
          const t = e.target
          setEstadoDatos({ mal: true, texto: t.type === 'tel' ? 'Escribe tu celular: 9 dígitos, solo números.'
            : t.type === 'email' ? 'Escribe un correo válido.' : t.validity.valueMissing ? 'Completa tu nombre.' : t.validationMessage })
        }}>
          <header><span className="mi-perfil-icono"><Icono nombre="perfil" tamano={20} /></span>
            <div><h3>Datos personales</h3><small>Tu información de cuenta como {rol}.</small></div></header>
          <div className="perfil-datos">
            <div className="perfil-foto">
              <button type="button" className="avatar perfil-avatar perfil-avatar-boton" title="Ver tu foto" onClick={() => setVisor(true)}>
                {perfil.foto ? <img src={perfil.foto} alt="Tu foto" /> : inicial}</button>
              <label className={'boton-borde' + (ocupado === 'foto' ? ' ocupado' : '')}><Icono nombre="subir" tamano={17} /> {ocupado === 'foto' ? 'Guardando…' : 'Subir foto'}
                <input type="file" accept="image/png,image/jpeg" disabled={Boolean(ocupado)}
                  onChange={(e) => { const a = e.target.files[0]; e.target.value = ''; if (a) foto(a) }} /></label>
              {perfil.foto && <button type="button" className="boton-gris" disabled={Boolean(ocupado)} onClick={() => foto(null)}><Icono nombre="eliminar" tamano={17} /> Quitar foto</button>}
            </div>
            <div className="perfil-campos">
              <label className="campo campo-perfil"><span>Nombre</span>
                <input required minLength={3} maxLength={100} autoComplete="name" value={datos.nombre} onChange={(e) => setF({ ...datos, nombre: e.target.value })} /></label>
              <label className="campo campo-perfil"><span>Correo</span>
                <input type="email" required maxLength={150} autoComplete="email" value={datos.email} onChange={(e) => setF({ ...datos, email: e.target.value })} /></label>
              <label className="campo campo-perfil"><span>Teléfono</span>
                <input {...CAMPO_CELULAR} required value={datos.telefono} onChange={(e) => setF({ ...datos, telefono: soloCelular(e.target.value) })} /></label>
              {cambiaCorreo && <label className="campo campo-perfil"><span>Tu contraseña, para cambiar el correo</span>
                <input type="password" maxLength={72} autoComplete="current-password" value={claveCorreo} onChange={(e) => setClaveCorreo(e.target.value)} /></label>}
              <button className="boton boton-ancho" disabled={Boolean(ocupado)}><Icono nombre="guardar" tamano={18} /> {ocupado === 'contacto' ? 'Guardando…' : 'Guardar cambios'}</button>
              {estadoDatos && <p className={'perfil-resultado' + (estadoDatos.mal ? ' mal' : '')} role="status">{estadoDatos.texto}</p>}
            </div>
          </div>
        </form>

        <form className="mi-perfil-tarjeta" onSubmit={contrasena}>
          <header><span className="mi-perfil-icono"><Icono nombre="llave" tamano={20} /></span>
            <div><h3>Seguridad</h3><small>Actualiza tu contraseña para mantener tu cuenta segura.</small></div></header>
          {[['actual', 'Contraseña actual', 'current-password'], ['nueva', 'Nueva contraseña', 'new-password'], ['otra', 'Confirmar nueva contraseña', 'new-password']].map(([k, rotulo, auto]) => (
            <label key={k} className="campo campo-perfil"><span>{rotulo}</span>
              <span className="perfil-clave"><input type={verClave[k] ? 'text' : 'password'} required minLength={k === 'actual' ? undefined : 8} maxLength={72}
                autoComplete={auto} value={c[k]} onChange={poner(k)} />{ojo(k)}</span></label>
          ))}
          <button className="boton-borde boton-ancho grande" disabled={Boolean(ocupado)}><Icono nombre="llave" tamano={18} /> {ocupado === 'clave' ? 'Guardando…' : 'Actualizar contraseña'}</button>
          {estadoClave && <p className={'perfil-resultado' + (estadoClave.mal ? ' mal' : '')} role="status">{estadoClave.texto}</p>}
        </form>
      </div>
      <Sonidos />
    </div>
  )
}

/** Sonidos de cobros, avisos y notificaciones: se guardan en este equipo. */
function Sonidos() {
  const [p, setP] = useState(preferenciasSonido)
  const cambiar = (c) => { guardarSonido(c); setP(preferenciasSonido()) }
  return (
    <section className="mi-perfil-tarjeta perfil-sonidos">
      <header><span className="mi-perfil-icono"><Icono nombre={p.activos ? 'sonido' : 'sonidoApagado'} tamano={20} /></span>
        <div><h3>Sonidos</h3><small>{puedeCobrar() ? 'Suenan al cobrar, en los avisos y cuando te llega una notificación.' : 'Suenan en los avisos y cuando te llega una notificación.'}</small></div></header>
      <div className="perfil-sonidos-fila">
        <label className="interruptor">
          <input type="checkbox" checked={p.activos} onChange={(e) => cambiar({ activos: e.target.checked })} />
          <span aria-hidden="true" /> {p.activos ? 'Activados' : 'Apagados'}
        </label>
        <label className="perfil-volumen">
          <Icono nombre="sonidoApagado" tamano={18} />
          <input type="range" min="0" max="1" step="0.05" value={p.volumen} disabled={!p.activos} aria-label="Volumen"
            onChange={(e) => cambiar({ volumen: Number(e.target.value) })} />
          <Icono nombre="sonido" tamano={18} />
        </label>
        <div className="perfil-sonidos-probar">
          {[...(puedeCobrar() ? [['caja', 'Cobro']] : []), ['exito', 'Listo'], ['error', 'Error'], ['notificacion', 'Aviso']].map(([s, t]) => (
            <button key={s} type="button" className="boton-borde" disabled={!p.activos} onClick={() => sonar(s, { forzar: true })}>
              <Icono nombre="sonido" tamano={16} /> {t}</button>
          ))}
        </div>
      </div>
    </section>
  )
}

/**
 * La foto de perfil en grande, como en WhatsApp: fondo oscuro, la foto al
 * centro y arriba «Cambiar» y «Eliminar». Se cierra con la flecha o con Esc.
 */
function VisorFoto({ perfil, inicial, ocupado, onCerrar, onCambiar, onQuitar }) {
  const [confirmar, setConfirmar] = useState(false)
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    document.body.classList.add('modal-abierto')
    return () => { document.removeEventListener('keydown', tecla); document.body.classList.remove('modal-abierto') }
  }, [onCerrar])
  // va directo en <body>: así cubre toda la pantalla, por encima del panel
  return createPortal(
    <div className="visor-foto" role="dialog" aria-modal="true" aria-label="Foto del perfil" onMouseDown={onCerrar}>
      <header onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className="visor-boton" aria-label="Volver" onClick={onCerrar}>←</button>
        <div><strong>Foto del perfil</strong><small>{perfil.nombre}</small></div>
        <label className={'visor-boton' + (ocupado ? ' ocupado' : '')} title="Cambiar foto">
          <Icono nombre="editar" tamano={20} /><span>{ocupado ? 'Guardando…' : 'Cambiar'}</span>
          <input type="file" accept="image/png,image/jpeg" disabled={ocupado}
            onChange={(e) => { const a = e.target.files[0]; e.target.value = ''; if (a) onCambiar(a) }} />
        </label>
        {perfil.foto && (
          <button type="button" className="visor-boton" title="Eliminar foto" disabled={ocupado} onClick={() => setConfirmar(true)}>
            <Icono nombre="eliminar" tamano={20} /><span>Eliminar</span></button>
        )}
      </header>
      <div className="visor-centro" onMouseDown={(e) => e.stopPropagation()}>
        {perfil.foto ? <img src={perfil.foto} alt={`Foto de ${perfil.nombre}`} /> : (
          <div className="visor-sin-foto"><span>{inicial}</span><p>Todavía no tienes foto. Toca «Cambiar» para elegir una.</p></div>
        )}
      </div>
      {confirmar && (
        <div className="visor-confirmar" onMouseDown={(e) => e.stopPropagation()}>
          <p>¿Eliminar tu foto de perfil?</p>
          <div>
            <button type="button" className="boton-gris" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="boton boton-peligro" onClick={async () => { setConfirmar(false); await onQuitar() }}>Eliminar</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
