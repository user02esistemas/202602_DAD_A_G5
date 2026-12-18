import { irAPendiente } from '../../pendientes.js'
import { CAMPO_CELULAR, limpiarCelular } from '../../celular.js'
import AgendaLista from '../../components/AgendaLista.jsx'
import Aviso, { preguntar } from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import { CAMPO_HORA, escribirHora } from '../../hora.js'
import Icono from '../../components/Icono.jsx'
import {
  cambiarEstadoSesion, cambiarHorarioSesion, crearSesion, editarSesion, eliminarSesion,
  feriadosSesiones, listarSesiones, listarClientes, personalSesiones, reprogramarSesion,
  sesionesPendientes, sugerirFin,
} from '../../api.js'

/**
 * CRONOGRAMA — sesiones: el calendario del estudio (sub-fase D).
 *
 * · El calendario ocupa TODO el espacio debajo de la barra: sin columna
 *   lateral y sin filtro de estados. La barra sólo lleva ‹ mes › y
 *   «Ver sesiones».
 * · El detalle del día y «Ver sesiones» se abren en MODALES encima de
 *   todo, con la paleta del sistema (capa crema/dorado, tarjetas con
 *   borde dorado, mismos botones) y se cierran con la ×, clic fuera
 *   o Esc.
 * · ALTA / EDICIÓN sólo con `sesiones.gestionar` (vendedor y administrador):
 *   el camarógrafo ve la agenda pero no los botones; si aun así llamara a
 *   la API, el servidor le contesta 403.
 * · Barra de varios días: una sesión que ocupa del 14 al 16 es UNA sola
 *   barra continua (barra-inicio → barra-media → barra-fin) con el mismo
 *   data-sesion en las tres celdas, no tres eventos. Lo mismo una sesión que
 *   pasa de un día a otro (15:00 → 02:00): se ve en los dos días.
 * · Colores: TOMA el por defecto, SALIDA amarillo, SELECCION naranja,
 *   TENTATIVA con borde punteado. En la celda: feriado ROJO (por encima),
 *   domingo ROSADO, sábado VERDE.
 * · `personas` manda la hora de fin que se SUGIERE (base 60 min en
 *   estudio / 45 por videollamada, + 15 por persona adicional); el
 *   usuario puede cambiarla.
 * · Choque de horario: AVISO con confirmación (el usuario puede guardar),
 *   no un rechazo seco.
 * · `modificada`: aviso en la fila para el camarógrafo cuando la sesión se
 *   editó o se canceló después de crearse.
 * · Refresco solo cada 30 s y los días llenos se desplazan por dentro.
 * · Sin ningún importe en pantalla: este módulo no maneja dinero.
 */

const ESTADOS = ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA', 'REPROGRAMADA']

/** Clase de sesión → color de la barra en el calendario. */
const TIPOS = [
  ['TOMA', 'Toma (por defecto)'],
  ['SALIDA', 'Salida'],
  ['SELECCION', 'Selección'],
  ['TENTATIVA', 'Tentativa'],
]

const DESTINOS = [
  ['ESTUDIO', 'En nuestro local'],
  ['DOMICILIO', 'Fuera del local (a convenir)'],
  ['ONLINE', 'Videollamada (Meet)'],
]

/** Valor del enum → texto legible (en la agenda nunca se ve «DOMICILIO»). */
const nombreDestino = (v) => {
  const t = DESTINOS.find(([valor]) => valor === v)
  return t ? t[1] : ''
}
const nombreTipo = (v) => {
  const t = TIPOS.find(([valor]) => valor === v)
  return (t ? t[1] : 'Toma').replace(' (por defecto)', '')
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']

const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const INICIALES = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Pastilla de color según el estado (paleta oro / plata / negro). */
const CLASE_ESTADO = {
  PENDIENTE: 'plata',
  CONFIRMADA: 'dorado',
  COMPLETADA: 'neutro',
  CANCELADA: 'rojo',
  REPROGRAMADA: 'bloqueo',
}

/** Fecha local «AAAA-MM-DD» (sin el salto a UTC de toISOString). */
const dos = (n) => String(n).padStart(2, '0')
const aFecha = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

/** «2026-10-05T09:00:00» → «2026-10-05T09:00» (formato datetime-local) */
const aInstante = (iso) => (iso || '').slice(0, 16)

/** «2026-10-05T13:00:00» → «1:00 PM»: 12 h con AM/PM, igual que en Ventas
 *  (13:00 a 17:00 no se entiende; el cliente lo lee como 1:00 PM a 5:00 PM). */
const horaDe = (iso) => {
  const hm = (iso || '').slice(11, 16)
  if (!/^\d{2}:\d{2}$/.test(hm)) return ''
  const h = Number(hm.slice(0, 2))
  const m = hm.slice(3, 5)
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h >= 12 ? 'PM' : 'AM'}`
}

/** Domingo como último día de la semana: el desplazamiento empieza en lunes. */
function celdasDe(mes) {
  const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
  const salida = (primero.getDay() + 6) % 7
  const celdas = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(primero.getFullYear(), mes.getMonth(), 1 - salida + i)
    celdas.push({
      fecha: aFecha(d),
      numero: d.getDate(),
      fuera: d.getMonth() !== mes.getMonth(),
      domingo: d.getDay() === 0,
      sabado: d.getDay() === 6,
    })
  }
  return celdas
}

/**
 * ¿La sesión ocupa ese día? También las que empezaron antes y siguen
 * dentro (barra continua y la que pasa de las 15:00 a las 02:00 del
 * día siguiente).
 */
function cubreFecha(c, fecha) {
  const ini = (c.inicio || '').slice(0, 10)
  const fin = (c.fin || '').slice(0, 10)
  if (!ini || !fecha || fecha < ini || fecha > fin) return false
  // termina exactamente a medianoche: ese día ya no es suyo
  if (fecha === fin && fecha !== ini && (c.fin || '').slice(11, 16) === '00:00') return false
  return true
}

/**
 * Tramo de la barra en esa celda: null si la sesión cabe en un día
 * (chip normal), o inicio / media / fin para encadenar la barra.
 */
function tramoDe(c, fecha) {
  const ini = (c.inicio || '').slice(0, 10)
  const fin = (c.fin || '').slice(0, 10)
  if (ini === fin) return null
  if (fecha === ini) return 'inicio'
  if (fecha === fin) return 'fin'
  return 'media'
}

/** "14:30" → { hora: "02:30", ampm: "PM" }: las horas se escriben y se
 *  muestran igual que en Ventas (12 h con AM/PM), como pidió el cliente. */
const a12 = (hora24) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora24 || '').slice(0, 5))
  if (!m) return { hora: '', ampm: 'AM' }
  const h = Number(m[1])
  return { hora: `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')}:${m[2]}`,
           ampm: h >= 12 ? 'PM' : 'AM' }
}

/** "01:30" + PM → "13:30" (la API guarda el horario en 24 h). */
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

function aPayload(f) {
  return {
    clienteId: Number(f.clienteId),
    fotografoId: f.fotografoId === '' ? null : Number(f.fotografoId),
    asunto: f.asunto.trim(),
    personas: f.personas === '' ? null : Number(f.personas),
    inicio: f.inicio,
    fin: f.fin,
    destino: f.destino,
    tipo: f.tipo || 'TOMA',
    enlaceMeet: f.enlaceMeet.trim() || null,
    estado: f.estado || null,
    notas: f.notas.trim() || null,
  }
}

/**
 * `soloMias`: el fotógrafo ve el MISMO calendario, pero sólo con sus sesiones,
 * sin editar, y desde el día abre el detalle de cada sesión (Asistencia).
 */
export default function Cronograma({ sesion, permisos, abrirSesiones, onAbrirVisto, soloMias = false, pestanas = null }) {
  const token = sesion?.token
  const puedeEditar = (permisos || []).includes('sesiones.gestionar')

  const hoy = new Date()
  const [mes, setMes] = useState(new Date(hoy.getFullYear(), hoy.getMonth(), 1))
  const [diaSel, setDiaSel] = useState(aFecha(hoy))

  const [lista, setLista] = useState(null)   // null = cargando
  const [mesCargado, setMesCargado] = useState('')   // de qué mes es `lista`
  const [recarga, setRecarga] = useState(0)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  // «Ver sesiones»: pendientes con los clientes (sin fecha + por completar)
  const [verSesiones, setVerSesiones] = useState(false)
  const [pendientes, setPendientes] = useState(null)  // null = cargando
  const [borradores, setBorradores] = useState({})    // cambios sin guardar

  const [form, setForm] = useState(null)
  const [detalleFecha, setDetalleFecha] = useState(null)
  const [clientes, setClientes] = useState([])
  const [personal, setPersonal] = useState([])
  // ventas y administración pueden ver la agenda de un solo fotógrafo
  // se recuerda en la pestaña: al volver de Ventas o de un detalle sigue el mismo fotógrafo
  const [filtroFotografo, setFiltroFotografoEstado] = useState(() => {
    if (soloMias) return ''
    try { return sessionStorage.getItem('fotoarte_cronograma_fotografo') || '' } catch { return '' }
  })
  const setFiltroFotografo = (v) => {
    setFiltroFotografoEstado(v)
    try { if (v) sessionStorage.setItem('fotoarte_cronograma_fotografo', v); else sessionStorage.removeItem('fotoarte_cronograma_fotografo') } catch { /* sin almacenamiento */ }
  }
  // una sesión entra al filtro por el ID del fotógrafo asignado (nunca por el nombre del cliente)
  const delFiltro = (c) => !filtroFotografo || Number(c.fotografoId) === Number(filtroFotografo)
  const fotografos = personal.filter((p) => p.rol === 'fotógrafo')
  const nombreFiltro = fotografos.find((f) => String(f.id) === String(filtroFotografo))?.nombre || 'Ese fotógrafo'
  const pendientesVisibles = (pendientes || []).filter(delFiltro)
  // el calendario sólo se pinta con los datos del mes que se está viendo
  const mesListo = lista !== null && mesCargado === `${mes.getFullYear()}-${mes.getMonth()}`
  const [feriados, setFeriados] = useState([])   // [{fecha, nombre,…}]

  // ── agenda del mes visible (con una semana de margen a cada lado) ──
  useEffect(() => {
    let vivo = true
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0)
    const desde = aFecha(new Date(primero.getFullYear(), primero.getMonth(), primero.getDate() - 7))
    const hasta = aFecha(new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 7))

    const clave = `${mes.getFullYear()}-${mes.getMonth()}`
    listarSesiones(token, { desde, hasta })
      .then((d) => { if (vivo) { setLista(d); setMesCargado(clave); setError('') } })
      .catch((e) => { if (vivo) { setLista([]); setMesCargado(clave); setError(e.message) } })
    return () => { vivo = false }
  }, [token, mes, recarga])

  // ── la agenda se refresca sola cada 30 s: entra una sesión mientras el
  //    camarógrafo mira la pantalla y aparece sin tocar nada ──
  useEffect(() => {
    const reloj = setInterval(() => setRecarga((n) => n + 1), 30000)
    return () => clearInterval(reloj)
  }, [])

  // ── feriados: rojo en la celda del día ──
  useEffect(() => {
    let vivo = true
    feriadosSesiones(token)
      .then((d) => { if (vivo) setFeriados(Array.isArray(d) ? d : []) })
      .catch(() => { if (vivo) setFeriados([]) })
    return () => { vivo = false }
  }, [token])

  // ── quién puede atender una sesión (sólo para el formulario) ──
  useEffect(() => {
    if (!puedeEditar) return
    let vivo = true
    personalSesiones(token)
      .then((d) => { if (vivo) setPersonal(d) })
      .catch(() => { if (vivo) setPersonal([]) })
    return () => { vivo = false }
  }, [token, puedeEditar])

  // ── HORA DE FIN SUGERIDA según las personas (el usuario la puede cambiar):
  //    base 60 min en el local / 45 por videollamada, + 15 por persona.
  //    Si quien rellena el campo de «fin» a mano, no se vuelve a tocar. ──
  useEffect(() => {
    if (!form || form.fintocado) return
    const n = Number(form.personas)
    if (!form.inicio || !Number.isFinite(n) || n < 1) return
    const { inicio, personas, destino, clienteId } = form
    let vivo = true
    sugerirFin(token, { clienteId, personas: n, destino, inicio })
      .then((s) => {
        if (!vivo) return
        setForm((f) => (f && !f.fintocado && f.inicio === inicio && f.personas === personas
          ? { ...f, fin: (s.fin || '').slice(0, 16) }
          : f))
      })
      .catch(() => {})
    return () => { vivo = false }
  }, [token, form && form.inicio, form && form.personas, form && form.destino,
      form && form.clienteId, form && form.fintocado])

  const recargar = () => setRecarga((n) => n + 1)

  // El módulo de Ventas («Ver sesiones») puede pedir la lista abierta.
  useEffect(() => {
    if (!abrirSesiones) return
    setVerSesiones(true)
    onAbrirVisto && onAbrirVisto()
  }, [abrirSesiones])

  // Lista de pendientes: se carga al abrirla y se refresca con la agenda.
  useEffect(() => {
    if (!verSesiones) return
    let vivo = true
    sesionesPendientes(token)
      .then((d) => { if (vivo) setPendientes(Array.isArray(d) ? d : []) })
      .catch((e) => { if (vivo) { setPendientes([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, verSesiones, recarga])

  // ── MODALES: Esc para cerrar y fondo sin rueda mientras están abiertos ──
  useEffect(() => {
    const abierto = Boolean(detalleFecha) || verSesiones
    if (!abierto) return undefined
    const alPulsar = (e) => {
      if (e.key !== 'Escape') return
      setDetalleFecha(null)
      if (verSesiones) { setVerSesiones(false); setBorradores({}) }
    }
    document.addEventListener('keydown', alPulsar)
    document.body.classList.add('modal-abierto')
    return () => {
      document.removeEventListener('keydown', alPulsar)
      document.body.classList.remove('modal-abierto')
    }
  }, [detalleFecha, verSesiones])

  /** Fecha y horas de una fila: lo que se escribió, o lo que trae la sesión. */
  const horarioDe = (s) => {
    const ini = a12((s.inicio || '').slice(11, 16))
    const fin = a12((s.fin || '').slice(11, 16))
    return {
      fecha: (s.inicio || '').slice(0, 10),
      inicio: ini.hora,
      inicioAm: ini.ampm,
      fin: fin.hora,
      finAm: fin.ampm,
      ...(borradores[s.id] || {}),
    }
  }

  const escribirPendiente = (s, campo, valor) =>
    setBorradores((prev) => ({ ...prev, [s.id]: { ...horarioDe(s), [campo]: valor } }))

  /** Pone (o mueve) la fecha de la sesión: en cuanto guarda, sale en el calendario. */
  async function guardarHorario(s) {
    const b = horarioDe(s)
    if (!b.fecha) { setError('Indica la fecha de la sesión'); return }
    setError(''); setAviso('')
    try {
      await cambiarHorarioSesion(token, s.id, {
        fecha: b.fecha,
        inicio: b.inicio ? a24(b.inicio, b.inicioAm) : null,
        fin: b.fin ? a24(b.fin, b.finAm) : null,
      })
      setAviso(`Sesión programada para el ${b.fecha} · ya sale en el calendario`)
      setBorradores((prev) => { const c = { ...prev }; delete c[s.id]; return c })
      recargar()
    } catch (e) {
      setError(e.status === 409
        ? `${e.message}: ábrela en el calendario para confirmarla`
        : e.message)
    }
  }

  function moverMes(paso) {
    setMes((m) => new Date(m.getFullYear(), m.getMonth() + paso, 1))
  }

  function abrirEdicion(c) {
    setError(''); setAviso(''); setDetalleFecha(null)
    setForm({
      modo: 'edicion',
      id: c.id,
      clienteId: String(c.clienteId ?? ''),
      fotografoId: c.fotografoId == null ? '' : String(c.fotografoId),
      asunto: c.asunto,
      personas: c.personas == null ? '' : String(c.personas),
      inicio: aInstante(c.inicio),
      fin: aInstante(c.fin),
      destino: c.destino,
      tipo: c.tipo || 'TOMA',
      enlaceMeet: c.enlaceMeet || '',
      estado: c.estado,
      notas: c.notas || '',
      fintocado: true,        // al editar, la hora de fin ya está decidida
    })
    setDiaSel(aFecha(new Date(c.inicio)))
    listarClientes(token)
      .then(setClientes)
      .catch(() => setClientes([]))
  }

  function abrirReprogramacion(c) {
    setError(''); setAviso(''); setDetalleFecha(null)
    setForm({
      modo: 'reprogramar',
      id: c.id,
      clienteId: String(c.clienteId ?? ''),
      fotografoId: c.fotografoId == null ? '' : String(c.fotografoId),
      asunto: c.asunto,
      personas: c.personas == null ? '' : String(c.personas),
      inicio: aInstante(c.inicio),
      fin: aInstante(c.fin),
      destino: c.destino,
      tipo: c.tipo || 'TOMA',
      enlaceMeet: c.enlaceMeet || '',
      estado: c.estado,
      notas: c.notas || '',
      fintocado: true,
    })
    listarClientes(token)
      .then(setClientes)
      .catch(() => setClientes([]))
  }

  async function guardar(e) {
    e.preventDefault()
    setError(''); setAviso('')
    if (!form.clienteId) { setError('Elige el cliente de la sesión'); return }
    if (!form.asunto.trim()) { setError('Indica el asunto de la sesión'); return }
    if (!form.inicio || !form.fin) { setError('Indica la fecha y la hora de la sesión'); return }

    const datos = aPayload(form)
    try {
      await guardarEn(datos, false)
    } catch (err) {
      // CHOQUE de horario: AVISO con confirmación, no un rechazo seco.
      // El servidor lo contesta con 409 y el motivo; si el usuario dice
      // que sí, se vuelve a enviar con `confirmarChoque` y se guarda.
      if (err.status !== 409) { setError(err.message); return }
      const seguir = await preguntar(
        `⚠ ${err.message}\n\n` +
        'Si guardas, esta sesión se solapará con la otra. ¿Guardar igualmente?',
      )
      if (!seguir) { setError('Sesión no guardada: ' + err.message); return }
      try {
        await guardarEn({ ...datos, confirmarChoque: true }, true)
      } catch (e2) {
        setError(e2.message)
      }
    }
  }

  async function guardarEn(datos, forzado) {
    if (form.modo === 'nueva') {
      await crearSesion(token, datos)
      setAviso(forzado ? 'Sesión creada con el choque de horario confirmado' : 'Sesión creada')
    } else if (form.modo === 'edicion') {
      await editarSesion(token, form.id, datos)
      setAviso('Sesión guardada')
    } else {
      const nueva = await reprogramarSesion(token, form.id, datos)
      setAviso(`Sesión reprogramada: ahora es la número ${nueva.id}`)
      setDiaSel(aFecha(new Date(nueva.inicio)))
    }
    if (form.inicio) setDiaSel(form.inicio.slice(0, 10))
    setForm(null)
    recargar()
  }

  async function cambiarEstado(c, estado) {
    setError(''); setAviso('')
    try {
      await cambiarEstadoSesion(token, c.id, estado)
      setAviso(`Sesión ${estado.toLowerCase()}`)
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function eliminar(c) {
    if (!await preguntar(`¿Eliminar la sesión «${c.asunto}»?`)) return
    setError(''); setAviso('')
    try {
      await eliminarSesion(token, c.id)
      setAviso('Sesión eliminada')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── pintado ──────────────────────────────────────────────
  const set = (campo) => (e) => setForm({
    ...form,
    [campo]: e.target.value,
    // quién escribe la hora de fin a mano ya no quiere sugerencias encima
    ...(campo === 'fin' ? { fintocado: true } : {}),
  })

  /** Feriado (rojo en la celda) — el servidor manda la lista. */
  const feriadoEn = (fecha) => feriados.some((f) => f.fecha === fecha)

  /**
   * Sesiones del día: no sólo las que EMPIEZAN ahí, también las que siguen
   * de días anteriores (barra continua) y la que cruza la medianoche.
   * Las que ocupan varios días van PRIMERO en cada celda: así los tramos
   * están a la misma altura y la barra sale recta de un día a otro.
   */
  const porFecha = (fecha) => (lista || [])
    .filter((c) => !soloMias || Number(c.fotografoId) === Number(sesion?.id))
    .filter(delFiltro)
    .filter((c) => cubreFecha(c, fecha))
    .sort((a, b) => {
      const ta = tramoDe(a, fecha) ? 0 : 1
      const tb = tramoDe(b, fecha) ? 0 : 1
      return ta - tb || (a.inicio || '').localeCompare(b.inicio || '')
    })

  const estadoColor = (e) => CLASE_ESTADO[e] || 'neutro'

  // Sesiones del día que se está mirando en el modal.
  const delDia = detalleFecha
    ? porFecha(detalleFecha).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''))
    : []
  const detalleDate = detalleFecha ? new Date(`${detalleFecha}T12:00:00`) : null
  const tituloDetalle = detalleDate
    ? `${DIAS_SEMANA[(detalleDate.getDay() + 6) % 7]}, ${detalleDate.getDate()} de ${MESES[detalleDate.getMonth()]}`
    : ''

  return (
    <div className="pagina pagina-cronograma">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      {/* ── barra: sólo ‹ mes › y «Ver sesiones» ── */}
      <div className="pagina-barra">
        {pestanas}
        <div className="calendario-nav">
          <button
            type="button"
            className="boton boton-secundario"
            aria-label="Mes anterior"
            onClick={() => moverMes(-1)}
          >
            ‹
          </button>
          <h3 className="calendario-titulo" data-campo="titulo-mes">
            {MESES[mes.getMonth()]} de {mes.getFullYear()}
          </h3>
          <button
            type="button"
            className="boton boton-secundario"
            aria-label="Mes siguiente"
            onClick={() => moverMes(1)}
          >
            ›
          </button>
        </div>

        {!soloMias && fotografos.length > 0 && (
          <label className="cronograma-fotografo">
            <span>Fotógrafo</span>
            <select value={filtroFotografo} onChange={(e) => setFiltroFotografo(e.target.value)}>
              <option value="">Todos</option>
              {fotografos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
        )}

        {!soloMias && <button
          type="button"
          className="boton"
          data-campo="ver-sesiones"
          onClick={() => { setError(''); setAviso(''); setVerSesiones(true) }}
        >
          Ver sesiones
        </button>}
      </div>


      {/* ── VER SESIONES: pendientes con los clientes (modal sobre todo) ── */}
      {verSesiones && (
        <div
          className="sesiones-modal-fondo"
          role="presentation"
          onMouseDown={() => { setVerSesiones(false); setBorradores({}) }}
        >
          <section
            className="sesiones-modal sesiones-modal-ancho"
            role="dialog"
            aria-modal="true"
            aria-label="Ver sesiones"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sesiones-modal-cabecera">
              <div>
                <span className="eyebrow">VER SESIONES</span>
                <h3>Pendientes con los clientes</h3>
              </div>
              <button
                type="button"
                className="modal-cerrar"
                aria-label="Cerrar ver sesiones"
                onClick={() => { setVerSesiones(false); setBorradores({}) }}
              >
                ×
              </button>
            </div>


            <div className="modal-cuerpo">
            <p className="campo-ayuda">
            Primero las que todavía <strong>no tienen fecha</strong> (vendidas, sin día confirmado):
            ponles día y hora y saldrán en el calendario. Después las que ya están
            programadas y aún no se han realizado.
          </p>
          {filtroFotografo && <p className="cronograma-filtrado">Solo las de <strong>{nombreFiltro}</strong>.
            <button type="button" className="enlace" onClick={() => setFiltroFotografo('')}>Ver todos</button></p>}
          {pendientes === null ? (
            <p className="modulo-estado">Cargando las sesiones pendientes…</p>
          ) : pendientesVisibles.length === 0 ? (
            <p className="modulo-estado">{filtroFotografo ? `${nombreFiltro} no tiene sesiones pendientes.` : 'No hay sesiones pendientes: todo está programado.'}</p>
          ) : (
            <div className="sesiones-pendientes-lista">
              {pendientesVisibles.map((s) => {
                const b = horarioDe(s)
                return (
                  <article className="sesion-pendiente" key={s.id} data-sin-fecha={s.inicio ? '0' : '1'}>
                    <div className="sesion-pendiente-datos">
                      <strong>{s.asunto}</strong>
                      <span>{s.cliente}</span>
                      <span className={'pastilla ' + estadoColor(s.estado)}>{s.estado}</span>
                      {s.ventaId ? <span className="pastilla plata">Venta {s.ventaId}</span> : null}
                    </div>
                    <div className="sesion-pendiente-horario">
                      <input
                        type="date" value={b.fecha} aria-label={`Fecha de ${s.asunto}`}
                        onChange={(e) => escribirPendiente(s, 'fecha', e.target.value)}
                      />
                      <div className="hora-eleccion hora-inicio">
                        <input
                          {...CAMPO_HORA} value={b.inicio} placeholder="01:00" aria-label="Hora de inicio"
                          onChange={(e) => escribirPendiente(s, 'inicio', escribirHora(e.target.value, b.inicio))}
                        />
                        <select
                          className="selector" value={b.inicioAm} aria-label="Inicio AM o PM"
                          onChange={(e) => escribirPendiente(s, 'inicioAm', e.target.value)}
                        >
                          <option>AM</option>
                          <option>PM</option>
                        </select>
                      </div>
                      <div className="hora-eleccion hora-fin">
                        <input
                          {...CAMPO_HORA} value={b.fin} placeholder="05:30" aria-label="Hora de fin"
                          onChange={(e) => escribirPendiente(s, 'fin', escribirHora(e.target.value, b.fin))}
                        />
                        <select
                          className="selector" value={b.finAm} aria-label="Fin AM o PM"
                          onChange={(e) => escribirPendiente(s, 'finAm', e.target.value)}
                        >
                          <option>AM</option>
                          <option>PM</option>
                        </select>
                      </div>
                      {puedeEditar && (
                        <button type="button" className="boton boton-secundario" onClick={() => guardarHorario(s)}>
                          Guardar
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
            </div>

          </section>
        </div>
      )}

      {/* ── alta / edición / reprogramación ── */}
      {form && (
        <form className={`formulario${form.modo === 'nueva' ? ' formulario-busqueda-sesion' : ''}`} onSubmit={guardar}>
          <div className="formulario-titulo">
            <h3>
              {form.modo === 'nueva' && 'Nueva sesión'}
              {form.modo === 'edicion' && 'Editar sesión'}
              {form.modo === 'reprogramar' && 'Reprogramar sesión'}
            </h3>
            <button
              type="button"
              className="modal-cerrar"
              aria-label="Cerrar formulario"
              onClick={() => { setForm(null); setError('') }}
            >
              ×
            </button>
          </div>

          {form.modo === 'reprogramar' && (
            <p className="campo-ayuda">
              Se creará una sesión nueva y ésta quedará como REPROGRAMADA,
              conservando el enlace con la original.
            </p>
          )}

          <div className="formulario-rejilla">
            <label className="campo">
              <span>Cliente *</span>
              {form.modo === 'nueva' && (
                <>
                <div className="busqueda-cliente-sesion">
                  <input type="search" placeholder="DNI o RUC del cliente" aria-label="Buscar cliente por DNI o RUC" />
                  <button type="button" className="boton boton-buscar-cliente" aria-label="Buscar cliente" title="Buscar cliente">
                    <Icono nombre="buscar" tamano={18} />
                  </button>
                </div>
                <div className="cliente-datos-sesion" aria-label="Datos del cliente">
                  <label className="campo"><span>Nombre *</span><input placeholder="Nombre completo o razón social" required /></label>
                  <label className="campo"><span>Celular *</span><input {...CAMPO_CELULAR} onInput={limpiarCelular} required /></label>
                  <label className="campo"><span>Correo *</span><input required type="email" placeholder="Correo electrónico" /></label>
                  <label className="campo"><span>Notas</span><textarea placeholder="Notas (opcional)" rows="2" /></label>
                </div>
                </>
              )}
              <select
                className="selector"
                data-campo="cliente"
                value={form.clienteId}
                onChange={set('clienteId')}
                required
              >
                <option value="">Elige el cliente…</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>Fotógrafo</span>
              <select
                className="selector"
                data-campo="fotografo"
                value={form.fotografoId}
                onChange={set('fotografoId')}
              >
                <option value="">Sin asignar</option>
                {personal.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre} ({p.rol})</option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>Asunto *</span>
              <input
                data-campo="asunto"
                value={form.asunto}
                onChange={set('asunto')}
                maxLength={150}
                placeholder="Sesión de grado, carnet, familia…"
                required
              />
            </label>

            <label className="campo">
              <span>Personas</span>
              <input
                type="number"
                min="1"
                max="999"
                data-campo="personas"
                value={form.personas}
                onChange={set('personas')}
                placeholder="personas que participan; propone la hora de fin"
              />
            </label>

            <label className="campo">
              <span>Ubicación</span>
              <select className="selector" data-campo="destino" value={form.destino} onChange={set('destino')}>
                {DESTINOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>

            <label className="campo">
              <span>Tipo</span>
              <select className="selector" data-campo="tipo" value={form.tipo} onChange={set('tipo')}>
                {TIPOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>

            <label className="campo">
              <span>Inicio *</span>
              <input
                type="datetime-local"
                data-campo="inicio"
                value={form.inicio}
                onChange={set('inicio')}
                required
              />
            </label>

            <label className="campo">
              <span>Fin *</span>
              <input
                type="datetime-local"
                data-campo="fin"
                value={form.fin}
                onChange={set('fin')}
                required
              />
            </label>

            {form.modo !== 'reprogramar' && (
              <label className="campo">
                <span>Estado</span>
                <select className="selector" data-campo="estado" value={form.estado} onChange={set('estado')}>
                  {ESTADOS.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
              </label>
            )}

            <label className="campo">
              <span>Enlace de Meet</span>
              <input
                data-campo="enlaceMeet"
                value={form.enlaceMeet}
                onChange={set('enlaceMeet')}
                maxLength={255}
                placeholder="obligatorio si es por videollamada"
              />
            </label>
          </div>

          <label className="campo">
            <span>Notas</span>
            <textarea
              data-campo="notas"
              rows={2}
              maxLength={500}
              value={form.notas}
              onChange={set('notas')}
            />
          </label>

          <p className="campo-ayuda">
            Con las personas te proponemos la hora de fin — 60 min en el local
            o 45 por videollamada, más 15 por cada una que se sume — y puedes
            cambiarla. Si el horario choca con otra sesión del mismo fotógrafo
            verás un aviso y podrás guardarla igualmente.
          </p>


          <div className="formulario-pie">
            <button type="submit" className="boton">
              {form.modo === 'nueva' ? 'Crear sesión' : 'Guardar'}
            </button>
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

      {/* ── calendario + agenda del día ── */}
      {!mesListo && <p className="modulo-estado">Cargando la agenda…</p>}

      {mesListo && (
        <div className="agenda-cuerpo">
          <div className="calendario">
            <div className="calendario-rejilla calendario-dias">
              {INICIALES.map((d, i) => <span key={i} className="calendario-dia-cab">{d}</span>)}
            </div>
            <div className="calendario-rejilla calendario-cuerpo">
              {celdasDe(mes).map((c) => {
                const enDia = porFecha(c.fecha)
                const festivo = feriadoEn(c.fecha)
                return (
                <div
                  role="button"
                  tabIndex={0}
                  key={c.fecha}
                  data-fecha={c.fecha}
                  data-feriado={festivo ? '1' : undefined}
                  className={
                    'calendario-dia' +
                    (c.fuera ? ' fuera' : '') +
                    (c.sabado ? ' sabado' : '') +
                    (c.domingo ? ' domingo' : '') +
                    (festivo ? ' feriado' : '') +
                    (c.fecha === diaSel ? ' activo' : '') +
                    (c.fecha === aFecha(hoy) ? ' hoy' : '')
                  }
                  onClick={() => { setDiaSel(c.fecha); setDetalleFecha(c.fecha) }}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault(); setDiaSel(c.fecha); setDetalleFecha(c.fecha)
                    }
                  }}
                >
                  <span className="dia-cabecera">
                    <span className="dia-numero">{c.numero}</span>
                    <span className="dia-detalle" role="button" tabIndex="0" aria-label={`Ver detalle del ${c.fecha}`} title="Ver detalle"
                      onClick={(e) => { e.stopPropagation(); setDiaSel(c.fecha); setDetalleFecha(c.fecha) }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault(); e.stopPropagation(); setDiaSel(c.fecha); setDetalleFecha(c.fecha)
                        }
                      }}
                    ><Icono nombre="ojo" tamano={16} /></span>
                  </span>
                  <span className="sesion-lista">
                    {enDia.map((ses) => {
                      const tramo = tramoDe(ses, c.fecha)
                      const tipo = ses.tipo || 'TOMA'
                      const apilada = !tramo
                      const texto = tramo && tramo !== 'inicio'
                        ? ses.asunto
                        : `${horaDe(ses.inicio)} ${ses.asunto}`
                      const rango = ses.fin ? `${horaDe(ses.inicio)} a ${horaDe(ses.fin)}` : horaDe(ses.inicio)
                      return (
                      <span
                        key={ses.id}
                        className={
                          'sesion ' + estadoColor(ses.estado) +
                          ' tipo-' + tipo.toLowerCase() +
                          (apilada ? ' apilada' : ' barra barra-' + tramo)
                        }
                        data-sesion={ses.id}
                        data-estado={ses.estado}
                        data-tipo={tipo}
                        data-tramo={tramo || 'unico'}
                        title={
                          apilada
                            ? `${ses.cliente} · ${rango} · ${ses.asunto}${ses.fotografo ? ` · ${ses.fotografo}` : ''}`
                            : tramo
                              ? `${ses.asunto} · del ${(ses.inicio || '').slice(0, 10)} al ${(ses.fin || '').slice(0, 10)}`
                              : `${rango} · ${ses.asunto}`
                        }
                      >
                        {apilada ? (
                          <>
                            <span className="sesion-cliente">{ses.cliente || '—'}</span>
                            <span className="sesion-hora">{rango}</span>
                            <span className="sesion-servicio">{ses.asunto}</span>
                            {!soloMias && <span className="sesion-fotografo"><Icono nombre="sesiones" tamano={11} /> {ses.fotografo || 'Sin fotógrafo'}</span>}
                          </>
                        ) : texto}
                      </span>
                      )
                    })}
                  </span>
                </div>
                )
              })}
            </div>
          </div>

          {/* ── detalle del día: modal sobre el calendario ── */}
          {detalleFecha && (
            <div className="sesiones-modal-fondo" role="presentation" onMouseDown={() => setDetalleFecha(null)}>
              <section className="sesiones-modal detalle-dia-lista" role="dialog" aria-modal="true" aria-labelledby="detalle-sesiones-titulo" onMouseDown={(e) => e.stopPropagation()}>
                <div className="sesiones-modal-cabecera">
                  <div><span className="eyebrow">SESIONES DEL DÍA</span><h3 id="detalle-sesiones-titulo">{tituloDetalle}</h3></div>
                  <button type="button" className="modal-cerrar" aria-label="Cerrar detalle del día" onClick={() => setDetalleFecha(null)}>×</button>
                </div>


                <div className="modal-cuerpo">
                <div className="sesiones-modal-lista">
                  <AgendaLista token={token} dia={detalleFecha} feriados={feriados} recarga={recarga} fotografoId={filtroFotografo}
                    acciones={soloMias ? (id) => (
                      <a className="boton boton-secundario boton-chico" href={`#panel/asistencia/${id}`}>Ver detalle</a>
                    ) : puedeEditar ? (id) => {
                      const c = delDia.find((x) => x.id === id)
                      if (!c || ['COMPLETADA', 'CANCELADA', 'REPROGRAMADA'].includes(c.estado)) return null
                      // lo demás ya se hizo en la venta: aquí sólo se reprograma, con su motivo y su cobro
                      return (
                        <button type="button" className="boton boton-secundario boton-chico boton-reprogramar"
                          onClick={() => c.ventaId
                            ? irAPendiente({ seccion: 'ventas', accion: 'reprogramar', id: c.ventaId })
                            : abrirReprogramacion(c)}>
                          <Icono nombre="cronograma" tamano={15} /> Reprogramar
                        </button>
                      )
                    } : null} />
                </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
