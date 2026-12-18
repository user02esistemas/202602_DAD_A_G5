import { useEffect, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { CAMPO_CELULAR, soloCelular } from '../../celular.js'
import { conToken, editarUsuario, eliminarUsuario, pedir } from '../../api.js'
import { preguntar } from '../../components/Aviso.jsx'
import { ClaveCliente } from './Usuarios.jsx'

/**
 * USUARIOS (vendedor) — solo la parte de cuentas de CLIENTES del módulo
 * Usuarios del administrador: ver las cuentas, crear una nueva (siempre con
 * rol «cliente», enlazada a su ficha) y ver o cambiar su clave.
 * No puede tocar cuentas del personal, roles ni permisos.
 */
const RUTA = '/api/cuentas-clientes'
const VACIO = { clienteId: '', nombre: '', usuario: '', email: '', telefono: '', password: '' }

export default function UsuariosClientes({ sesion, admin = false, rolClienteId = null, filtroRol = null }) {
  const token = sesion.token
  const [lista, setLista] = useState(null)
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [libres, setLibres] = useState([])
  const [buscaCliente, setBuscaCliente] = useState('')
  const [creada, setCreada] = useState(null)
  const [cuentaClave, setCuentaClave] = useState(null)
  // solo el administrador: editar o desactivar una cuenta de cliente
  const [editando, setEditando] = useState(null)
  const [aviso, setAviso] = useState('')
  const [verFiltros, setVerFiltros] = useState(Boolean(filtroRol))
  const [estado, setEstado] = useState('')
  const [pedidos, setPedidos] = useState('')
  const visibles = lista && lista.filter((u) => (!estado || Boolean(u.activo) === (estado === 'activa'))
    && (!pedidos || (Number(u.pedidos) > 0) === (pedidos === 'con')))

  async function guardarEdicion(e) {
    e.preventDefault()
    setError('')
    try {
      await editarUsuario(token, editando.id, {
        nombre: editando.nombre.trim(), usuario: editando.usuario.trim(), email: editando.email.trim(),
        telefono: editando.telefono || null, rolId: Number(rolClienteId), activo: Boolean(editando.activo),
      })
      setEditando(null); setAviso('Cuenta actualizada'); setRecarga((n) => n + 1)
    } catch (err) { setError(err.message) }
  }
  async function desactivar(u) {
    if (!await preguntar(`¿Desactivar la cuenta de «${u.nombre}»? Ya no podrá entrar a su espacio.`)) return
    try { await eliminarUsuario(token, u.id); setAviso('Cuenta desactivada'); setRecarga((n) => n + 1) } catch (err) { setError(err.message) }
  }

  useEffect(() => {
    const t = setTimeout(() => setTexto(busqueda.trim()), 300)
    return () => clearTimeout(t)
  }, [busqueda])

  useEffect(() => {
    let vivo = true
    pedir(`${RUTA}${texto ? `?buscar=${encodeURIComponent(texto)}` : ''}`, { headers: conToken(token) })
      .then((d) => { if (vivo) setLista(d) })
      .catch((e) => { if (vivo) { setLista([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, texto, recarga])

  // clientes registrados sin cuenta, para crearles una
  useEffect(() => {
    if (!form) return undefined
    let vivo = true
    const t = setTimeout(() => {
      pedir(`${RUTA}/sin-cuenta${buscaCliente.trim() ? `?buscar=${encodeURIComponent(buscaCliente.trim())}` : ''}`, { headers: conToken(token) })
        .then((d) => { if (vivo) setLibres(d) }).catch(() => {})
    }, 250)
    return () => { vivo = false; clearTimeout(t) }
  }, [token, form, buscaCliente])

  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  function elegirCliente(c) {
    setForm({
      ...form,
      clienteId: c.id,
      nombre: c.nombre || '',
      usuario: c.documento || form.usuario,
      email: c.email || '',
      telefono: soloCelular(c.telefono || ''),
    })
  }

  async function guardar(e) {
    e.preventDefault()
    setError('')
    if (!form.nombre.trim() || !form.usuario.trim() || !form.email.trim() || !form.telefono.trim()) {
      setError('Completa nombre, usuario, correo y celular'); return
    }
    if (form.password && form.password.length < 6) { setError('La clave debe tener al menos 6 caracteres'); return }
    try {
      const r = await pedir(RUTA, {
        method: 'POST', headers: conToken(token),
        body: JSON.stringify({ ...form, clienteId: form.clienteId || null, password: form.password || null }),
      })
      setForm(null)
      setCreada({ ...r, nombre: form.nombre })
      setRecarga((n) => n + 1)
    } catch (err) {
      setError(err.message)
    }
  }

  const cliente = form?.clienteId ? libres.find((c) => c.id === form.clienteId) || { nombre: form.nombre } : null

  return (
    <div className="pagina pagina-usuarios">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />

      <div className="pagina-barra">
        <div className="clientes-busqueda-principal">
          <input className="buscar" type="search" placeholder="Buscar por nombre, DNI, usuario o correo…" aria-label="Buscar cuenta de cliente"
            value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          <button type="button" className="boton boton-buscar-documento" aria-label="Buscar" title="Buscar" onClick={() => setTexto(busqueda.trim())}>
            <Icono nombre="buscar" tamano={18} />
          </button>
        </div>
        <button type="button" className="boton boton-filtros-clientes" aria-label="Mostrar filtros" title="Mostrar filtros"
          aria-expanded={verFiltros} onClick={() => setVerFiltros((v) => !v)}>
          <Icono nombre="filtros" tamano={18} />
        </button>
        {!form && (
          <button type="button" className="boton boton-nuevo-cliente" onClick={() => { setError(''); setBuscaCliente(''); setForm({ ...VACIO }) }}>
            Nuevo usuario de cliente
          </button>
        )}
      </div>

      {verFiltros && (
        <div className="clientes-filtros-desplegable">
          {filtroRol}
          <label className="campo"><span>Estado</span>
            <select className="selector" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todas</option><option value="activa">Activas</option><option value="desactivada">Desactivadas</option>
            </select></label>
          <label className="campo"><span>Pedidos</span>
            <select className="selector" value={pedidos} onChange={(e) => setPedidos(e.target.value)}>
              <option value="">Todos</option><option value="con">Con pedidos</option><option value="sin">Sin pedidos</option>
            </select></label>
        </div>
      )}

      <p className="cc-intro"><Icono nombre="info" tamano={16} /> <span>Aquí creas la cuenta con la que tu cliente entra a ver sus sesiones, fotos y pagos. Solo se crean cuentas de <strong>clientes</strong>.</span></p>

      {form && (
        <form className="formulario" onSubmit={guardar}>
          <div className="formulario-titulo">
            <h3>Nuevo usuario de cliente</h3>
            <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => { setForm(null); setError('') }}>×</button>
          </div>

          <div className="modal-cuerpo">
          <div className="cc-paso">
            <strong>1. Elige al cliente</strong>
            {cliente ? (
              <div className="cc-elegido">
                <Icono nombre="clientes" tamano={18} /> <span><b>{cliente.nombre}</b>{cliente.documento ? ` · ${cliente.documentoTipo || 'DNI'} ${cliente.documento}` : ''}</span>
                <button type="button" className="enlace" onClick={() => setForm({ ...VACIO })}>Cambiar</button>
              </div>
            ) : <>
              <input className="buscar" type="search" placeholder="Busca al cliente por nombre o DNI…" value={buscaCliente}
                onChange={(e) => setBuscaCliente(e.target.value)} aria-label="Buscar cliente" />
              <ul className="cc-libres">
                {libres.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => elegirCliente(c)}>
                    <b>{c.nombre}</b><small>{c.documento ? `${c.documentoTipo || 'DNI'} ${c.documento}` : 'Sin documento'}{c.telefono ? ` · ${c.telefono}` : ''}</small>
                  </button></li>
                ))}
                {!libres.length && <li className="cc-vacio">No hay clientes sin cuenta con esa búsqueda. Regístralo primero en «Clientes».</li>}
              </ul>
            </>}
          </div>

          {cliente && <>
            <strong className="cc-subtitulo">2. Datos de la cuenta</strong>
            <div className="formulario-rejilla">
              <label className="campo"><span>Nombre completo *</span>
                <input value={form.nombre} onChange={set('nombre')} maxLength={100} required /></label>
              <label className="campo"><span>Nombre de usuario *</span>
                <input value={form.usuario} onChange={set('usuario')} maxLength={50} required />
                <small className="campo-ayuda">Recomendado: su DNI, fácil de recordar.</small></label>
              <label className="campo"><span>Correo *</span>
                <input type="email" value={form.email} onChange={set('email')} maxLength={150} required /></label>
              <label className="campo"><span>Celular *</span>
                <input {...CAMPO_CELULAR} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: soloCelular(e.target.value) })} required /></label>
              <label className="campo"><span>Rol</span>
                <input value="cliente" readOnly className="cc-fijo" />
                <small className="campo-ayuda">Desde aquí solo se crean cuentas de clientes.</small></label>
              <label className="campo"><span>Clave</span>
                <input type="text" autoComplete="new-password" value={form.password} onChange={set('password')} maxLength={72}
                  placeholder="en blanco = se genera sola" />
                <small className="campo-ayuda">Si la dejas en blanco, el sistema crea una segura y te la muestra.</small></label>
            </div>
          </>}
          </div>
          {cliente && (
            <div className="formulario-pie">
              <button type="submit" className="boton">Crear cuenta</button>
              <button type="button" className="boton boton-secundario" onClick={() => { setForm(null); setError('') }}>Cancelar</button>
            </div>
          )}
        </form>
      )}

      {lista === null && <p className="modulo-estado">Cargando cuentas…</p>}
      {visibles && visibles.length === 0 && <p className="modulo-estado">{texto || estado || pedidos ? 'Ninguna cuenta coincide con la búsqueda.' : 'Todavía no hay cuentas de clientes.'}</p>}
      {visibles && visibles.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Cliente</th><th>Usuario</th><th>Correo</th><th>Celular</th><th>Pedidos</th><th>Estado</th><th>{admin ? 'Acciones' : 'Clave'}</th></tr></thead>
            <tbody>
              {visibles.map((u) => (
                <tr key={u.id}>
                  <td><div className="cuenta-persona"><span className="cuenta-inicial" aria-hidden="true">{(u.nombre || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span><span><strong>{u.nombre}</strong>{u.documento && <small className="tabla-nota">{u.documento.length === 11 ? 'RUC' : 'DNI'} {u.documento}</small>}</span></div></td>
                  <td>{u.usuario}</td>
                  <td><span className="usuario-correo" title={u.email}>{(u.email || '—').split('@')[0]}{u.email?.includes('@') && <><wbr />@{u.email.split('@')[1]}</>}</span></td>
                  <td>{u.telefono || '—'}</td>
                  <td>{u.pedidos || 0}</td>
                  <td><span className={'cuenta-estado' + (u.activo ? '' : ' apagada')}>{u.activo ? 'Activa' : 'Desactivada'}</span></td>
                  <td className="tabla-acciones">
                    <div className="usuarios-acciones-grupo">
                      {admin && (
                        <button type="button" className="enlace accion-icono" title="Editar" aria-label={`Editar ${u.nombre}`}
                          onClick={() => { setError(''); setEditando({ id: u.id, nombre: u.nombre, usuario: u.usuario, email: u.email, telefono: u.telefono || '', activo: Boolean(u.activo) }) }}>
                          <Icono nombre="editar" tamano={17} />
                        </button>
                      )}
                      <button type="button" className="enlace accion-icono accion-clave" title="Ver o cambiar la clave"
                        aria-label={`Clave de ${u.nombre}`} onClick={() => setCuentaClave(u)}>
                        <Icono nombre="llave" tamano={17} />
                      </button>
                      {admin && u.activo && (
                        <button type="button" className="enlace peligro accion-icono" title="Desactivar" aria-label={`Desactivar ${u.nombre}`} onClick={() => desactivar(u)}>
                          <Icono nombre="eliminar" tamano={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editando && (
        <form className="formulario" onSubmit={guardarEdicion}>
          <div className="formulario-titulo">
            <h3>Editar cuenta de cliente</h3>
            <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setEditando(null)}>×</button>
          </div>
          <div className="modal-cuerpo">
          <div className="formulario-rejilla">
            <label className="campo"><span>Nombre completo *</span>
              <input value={editando.nombre} maxLength={100} required onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
            <label className="campo"><span>Nombre de usuario *</span>
              <input value={editando.usuario} maxLength={50} required onChange={(e) => setEditando({ ...editando, usuario: e.target.value })} /></label>
            <label className="campo"><span>Correo *</span>
              <input type="email" value={editando.email} maxLength={150} required onChange={(e) => setEditando({ ...editando, email: e.target.value })} /></label>
            <label className="campo"><span>Celular *</span>
              <input {...CAMPO_CELULAR} value={editando.telefono} required onChange={(e) => setEditando({ ...editando, telefono: soloCelular(e.target.value) })} /></label>
            <label className="campo"><span>Estado de la cuenta</span>
              <select className="selector" value={String(editando.activo)} onChange={(e) => setEditando({ ...editando, activo: e.target.value === 'true' })}>
                <option value="true">Activa (puede entrar)</option>
                <option value="false">Desactivada (no puede entrar)</option>
              </select></label>
          </div>
          </div>
          <div className="formulario-pie">
            <button type="submit" className="boton">Guardar</button>
            <button type="button" className="boton boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}

      {cuentaClave && <ClaveCliente token={token} ruta={RUTA} cuenta={cuentaClave} onCerrar={() => setCuentaClave(null)} />}

      {creada && (
        <div className="notificacion-fondo">
          <section className="notificacion-modal notificacion-ok" role="alertdialog" aria-modal="true" aria-label="Cuenta creada">
            <div className="notificacion-icono">✓</div>
            <h3>Cuenta creada</h3>
            <p>Entrega estos datos a <strong>{creada.nombre}</strong> para que entre a su espacio:</p>
            <div className="cc-credenciales">
              <span>Usuario</span><strong>{creada.usuario}</strong>
              <span>Clave</span><strong>{creada.clave}</strong>
            </div>
            <div className="formulario-pie cc-pie">
              <button type="button" className="boton boton-secundario"
                onClick={() => navigator.clipboard?.writeText(`Usuario: ${creada.usuario}\nClave: ${creada.clave}`)}>
                <Icono nombre="copiar" tamano={16} /> Copiar
              </button>
              <button type="button" className="boton" autoFocus onClick={() => setCreada(null)}>Listo</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
