import { CAMPO_CELULAR, soloCelular } from '../../celular.js'
import Aviso, { preguntar } from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import Icono from '../../components/Icono.jsx'
import {
  pedir, listarUsuarios, crearUsuario, editarUsuario, eliminarUsuario,
  listarRoles, listarPermisos, guardarPermisosRol,
  crearRol, editarRol, eliminarRol,
} from '../../api.js'
import UsuariosClientes from './UsuariosClientes.jsx'

/**
 * Módulo USUARIOS — cuentas y su rol.
 *
 *   · alta y edición con el mismo formulario modal que Clientes
 *   · la contraseña sólo se escribe al crearla o al cambiarla: en la
 *     edición, en blanco = no se toca
 *   · el borrado es una BAJA LÓGICA: la cuenta queda desactivada y su
 *     histórico de ventas y sesiones se conserva
 *   · «Roles y permisos» vive en un MODAL (botón «Roles» de la barra):
 *     dentro se busca/filtra, se dan de alta roles, se editan y se
 *     asignan permisos desde la matriz de casillas
 *
 * Lectura: `usuarios.ver` · escritura: `usuarios.gestionar`.
 * Los roles (alta, edición, baja y matriz) exigen además `roles.gestionar`.
 */

const VACIO = {
  nombre: '',
  usuario: '',
  email: '',
  telefono: '',
  rolId: '',
  password: '',
  activo: true,
}

function aPayload(f) {
  const datos = {
    nombre: f.nombre.trim(),
    usuario: f.usuario.trim(),
    email: f.email.trim(),
    telefono: f.telefono?.trim() || null,
    rolId: Number(f.rolId),
    activo: Boolean(f.activo),
  }
  // en edición, sin contraseña = conservar la que hay
  if (f.password) datos.password = f.password
  return datos
}

/** Nombre bonito del grupo de permisos («sesiones.gestionar» → Sesiones). */
const GRUPOS = {
  usuarios: 'Usuarios',
  roles: 'Roles',
  configuracion: 'Configuración',
  reportes: 'Reportes',
  fotos: 'Fotos',
  sesiones: 'Sesiones',
  ventas: 'Ventas',
  pedidos: 'Pedidos',
  clientes: 'Clientes',
  citas: 'Citas',
}

/** En qué módulos puede trabajar un rol, en palabras: «Usuarios, Ventas, Clientes». */
const modulosDe = (codigos) => [...new Set((codigos || []).map((c) => GRUPOS[c.split('.')[0]] || c))].join(', ')

export const iniciales = (nombre) => (nombre || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()

function gruposDe(catalogo) {
  const out = []
  for (const p of catalogo) {
    const g = p.codigo.split('.')[0]
    if (!out.includes(g)) out.push(g)
  }
  return out.sort()
}

const coloresRol = new Map([
  ['administrador', 'dorado'],
  ['fotógrafo', 'rol-fotografo'],
  ['editor', 'rol-editor'],
  ['vendedor', 'rol-vendedor'],
  ['cliente', 'plata'],
])

const pastillaRol = (nombre) => `pastilla ${coloresRol.get(nombre) ?? (nombre ? 'rol-interno' : 'plata')}`

export default function Usuarios({ sesion, permisos }) {
  const token = sesion?.token
  const puedeEditar = (permisos || []).includes('usuarios.gestionar')
  const puedeRoles = (permisos || []).includes('roles.gestionar')

  const puedeClave = puedeEditar && sesion?.rol === 'administrador'
  const [cuentaClave, setCuentaClave] = useState(null)

  const [lista, setLista] = useState(null)     // null = cargando
  const [roles, setRoles] = useState([])
  const [catalogo, setCatalogo] = useState([])
  const [recarga, setRecarga] = useState(0)
  const [recargaRoles, setRecargaRoles] = useState(0)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [rolFiltro, setRolFiltro] = useState('')
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [form, setForm] = useState(null)
  // ── modal de roles ──
  const [rolesAbierto, setRolesAbierto] = useState(false)
  const [rolesVista, setRolesVista] = useState('lista')   // lista | form | permisos
  const [rolesBusqueda, setRolesBusqueda] = useState('')
  const [rolForm, setRolForm] = useState(null)            // { id?, nombre, descripcion }
  const [rolPermisos, setRolPermisos] = useState(null)    // { id, nombre, seleccion }
  const [rolesError, setRolesError] = useState('')
  const [rolesAviso, setRolesAviso] = useState('')
  // el personal y los clientes se eligen en el filtro de rol
  const [verClientes, setVerClientes] = useState(false)
  const elegirRol = (e) => {
    const v = e.target.value
    setForm(null); setError(''); setAviso('')
    setVerClientes(v === 'cliente')
    setRolFiltro(v === 'cliente' ? '' : v)
    setFiltrosAbiertos(true)
  }

  // la búsqueda se aplica con 300 ms de espera para no martillear la API
  useEffect(() => {
    const t = setTimeout(() => setTexto(busqueda.trim()), 300)
    return () => clearTimeout(t)
  }, [busqueda])

  // roles y catálogo de permisos: una vez, para el filtro y el editor
  useEffect(() => {
    let vivo = true
    Promise.all([listarRoles(token), listarPermisos(token)])
      .then(([r, p]) => {
        if (!vivo) return
        setRoles(r)
        setCatalogo(p)
        setError('')
      })
      .catch((e) => { if (vivo) setError(e.message) })
    return () => { vivo = false }
  }, [token, recargaRoles])

  useEffect(() => {
    let vivo = true
    listarUsuarios(token, { buscar: texto, rol: rolFiltro })
      .then((d) => { if (vivo) { setLista(d); setError('') } })
      .catch((e) => { if (vivo) { setLista([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, texto, rolFiltro, recarga])

  const recargar = () => setRecarga((n) => n + 1)
  const rolesPersonal = roles.filter((r) => r.nombre !== 'cliente')
  const personal = lista === null ? null : lista.filter((u) => u.rol !== 'cliente')

  // ── cuentas ─────────────────────────────────────────────
  function abrirNuevo() {
    setError(''); setAviso('')
    setForm({ ...VACIO, rolId: rolesPersonal[0]?.id ?? '' })
  }

  function abrirEdicion(u) {
    setError(''); setAviso('')
    setForm({
      id: u.id,
      nombre: u.nombre,
      usuario: u.usuario,
      email: u.email,
      telefono: u.telefono || '',
      rolId: u.rolId ?? '',
      password: '',
      activo: Boolean(u.activo),
    })
  }

  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function guardar(e) {
    e.preventDefault()
    setError(''); setAviso('')
    const datos = aPayload(form)
    if (!datos.nombre) { setError('El nombre es obligatorio'); return }
    if (!datos.usuario) { setError('El nombre de usuario es obligatorio'); return }
    if (!datos.email) { setError('El correo es obligatorio'); return }
    if (!datos.telefono) { setError('El teléfono es obligatorio'); return }
    if (!form.id && !datos.password) { setError('La contraseña es obligatoria para crear la cuenta'); return }
    if (datos.password && datos.password.length < 6) { setError('La contraseña debe tener al menos 6 caracteres'); return }
    try {
      if (form.id) await editarUsuario(token, form.id, datos)
      else await crearUsuario(token, datos)
      setForm(null)
      setAviso('Usuario guardado correctamente')
      recargar()
    } catch (err) {
      setError(err.message)     // el formulario se queda abierto con lo que habías escrito
    }
  }

  async function eliminar(u) {
    if (!await preguntar(`¿Desactivar a «${u.nombre}»?`)) return
    setError(''); setAviso('')
    try {
      await eliminarUsuario(token, u.id)
      setAviso('Cuenta desactivada')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── MODAL DE ROLES: Esc para cerrar y fondo sin rueda ──
  useEffect(() => {
    const abierto = rolesAbierto
    if (!abierto) return undefined
    const alPulsar = (e) => {
      if (e.key !== 'Escape') return
      if (rolesVista !== 'lista') volverALista()
      else { setRolesAbierto(false); setRolesVista('lista'); setRolesError('') }
    }
    document.addEventListener('keydown', alPulsar)
    document.body.classList.add('modal-abierto')
    return () => {
      document.removeEventListener('keydown', alPulsar)
      document.body.classList.remove('modal-abierto')
    }
  }, [rolesAbierto, rolesVista])

  // ── roles: abrir, crear, editar, borrar y permisos ─────
  function abrirRoles() {
    setRolesError(''); setRolesAviso('')
    setRolesBusqueda('')
    setRolesVista('lista')
    setRolesAbierto(true)
  }

  function cerrarRoles() {
    setRolesAbierto(false)
    setRolesVista('lista')
    setRolesError('')
    setRolesAviso('')
  }

  /** El formulario/permisos es un diálogo ENCIMA: «×», Cancelar o Esc
   *  sólo cierran esa capa y dejan «Roles y permisos» con su lista. */
  function volverALista() {
    setRolesVista('lista')
    setRolesError('')
  }

  function nuevoRol() {
    setRolesError(''); setRolesAviso('')
    setRolForm({ nombre: '', descripcion: '' })
    setRolesVista('form')
  }

  function abrirEdicionRol(r) {
    setRolesError(''); setRolesAviso('')
    setRolForm({ id: r.id, nombre: r.nombre, descripcion: r.descripcion || '' })
    setRolesVista('form')
  }

  async function guardarRol(e) {
    e.preventDefault()
    setRolesError(''); setRolesAviso('')
    const datos = {
      nombre: (rolForm.nombre || '').trim(),
      descripcion: (rolForm.descripcion || '').trim(),
    }
    if (!datos.nombre) { setRolesError('El nombre del rol es obligatorio'); return }
    try {
      if (rolForm.id) {
        await editarRol(token, rolForm.id, datos)
        setRolesAviso(`Rol «${datos.nombre}» actualizado`)
      } else {
        await crearRol(token, datos)
        setRolesAviso(`Rol «${datos.nombre}» creado`)
      }
      setRolForm(null)
      setRolesVista('lista')
      setRecargaRoles((n) => n + 1)
      setRecarga((n) => n + 1)
    } catch (err) {
      setRolesError(err.message)   // el formulario se queda abierto
    }
  }

  async function pedirBorradoRol(r) {
    if (!await preguntar(`¿Eliminar el rol «${r.nombre}»?`)) return
    setRolesError(''); setRolesAviso('')
    try {
      await eliminarRol(token, r.id)
      setRolesAviso(`Rol «${r.nombre}» eliminado`)
      setRecargaRoles((n) => n + 1)
      setRecarga((n) => n + 1)
    } catch (err) {
      setRolesError(err.message)
    }
  }

  // ── matriz de permisos ──────────────────────────────────
  function abrirPermisos(r) {
    setRolesError(''); setRolesAviso('')
    setRolPermisos({ id: r.id, nombre: r.nombre, seleccion: [...(r.permisos || [])] })
    setRolesVista('permisos')
  }

  const alternar = (codigo) => setRolPermisos((r) => ({
    ...r,
    seleccion: r.seleccion.includes(codigo)
      ? r.seleccion.filter((c) => c !== codigo)
      : [...r.seleccion, codigo],
  }))

  async function guardarPermisos(e) {
    e.preventDefault()
    setRolesError(''); setRolesAviso('')
    try {
      await guardarPermisosRol(token, rolPermisos.id, rolPermisos.seleccion)
      const nombre = rolPermisos.nombre
      setRolPermisos(null)
      setRolesVista('lista')
      setRolesAviso(`Permisos de «${nombre}» guardados`)
      setRecargaRoles((n) => n + 1)
      setRecarga((n) => n + 1)
    } catch (err) {
      setRolesError(err.message)
    }
  }

  // filtro del modal: nombre, descripción o cualquier permiso del rol
  const filtro = rolesBusqueda.trim().toLowerCase()
  const rolesFiltrados = !filtro
    ? roles
    : roles.filter((r) =>
        (r.nombre || '').toLowerCase().includes(filtro)
        || (r.descripcion || '').toLowerCase().includes(filtro)
        || (r.permisos || []).some((p) => p.toLowerCase().includes(filtro)))

  const filtroRol = (
    <label className="campo">
      <span>Rol</span>
      <select className="selector" aria-label="Rol" data-campo="rol" value={verClientes ? 'cliente' : rolFiltro} onChange={elegirRol}>
        <option value="">Todo el personal</option>
        {rolesPersonal.map((r) => (
          <option key={r.id} value={r.id}>{r.nombre.charAt(0).toUpperCase() + r.nombre.slice(1)}</option>
        ))}
        <option value="cliente">Clientes</option>
      </select>
    </label>
  )

  return (
    verClientes ? (
      <div className="pagina pagina-usuarios">
        <UsuariosClientes sesion={sesion} admin={puedeEditar} filtroRol={filtroRol} rolClienteId={roles.find((r) => r.nombre === 'cliente')?.id} />
      </div>
    ) :
    <div className="pagina pagina-usuarios">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      <Aviso texto={rolesError} onCerrar={() => setRolesError('')} />
      <Aviso texto={rolesAviso} tipo="ok" onCerrar={() => setRolesAviso('')} />
      {/* ── barra de herramientas ── */}
      <div className="pagina-barra">
        <div className="clientes-busqueda-principal">
          <input
            className="buscar"
            type="search"
            placeholder="Buscar usuario por nombre, usuario o correo…"
            aria-label="Buscar usuario"
            data-campo="buscar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <button
            type="button"
            className="boton boton-buscar-documento"
            aria-label="Buscar usuario"
            title="Buscar usuario"
            onClick={() => setTexto(busqueda.trim())}
          >
            <Icono nombre="buscar" tamano={18} />
          </button>
        </div>

        <button
          type="button"
          className="boton boton-filtros-clientes"
          aria-label="Mostrar filtros"
          title="Mostrar filtros"
          aria-expanded={filtrosAbiertos}
          onClick={() => setFiltrosAbiertos((v) => !v)}
        >
          <Icono nombre="filtros" tamano={18} />
        </button>

        <button
          type="button"
          className="boton boton-nuevo-cliente"
          data-campo="abrir-roles"
          aria-haspopup="dialog"
          onClick={abrirRoles}
        >
          Roles
        </button>

        {puedeEditar && !form && (
          <button type="button" className="boton boton-nuevo-cliente" onClick={abrirNuevo}>
            Nuevo usuario
          </button>
        )}
      </div>

      {filtrosAbiertos && (
        <div className="clientes-filtros-desplegable">
          {filtroRol}
        </div>
      )}


      {/* ── alta / edición ── */}
      {form && (
        <form className="formulario" onSubmit={guardar} onInvalid={e => {
          e.preventDefault()
          const campo = e.target.dataset.campo
          if (campo === 'telefono' && e.target.validity.valueMissing) setError('El teléfono es obligatorio')
          else if (campo === 'email') setError(e.target.validity.valueMissing ? 'El correo es obligatorio' : 'El correo no es válido')
          else setError(e.target.validationMessage)
        }}>
          <div className="formulario-titulo">
            <h3>{form.id ? 'Editar usuario' : 'Nuevo usuario'}</h3>
            <button
              type="button"
              className="modal-cerrar"
              aria-label="Cerrar formulario de usuario"
              onClick={() => { setForm(null); setError('') }}
            >
              ×
            </button>
          </div>

          <div className="modal-cuerpo">
          <div className="formulario-rejilla">
            <label className="campo">
              <span>Nombre completo *</span>
              <input
                data-campo="nombre"
                value={form.nombre}
                onChange={set('nombre')}
                maxLength={100}
                required
              />
            </label>

            <label className="campo">
              <span>Nombre de usuario *</span>
              <input
                data-campo="usuario"
                value={form.usuario}
                onChange={set('usuario')}
                maxLength={50}
                placeholder="para entrar al panel"
                required
              />
            </label>

            <label className="campo">
              <span>Correo personal *</span>
              <input
                data-campo="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={set('email')}
                maxLength={150}
                required
              />
            </label>

            <label className="campo">
              <span>Celular *</span>
              <input
                data-campo="telefono"
                {...CAMPO_CELULAR}
                value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: soloCelular(e.target.value) })}
                required
              />
            </label>

            <label className="campo">
              <span>Rol *</span>
              <select
                className="selector"
                data-campo="rolId"
                value={String(form.rolId)}
                onChange={set('rolId')}
                required
              >
                <option value="">Elige un rol</option>
                {rolesPersonal.map((r) => (
                  <option key={r.id} value={r.id}>{r.nombre}</option>
                ))}
              </select>
              <small className="campo-ayuda">
                El rol decide qué puede hacer la cuenta (ver «Roles y permisos»).
              </small>
            </label>

            <label className="campo">
              <span>{form.id ? 'Contraseña nueva' : 'Contraseña *'}</span>
              <input
                data-campo="password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={set('password')}
                maxLength={100}
                placeholder={form.id ? 'en blanco = no cambiarla' : 'mínimo 6 caracteres'}
                required={!form.id}
              />
              <small className="campo-ayuda">
                {form.id
                  ? 'Escríbela sólo si quieres cambiarla; nunca se muestra.'
                  : 'Mínimo 6 caracteres.'}
              </small>
            </label>

            <label className="campo">
              <span>Estado de la cuenta</span>
              <select
                className="selector"
                data-campo="activo"
                value={String(form.activo)}
                onChange={(e) => setForm({ ...form, activo: e.target.value === 'true' })}
              >
                <option value="true">Activa (puede entrar)</option>
                <option value="false">Desactivada (no puede entrar)</option>
              </select>
            </label>
          </div>
          </div>


          <div className="formulario-pie">
            <button type="submit" className="boton">Guardar</button>
            <button
              type="button"
              className="boton boton-secundario"
              onClick={() => { setForm(null); setError('') }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* ── listado ── */}
      {personal === null && <p className="modulo-estado">Cargando usuarios…</p>}

      {personal && personal.length === 0 && (
        <p className="modulo-estado">
          {texto || rolFiltro
            ? 'Ningún usuario coincide con la búsqueda.'
            : 'Todavía no hay cuentas de usuario.'}
        </p>
      )}

      {personal && personal.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Correo</th>
                <th>Teléfono</th>
                <th>Rol</th>
                <th>Estado</th>
                {puedeEditar && <th className={`usuarios-acciones-columna${puedeClave ? ' usuarios-acciones-clave' : ''}`}>Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {personal.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="cuenta-persona">
                      <span className="cuenta-inicial" aria-hidden="true">{iniciales(u.nombre)}</span>
                      <span><strong>{u.nombre}</strong><small className="tabla-nota">{u.usuario}</small></span>
                    </div>
                  </td>
                  <td><span className="usuario-correo" title={u.email}>{(u.email || '—').split('@')[0]}{u.email?.includes('@') && <><wbr />@{u.email.split('@')[1]}</>}</span></td>
                  <td>{u.telefono || '—'}</td>
                  <td>
                    <span className={pastillaRol(u.rol)}>{u.rol || '—'}</span>
                  </td>
                  <td>
                    <span className={'cuenta-estado' + (u.activo ? '' : ' apagada')}>
                      {u.activo ? 'Activa' : 'Desactivada'}
                    </span>
                  </td>
                  {puedeEditar && (
                    <td className="tabla-acciones">
                      <div className="usuarios-acciones-grupo">
                        <button
                          type="button"
                          className="enlace accion-icono"
                          aria-label={`Editar ${u.nombre}`}
                          title="Editar"
                          onClick={() => abrirEdicion(u)}
                        >
                          <Icono nombre="editar" tamano={17} />
                        </button>
                        {puedeClave && u.rol === 'cliente' && (
                          <button type="button" className="enlace accion-icono accion-clave" title="Gestionar clave"
                            aria-label={`Gestionar clave de ${u.nombre}`} onClick={() => setCuentaClave(u)}>
                            <Icono nombre="llave" tamano={17} />
                          </button>
                        )}
                        {u.activo && (
                          <button
                            type="button"
                            className="enlace peligro accion-icono"
                            aria-label={`Desactivar ${u.nombre}`}
                            title="Desactivar"
                            onClick={() => eliminar(u)}
                          >
                            <Icono nombre="eliminar" tamano={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── MODAL «ROLES Y PERMISOS»: buscar, crear, editar y asignar ── */}
      {cuentaClave && <ClaveCliente token={token} cuenta={cuentaClave} onCerrar={() => setCuentaClave(null)} />}

      {rolesAbierto && (
        <div className="notificacion-fondo" role="presentation" onMouseDown={cerrarRoles}>
          <section
            className="confirmacion-modal roles-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="roles-modal-titulo"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="confirmacion-modal-cabecera">
              <h3 id="roles-modal-titulo">Roles y permisos</h3>
              <button
                type="button"
                className="modal-cerrar"
                aria-label="Cerrar roles"
                onClick={cerrarRoles}
              >
                ×
              </button>
            </div>

            <div className="roles-modal-cuerpo">
              {/* ── vista 1: listado con búsqueda (siempre a la vista) ── */}
              <>
                <div className="roles-barra">
                  <input
                    className="buscar"
                    type="search"
                    placeholder="Buscar rol por nombre, descripción o permiso…"
                    aria-label="Buscar rol"
                    data-campo="buscar-roles"
                    value={rolesBusqueda}
                    onChange={(e) => setRolesBusqueda(e.target.value)}
                  />
                  {puedeRoles && (
                    <button type="button" className="boton boton-nuevo-cliente" onClick={nuevoRol}>
                      Nuevo rol
                    </button>
                  )}
                </div>

                {rolesFiltrados.length === 0 ? (
                  <p className="modulo-estado">
                    {roles.length
                      ? 'Ningún rol coincide con la búsqueda.'
                      : 'Todavía no hay roles.'}
                  </p>
                ) : (
                  <div className="tabla-envoltura">
                    <table className="tabla">
                      <thead>
                        <tr>
                          <th>Rol</th>
                          <th>Descripción</th>
                          <th>Permisos</th>
                          {puedeRoles && <th>Acciones</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {rolesFiltrados.map((r) => (
                          <tr key={r.id}>
                            <td><span className={pastillaRol(r.nombre)}>{r.nombre}</span></td>
                            <td>{r.descripcion || '—'}</td>
                            <td>
                              <strong>{(r.permisos || []).length} {(r.permisos || []).length === 1 ? 'permiso' : 'permisos'}</strong>
                              <small className="tabla-nota">
                                {modulosDe(r.permisos) || 'Sin permisos'}
                              </small>
                            </td>
                            {puedeRoles && (
                              <td className="tabla-acciones">
                                <button
                                  type="button"
                                  className="enlace accion-icono"
                                  aria-label={`Editar ${r.nombre}`}
                                  title="Editar rol"
                                  onClick={() => abrirEdicionRol(r)}
                                >
                                  <Icono nombre="editar" tamano={17} />
                                </button>
                                <button
                                  type="button"
                                  className="enlace accion-icono"
                                  aria-label={`Permisos de ${r.nombre}`}
                                  title="Permisos"
                                  onClick={() => abrirPermisos(r)}
                                >
                                  <Icono nombre="configuracion" tamano={17} />
                                </button>
                                <button
                                  type="button"
                                  className="enlace peligro accion-icono"
                                  aria-label={`Eliminar ${r.nombre}`}
                                  title="Eliminar rol"
                                  onClick={() => pedirBorradoRol(r)}
                                >
                                  <Icono nombre="eliminar" tamano={17} />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

              </>
            </div>
          </section>
        </div>
      )}

      {/* ── diálogo ENCIMA: alta, edición y permisos del rol ── */}
      {rolesAbierto && rolesVista !== 'lista' && (
        <div className="notificacion-fondo" role="presentation" onMouseDown={volverALista}>
          <section
            className="confirmacion-modal roles-modal roles-modal-emergente"
            role="dialog"
            aria-modal="true"
            aria-labelledby="roles-form-titulo"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="confirmacion-modal-cabecera">
              <h3 id="roles-form-titulo">Roles y permisos</h3>
              <button
                type="button"
                className="modal-cerrar"
                aria-label="Cerrar formulario"
                onClick={volverALista}
              >
                ×
              </button>
            </div>

            <div className="roles-modal-cuerpo">
              {rolesVista === 'form' && rolForm && (
                <form className="formulario roles-formulario" onSubmit={guardarRol}>
                  <h4 className="roles-subtitulo">{rolForm.id ? 'Editar rol' : 'Nuevo rol'}</h4>
                  <div className="formulario-rejilla">
                    <label className="campo">
                      <span>Nombre del rol *</span>
                      <input
                        data-campo="nombre-rol"
                        value={rolForm.nombre}
                        onChange={(e) => setRolForm({ ...rolForm, nombre: e.target.value })}
                        maxLength={50}
                        placeholder="p. ej. Coordinador"
                        required
                      />
                    </label>

                    <label className="campo">
                      <span>Descripción</span>
                      <input
                        data-campo="descripcion-rol"
                        value={rolForm.descripcion}
                        onChange={(e) => setRolForm({ ...rolForm, descripcion: e.target.value })}
                        maxLength={255}
                        placeholder="qué puede hacer este rol"
                      />
                    </label>
                  </div>

                  <p className="campo-ayuda">
                    Guardado el rol, vuelve a la lista y pulsa su botón de permisos
                    para decidir qué puede hacer.
                  </p>


                  <div className="formulario-pie">
                    <button type="submit" className="boton">Guardar</button>
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => { setRolesVista('lista'); setRolesError('') }}
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              {/* ── vista 3: matriz de permisos ── */}
              {rolesVista === 'permisos' && rolPermisos && (
                <form className="formulario roles-formulario" onSubmit={guardarPermisos}>
                  <h4 className="roles-subtitulo">Permisos de «{rolPermisos.nombre}»</h4>
                  <div className="permisos-rejilla">
                    {gruposDe(catalogo).map((g) => (
                      <fieldset className="permisos-grupo" key={g}>
                        <legend>{GRUPOS[g] || g}</legend>
                        {catalogo
                          .filter((p) => p.codigo.startsWith(`${g}.`))
                          .map((p) => (
                            <label className="permiso-casilla" key={p.codigo}>
                              <input
                                type="checkbox"
                                data-permiso={p.codigo}
                                checked={rolPermisos.seleccion.includes(p.codigo)}
                                onChange={() => alternar(p.codigo)}
                              />
                              <span>{p.descripcion}</span>
                              <small className="campo-ayuda">{p.codigo}</small>
                            </label>
                          ))}
                      </fieldset>
                    ))}
                  </div>

                  <p className="campo-ayuda">
                    {sesion?.rol === rolPermisos.nombre
                      ? 'Estás editando tu propio rol: si quitas permisos podrás perder acceso al panel.'
                      : 'Al guardar se reemplaza la lista entera de permisos del rol.'}
                  </p>


                  <div className="formulario-pie">
                    <button type="submit" className="boton">Guardar permisos</button>
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => { setRolPermisos(null); setRolesVista('lista'); setRolesError('') }}
                    >
                      Volver a roles
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      )}



    </div>
  )
}

export function ClaveCliente({ token, cuenta, onCerrar, ruta = '/api/usuarios' }) {
  const [clave, setClave] = useState('')
  const [visible, setVisible] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  async function ejecutar(accion) {
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      if (accion === 'copiar') {
        await navigator.clipboard.writeText(clave)
        setAviso('Clave copiada')
        return
      }
      if (accion === 'generar' && !await preguntar('¿Generar una clave nueva? La anterior dejará de funcionar.')) return
      if (accion === 'guardar' && !clave.trim()) throw new Error('Escribe la nueva clave')
      const opciones = { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      if (accion !== 'ver') {
        opciones.method = 'POST'
        opciones.body = JSON.stringify(accion === 'guardar' ? { clave } : {})
      }
      const respuesta = await pedir(`${ruta}/${cuenta.id}/clave`, opciones)
      setClave(respuesta.clave)
      setVisible(accion === 'ver')
      if (accion !== 'ver') setAviso('Clave actualizada')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="notificacion-fondo" onMouseDown={ocupado ? undefined : onCerrar}>
      <section className="confirmacion-modal clave-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-clave"
        onMouseDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape' && !ocupado) onCerrar() }}>
        <div className="confirmacion-modal-cabecera">
          <h3 id="titulo-clave"><Icono nombre="llave" tamano={19} /> Clave de cliente</h3>
          <button
            type="button"
            className="modal-cerrar"
            aria-label="Cerrar formulario de clave"
            disabled={ocupado}
            onClick={onCerrar}
          >
            ×
          </button>
        </div>
        <form className="clave-modal-form" onSubmit={e => { e.preventDefault(); ejecutar('guardar') }}>
          <label className="campo"><span>Usuario</span><input readOnly value={cuenta.usuario} /></label>
          <div className="campo">
            <label htmlFor="clave-cliente">Clave</label>
            <div className="clave-modal-entrada">
              <input id="clave-cliente" type={visible ? 'text' : 'password'} autoComplete="new-password"
                placeholder="Escribe una nueva clave" value={clave}
                onChange={e => setClave(e.target.value)} disabled={ocupado} />
              <button type="button" className="clave-modal-accion" disabled={ocupado}
                aria-label={visible ? 'Ocultar clave' : 'Ver clave'} title={visible ? 'Ocultar clave' : 'Ver clave'}
                onClick={() => visible ? setVisible(false) : clave ? setVisible(true) : ejecutar('ver')}>
                <Icono nombre={visible ? 'ojoTachado' : 'ojo'} tamano={18} />
              </button>
              <button type="button" className="clave-modal-accion" disabled={ocupado || !clave}
                aria-label="Copiar clave" title="Copiar clave" onClick={() => ejecutar('copiar')}>
                <Icono nombre="copiar" tamano={18} />
              </button>
            </div>
          </div>
          <div className="clave-modal-pie">
            <button type="button" className="boton boton-secundario" disabled={ocupado}
              onClick={() => ejecutar('generar')}>Generar nueva</button>
            <button type="submit" className="boton" disabled={ocupado || !clave.trim()}>Guardar</button>
          </div>
        </form>
        <Aviso texto={error} onCerrar={() => setError('')} />
        <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      </section>
    </div>
  )
}
