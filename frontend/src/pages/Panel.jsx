import { CAMPO_CELULAR, limpiarCelular } from '../celular.js'
import { permitirCobro } from '../sonidos.js'
import Aviso, { preguntar } from '../components/Aviso.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icono from '../components/Icono.jsx'
import { conToken, miAgenda, pedir, obtenerPermisos, obtenerModuloCatalogo, crearCliente, identificarCliente, listarClientes, listarVentas, crearVenta, cobrarVenta, verVenta, eliminarVenta, anularVenta, reprogramarVenta, reprogramacionesVenta, horasAdicionales, pendientesInicio, resumenInicio, reprogramarSesionVenta, programarSesionVenta, personalSesiones } from '../api.js'
import ComprobanteCampo from '../components/ComprobanteCampo.jsx'
import ElegirPaquete, { componentesDe } from '../components/ElegirPaquete.jsx'
import ProgramarServicio from '../components/ProgramarServicio.jsx'
import { CAMPO_HORA, escribirHora } from '../hora.js'
import Notificaciones from '../components/Notificaciones.jsx'
import CobrarForm from '../components/CobrarForm.jsx'
import SubMenu from '../components/SubMenu.jsx'
import BarraApp from '../components/BarraApp.jsx'
import { enApp } from '../movil.js'
import DetalleVenta from '../components/DetalleVenta.jsx'
import Boleta from '../components/Boleta.jsx'
import { SelectorMetodo, textosComprobante, useMetodos } from '../components/MetodoPago.jsx'
import { cuandoPaga, leerPlan, repartir, venceCuota, vencimientosSugeridos } from '../planPagos.js'
import { hoyLocal } from '../galerias.js'
import { irAPendiente } from '../pendientes.js'
import Caja from './panel/Caja.jsx'
import Clientes from './panel/Clientes.jsx'
import Fotos from './panel/Fotos.jsx'
import MisFotos from './panel/MisFotos.jsx'
import Cronograma from './panel/Cronograma.jsx'
import Catalogo from './panel/Catalogo.jsx'
import Configuracion from './panel/Configuracion.jsx'
import { MiPerfil } from './panel/Cuenta.jsx'
import MiAgenda from './panel/MiAgenda.jsx'
import Asistencia from './panel/Asistencia.jsx'
import { InicioEditor, MisTrabajos, Produccion } from './panel/Editor.jsx'
import { AyudaCliente, InicioCliente, MisPagos, MisSesionesCliente } from './panel/Portal.jsx'
import Usuarios from './panel/Usuarios.jsx'
import UsuariosClientes from './panel/UsuariosClientes.jsx'
import Reportes from './panel/Reportes.jsx'
import Reserva from './panel/Reserva.jsx'

/**
 * Panel de administración �?" layout lateral estilo dashboard:
 *   [ sidebar con logo + menú ]  [ header ]  [ visor de contenido ]
 *
 * El menú se arma con los permisos reales que devuelve la API
 * (GET /api/auth/permisos): cada sección se oculta si el rol no la puede ver.
 */

const SECCIONES = [
  { id: 'inicio', icono: 'inicio', titulo: 'Inicio',
    desc: 'Resumen general del estudio', porRol: { editor: { desc: 'Panel del editor' } } },

  // ── portal del cliente ──
  { id: 'mis-sesiones', icono: 'cronograma', titulo: 'Mis sesiones',
    desc: 'Tu espacio en FotoArte', roles: ['cliente'] },

  { id: 'mis-pagos', icono: 'dolar', titulo: 'Mis pagos',
    desc: 'Tu espacio en FotoArte', roles: ['cliente'] },

  { id: 'reserva', icono: 'mas', titulo: 'Nueva reserva',
    desc: 'Programa la sesión, cobra el adelanto y entrega el acceso al cliente',
    requiere: ['pedidos.gestionar'], ocultoEnMenu: true },

  { id: 'mis-fotos', icono: 'corazon', titulo: 'Mis fotos',
    desc: 'Tus sesiones: marca con un corazón las que quieres imprimir',
    roles: ['cliente'] },

  { id: 'fotos', icono: 'sesiones', titulo: 'Sesiones',
    desc: 'Las sesiones de cada cliente, sus fotos y lo que eligió',
    requiere: ['pedidos.gestionar', 'fotos.subir'],
    // para el fotógrafo es el paso después de la sesión
    porRol: {
      'fotógrafo': { titulo: 'Subir fotos', desc: 'Sube las fotos, deja el material para el editor y avisa al cliente' },
      editor: { titulo: 'Mis trabajos', desc: 'Panel del editor', icono: 'catalogo' },
    } },

  { id: 'caja', icono: 'caja', titulo: 'Caja',
    desc: 'Lo que falta cobrar y lo cobrado en el día',
    requiere: ['ventas.gestionar'] },

  { id: 'cronograma', icono: 'cronograma', titulo: 'Cronograma',
    desc: 'Agenda de sesiones fotográficas por cliente y fotógrafo',
    requiere: ['sesiones.ver'], ocultoPara: ['cliente', 'fotógrafo', 'editor'] },

  { id: 'mi-agenda', icono: 'cronograma', titulo: 'Mi agenda',
    desc: 'Tus sesiones del mes en el calendario, o por día en la lista',
    roles: ['fotógrafo'] },

  { id: 'produccion', icono: 'pedidos', titulo: 'Producción',
    desc: 'Prepara los productos físicos de tus trabajos.',
    roles: ['editor'] },

  { id: 'asistencia', icono: 'editar', titulo: 'Asistencia',
    desc: 'Registra si el cliente asistió y marca la sesión como realizada',
    roles: ['fotógrafo'] },

  { id: 'ventas', icono: 'dolar', titulo: 'Ventas',
    desc: 'Registro y seguimiento de ventas del estudio',
    requiere: ['ventas.gestionar'] },

  { id: 'clientes', icono: 'clientes', titulo: 'Clientes',
    desc: 'Fichas de contacto, historial y entregas realizadas',
    requiere: ['clientes.ver'], ocultoPara: ['fotógrafo'] },

  { id: 'catalogo', icono: 'catalogo', titulo: 'Catálogo',
    desc: 'Paquetes, servicios y productos del estudio',
    sub: [
      { id: 'paquetes', icono: 'pedidos', titulo: 'Paquetes', desc: 'Servicios y productos juntos, con su precio y sus cuotas' },
      { id: 'servicios', icono: 'sesiones', titulo: 'Servicios', desc: 'Sesiones y trabajos que se programan en el Cronograma' },
      { id: 'productos', icono: 'marco', titulo: 'Productos', desc: 'Lo que se entrega: impresiones, álbumes, cuadros…' },
    ],
    // administrador y vendedor crean y editan paquetes, servicios y productos
    requiere: ['configuracion.gestionar', 'ventas.gestionar'] },

  { id: 'usuarios', icono: 'usuarios', titulo: 'Usuarios',
    desc: 'Cuentas de usuario, roles y permisos',
    requiere: ['usuarios.ver'] },

  // el vendedor: solo las cuentas de sus clientes (crear y dar la clave)
  { id: 'cuentas-clientes', icono: 'usuarios', titulo: 'Usuarios',
    desc: 'Cuentas de acceso de los clientes al portal',
    requiere: ['pedidos.gestionar'], roles: ['vendedor'] },

  { id: 'configuracion', icono: 'configuracion', titulo: 'Configuración',
    desc: 'Horarios, feriados, tipos de pago y reglas del estudio',
    requiere: ['configuracion.gestionar'] },

  { id: 'reportes', icono: 'reportes', titulo: 'Reportes',
    desc: 'Ventas, sesiones atendidas y estadísticas del estudio',
    requiere: ['reportes.ver'] },

  // «Mi perfil» también está en el menú de usuario; «Ayuda», solo ahí
  { id: 'perfil', icono: 'perfil', titulo: 'Mi perfil',
    desc: 'Tu foto y los datos de tu cuenta' },

  { id: 'ayuda', icono: 'ayuda', titulo: 'Ayuda',
    desc: 'Cómo trabajar con el panel',
    ocultoEnMenu: true },
]

const ORDEN_POR_ROL = {
  'fotógrafo': ['inicio', 'mi-agenda', 'asistencia', 'fotos', 'perfil'],
  editor: ['inicio', 'fotos', 'produccion', 'perfil'],
  cliente: ['inicio', 'mis-sesiones', 'mis-fotos', 'mis-pagos', 'perfil'],
}

/** Iniciales del avatar a partir del nombre completo. */
function iniciales(nombre) {
  return (nombre || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

const CLAVE_LATERAL = 'fotoarte_sidebar_contraido'

/** ¿El usuario había contraído el sidebar en una visita anterior? */
function leerLateraL() {
  try {
    return !window.matchMedia('(max-width: 900px)').matches &&
      localStorage.getItem(CLAVE_LATERAL) === '1'
  } catch {
    return false
  }
}

function guardarLateraL(v) {
  try {
    localStorage.setItem(CLAVE_LATERAL, v ? '1' : '0')
  } catch {
    /* almacenamiento no disponible: se recuerda sólo en esta sesión */
  }
}

export default function Panel({ sesion, seccion, detalle, onSeccion, onSalir, onSesion }) {
  const [perfil, setPerfil] = useState(null)
  useEffect(() => {
    let vivo = true
    pedir('/api/perfil', { headers: conToken(sesion.token) }).then((p) => vivo && setPerfil(p)).catch(() => {})
    return () => { vivo = false }
  }, [sesion.token])
  const [permisos, setPermisos] = useState(null)   // null = cargando
  const [fallo, setFallo] = useState('')
  const [contraido, setContraido] = useState(leerLateraL)
  // «Ver sesiones» pedido desde Ventas: cambia de sección y abre la lista
  const [pedidoSesiones, setPedidoSesiones] = useState(0)

  /** Contrae o expande el sidebar y lo recuerda. */
  const alternar = (valor) => {
    setContraido(valor)
    guardarLateraL(valor)
  }

  // en móvil no hay sidebar vertical: nunca debe quedar contraído
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    const alCambiar = (e) => { if (e.matches) alternar(false) }
    if (mq.matches) alternar(false)
    mq.addEventListener('change', alCambiar)
    return () => mq.removeEventListener('change', alCambiar)
  }, [])

  useEffect(() => {
    let vivo = true
    // al renovar el token (p. ej. al cambiar el correo en Mi perfil) se conservan los
    // permisos actuales mientras llegan los nuevos: así no se cierra la pantalla abierta
    setFallo('')
    obtenerPermisos(sesion.token)
      .then((d) => { if (!vivo) return; const lista = Array.isArray(d.permisos) ? d.permisos : []; permitirCobro(lista.includes('ventas.gestionar')); setPermisos(lista) })
      .catch((e) => vivo && setFallo(e.message))
    return () => { vivo = false }
  }, [sesion.token])

  /** Secciones que este rol puede ver (incluye perfil y ayuda). */
  const permitidas = useMemo(() => {
    if (!Array.isArray(permisos)) return []
    const lista = SECCIONES.filter(
      (s) => (!s.requiere || s.requiere.some((p) => permisos.includes(p)))
        && (!s.roles || s.roles.includes(sesion.rol)) && ![].concat(s.ocultoPara || []).includes(sesion.rol),
    ).map((s) => (s.porRol?.[sesion.rol] ? { ...s, ...s.porRol[sesion.rol] } : s))
    // el fotógrafo ve el menú en el orden en que trabaja
    const orden = ORDEN_POR_ROL[sesion.rol]
    return orden ? [...lista].sort((a, b) => (orden.indexOf(a.id) + 1 || 99) - (orden.indexOf(b.id) + 1 || 99)) : lista
  }, [permisos, sesion.rol])

  /** Las que aparecen en el menú lateral (sin perfil ni ayuda). */
  const visibles = useMemo(
    () => permitidas.filter((s) => !s.ocultoEnMenu),
    [permitidas],
  )


  // si la sección de la URL no está permitida, caemos al inicio
  const activa =
    permitidas.find((s) => s.id === seccion) || visibles[0] || SECCIONES[0]
  const subActivo = activa.sub && (activa.sub.find((s) => s.id === detalle) || activa.sub[0])

  // �"?�"? menú desplegable del usuario (header) �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?
  const [menuUsuario, setMenuUsuario] = useState(false)
  const refUsuario = useRef(null)

  // se cierra al pulsar fuera y con Escape
  useEffect(() => {
    if (!menuUsuario) return undefined

    const fuera = (e) => {
      if (refUsuario.current && !refUsuario.current.contains(e.target)) {
        setMenuUsuario(false)
      }
    }
    const tecla = (e) => {
      if (e.key === 'Escape') setMenuUsuario(false)
    }

    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [menuUsuario])

  // se cierra al navegar a otra sección
  useEffect(() => { setMenuUsuario(false) }, [seccion])

  // en móvil el menú es una barra que se desliza: la opción activa, a la vista
  const refMenu = useRef(null)
  useEffect(() => {
    const menu = refMenu.current
    const boton = menu?.querySelector('.menu-item.activo')
    if (!boton || menu.scrollWidth <= menu.clientWidth) return
    menu.scrollLeft = boton.offsetLeft - menu.offsetLeft - (menu.clientWidth - boton.offsetWidth) / 2
  }, [activa.id, detalle, visibles.length])

  const irASeccion = (id) => {
    setMenuUsuario(false)
    onSeccion(id)
  }

  return (
    <div className={(contraido ? 'panel panel-contraido' : 'panel') + (sesion.rol === 'cliente' ? ' panel-cliente' : '')}>
      {/* �"?�"? barra lateral �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"? */}
      <aside className="lateral">
        <div className="lateral-marca">
          <img
            src={contraido ? '/logo-sin-letras.svg' : '/logo-con-letras.svg'}
            alt="Foto Arte"
          />
        </div>

        <nav className="menu" ref={refMenu} aria-label="Secciones del panel">
          {permisos === null && !fallo && (
            <p className="menu-cargando">Verificando permisos…</p>
          )}

          <Aviso texto={fallo} onCerrar={() => setFallo('')} />

          {visibles.map((s) => s.sub ? (
            <SubMenu key={s.id} seccion={s} clase="menu-item" activo={activa.id === s.id} sub={subActivo?.id} />
          ) : (
            <button
              key={s.id}
              className={'menu-item' + (activa.id === s.id ? ' activo' : '')}
              onClick={() => onSeccion(s.id)}
              aria-current={activa.id === s.id ? 'page' : undefined}
              aria-label={s.titulo}
              title={s.titulo}
            >
              <Icono nombre={s.icono} tamano={19} />
              <span>{s.titulo}</span>
            </button>
          ))}
        </nav>

        <button
          className="menu-item menu-salir"
          onClick={onSalir}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <Icono nombre="salir" tamano={19} />
          <span>Cerrar sesión</span>
        </button>

        {/* �snico botón de control: hijo del sidebar y centrado sobre su
            borde derecho (mitad dentro, mitad fuera). Expandido «<»
            contrae; contraído «>» expande. Reemplaza a la antigua X. */}
        <button
          className="lateral-toggle"
          onClick={() => alternar(!contraido)}
          aria-label={contraido ? 'Expandir el menú' : 'Contraer el menú'}
          aria-expanded={!contraido}
          title={contraido ? 'Expandir el menú' : 'Contraer el menú'}
        >
          <Icono nombre={contraido ? 'abrir' : 'contraer'} tamano={16} />
        </button>
      </aside>

      {/* �"?�"? zona principal �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"? */}
      <div className="panel-principal">
        <header className="panel-header">
          <div>
            <h1>{(subActivo || activa).titulo}</h1>
            <p className="panel-header-sub">
              {sesion.rol === 'cliente' ? 'Tu espacio en FotoArte'
                : sesion.rol === 'editor' && activa.id !== 'produccion' ? 'Panel del editor'
                : activa.id === 'inicio' ? ({ administrador: 'Panel de administración', vendedor: 'Panel de ventas', 'fotógrafo': 'Panel del fotógrafo' }[sesion.rol] || 'Estudio Foto Arte')
                : (subActivo || activa).desc}
            </p>
          </div>

          {/* �"?�"? menú de usuario (botón único + desplegable) �"?�"? */}
          <Notificaciones token={sesion.token} rol={sesion.rol} />
          <div className="panel-usuario" ref={refUsuario}>
            <button
              className={'panel-usuario-boton' + (menuUsuario ? ' abierto' : '')}
              onClick={() => setMenuUsuario((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuUsuario}
              aria-label={'Menú de ' + sesion.nombre}
            >
              <span className="avatar" aria-hidden="true">{perfil?.foto ? <img src={perfil.foto} alt="" /> : iniciales(sesion.nombre)}</span>

              <span className="panel-usuario-nombre">
                {sesion.rol === 'cliente' ? sesion.nombre.split(' ')[0] : sesion.nombre}
                <em>{sesion.rol}</em>
              </span>

              <Icono nombre="chevron" tamano={16} className="chevron" />
            </button>

            {/* flotante: fuera del flujo, no cambia la altura del header */}
            <div
              className={'menu-usuario' + (menuUsuario ? ' abierto' : '')}
              role="menu"
              aria-hidden={!menuUsuario}
            >
              <button
                className="menu-usuario-item"
                role="menuitem"
                tabIndex={menuUsuario ? 0 : -1}
                onClick={() => irASeccion('perfil')}
              >
                <Icono nombre="perfil" tamano={17} />
                Mi perfil
              </button>

              {permitidas.some((s) => s.id === 'configuracion') && (
                <button
                  className="menu-usuario-item"
                  role="menuitem"
                  tabIndex={menuUsuario ? 0 : -1}
                  onClick={() => irASeccion('configuracion')}
                >
                  <Icono nombre="configuracion" tamano={17} />
                  Configuración
                </button>
              )}

              <button
                className="menu-usuario-item"
                role="menuitem"
                tabIndex={menuUsuario ? 0 : -1}
                onClick={() => irASeccion('ayuda')}
              >
                <Icono nombre="ayuda" tamano={17} />
                Ayuda
              </button>

              <hr className="menu-usuario-sep" />

              <button
                className="menu-usuario-item salir"
                role="menuitem"
                tabIndex={menuUsuario ? 0 : -1}
                onClick={() => { setMenuUsuario(false); onSalir() }}
              >
                <Icono nombre="salir" tamano={17} />
                Cerrar sesión
              </button>
            </div>
          </div>
        </header>

        <main className="panel-contenido">
          {activa.id === 'inicio' ? (
            <Inicio
              sesion={sesion}
              permisos={permisos}
              visibles={visibles.filter((s) => s.id !== 'inicio')}
              onSeccion={onSeccion}
            />
          ) : activa.id === 'perfil' ? (
            <MiPerfil token={sesion.token} perfil={perfil} inicial={iniciales(sesion.nombre)} onPerfil={setPerfil}
              onToken={(token, email) => onSesion({ ...sesion, token, email })} />
          ) : activa.id === 'fotos' && sesion.rol === 'editor' ? (
            <MisTrabajos token={sesion.token} detalle={detalle} />
          ) : activa.id === 'mis-sesiones' ? (
            <MisSesionesCliente token={sesion.token} />
          ) : activa.id === 'mis-pagos' ? (
            <MisPagos token={sesion.token} detalle={detalle} />
          ) : activa.id === 'produccion' ? (
            <Produccion token={sesion.token} />
          ) : activa.id === 'mi-agenda' ? (
            <MiAgenda sesion={sesion} permisos={permisos} />
          ) : activa.id === 'asistencia' ? (
            <Asistencia key={detalle || 'lista'} token={sesion.token} detalle={detalle} />
          ) : activa.id === 'ayuda' ? (
            sesion.rol === 'cliente' ? <AyudaCliente /> : <Ayuda />
          ) : activa.id === 'cronograma' ? (
            <Cronograma
              sesion={sesion}
              permisos={permisos}
              abrirSesiones={pedidoSesiones}
              onAbrirVisto={() => setPedidoSesiones(0)}
            />
          ) : activa.id === 'mis-fotos' ? (
            <MisFotos token={sesion.token} detalle={detalle} />
          ) : activa.id === 'fotos' ? (
            <Fotos token={sesion.token} permisos={permisos} detalle={detalle} />
          ) : activa.id === 'reserva' ? (
            <Reserva token={sesion.token} />
          ) : activa.id === 'caja' ? (
            <Caja token={sesion.token} />
          ) : activa.id === 'clientes' ? (
            <Clientes sesion={sesion} permisos={permisos} />
          ) : activa.id === 'catalogo' ? (
            <Catalogo key={subActivo.id} sesion={sesion} permisos={permisos} seccionInicial={subActivo.id} soloSeccion />
          ) : activa.id === 'ventas' ? (
            <Ventas
              sesion={sesion}
              permisos={permisos}
            />
          ) : activa.id === 'configuracion' ? (
            <Configuracion sesion={sesion} permisos={permisos} />
          ) : activa.id === 'cuentas-clientes' ? (
            <UsuariosClientes sesion={sesion} />
          ) : activa.id === 'usuarios' ? (
            <Usuarios sesion={sesion} permisos={permisos} />
          ) : activa.id === 'reportes' ? (
            <Reportes sesion={sesion} permisos={permisos} />
          ) : (
            <Visor seccion={activa} />
          )}
        </main>
      </div>

      {enApp() && (
        <BarraApp secciones={visibles} activa={activa.id} sesion={sesion} sub={subActivo?.id} onSeccion={irASeccion} onSalir={onSalir}
          avatar={perfil?.foto ? <img src={perfil.foto} alt="" /> : iniciales(sesion.nombre)} />
      )}
    </div>
  )
}

/** "14:30" → { hora: "02:30", ampm: "PM" }: las horas se muestran como en
 *  el alta de venta (12 h con AM/PM), que es el formato pedido por el cliente. */
const a12 = (hora24) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora24 || '').slice(0, 5))
  if (!m) return { hora: '', ampm: 'AM' }
  const h = Number(m[1])
  return { hora: `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')}:${m[2]}`,
           ampm: h >= 12 ? 'PM' : 'AM' }
}

/** "01:30" + PM → "13:30" (la API guarda el horario en 24 h, como el Cronograma). */
const a24 = (hora, ampm) => {
  const texto = String(hora || '').trim()
  const m = /^(\d{1,2}):(\d{2})/.exec(texto)
  if (!m) return texto || null
  const esPm = String(ampm || 'AM').toUpperCase() === 'PM'
  let h = Number(m[1])
  if (esPm && h < 12) h += 12
  if (!esPm && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

function Ventas({ sesion, permisos }) {
  const token = sesion?.token
  const metodos = useMetodos(token)
  // solo el administrador elimina; el vendedor anula con su motivo
  const esAdmin = (permisos || []).includes('configuracion.gestionar')
  // un aviso de Inicio («Cobrar», «Programar») abre directamente esa venta
  const [modal, setModal] = useState(() => {
    try {
      const a = JSON.parse(sessionStorage.getItem('fotoarte_accion') || 'null')
      return a && a.seccion === 'ventas' && a.id ? { modo: a.accion, id: Number(a.id) } : null
    } catch { return null }
  })
  useEffect(() => { try { sessionStorage.removeItem('fotoarte_accion') } catch { /* sin almacenamiento */ } }, [])
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [ventas, setVentas] = useState(null)          // null = cargando
  const [verFiltros, setVerFiltros] = useState(false)
  const [filtroDeuda, setFiltroDeuda] = useState('')
  const [filtroPaquete, setFiltroPaquete] = useState('')
  // Las fechas de los servicios viven en `sesiones` (PostgreSQL), la MISMA
  // agenda que usa el Cronograma: cada venta trae sus sesiones y se
  // reprograman desde aquí o desde el calendario, siempre sincronizado.
  const [paquetes, setPaquetes] = useState([])
  const [serviciosCatalogo, setServiciosCatalogo] = useState([])
  const [productosCatalogo, setProductosCatalogo] = useState([])
  // Historial de pagos del modal «Cobrar»: el listado NO lo trae (lleva
  // las fotos), así que al abrir el modal se pide la venta completa.
  // undefined = cargando · null = no se pudo cargar.
  const [pagosVenta, setPagosVenta] = useState(undefined)
  useEffect(() => {
    if (!modal || modal.modo !== 'cobrar') { setPagosVenta(undefined); return }
    let vivo = true
    setPagosVenta(undefined)
    verVenta(token, modal.id)
      .then(v => { if (vivo) setPagosVenta(Array.isArray(v.pagos) ? v.pagos : []) })
      .catch(() => { if (vivo) setPagosVenta(null) })
    return () => { vivo = false }
  }, [modal, token])
  useEffect(() => { Promise.all([obtenerModuloCatalogo(sesion?.token, 'paquetes'), obtenerModuloCatalogo(sesion?.token, 'servicios'), obtenerModuloCatalogo(sesion?.token, 'productos')]).then(([p, s, pr]) => { setPaquetes(p); setServiciosCatalogo(s); setProductosCatalogo(pr) }).catch(() => { setPaquetes([]); setServiciosCatalogo([]); setProductosCatalogo([]) }) }, [sesion?.token])
  // La búsqueda espera 300 ms para no disparar una petición por tecla.
  useEffect(() => { const t = setTimeout(() => setTexto(busqueda.trim()), 300); return () => clearTimeout(t) }, [busqueda])
  useEffect(() => {
    let vivo = true
    listarVentas(token, { buscar: texto })
      .then(d => { if (vivo) { setVentas(d); setError('') } })
      .catch(e => { if (vivo) { setVentas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, texto, recarga])
  // Guarda la venta en la API con los datos REALES del formulario: los
  // campos llevan `name` para que FormData los recoja. Las fechas de los
  // servicios se envían en `sesiones` y quedan en la agenda (`sesiones`
  // de PostgreSQL): el Cronograma las muestra en cuanto se guardan.
  const guardar = async (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)     // todo se recoge ANTES del primer await
    const paqueteElegido = paquetes.find(p => String(p.id) === String(f.get('paquete')))
    const modalidad = String(f.get('modalidad') || 'UNICO')
    const calendario = []
    for (const [clave, valor] of f.entries()) {
      const m = /^sesion-(\d+)-([a-zA-Z]+)$/.exec(clave)
      if (!m) continue
      const i = Number(m[1])
      calendario[i] = calendario[i] || { servicio: '', fecha: '', inicio: '', inicioAm: 'AM', fin: '', finAm: 'AM' }
      const campo = m[2]
      if (campo === 'servicio') calendario[i].servicio = String(valor)
      else if (campo === 'fecha') calendario[i].fecha = String(valor)
      else if (campo === 'inicioAm') calendario[i].inicioAm = String(valor)
      else if (campo === 'finAm') calendario[i].finAm = String(valor)
      else if (['lugar', 'direccion', 'regreso', 'viaticos'].includes(campo)) calendario[i][campo] = String(valor).trim()
      else if (campo === 'inicio' && String(valor).trim()) calendario[i].inicio = String(valor).trim()
      else if (campo === 'fin' && String(valor).trim()) calendario[i].fin = String(valor).trim()
    }
    const documento = String(f.get('documento') || '').replace(/\D/g, '')
    setError('')
    try {
      const clienteId = await clienteIdPara(documento, f)
      const creada = await crearVenta(token, {
        clienteId,
        paqueteId: paqueteElegido ? Number(paqueteElegido.id) : null,
        participantes: Number(f.get('participantes') || 1),
        total: Number(f.get('total') || 0),
        modalidadPago: modalidad,
        abonoInicial: Number(String(f.get('pagoInicial') || '0').replace(',', '.')),
        metodoPagoInicial: String(f.get('metodoInicial') || 'EFECTIVO'),
        comprobanteInicial: String(f.get('comprobanteInicial') || ''),
        vencimientos: Array.from({ length: 12 }, (_, i) => f.get(`vencimiento-${i}`) || null),
        fechaEntrega: f.get('fechaEntrega') || null,
        horasExtra: Number(f.get('horasExtra')) || 0,
        tematica: String(f.get('tematica') || '').trim() || null,
        fotografoId: Number(f.get('fotografo')) || null,
        sesiones: calendario.filter(Boolean).map(s => ({
          servicio: s.servicio || null,
          fecha: s.fecha || null,
          inicio: a24(s.inicio, s.inicioAm),
          fin: a24(s.fin, s.finAm),
          lugar: s.lugar || 'ESTUDIO',
          direccion: s.direccion || null,
          regresoMinutos: Math.round((Number(s.regreso) || 0) * 60),
          viaticos: Number(s.viaticos) || 0,
        })),
      })
      setAviso(Number(creada.saldo) > 0
        ? `Venta ${creada.codigo} registrada · deuda S/ ${Number(creada.saldo).toFixed(2)}`
        : `Venta ${creada.codigo} registrada y pagada por completo`)
      setModal(null)
      setRecarga(n => n + 1)
    } catch (err) {
      setError(err.message)
    }
  }

  /**
   * El cliente de una venta tiene que existir en la ficha: primero se
   * mira el id guardado por la búsqueda del DNI; si no, se busca por el
   * número; y si tampoco está (llegó de RENIEC/SUNAT), se crea aquí.
   */
  const clienteIdPara = async (documento, f) => {
    const guardado = f.get('clienteId')
    if (guardado) return Number(guardado)
    const lista = await listarClientes(token)
    const encontrado = (lista || [])
      .find(c => String(c.documentoNumero || '').replace(/\D/g, '') === documento)
    if (encontrado) return Number(encontrado.id)
    const creado = await crearCliente(token, {
      documentoTipo: documento.length === 11 ? 'RUC' : 'DNI',
      documentoNumero: documento,
      tipo: documento.length === 11 ? 'INSTITUCION' : 'PARTICULAR',
      nombre: String(f.get('cliente') || '').trim(),
      telefono: String(f.get('telefono') || '').trim(),
      email: String(f.get('correo') || '').trim() || null,
    })
    return Number(creado.id)
  }

  // Reprogramar (o programar) las fechas de las sesiones de una venta:
  // cada fila se escribe en `sesiones`, la agenda que también ve el
  // Cronograma, así que el calendario queda actualizado al instante.
  // Las sesiones que YA tenían fecha se reprograman con su motivo (y su
  // cargo, si toca); las que no tenían fecha solo se programan.
  const guardarSesiones = async (venta, filas, motivo, detalle) => {
    setError('')
    try {
      const datosDe = (s) => ({
        id: s.id || null,
        servicio: s.servicio || null,
        fecha: s.fecha || null,
        inicio: s.inicio ? a24(s.inicio, s.inicioAm) : null,
        // con fecha previa, el servidor conserva lo que dura
        fin: s.fin && !s.fechaOriginal ? a24(s.fin, s.finAm) : null,
      })
      const conFecha = filas.filter(s => s.id && s.fechaOriginal)
      for (const s of filas.filter(x => !(x.id && x.fechaOriginal))) {
        if (s.id) await reprogramarSesionVenta(token, s.id, datosDe(s))
        else if (s.fecha) await programarSesionVenta(token, venta.id, datosDe(s))
      }
      let cargo = 0
      if (conFecha.length) {
        const antes = Number(venta.total)
        const v = await reprogramarVenta(token, venta.id, { motivo, detalle, sesiones: conFecha.map(datosDe) })
        cargo = Number(v.total) - antes
      }
      setAviso(cargo > 0
        ? `Sesiones reprogramadas · se sumó una penalidad de S/ ${cargo.toFixed(2)} a la deuda`
        : 'Sesiones actualizadas en el Cronograma')
      setModal(null)
      setRecarga(n => n + 1)
    } catch (err) {
      setRecarga(n => n + 1)
      throw err
    }
  }

  // Cobro total o parcial: la API lo reparte entre las cuotas.
  const [boletaPago, setBoletaPago] = useState(null)
  const cobrar = async (id, datos) => {
    setError('')
    const actualizada = await cobrarVenta(token, id, datos)
    setVentas(prev => (prev || []).map(v => (v.id === id ? actualizada : v)))
    setPagosVenta(actualizada.pagos || [])
    // la boleta del pago recién registrado, para imprimirla o guardarla en PDF
    const nuevo = (actualizada.pagos || []).reduce((m, x) => (Number(x.id) > Number(m?.id || 0) ? x : m), null)
    if (nuevo) setBoletaPago(nuevo.id)
    setAviso(Number(actualizada.saldo) > 0
      ? `Cobro registrado · queda S/ ${Number(actualizada.saldo).toFixed(2)} por cobrar`
      : 'Venta pagada por completo')
    setModal(null)
    setRecarga(n => n + 1)
  }

  const anular = async (id, motivo) => {
    setError(''); setAviso('')
    const v = await anularVenta(token, id, motivo)
    setAviso(`Venta ${v.codigo} anulada. Su código no se vuelve a usar.`)
    setModal(null)
    setRecarga(n => n + 1)
  }

  const eliminar = async (id) => {
    if (!await preguntar('¿Eliminar esta venta? Se borra por completo; si solo no se realizó, mejor anúlala.')) return
    setError(''); setAviso('')
    try {
      await eliminarVenta(token, id)
      setAviso('Venta eliminada')
      setRecarga(n => n + 1)
    } catch (err) {
      setError(err.message)
    }
  }

  const deDeuda = { con: v => Number(v.saldo) > 0, sin: v => !(Number(v.saldo) > 0) && v.estado !== 'ANULADA', anuladas: v => v.estado === 'ANULADA' }[filtroDeuda]
  const lista = (ventas || []).filter(v => (!deDeuda || deDeuda(v)) && (!filtroPaquete || v.detalle === filtroPaquete))
  const ventaEditada = modal && modal.modo === 'reprogramar' ? lista.find(v => v.id === modal.id && v.estado !== 'ANULADA') : null
  const ventaACobrar = modal && modal.modo === 'cobrar' ? lista.find(v => v.id === modal.id && v.estado !== 'ANULADA') : null
  const ventaAAnular = modal && modal.modo === 'anular' ? lista.find(v => v.id === modal.id && v.estado !== 'ANULADA') : null
  const fechaDe = (iso) => { try { return new Date(iso).toLocaleDateString('es-PE') } catch { return '—' } }
  // FECHA de la tabla: la primera sesión programada de la venta (si no
  // tiene, se muestra el día en que se registró).
  const fechaPrimera = (v) => {
    const s = (v.sesiones || [])[0]
    if (s && s.fecha) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.fecha)
      return m ? `${m[3]}/${m[2]}/${m[1]}${s.inicio ? ` · ${s.inicio}` : ''}` : s.fecha
    }
    return fechaDe(v.creadoEn)
  }
  // Título del cuadro de la plantilla (el mismo que usa el módulo de Clientes).
  return <section className="pagina pagina-clientes pagina-ventas">
    <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
    <Aviso texto={error} onCerrar={() => setError('')} />
    <div className="pagina-barra"><div className="clientes-busqueda-principal"><input className="buscar" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar por código, cliente, DNI o RUC…"/><button type="button" className="boton boton-buscar-documento" aria-label="Buscar venta"><Icono nombre="buscar" tamano={18}/></button></div><button type="button" className="boton boton-filtros-clientes" aria-label="Mostrar filtros" title="Mostrar filtros" aria-expanded={verFiltros} onClick={()=>setVerFiltros(v=>!v)}><Icono nombre="filtros" tamano={18}/></button><button type="button" className="boton boton-nuevo-cliente" onClick={()=>{setAviso('');setError('');setModal({modo:'nueva'})}}>Nueva venta</button></div>
    {verFiltros && <div className="clientes-filtros-desplegable">
      <label className="campo"><span>Deuda</span><select className="selector" value={filtroDeuda} onChange={e=>setFiltroDeuda(e.target.value)}><option value="">Todas</option><option value="con">Con deuda</option><option value="sin">Sin deuda</option><option value="anuladas">Anuladas</option></select></label>
      <label className="campo"><span>Paquete</span><select className="selector" value={filtroPaquete} onChange={e=>setFiltroPaquete(e.target.value)}><option value="">Todos</option>{[...new Set((ventas||[]).map(v=>v.detalle).filter(Boolean).concat(filtroPaquete||[]))].sort().map(d=><option key={d}>{d}</option>)}</select></label>
    </div>}
    <div className="tabla-envoltura"><table className="tabla tabla-codigo"><thead><tr><th>CÓDIGO</th><th>CLIENTE</th><th>DETALLE</th><th>FECHA</th><th>ENTREGA</th><th>TOTAL</th><th>COBRADO</th><th>DEUDA</th><th>ACCIONES</th></tr></thead><tbody>{lista.length ? lista.map(v=>{const anulada=v.estado==='ANULADA';return <tr key={v.id} className={anulada?'fila-anulada':undefined} title={anulada?`Anulada: ${v.anuladaMotivo||''}`:undefined}><td><button type="button" className="enlace-codigo" title="Ver la venta" onClick={()=>setModal({modo:'ver', id:v.id})}>{v.codigo}</button>{anulada&&<span className="pastilla anulada">Anulada</span>}</td><td>{v.cliente}<span className="tabla-nota">{v.documento||''}</span></td><td>{v.detalle}{Number(v.horasExtra)>0&&<span className="tabla-nota">+ {v.horasExtra} h adicional{Number(v.horasExtra)>1?'es':''}</span>}{anulada&&<span className="tabla-nota">Motivo: {v.anuladaMotivo}</span>}</td><td>{fechaPrimera(v)}</td><td>{v.fechaEntrega ? v.fechaEntrega.split('-').reverse().join('/') : <span className="tabla-nota">Sin fecha</span>}</td><td>S/ {Number(v.total).toFixed(2)}{Number(v.viaticos) > 0 && <span className="tabla-nota">Viáticos S/ {Number(v.viaticos).toFixed(2)}</span>}</td><td>S/ {Number(v.pagado).toFixed(2)}</td><td><strong className={anulada ? '' : Number(v.saldo) > 0 ? 'deuda' : 'pagado'}>{anulada ? '—' : `S/ ${Number(v.saldo).toFixed(2)}`}</strong></td><td className="tabla-acciones"><button className="enlace ver-detalle" type="button" aria-label="Ver la venta" title="Ver la venta" onClick={()=>setModal({modo:'ver', id:v.id})}><Icono nombre="ojo" tamano={17}/></button>{!anulada&&<><button className="enlace cobrar" type="button" aria-label="Cobrar" title="Registrar un cobro" disabled={!(Number(v.saldo)>0)} onClick={()=>{setAviso('');setError('');setModal({modo:'cobrar', id:v.id})}}><Icono nombre="dolar" tamano={17}/></button><button className="enlace editar" type="button" aria-label="Reprogramar" title="Reprogramar fecha u hora" onClick={()=>{setAviso('');setError('');setModal({modo:'reprogramar', id:v.id})}}><Icono nombre="editar" tamano={17}/></button><button className="enlace peligro" type="button" aria-label="Anular" title="Anular la venta (no se realizó)" onClick={()=>{setAviso('');setError('');setModal({modo:'anular', id:v.id})}}><Icono nombre="cerrar" tamano={17}/></button></>}{esAdmin&&<button className="enlace peligro" type="button" aria-label="Eliminar" title="Eliminar venta (solo administrador)" onClick={()=>eliminar(v.id)}><Icono nombre="eliminar" tamano={17}/></button>}</td></tr>}) : <tr><td colSpan="9" className="tabla-vacia">{ventas === null ? 'Cargando ventas…' : (texto ? 'Ninguna venta coincide con la búsqueda.' : 'Todavía no hay ventas registradas.')}</td></tr>}</tbody></table></div>
    {modal && modal.modo==='nueva' && <VentaFormFinal token={sesion?.token} metodos={metodos} paquetes={paquetes} serviciosCatalogo={serviciosCatalogo} productosCatalogo={productosCatalogo} onClose={()=>setModal(null)} onSave={guardar} />}
    {ventaEditada && <ReprogramarForm venta={ventaEditada} horas={Number(paquetes.find(p=>Number(p.id)===Number(ventaEditada.paqueteId))?.horas)||1} token={token} esAdmin={esAdmin} onClose={()=>setModal(null)} onSave={guardarSesiones} />}
    {modal?.modo==='ver' && <DetalleVenta token={token} id={modal.id} metodos={metodos} onCerrar={()=>setModal(null)} onCambio={()=>setRecarga(n=>n+1)} onCobrar={()=>setModal({modo:'cobrar', id:modal.id})} />}
    {ventaACobrar && <CobrarForm token={token} venta={ventaACobrar} pagos={pagosVenta} onClose={()=>setModal(null)} onCobrar={cobrar} />}
    {boletaPago && <Boleta token={token} pagoId={boletaPago} titulo="Cobro registrado" onCerrar={()=>setBoletaPago(null)} />}
    {ventaAAnular && <AnularForm venta={ventaAAnular} onClose={()=>setModal(null)} onAnular={anular} />}
  </section>
}

function VentaFormFinal({ token, metodos, paquetes, serviciosCatalogo, productosCatalogo, onClose, onSave }) {
  const [paqueteId,setPaqueteId]=useState(''); const [participantes,setParticipantes]=useState(1); const [total,setTotal]=useState(''); const [modalidad,setModalidad]=useState('');
  // Pago inicial: sin él la venta NO se confirma (lo pide el cliente).
  const [metodoInicial,setMetodoInicial]=useState('EFECTIVO'); const [comprobante,setComprobante]=useState(''); const [fallo,setFallo]=useState('');
  const paquete=paquetes.find(p=>String(p.id)===String(paqueteId)); const cs=componentesDe(paquete); const ss=cs.filter(x=>x.tipo==='SERVICIO'); const ps=cs.filter(x=>x.tipo==='PRODUCTO');
  const [verPaquetes,setVerPaquetes]=useState(false);
  useEffect(()=>setModalidad(''),[paqueteId]);
  const [fotografos,setFotografos]=useState([]); const [fotografo,setFotografo]=useState(''); const [horarios,setHorarios]=useState({});
  useEffect(()=>{personalSesiones(token).then(d=>setFotografos(d.filter(p=>p.rol==='fotógrafo'))).catch(e=>setFallo(e.message))},[token])
  // Horas adicionales: se venden como un paquete aparte (1 h S/ 80 · 2 h S/ 150 · 3 h S/ 200)
  const [tarifasHoras,setTarifasHoras]=useState([]); const [horasExtra,setHorasExtra]=useState(0);
  useEffect(()=>{horasAdicionales(token).then(d=>setTarifasHoras(Array.isArray(d)?d:[])).catch(()=>setTarifasHoras([]))},[token])
  // «Otra cantidad»: si no tiene tarifa propia, se cobra cada hora al valor de 1 hora (igual que el servidor)
  const [otrasHoras,setOtrasHoras]=useState(false);
  const valorHora = Number(tarifasHoras.find(t=>Number(t.horas)===1)?.precio||0);
  const tarifaHoras = tarifasHoras.find(t=>Number(t.horas)===Number(horasExtra));
  const precioHoras = Number(horasExtra)>0 ? Number(tarifaHoras ? tarifaHoras.precio : valorHora*Number(horasExtra))||0 : 0;
  const programadas = ss.map((_,i)=>horarios[i]).filter(h=>h?.fecha);
  // las horas adicionales alargan la última sesión, igual que en el servidor
  const ultimaSesion = ss.reduce((u,_,i)=>(horarios[i]?.empieza||'')>(horarios[u]?.empieza||'')?i:u,0);
  const ocupado = (id) => programadas.some(h=>h.ocupados.includes(Number(id)));
  // Manda el precio que se puso al paquete, que vale para una persona; cada
  // persona de más suma sus productos (los servicios se cobran una vez).
  const precioDe = (p, personas = participantes) => {
    const porPersona = componentesDe(p).filter(c=>c.tipo==='PRODUCTO').reduce((n,c)=>
      n + Number(productosCatalogo.find(x=>Number(x.id)===Number(c.id))?.precio||0)*(Number(c.cantidad)||1),0)
    return Number(p?.precio||0) + porPersona*(Math.max(1,Number(personas)||1)-1)
  }
  const totalEstimado = precioDe(paquete);
  // Los viáticos de las sesiones en exterior los cubre el cliente: van en el total.
  const viaticos = ss.reduce((n,_,i)=>n+(horarios[i]?.viaticos||0),0);
  useEffect(()=>{if(totalEstimado>0)setTotal((totalEstimado+viaticos+precioHoras).toFixed(2))},[paqueteId,participantes,totalEstimado,viaticos,precioHoras])
  // El plan de cuotas reparte el total EXACTAMENTE como lo hace el backend
  // (redondeo half-up en céntimos): 450.01 / 2 = 225.01 · 225.00, y la
  // última cuota se queda con el resto (100 / 3 = 33.33 · 33.33 · 33.34).
  // Un paquete de una sola sesión se paga mitad al reservar y mitad después.
  const definido = leerPlan(paquete?.cuotas_json);
  const [entrega,setEntrega]=useState('');
  const fechasSesion = programadas.map(h=>h.fecha).sort();
  const entregaMinima = fechasSesion[fechasSesion.length-1] || hoyLocal();
  const mitades = !definido.length && Boolean(paquete) && ss.length===1 && !ps.length;
  // hasta S/ 300 → 1 o 2 cuotas; más de S/ 300 → hasta 3
  const permiteTres = Number(total) > 300;
  const formas = [...(definido.length ? ['PAQUETE'] : ['DOS']), ...(permiteTres && definido.length!==3 ? ['TRES'] : []), ...(definido.length===1 ? [] : ['UNICO'])];
  const forma = formas.includes(modalidad) ? modalidad : definido.length ? 'PAQUETE' : mitades||modalidad==='TRES' ? 'DOS' : 'UNICO';
  const cuotasDe = (m) => m==='PAQUETE' ? definido.length : m==='TRES' ? 3 : m==='DOS' ? 2 : 1;
  const nCuotas = cuotasDe(forma);
  const centavos = Math.round((Number(total)||0)*100);
  const planDe = (m) => { const n=cuotasDe(m), base=Math.round(centavos/n); return m==='PAQUETE' ? repartir(total,definido) : Array.from({length:n},(_,i)=> (i===n-1 ? centavos-base*(n-1) : base)/100) };
  const plan = planDe(forma);
  const sugeridas = vencimientosSugeridos(nCuotas,{hoy:hoyLocal(),sesion:fechasSesion[0],entrega});
  // `event.currentTarget` se pone a null en cuanto termina la propagación del
  // evento, así que TODO lo que se necesite del DOM se recoge ANTES del primer await.
  const buscarCliente = async (e) => {
    const authToken = token || (()=>{try{return JSON.parse(localStorage.getItem('fotoarte_sesion')||'{}').token}catch{return ''}})();
    const boton = e.currentTarget
    const card = boton?.closest('.venta-form-card')
    const box = boton?.closest('.campo-busqueda-documento')
    const inputs = card ? card.querySelectorAll('input') : []
    const doc = (box?.querySelector('input')?.value || '').trim()
    if (!doc) { setFallo('Escribe un DNI o RUC para buscar'); return }

    const rellenar = (c) => {
      if (!c) return false
      const nombre = c.nombre || c.razonSocial || c.nombreCompleto || c.nombre_completo || c.full_name || c.fullName || c.razon_social || c.primerNombre || c.data?.nombre || c.data?.nombre_completo || ''
      const tel = c.telefono || c.celular || c.telefonoTrabajo || ''
      const mail = c.email || c.correo || c.electronico || ''
      if (inputs[1]) inputs[1].value = nombre
      if (inputs[2]) inputs[2].value = tel
      if (inputs[3]) inputs[3].value = mail
      // Si el cliente ya está en la ficha, guardamos su id: es el que la
      // venta necesita para darse de alta en la API.
      const oculto = card?.querySelector('input[name="clienteId"]')
      if (oculto) oculto.value = c.id || ''
      return Boolean(nombre)
    }
    const aviso = setFallo

    const numero = doc.replace(/\D/g, '')

    if (numero.length !== 8 && numero.length !== 11) {
      aviso('Escribe un DNI de 8 dígitos o un RUC de 11 dígitos.')
      return
    }
    // El servidor mira primero en los clientes y después en RENIEC o SUNAT
    try {
      rellenar(await identificarCliente(authToken, numero))
    } catch (err) {
      aviso(err.message)
    }
  }
  // El pago inicial es la condición para confirmar la venta: se valida
  // AQUÍ (el formulario conserva los datos y el aviso sale encima)
  // y también en el backend, que devuelve 400 si no se cumple.
  const alGuardar = (e) => {
    const f = new FormData(e.currentTarget)
    const totalVenta = Number(String(f.get('total') || '0').replace(',', '.'))
    const abono = Number(String(f.get('pagoInicial') || '0').replace(',', '.'))
    const metodo = String(f.get('metodoInicial') || 'EFECTIVO')
    if (!paqueteId) {
      e.preventDefault()
      setFallo('Elige un paquete.')
      return
    }
    if (fotografo && ocupado(fotografo)) {
      e.preventDefault()
      setFallo('Ese fotógrafo ya tiene una sesión a esa hora. Elige otro o cambia el horario.')
      return
    }
    if (!(abono > 0)) {
      e.preventDefault()
      setFallo('El pago inicial es obligatorio: anota lo que el cliente entrega hoy (S/ 0.01 o más).')
      return
    }
    if (entrega < entregaMinima) {
      e.preventDefault()
      setFallo('La fecha de entrega no puede ser antes de la sesión.')
      return
    }
    if (abono < plan[0] - 0.004) {
      e.preventDefault()
      setFallo(`Para reservar tiene que pagar al menos S/ ${plan[0].toFixed(2)}.`)
      return
    }
    if (abono > totalVenta + 0.004) {
      e.preventDefault()
      setFallo(`El pago inicial (S/ ${abono.toFixed(2)}) no puede superar el total de la venta (S/ ${totalVenta.toFixed(2)}).`)
      return
    }
    if (metodos.pide(metodo) && !comprobante) {
      e.preventDefault()
      setFallo(metodo === 'EFECTIVO' ? 'Adjunta la foto de la boleta del pago inicial.' : 'Adjunta la foto de la evidencia del pago inicial.')
      return
    }
    setFallo('')
    onSave(e)
  }
  return <form className="formulario venta-formulario" onSubmit={alGuardar}><div className="formulario-titulo"><h3>Nueva venta</h3><button type="button" className="modal-cerrar" onClick={onClose}>×</button></div><div className="modal-cuerpo">
<div className="venta-form-container"><section className="venta-form-card"><h4>Datos del cliente</h4><label className="campo"><span>DNI o RUC del cliente *</span><div className="campo-busqueda-documento"><input required name="documento" placeholder="Escribe el número"/><button type="button" className="boton boton-buscar-documento" onClick={buscarCliente}><Icono nombre="buscar" tamano={18}/></button></div></label><div className="venta-cliente-dos"><label className="campo"><span>Nombre *</span><input required name="cliente"/></label><label className="campo"><span>Celular *</span><input required name="telefono" {...CAMPO_CELULAR} onInput={limpiarCelular}/></label></div><label className="campo"><span>Correo electrónico *</span><input required type="email" name="correo"/></label><input type="hidden" name="clienteId"/></section><section className="venta-form-card"><h4>Datos de la venta</h4><div className="campo"><span>Paquete *</span><button type="button" className="selector elegir-paquete" onClick={()=>setVerPaquetes(true)}>{paquete ? paquete.nombre : 'Ver paquetes y elegir'}</button><input type="hidden" name="paquete" value={paqueteId}/></div>{verPaquetes&&<ElegirPaquete paquetes={paquetes} servicios={serviciosCatalogo} productos={productosCatalogo} elegido={paqueteId} precioDe={precioDe} onCerrar={()=>setVerPaquetes(false)} onElegir={p=>{setPaqueteId(String(p.id));setVerPaquetes(false)}}/>}{paqueteId&&<><div className="venta-programacion"><h5>Servicios incluidos · programa sus fechas</h5><p className="campo-ayuda">Elige el día y la hora de inicio: la hora de fin se calcula sola. Si el cliente cambia de fecha, la reprogramas desde la tabla de ventas.</p>{ss.map((s,i)=>{const nombre=serviciosCatalogo.find(x=>Number(x.id)===Number(s.id))?.nombre||'Servicio';return <ProgramarServicio key={`${paqueteId}-${i}`} token={token} indice={i} nombre={nombre} a24={a24} horas={Number(paquete?.horas)||1} extra={i===ultimaSesion?Number(horasExtra):0} onHorario={(n,h)=>setHorarios(x=>({...x,[n]:h}))}/>})}</div>{ps.length>0&&<label className="campo"><span>¿Cuántos integrantes son? *</span><input type="number" min="1" required name="participantes" value={participantes} onChange={e=>setParticipantes(e.target.value)}/><small className="campo-ayuda">Los productos del paquete se calculan por integrante.</small></label>}<label className="campo"><span>Fecha de entrega del paquete *</span><input type="date" required name="fechaEntrega" min={entregaMinima} value={entrega} onChange={e=>setEntrega(e.target.value)}/><small className="campo-ayuda">Con esta fecha se programan la 2.ª y 3.ª cuota.</small></label>{ss.length>0&&<label className="campo"><span>Temática de la sesión</span><input name="tematica" maxLength={200} placeholder="Ej.: vintage, jardín, princesa, playa"/><small className="campo-ayuda">Así el fotógrafo llega preparado.</small></label>}{ss.length>0&&tarifasHoras.length>0&&<div className="campo"><span>¿El cliente quiere más horas?</span><div className="horas-extra">{[{horas:0,precio:0},...tarifasHoras].map(t=><label key={t.horas} className={'horas-extra-opcion'+(!otrasHoras&&Number(horasExtra)===Number(t.horas)?' activa':'')}><input type="radio" name="horasExtraOpcion" checked={!otrasHoras&&Number(horasExtra)===Number(t.horas)} onChange={()=>{setOtrasHoras(false);setHorasExtra(Number(t.horas))}}/><strong>{Number(t.horas)===0?'No':`${t.horas} hora${Number(t.horas)>1?'s':''}`}</strong>{Number(t.horas)>0&&<small>S/ {Number(t.precio).toFixed(0)}</small>}</label>)}<label className={'horas-extra-opcion'+(otrasHoras?' activa':'')}><input type="radio" name="horasExtraOpcion" checked={otrasHoras} onChange={()=>{setOtrasHoras(true);setHorasExtra('')}}/><strong>Otra</strong><small>S/ {valorHora.toFixed(0)} por hora</small></label></div>{otrasHoras&&<div className="venta-cliente-dos horas-otra"><label className="campo"><span>¿Cuántas horas? *</span><input type="number" min="1" max="12" step="1" required autoFocus value={horasExtra} onChange={e=>setHorasExtra(e.target.value)} placeholder="Ej.: 4"/></label><label className="campo"><span>Precio de esas horas (S/)</span><input type="text" readOnly tabIndex={-1} value={precioHoras.toFixed(2)}/></label></div>}<input type="hidden" name="horasExtra" value={horasExtra||0}/><small className="campo-ayuda">{ss.length>1?'Alargan la última sesión y se suman al total de la venta.':'Alargan la hora de fin y se suman al total de la venta.'}</small></div>}</>}</section>{ss.length>0&&<section className="venta-form-card"><h4>Fotógrafo asignado</h4>
              <label className="campo"><span>Fotógrafo *</span><select required className="selector" name="fotografo" value={fotografo} onChange={e=>setFotografo(e.target.value)}><option value="">Elige un fotógrafo</option>{fotografos.map(p=><option key={p.id} value={p.id} disabled={ocupado(p.id)}>{p.nombre}{ocupado(p.id) ? ' · ocupado a esa hora' : ''}</option>)}</select></label>
              {fotografo && ocupado(fotografo) && <p className="caja-diferencia mal" role="status">Ya tiene una sesión a esa hora. Elige otro o cambia el horario.</p>}
            </section>}<section className="venta-form-card"><h4>Datos del pago</h4>
              <label className="campo"><span>Total de la venta (S/) *</span><input type="number" min="0" step="0.01" required name="total" value={total} onChange={e=>setTotal(e.target.value)}/></label>
              {(viaticos>0||precioHoras>0)&&<p className="campo-ayuda">Paquete S/ {totalEstimado.toFixed(2)}{viaticos>0&&` + viáticos S/ ${viaticos.toFixed(2)}`}{precioHoras>0&&` + ${horasExtra} h adicional${horasExtra>1?'es':''} S/ ${precioHoras.toFixed(2)}`}</p>}
              {formas.length>1&&<div className="campo"><span>¿Cómo va a pagar? *</span><div className="horas-extra forma-cuotas" style={{'--formas':formas.length}}>{formas.map(m=><label key={m} className={'horas-extra-opcion'+(forma===m?' activa':'')}><input type="radio" name="formaCuotas" checked={forma===m} onChange={()=>setModalidad(m)}/><strong>{m==='UNICO'?'Todo en una sola cuota':`En ${cuotasDe(m)} cuotas`}</strong><small>Hoy S/ {planDe(m)[0].toFixed(2)}</small></label>)}</div>{!permiteTres&&Number(total)>0&&<small className="campo-ayuda">Más de S/ 300: también se puede en 3 cuotas.</small>}</div>}
              {forma==='UNICO' ? <>
              <input type="hidden" name="modalidad" value="UNICO"/>
              <label className="campo"><span>Pago recibido hoy (S/) *</span><input type="number" readOnly name="pagoInicial" value={(centavos/100).toFixed(2)} data-campo="pagoInicial"/></label>
              </> : forma==='PAQUETE' ? <>
              <input type="hidden" name="modalidad" value="PAQUETE"/>
              <div className="venta-cuotas"><h5>Cuotas del paquete</h5>{definido.map((c,i)=>{const vence=venceCuota(c,{hoy:hoyLocal(),sesion:fechasSesion[0],entrega});return <div className="venta-cuota-fila" key={i}><strong>Cuota {i+1}</strong><span>S/ {plan[i].toFixed(2)}</span><input key={vence} type="date" name={`vencimiento-${i}`} defaultValue={vence} readOnly={i===0} aria-label={`Vencimiento de la cuota ${i+1}`}/><span className="cuota-estado">{cuandoPaga(c)}</span></div>})}</div>
              <label className="campo"><span>Pago recibido hoy (S/) *</span><input key={`${paqueteId}-${centavos}`} type="number" min={plan[0].toFixed(2)} max={(centavos/100).toFixed(2)} step="0.01" required name="pagoInicial" defaultValue={plan[0].toFixed(2)} data-campo="pagoInicial"/></label>
              </> : mitades&&forma==='DOS' ? <>
              <input type="hidden" name="modalidad" value="DOS"/>
              <div className="resumen-cobro"><div><small>Hoy paga la mitad</small><strong>S/ {plan[0].toFixed(2)}</strong></div><div><small>Después, la otra mitad</small><strong>S/ {plan[1].toFixed(2)}</strong></div></div>
              <label className="campo"><span>Pago recibido hoy (S/) *</span><input key={centavos} type="number" min={plan[0].toFixed(2)} max={(centavos/100).toFixed(2)} step="0.01" required name="pagoInicial" defaultValue={plan[0].toFixed(2)} data-campo="pagoInicial"/></label>
              </> : <>
              <input type="hidden" name="modalidad" value={forma}/>
              <div className="venta-cuotas"><h5>Plan de pagos</h5>{plan.map((m,i)=>{const vence=sugeridas[i]||'';return <div className="venta-cuota-fila" key={i}><strong>Cuota {i+1}</strong><span>S/ {m.toFixed(2)}</span><input key={vence} type="date" name={`vencimiento-${i}`} defaultValue={vence} readOnly={i===0} aria-label={`Vencimiento de la cuota ${i+1}`}/><span className={i===0?'pastilla dorado':'cuota-estado'}>{i===0?'Se paga hoy':i===nCuotas-1?'En la entrega':'Entre sesión y entrega'}</span></div>})}</div>
              <label className="campo"><span>Pago recibido hoy (S/) · mínimo la cuota 1 *</span><input key={`${forma}-${centavos}`} type="number" min={plan[0].toFixed(2)} max={(centavos/100).toFixed(2)} step="0.01" required name="pagoInicial" defaultValue={plan[0].toFixed(2)} data-campo="pagoInicial"/></label>
              </>}
              <label className="campo"><span>Método de pago del pago inicial *</span><SelectorMetodo metodos={metodos} name="metodoInicial" data-campo="metodoInicial" value={metodoInicial} onChange={e=>{setMetodoInicial(e.target.value);setFallo('')}}/></label>
              {metodos.pide(metodoInicial) && <ComprobanteCampo {...textosComprobante(metodoInicial)} comprobante={comprobante} onChange={v=>{setComprobante(v);setFallo('')}} onFallo={setFallo}/>}
              <input type="hidden" name="comprobanteInicial" value={metodos.pide(metodoInicial) ? comprobante : ''}/>
              <Aviso texto={fallo} onCerrar={() => setFallo('')} />
              {forma==='UNICO' ? <p className="campo-ayuda">La venta queda pagada por completo, sin deuda.</p> : forma==='PAQUETE' ? <p className="campo-ayuda">El cliente paga hoy la primera cuota o más. Lo que falta se cobra desde Caja o desde la tabla de ventas.</p> : mitades&&forma==='DOS' ? <p className="campo-ayuda">La deuda se cobra en Caja cuando el cliente envía las fotos que eligió, o antes desde la tabla de ventas.</p> : <p className="campo-ayuda">La cuota 1 se paga hoy, sí o sí: sin ella la venta no se confirma. Lo que falta queda en la columna DEUDA y se cobra en la fecha de cada cuota.</p>}
            </section></div>
  </div><div className="formulario-pie"><button className="boton" type="submit">Guardar</button><button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button></div></form>
}

/**
 * Reprogramar las sesiones de una venta ya guardada: cambia la fecha o las
 * horas de cada servicio (o las programa si se dejaron en blanco).
 * Mismo diseño de grilla que el formulario de alta: nombre y fecha en dos
 * filas, hora de inicio arriba y hora de fin justo debajo.
 */
const MOTIVOS_REPROGRAMAR = [
  { id: 'AVISO', titulo: 'Avisó con 48 horas de anticipación', regla: 'Una reprogramación gratuita, según disponibilidad. Las siguientes, S/ 50.' },
  { id: 'NO_ASISTIO', titulo: 'No asistió sin avisar y pide otra fecha', regla: 'S/ 50 por reprogramación.' },
  { id: 'EMERGENCIA', titulo: 'Emergencia justificada', regla: 'Se exonera el cargo y se registra el motivo.' },
  { id: 'ESTUDIO', titulo: 'Cancelación por parte del estudio', regla: 'Reprogramación sin cargo.' },
]

function ReprogramarForm({ venta, horas, token, esAdmin, onClose, onSave }) {
  // La API trae las horas en 24 h; aquí se muestran igual que en el alta
  // de venta: 12 h con AM/PM.
  const base = (Array.isArray(venta.sesiones) ? venta.sesiones : []).filter(s => s.estado !== 'CANCELADA').map((s, i, todas) => {
    const ini = a12(s.inicio)
    const fin = a12(s.fin)
    const min = (h) => { const [x, y] = String(h || '').split(':').map(Number); return x * 60 + y }
    // lo que ya dura incluye las horas del paquete y las adicionales
    const duracion = s.inicio && s.fin ? (min(s.fin) - min(s.inicio) + 1440) % 1440 || 60
      // sin fecha todavía: horas del paquete y, en la última sesión, las adicionales
      : (horas + (i === todas.length - 1 && !todas.some(x => x.fecha) ? Number(venta.horasExtra) || 0 : 0)) * 60
    return { ...s, duracion, fechaOriginal: s.fecha || '', inicio: ini.hora, inicioAm: ini.ampm, fin: fin.hora, finAm: fin.ampm }
  })
  const [sesiones, setSesiones] = useState(base)
  const [motivo, setMotivo] = useState('')
  const [detalle, setDetalle] = useState('')
  const [fallo, setFallo] = useState('')
  const [previas, setPrevias] = useState([])
  useEffect(() => { reprogramacionesVenta(token, venta.id).then(d => setPrevias(Array.isArray(d) ? d : [])).catch(() => {}) }, [token, venta.id])
  const usoGratis = previas.some(r => r.motivo === 'AVISO')
  // Sólo se envían las filas que el usuario tocó: las demás (p. ej. las que
  // todavía no tienen fecha) se quedan como están.
  const cambiar = (i, campo, valor) =>
    setSesiones(prev => prev.map((s, j) => {
      if (j !== i) return s
      const n = { ...s, [campo]: valor, editado: true }
      // al mover el inicio, la sesión dura lo mismo: la hora de fin se mueve sola
      const m = campo.startsWith('inicio') && /^(\d{2}):(\d{2})$/.exec(a24(n.inicio, n.inicioAm) || '')
      if (!m || !/:\d{2}$/.test(n.inicio)) return n
      const t = (Number(m[1]) * 60 + Number(m[2]) + n.duracion) % 1440
      const fin = a12(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`)
      return { ...n, fin: fin.hora, finAm: fin.ampm }
    }))
  const editadas = sesiones.filter(s => s.editado)
  const esReprogramacion = editadas.some(s => s.fechaOriginal)
  const cargo = !esReprogramacion ? 0 : motivo === 'NO_ASISTIO' || (motivo === 'AVISO' && usoGratis) ? 50 : 0
  const guardar = async (e) => {
    e.preventDefault()
    if (!editadas.length) { setFallo('Cambia la fecha o la hora de alguna sesión.'); return }
    if (esReprogramacion && !motivo) { setFallo('Elige el motivo de la reprogramación.'); return }
    if (motivo === 'EMERGENCIA' && detalle.trim().length < 5) { setFallo('Escribe el motivo de la emergencia.'); return }
    setFallo('')
    try {
      await onSave(venta, editadas, motivo, detalle.trim() || null)
    } catch (err) {
      setFallo(err.message)
    }
  }

  return (
    <form className="formulario venta-formulario" onSubmit={guardar}>
      <div className="formulario-titulo">
        <h3>Reprogramar sesiones</h3>
        <button type="button" className="modal-cerrar" onClick={onClose}>×</button>
      </div>
      <div className="modal-cuerpo">
      <div className="venta-form-container">
        <section className="venta-form-card">
          <h4>{venta.cliente}{venta.documento ? ` · ${venta.documento}` : ''}</h4>
          <p className="campo-ayuda">
            {venta.codigo} · {venta.detalle} · cambia el día o la hora de inicio; la de fin se calcula sola.
          </p>
          {sesiones.map((s, i) => (
            <div className="venta-servicio-fila" key={s.id || `nueva-${i}`}>
              <span className="venta-servicio-nombre">{s.servicio || 'Sesión'}</span>
              <input className="venta-servicio-fecha" type="date" value={s.fecha || ''}
                onChange={e => cambiar(i, 'fecha', e.target.value)}
                aria-label={`Fecha de ${s.servicio || 'la sesión'}`} />
              <div className="hora-eleccion hora-inicio">
                <input {...CAMPO_HORA} placeholder="01:00" value={s.inicio || ''}
                  onChange={e => cambiar(i, 'inicio', escribirHora(e.target.value, s.inicio || ''))} aria-label="Hora de inicio" />
                <select className="selector" value={s.inicioAm || 'AM'}
                  onChange={e => cambiar(i, 'inicioAm', e.target.value)} aria-label="Inicio AM o PM">
                  <option>AM</option>
                  <option>PM</option>
                </select>
              </div>
              <div className="hora-eleccion hora-fin">
                <input readOnly tabIndex={-1} placeholder="--:--" value={s.fin || ''} aria-label="Hora de fin, calculada" title={`Dura ${s.duracion / 60} h en total`} />
                <select className="selector" disabled value={s.finAm || 'AM'} aria-label="Fin AM o PM">
                  <option>AM</option>
                  <option>PM</option>
                </select>
              </div>
            </div>
          ))}
          {!sesiones.length && (
            <p className="campo-ayuda">Esta venta no incluye sesiones.</p>
          )}
        </section>
        {esReprogramacion && (
          <section className="venta-form-card">
            <h4>¿Por qué se reprograma?</h4>
            <div className="motivos-reprogramar">
              {MOTIVOS_REPROGRAMAR.filter(m => !m.soloAdmin || esAdmin).map(m => (
                <label key={m.id} className={'motivo-opcion' + (motivo === m.id ? ' activa' : '')}>
                  <input type="radio" name="motivo" value={m.id} checked={motivo === m.id} onChange={() => { setMotivo(m.id); setFallo('') }} />
                  <span><strong>{m.titulo}</strong><small>{m.id === 'AVISO' && usoGratis ? 'Ya usó su reprogramación gratuita: esta cuesta S/ 50.' : m.regla}</small></span>
                </label>
              ))}
            </div>
            <label className="campo">
              <span>{motivo === 'EMERGENCIA' ? 'Motivo de la emergencia *' : 'Nota (opcional)'}</span>
              <input value={detalle} maxLength={300} onChange={e => setDetalle(e.target.value)} placeholder="Ej.: el cliente avisó por WhatsApp el lunes" />
            </label>
            {motivo && <div className="resumen-cobro"><div className="resumen-saldo"><small>Cargo por reprogramar</small><strong>{cargo > 0 ? `S/ ${cargo.toFixed(2)}` : 'Sin cargo'}</strong></div></div>}
            {cargo > 0 && <p className="campo-ayuda">El cargo se suma a la deuda como una cuota más, que vence el día de la nueva sesión.</p>}
          </section>
        )}
        <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      </div>
      </div>
      <div className="formulario-pie">
        {sesiones.length > 0 && <button className="boton" type="submit">Guardar</button>}
        <button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  )
}

/** Anular: la venta no se borra, queda en gris con su motivo y no se puede editar. */
function AnularForm({ venta, onClose, onAnular }) {
  const [motivo, setMotivo] = useState('')
  const [fallo, setFallo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviar = async (e) => {
    e.preventDefault()
    if (motivo.trim().length < 5) { setFallo('Escribe el motivo de la anulación.'); return }
    setEnviando(true)
    try {
      await onAnular(venta.id, motivo.trim())
    } catch (err) {
      setFallo(err.message)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <form className="formulario venta-formulario" onSubmit={enviar}>
      <div className="formulario-titulo">
        <h3>Anular venta {venta.codigo}</h3>
        <button type="button" className="modal-cerrar" onClick={onClose}>×</button>
      </div>
      <div className="modal-cuerpo">
      <div className="venta-form-container">
        <section className="venta-form-card">
          <h4>{venta.cliente} · {venta.detalle}</h4>
          <ul className="anular-efectos">
            <li>La venta <strong>no se borra</strong>: queda en gris con todo lo que tiene dentro y ya no se puede editar ni cobrar.</li>
            <li>Sus sesiones se cancelan y el horario del fotógrafo queda libre en el Cronograma.</li>
            <li>Lo que faltaba cobrar (S/ {Number(venta.saldo).toFixed(2)}) deja de ser deuda. Lo ya cobrado (S/ {Number(venta.pagado).toFixed(2)}) queda registrado.</li>
            <li>El código <strong>{venta.codigo}</strong> no se vuelve a usar.</li>
          </ul>
          <label className="campo">
            <span>Motivo de la anulación *</span>
            <textarea required rows={3} maxLength={300} value={motivo} onChange={e => { setMotivo(e.target.value); setFallo('') }}
              placeholder="Ej.: el cliente desistió de la sesión antes de la fecha" />
          </label>
          <Aviso texto={fallo} onCerrar={() => setFallo('')} />
        </section>
      </div>
      </div>
      <div className="formulario-pie">
        <button className="boton boton-peligro" type="submit" disabled={enviando}>{enviando ? 'Anulando…' : 'Anular venta'}</button>
        <button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  )
}

function VentaFormEditable({ paquetes, serviciosCatalogo, productosCatalogo, onClose, onSave }) {
  const [paqueteId, setPaqueteId] = useState('')
  const [participantes, setParticipantes] = useState(1)
  const [adicionales, setAdicionales] = useState([])
  const [modalidadPago, setModalidadPago] = useState('UNICO')
  const [totalVenta, setTotalVenta] = useState('')
  const cuotas = modalidadPago === 'DOS' ? 2 : modalidadPago === 'TRES' ? 3 : 1
  const paquete = paquetes.find(p => String(p.id) === String(paqueteId))
  let componentes = []
  try { const raw = paquete?.componentes_json ?? paquete?.componentesJson ?? paquete?.componentes ?? '[]'; componentes = Array.isArray(raw) ? raw : JSON.parse(raw) } catch { componentes = [] }
  const servicios = componentes.filter(x => x.tipo === 'SERVICIO')
  const productos = componentes.filter(x => x.tipo === 'PRODUCTO')
  const totalEstimado = servicios.reduce((t,x)=>t + Number(serviciosCatalogo.find(s=>Number(s.id)===Number(x.id))?.precio||0) * (Number(x.cantidad)||1), Number(paquete?.precio||0)) + productos.reduce((t,x)=>t + Number(productosCatalogo.find(p=>Number(p.id)===Number(x.id))?.precio||0) * (Number(x.cantidad)||1) * participantes, 0)
  return <form className="formulario venta-formulario" onSubmit={onSave}>
    <div className="formulario-titulo"><h3>Nueva venta</h3><button type="button" className="modal-cerrar" onClick={onClose}>×</button></div>
    <div className="modal-cuerpo">
    <div className="venta-form-container">
      <section className="venta-form-card"><h4>Participantes</h4><label className="campo"><span>Cantidad de participantes *</span><input type="number" min="1" required value={participantes} onChange={e=>setParticipantes(e.target.value)} /></label><p className="campo-ayuda">Los productos por participante se multiplicarán automáticamente.</p></section><section className="venta-form-card"><h4>Productos incluidos</h4>{productos.length ? productos.map((p,i)=><div className="venta-servicio-fila" key={i}><span>{productosCatalogo.find(x => Number(x.id) === Number(p.id))?.nombre || 'Producto'}</span><span>Por estudiante</span><strong>{participantes} unidades</strong></div>) : <p className="campo-ayuda">Este paquete no incluye productos.</p>}</section>
      <section className="venta-form-card"><h4>Datos del cliente</h4><label className="campo"><span>DNI o RUC del cliente *</span><div className="campo-busqueda-documento"><input required inputMode="numeric" placeholder="Escribe el número"/><button type="button" className="boton boton-buscar-documento"><Icono nombre="buscar" tamano={18}/></button></div></label><div className="venta-cliente-dos"><label className="campo"><span>Nombre *</span><input required /></label><label className="campo"><span>Teléfono *</span><input required type="tel" /></label></div><label className="campo"><span>Correo electrónico *</span><input required type="email" /></label></section>
      <section className="venta-form-card"><h4>Datos de la venta</h4><label className="campo"><span>Paquete *</span><select className="selector" required value={paqueteId} onChange={e=>setPaqueteId(e.target.value)}><option value="">Selecciona un paquete</option>{paquetes.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>{paqueteId && <div className="venta-programacion"><h5>Servicios incluidos · programa sus fechas</h5>{servicios.length ? servicios.map((s,i)=><div className="venta-servicio-fila" key={i}><span>{serviciosCatalogo.find(x => Number(x.id) === Number(s.id))?.nombre || 'Servicio'}</span><input type="date" required/><div className="hora-eleccion"><input type="text" placeholder="01:00" required/><select required><option>AM</option><option>PM</option></select></div><div className="hora-eleccion"><input type="text" placeholder="05:30" required/><select required><option>AM</option><option>PM</option></select></div></div>) : <p className="campo-ayuda">Este paquete no tiene servicios configurados.</p>}</div>}<div className="venta-programacion"><h5>Adicionales de esta venta</h5>{adicionales.map((a,i)=><div className="venta-servicio-fila" key={i}><select className="selector" value={`${a.tipo}:${a.id}`} onChange={e=>{const [tipo,id]=e.target.value.split(':');setAdicionales(adicionales.map((x,j)=>j===i?{tipo,id:Number(id)}:x))}}><option value="">Selecciona adicional</option>{serviciosCatalogo.map(x=><option key={`s${x.id}`} value={`SERVICIO:${x.id}`}>Servicio: {x.nombre}</option>)}{productosCatalogo.map(x=><option key={`p${x.id}`} value={`PRODUCTO:${x.id}`}>Producto: {x.nombre}</option>)}</select><button type="button" className="enlace peligro" onClick={()=>setAdicionales(adicionales.filter((_,j)=>j!==i))}>×</button></div>)}<button type="button" className="boton boton-secundario" onClick={()=>setAdicionales([...adicionales,{tipo:'',id:''}])}>Añadir adicional</button></div></section>
      <section className="venta-form-card"><h4>Datos del pago</h4><label className="campo"><span>Total de la venta (S/) *</span><input required type="number" min="0" step="0.01" placeholder="0.00" value={totalVenta} onChange={e=>setTotalVenta(e.target.value)} /></label><label className="campo"><span>Modalidad de pago *</span><select className="selector" value={modalidadPago} onChange={e=>setModalidadPago(e.target.value)}><option value="UNICO">Pago único</option><option value="DOS">2 cuotas</option><option value="TRES">3 cuotas</option></select></label><div className="venta-cuotas"><h5>Plan de pagos</h5>{Array.from({length:cuotas},(_,i)=><div className="venta-cuota-fila" key={i}><strong>Cuota {i+1}</strong><span>S/ {totalVenta ? (Number(totalVenta)/cuotas).toFixed(2) : '0.00'}</span><input type="date" aria-label={`Vencimiento cuota ${i+1}`} required/><span className="cuota-estado">Pendiente</span></div>)}</div></section>
    </div>
    </div><div className="formulario-pie"><button className="boton" type="submit">Guardar</button><button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button></div>
  </form>
}

function VentaForm({ paquetes, onClose, onSave }) {
  const [paqueteId, setPaqueteId] = useState('')
  const paquete = paquetes.find(p => String(p.id) === String(paqueteId))
  let componentes = []
  try { componentes = JSON.parse(paquete?.componentes_json || '[]') } catch {}
  const servicios = componentes.filter(x => x.tipo === 'SERVICIO')
  const productos = componentes.filter(x => x.tipo === 'PRODUCTO')
  return <form className="formulario venta-formulario" onSubmit={onSave}>
    <div className="formulario-titulo"><h3>Nueva venta</h3><button type="button" className="modal-cerrar" onClick={onClose}>×</button></div>
    <div className="modal-cuerpo">
    <div className="venta-form-container">
      <section className="venta-form-card"><h4>Datos del cliente</h4><label className="campo campo-venta-busqueda"><span>DNI o RUC del cliente *</span><div className="campo-busqueda-documento"><input required inputMode="numeric" placeholder="Escribe el número"/><button type="button" className="boton boton-buscar-documento" aria-label="Buscar cliente"><Icono nombre="buscar" tamano={18}/></button></div></label><div className="venta-cliente-dos"><label className="campo"><span>Nombre *</span><input required placeholder="Nombre completo o razón social"/></label><label className="campo"><span>Teléfono *</span><input required type="tel" placeholder="Teléfono"/></label></div><label className="campo"><span>Correo electrónico *</span><input required type="email" placeholder="Correo electrónico"/></label></section>
      <section className="venta-form-card"><h4>Datos de la venta</h4><label className="campo"><span>Paquete *</span><select className="selector" required value={paqueteId} onChange={e => setPaqueteId(e.target.value)}><option value="">Selecciona un paquete</option>{paquetes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>{paqueteId && <div className="venta-programacion"><h5>Servicios incluidos · programa sus fechas</h5>{servicios.length ? servicios.map((s, i) => <div className="venta-servicio-fila" key={i}><span>Servicio {i + 1}</span><input type="date" aria-label={`Fecha del servicio ${i + 1}`} required /><div className="hora-eleccion"><select aria-label="Hora de inicio" required><option value="">Inicio</option>{Array.from({length:12},(_,h)=><option key={h+1}>{h+1}</option>)}</select><select aria-label="AM o PM inicio" required><option>AM</option><option>PM</option></select></div><div className="hora-eleccion"><select aria-label="Hora de fin" required><option value="">Fin</option>{Array.from({length:12},(_,h)=><option key={h+1}>{h+1}</option>)}</select><select aria-label="AM o PM fin" required><option>AM</option><option>PM</option></select></div></div>) : <p className="campo-ayuda">Este paquete no tiene servicios configurados.</p>}{productos.length > 0 && <><h5>Productos incluidos</h5><p className="campo-ayuda">{productos.length} producto(s) incluidos en la venta.</p></>}</div>}</section>
      <section className="venta-form-card"><h4>Datos del pago</h4><label className="campo"><span>Total (S/) *</span><input required type="number" min="0" step="0.01" placeholder="0.00"/></label></section>
    </div>
    </div>
    <div className="formulario-pie"><button className="boton" type="submit">Guardar</button><button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button></div>
  </form>
}

/** Pantalla «Inicio»: bienvenida + acceso rápido a cada sección permitida. */
const ICONO_PENDIENTE = {
  caja: 'caja', cobro: 'dolar', 'cobro-vencido': 'dolar', programar: 'cronograma',
  entrega: 'pedidos', 'sesion-hoy': 'reloj', subir: 'sesiones', editar: 'editar', imprimir: 'pedidos', asignar: 'usuarios', revisar: 'ojo', corregir: 'editar', producir: 'pedidos',
}

/** «Lo que te falta hacer»: cada aviso con el botón que lleva a resolverlo. */
function Pendientes({ token }) {
  const [lista, setLista] = useState(null)
  useEffect(() => {
    let vivo = true
    const cargar = () => pendientesInicio(token).then(d => vivo && setLista(Array.isArray(d) ? d : [])).catch(() => vivo && setLista([]))
    cargar()
    const reloj = setInterval(cargar, 60000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [token])
  const ir = irAPendiente
  if (lista === null) return <p className="campo-ayuda">Revisando tus pendientes…</p>
  return (
    <section className="pendientes">
      <header className="pendientes-titulo"><h3>Lo que te falta hacer</h3><span className="inicio-contador">{lista.length}</span></header>
      {lista.length === 0
        ? <p className="pendientes-vacio">Todo al día: no tienes nada pendiente.</p>
        : <ul className="pendientes-lista">
            {lista.map((p, i) => (
              <li key={i} className={'pendiente pendiente-' + p.tipo}>
                <span className="pendiente-icono"><Icono nombre={ICONO_PENDIENTE[p.tipo] || 'campana'} tamano={18} /></span>
                <span className="pendiente-texto"><strong>{p.titulo}</strong><small>{p.detalle}</small></span>
                <button type="button" className="boton pendiente-boton" onClick={() => ir(p)}>{p.boton}</button>
              </li>
            ))}
          </ul>}
    </section>
  )
}

const soles = (n) => `S/ ${Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const HECHO = {
  venta: { icono: 'ventas', texto: 'Venta registrada' },
  cobro: { icono: 'dolar', texto: 'Cobro' },
  anulada: { icono: 'cerrar', texto: 'Venta anulada' },
}

/** Resumen del día: cifras de hoy, lo que falta y lo que ya se hizo. */
function ResumenDia({ token }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    let vivo = true
    const cargar = () => resumenInicio(token).then(x => vivo && setD(x)).catch(() => {})
    cargar()
    const reloj = setInterval(cargar, 60000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [token])
  if (!d) return null
  const c = d.cifras
  const tarjetas = [
    { titulo: 'Vendido hoy', valor: soles(c.vendidoHoy), nota: `${c.ventasHoy} ${Number(c.ventasHoy) === 1 ? 'venta' : 'ventas'}`, icono: 'ventas', seccion: 'ventas' },
    { titulo: 'Cobrado hoy', valor: soles(c.cobradoHoy), nota: c.cajaAbierta ? 'Caja abierta' : 'Caja cerrada', icono: 'caja', seccion: 'caja', alerta: !c.cajaAbierta },
    { titulo: 'Sesiones hoy', valor: c.sesionesHoy, nota: 'En el cronograma', icono: 'cronograma', seccion: 'cronograma' },
    { titulo: 'Por cobrar', valor: soles(c.porCobrar), nota: Number(c.vencidas) ? `${c.vencidas} con cuota vencida` : 'Nada vencido', icono: 'dolar', seccion: 'ventas', alerta: Number(c.vencidas) > 0 },
    { titulo: 'Listas para entregar', valor: c.porEntregar, nota: 'Fotos impresas', icono: 'pedidos', seccion: '' },
  ]
  return (
    <section className="resumen-dia">
      <h3 className="bloque-titulo">Tu día de hoy</h3>
      <div className="resumen-tarjetas">
        {tarjetas.map(t => (
          <button key={t.titulo} type="button" className={'resumen-tarjeta' + (t.alerta ? ' alerta' : '')}
            onClick={() => { if (t.seccion) window.location.hash = `#panel/${t.seccion}`; else document.querySelector('.pendientes')?.scrollIntoView({ behavior: 'smooth' }) }}>
            <span className="resumen-tarjeta-icono"><Icono nombre={t.icono} tamano={18} /></span>
            <small>{t.titulo}</small>
            <strong>{t.valor}</strong>
            <span className="resumen-tarjeta-nota">{t.nota}</span>
          </button>
        ))}
      </div>
      <div className="resumen-hecho">
        <h4>Lo que ya se hizo hoy</h4>
        {!d.hecho.length
          ? <p className="pendientes-vacio">Todavía no hay ventas ni cobros hoy.</p>
          : <ol className="linea-tiempo">
              {d.hecho.map((h, i) => (
                <li key={i} className={'linea-' + h.tipo}>
                  <span className="linea-hora">{h.hora}</span>
                  <span className="linea-punto"><Icono nombre={HECHO[h.tipo]?.icono || 'ventas'} tamano={14} /></span>
                  <span className="linea-texto">
                    <strong>{HECHO[h.tipo]?.texto} · {h.codigo}</strong>
                    <small>{h.cliente}{h.detalle ? ` · ${h.detalle}` : ''}</small>
                  </span>
                  {h.monto != null && <span className="linea-monto">{soles(h.monto)}</span>}
                </li>
              ))}
            </ol>}
      </div>
    </section>
  )
}

/** Grupos de pendientes, en el orden en que conviene atenderlos. */
const GRUPOS_PENDIENTES = [
  { id: 'caja', titulo: 'Caja', tipos: ['caja'], icono: 'caja' },
  { id: 'vencidas', titulo: 'Cuotas vencidas', tipos: ['cobro-vencido'], icono: 'dolar', alerta: true },
  { id: 'porVencer', titulo: 'Cuotas por vencer', tipos: ['cobro'], icono: 'dolar' },
  { id: 'programar', titulo: 'Sesiones sin fecha', tipos: ['programar'], icono: 'cronograma' },
  { id: 'entregar', titulo: 'Para entregar', tipos: ['entrega'], icono: 'pedidos' },
  { id: 'revisar', titulo: 'Por revisar', tipos: ['revisar'], icono: 'ojo', alerta: true },
  { id: 'asignar', titulo: 'Sin editor', tipos: ['asignar'], icono: 'usuarios', alerta: true },
  { id: 'otros', titulo: 'Fotos', tipos: ['editar', 'imprimir', 'subir', 'sesion-hoy'], icono: 'sesiones' },
]

const saludo = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches' }
const hoyLargo = () => new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * INICIO de quien vende: arriba cuatro cifras del día; abajo, a la izquierda
 * lo que falta (agrupado y con su botón) y a la derecha lo que ya se hizo.
 */
function InicioVentas({ sesion }) {
  const [d, setD] = useState(null)
  const [pendientes, setPendientes] = useState(null)
  const [grupo, setGrupo] = useState('')
  const [verTodo, setVerTodo] = useState(false)
  useEffect(() => {
    let vivo = true
    const cargar = () => {
      resumenInicio(sesion.token).then((x) => vivo && setD(x)).catch(() => {})
      pendientesInicio(sesion.token).then((x) => vivo && setPendientes(Array.isArray(x) ? x : [])).catch(() => vivo && setPendientes([]))
    }
    cargar()
    const reloj = setInterval(cargar, 60000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [sesion.token])

  const grupos = GRUPOS_PENDIENTES
    .map((g) => ({ ...g, items: (pendientes || []).filter((p) => g.tipos.includes(p.tipo)) }))
    .filter((g) => g.items.length)
  const activo = grupos.find((g) => g.id === grupo) || grupos[0]
  const lista = activo ? (verTodo ? activo.items : activo.items.slice(0, 5)) : []
  const c = d?.cifras
  const hecho = d?.hecho || []

  return (
    <div className="inicio-ventas">
      <header className="inicio-cabecera">
        <div>
          <h2>{saludo()}, {sesion.nombre.split(' ')[0]}</h2>
          <p>{hoyLargo()}</p>
        </div>
        <div className="inicio-cabecera-botones">
          <a className="boton boton-secundario" href="#panel/caja"><Icono nombre="caja" tamano={17} /> Caja</a>
          <a className="boton" href="#panel/ventas"><Icono nombre="mas" tamano={17} /> Nueva venta</a>
        </div>
      </header>

      <section className="inicio-cifras">
        {[
          { t: 'Vendido hoy', v: c ? soles(c.vendidoHoy) : '—', n: c ? `${c.ventasHoy} ${Number(c.ventasHoy) === 1 ? 'venta' : 'ventas'}` : '', i: 'ventas', h: '#panel/ventas', tono: 'dorado' },
          { t: 'Cobrado hoy', v: c ? soles(c.cobradoHoy) : '—', n: c ? (c.cajaAbierta ? 'Caja abierta' : 'Caja cerrada') : '', i: 'caja', h: '#panel/caja', tono: 'verde', mal: c && !c.cajaAbierta },
          { t: 'Por cobrar', v: c ? soles(c.porCobrar) : '—', n: c ? (Number(c.vencidas) ? `${c.vencidas} con cuota vencida` : 'Nada vencido') : '', i: 'dolar', h: '#panel/ventas', tono: 'naranja', mal: c && Number(c.vencidas) > 0 },
          { t: 'Sesiones hoy', v: c ? c.sesionesHoy : '—', n: 'En el cronograma', i: 'cronograma', h: '#panel/cronograma', tono: 'celeste' },
        ].map((x) => (
          <a key={x.t} className={`inicio-cifra tono-${x.tono}` + (x.mal ? ' mal' : '')} href={x.h}>
            <span className="inicio-cifra-icono"><Icono nombre={x.i} tamano={18} /></span>
            <span className="inicio-cifra-texto"><small>{x.t}</small><strong>{x.v}</strong><em>{x.n}</em></span>
          </a>
        ))}
      </section>

      <div className="inicio-columnas">
        <section className="inicio-panel">
          <header><h3>Por hacer</h3>{pendientes && <span className="inicio-contador">{pendientes.length}</span>}</header>
          {pendientes === null && <p className="campo-ayuda">Revisando…</p>}
          {pendientes?.length === 0 && <p className="inicio-vacio">Todo al día. No tienes nada pendiente.</p>}
          {grupos.length > 0 && (
            <>
              <div className="inicio-grupos" role="tablist">
                {grupos.map((g) => (
                  <button key={g.id} type="button" role="tab" aria-selected={activo.id === g.id}
                    className={`inicio-grupo de-${g.id}${activo.id === g.id ? ' activo' : ''}`}
                    onClick={() => { setGrupo(g.id); setVerTodo(false) }}>
                    {g.titulo} <b>{g.items.length}</b>
                  </button>
                ))}
              </div>
              <ul className="inicio-lista">
                {lista.map((p, i) => (
                  <li key={i}>
                    <span className={`inicio-punto de-${activo.id}`}><Icono nombre={activo.icono} tamano={15} /></span>
                    <span className="inicio-lista-texto"><strong>{p.titulo}</strong><small>{p.detalle}</small></span>
                    <button type="button" className="boton boton-chico" onClick={() => irAPendiente(p)}>{p.boton}</button>
                  </li>
                ))}
              </ul>
              {activo.items.length > 5 && (
                <button type="button" className="enlace inicio-ver-mas" onClick={() => setVerTodo((v) => !v)}>
                  {verTodo ? 'Ver menos' : `Ver los ${activo.items.length}`}
                </button>
              )}
            </>
          )}
        </section>

        <section className="inicio-panel">
          <header><h3>Hecho hoy</h3>{d && <span className="inicio-contador neutro">{hecho.length}</span>}</header>
          {d && !hecho.length && <p className="inicio-vacio">Todavía no hay ventas ni cobros hoy.</p>}
          <ol className="inicio-hecho">
            {hecho.slice(0, 5).map((h, i) => (
              <li key={i} className={'linea-' + h.tipo}>
                <span className="inicio-hora">{h.hora}</span>
                <span className="inicio-lista-texto"><strong>{HECHO[h.tipo]?.texto} · {h.codigo}</strong><small>{h.cliente}</small></span>
                {h.monto != null && <span className="inicio-monto">{soles(h.monto)}</span>}
              </li>
            ))}
          </ol>
          {hecho.length > 5 && <a className="enlace inicio-ver-mas" href="#panel/caja">Ver todo en Caja</a>}
        </section>
      </div>
    </div>
  )
}

const hora12 = (iso) => { const h = Number(String(iso).slice(11, 13)); return `${h % 12 || 12}:${String(iso).slice(14, 16)} ${h < 12 ? 'a. m.' : 'p. m.'}` }

/** INICIO del fotógrafo: sus cifras, sus sesiones de hoy y lo que le falta. */
function InicioFotografo({ sesion, visibles }) {
  const [filas, setFilas] = useState(null)
  useEffect(() => {
    let vivo = true
    const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }
    const cargar = () => miAgenda(sesion.token, dia(-31), dia(7)).then((x) => vivo && setFilas(Array.isArray(x) ? x : [])).catch(() => vivo && setFilas([]))
    cargar()
    const reloj = setInterval(cargar, 60000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [sesion.token])
  const hoy = hoyLocal()
  const validas = (filas || []).filter((s) => !['CANCELADA', 'REPROGRAMADA'].includes(s.estado))
  const deHoy = validas.filter((s) => s.inicio.slice(0, 10) === hoy)
  const proximas = validas.filter((s) => s.inicio.slice(0, 10) > hoy)
  const sinMarcar = validas.filter((s) => !s.asistencia && s.estado !== 'COMPLETADA' && new Date(s.inicio) < new Date())
  const hechas = validas.filter((s) => s.estado === 'COMPLETADA' && s.inicio.slice(0, 7) === hoy.slice(0, 7))
  const cifras = [
    { t: 'Sesiones hoy', v: deHoy.length, n: 'En tu agenda', i: 'cronograma', h: '#panel/mi-agenda', tono: 'dorado' },
    { t: 'Próximos 7 días', v: proximas.length, n: 'Sesiones programadas', i: 'reloj', h: '#panel/mi-agenda', tono: 'celeste' },
    { t: 'Sin asistencia', v: sinMarcar.length, n: sinMarcar.length ? 'Falta marcarla' : 'Todo marcado', i: 'editar', h: '#panel/asistencia', tono: 'naranja', mal: sinMarcar.length > 0 },
    { t: 'Realizadas este mes', v: hechas.length, n: 'Buen trabajo', i: 'check', h: '#panel/asistencia', tono: 'verde' },
  ]
  return (
    <div className="inicio-ventas">
      <header className="inicio-cabecera"><div><h2>{saludo()}, {sesion.nombre.split(' ')[0]}</h2><p>{hoyLargo()}</p></div></header>
      <section className="inicio-cifras">
        {cifras.map((x) => (
          <a key={x.t} className={`inicio-cifra tono-${x.tono}` + (x.mal ? ' mal' : '')} href={x.h}>
            <span className="inicio-cifra-icono"><Icono nombre={x.i} tamano={18} /></span>
            <span className="inicio-cifra-texto"><small>{x.t}</small><strong>{filas ? x.v : '—'}</strong><em>{filas ? x.n : ''}</em></span>
          </a>
        ))}
      </section>
      <div className="inicio-columnas">
        <section className="inicio-panel">
          <header><h3>Tus sesiones de hoy</h3>{filas && <span className="inicio-contador">{deHoy.length}</span>}</header>
          {filas === null && <p className="campo-ayuda">Cargando…</p>}
          {filas && !deHoy.length && <p className="inicio-vacio">{proximas[0] ? `Hoy no tienes sesiones. La próxima es el ${new Date(proximas[0].inicio).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${hora12(proximas[0].inicio)}` : 'Hoy no tienes sesiones.'}</p>}
          <ul className="inicio-lista">
            {deHoy.map((s) => (
              <li key={s.id}>
                <span className="inicio-hora larga">{hora12(s.inicio)}</span>
                <span className="inicio-lista-texto"><strong>{s.cliente}</strong><small>{s.codigo} · {s.paquete} · {s.lugar === 'ESTUDIO' ? 'Estudio' : 'Exterior'}</small></span>
                <span className={'cuenta-estado' + (s.estado === 'COMPLETADA' ? '' : s.asistencia === 'NO_ASISTIO' ? ' apagada' : ' espera')}>{s.estado === 'COMPLETADA' ? 'Realizada' : s.asistencia === 'NO_ASISTIO' ? 'No asistió' : s.asistencia ? 'Asistió' : 'Programada'}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="inicio-panel"><Pendientes token={sesion.token} /></section>
      </div>
      <nav className="inicio-atajos" aria-label="Tus módulos">
        {visibles.filter((s) => !['inicio', 'perfil'].includes(s.id)).map((s) => (
          <a key={s.id} href={`#panel/${s.id}`}><span className="inicio-punto"><Icono nombre={s.icono} tamano={17} /></span><strong>{s.titulo}</strong><span aria-hidden="true">›</span></a>
        ))}
      </nav>
    </div>
  )
}

function Inicio({ sesion, permisos, visibles }) {
  if ((permisos || []).includes('ventas.gestionar')) return <InicioVentas sesion={sesion} />
  if (sesion.rol === 'editor') return <InicioEditor sesion={sesion} />
  if (sesion.rol === 'cliente') return <InicioCliente sesion={sesion} />
  if (sesion.rol === 'fotógrafo') return <InicioFotografo sesion={sesion} visibles={visibles} />
  // otros roles: saludo, lo que les toca y sus accesos
  return (
    <div className="inicio-ventas">
      <header className="inicio-cabecera">
        <div>
          <h2>{saludo()}, {sesion.nombre.split(' ')[0]}</h2>
          <p>{hoyLargo()}</p>
        </div>
      </header>
      <div className="inicio-columnas">
        <section className="inicio-panel">
          <Pendientes token={sesion.token} />
        </section>
        <section className="inicio-panel inicio-accesos">
          <header><h3>Tus módulos</h3></header>
          {visibles.filter((s) => s.id !== 'perfil').map((s) => (
            <a key={s.id} className="inicio-acceso" href={`#panel/${s.id}`}>
              <span className="inicio-punto"><Icono nombre={s.icono} tamano={15} /></span>
              <span className="inicio-lista-texto"><strong>{s.titulo}</strong><small>{s.desc}</small></span>
              <span aria-hidden="true">›</span>
            </a>
          ))}
        </section>
      </div>
    </div>
  )
}

/** Visor de contenido: aún sin datos, muestra el módulo en construcción. */
function Visor({ seccion }) {
  return (
    <div className="visor">
      <span className="visor-icono">
        <Icono nombre={seccion.icono} tamano={30} />
      </span>
      <h2>{seccion.titulo}</h2>
      <p>{seccion.desc}</p>
      <span className="etiqueta">Próximamente</span>
    </div>
  )
}

/** «Ayuda»: breve guía de uso del panel. */
function Ayuda() {
  return (
    <div className="ficha">
      <h2>Cómo trabajar con el panel</h2>

      <dl className="ayuda">
        <dt>Menú lateral</dt>
        <dd>
          Cada sección aparece <strong>sólo si tu rol la permite</strong>. Si falta
          una opción, es que tu cuenta no tiene ese permiso asignado.
        </dd>

        <dt>X y &gt;</dt>
        <dd>
          La <kbd>X</kbd> de la esquina contrae el menú para ganar espacio; el{' '}
          <kbd>&gt;</kbd> del borde lo vuelve a desplegar. La preferencia se
          recuerda en el navegador.
        </dd>

        <dt>Menú de usuario</dt>
        <dd>
          En la esquina superior derecha está tu avatar. Al pulsarlo se despliegan
          <em> Mi perfil</em>, <em>Configuración</em>, <em>Ayuda</em> y{' '}
          <em>Cerrar sesión</em>. Se cierra pulsando fuera o con <kbd>Esc</kbd>.
        </dd>

        <dt>La página no se desplaza</dt>
        <dd>
          Sólo ruedan dos zonas: las opciones del menú lateral y el visor de
          contenido. El header y el menú lateral permanecen fijos.
        </dd>

        <dt>¿Necesitas otro permiso?</dt>
        <dd>
          Pide a un administrador que lo asigne en <em>Usuarios</em>.
        </dd>
      </dl>
    </div>
  )
}




















