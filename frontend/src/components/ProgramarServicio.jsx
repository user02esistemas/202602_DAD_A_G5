import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { feriadosSesiones, listarSesiones, agregarLugar, listarLugares } from '../api.js'
import { hoyLocal } from '../galerias.js'
import { CAMPO_HORA, escribirHora } from '../hora.js'

const iso = (d) => d.toLocaleDateString('sv-SE')
const hora = (f) => new Date(f).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })
const largo = (f) => new Date(`${f}T12:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
const viva = (s) => s.inicio && s.fin && s.estado !== 'CANCELADA' && s.estado !== 'REPROGRAMADA'
/** Las sesiones que ocupan algún momento entre `a` y `b` ("2026-12-16T09:00"). */
const entre = (lista, a, b) => lista.filter((s) => s.inicio.slice(0, 16) < b && s.fin.slice(0, 16) > a)
/** "2026-12-16T09:00" más unos minutos o días. */
const mas = (f, minutos) => {
  const d = new Date(new Date(f).getTime() + minutos * 60000)
  return `${iso(d)}T${d.toTimeString().slice(0, 5)}`
}
/** Igual que `entre`, pero quien salió de la ciudad sigue ocupado hasta que regresa. */
const ocupadas = (lista, a, b) => lista.filter((s) => s.inicio.slice(0, 16) < b && mas(s.fin, s.regresoMinutos || 0) > a)
const delDia = (lista, f) => entre(lista, `${f}T00:00`, `${f}T24:00`).sort((a, b) => a.inicio.localeCompare(b.inicio))

/** Mes con lo ya reservado: se mira un día y se elige. */
function Calendario({ token, inicial, onElegir, onCerrar }) {
  const [mes, setMes] = useState(() => new Date(`${(inicial || hoyLocal()).slice(0, 7)}-01T12:00`))
  const [dia, setDia] = useState('')
  const [agenda, setAgenda] = useState(null)
  const [feriados, setFeriados] = useState([])
  const [fallo, setFallo] = useState('')
  const hoy = hoyLocal()
  const salida = (mes.getDay() + 6) % 7
  const dias = Array.from({ length: 42 }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), 1 - salida + i, 12))

  useEffect(() => { feriadosSesiones(token).then(setFeriados).catch(() => {}) }, [token])
  useEffect(() => {
    let vivo = true
    setAgenda(null)
    setFallo('')
    const a = new Date(mes.getFullYear(), mes.getMonth(), -7, 12)
    const b = new Date(mes.getFullYear(), mes.getMonth() + 1, 15, 12)
    listarSesiones(token, { desde: iso(a), hasta: iso(b) })
      .then((d) => { if (vivo) setAgenda(d.filter(viva)) })
      .catch((e) => { if (vivo) setFallo(e.message) })
    return () => { vivo = false }
  }, [token, mes])

  const mover = (n) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1, 12))
  const citas = dia && agenda ? delDia(agenda, dia) : []
  const parar = (e) => e.stopPropagation()
  return createPortal(
    <div className="notificacion-fondo aviso-encima" onMouseDown={(e) => { parar(e); onCerrar() }} onClick={parar}
      onKeyDown={(e) => { parar(e); if (e.key === 'Escape') { if (dia) setDia(''); else onCerrar() } }}>
      <section className="confirmacion-modal elegir-dia" role="dialog" aria-modal="true" aria-label="Elegir día" onMouseDown={parar}>
        <div className="confirmacion-modal-cabecera">
          <h3>Elige el día</h3>
          <button type="button" className="modal-cerrar" aria-label="Cerrar" autoFocus onClick={onCerrar}>×</button>
        </div>
        <div className="modal-cuerpo">
        <div className="elegir-dia-mes">
          <button type="button" className="boton boton-secundario" aria-label="Mes anterior" onClick={() => mover(-1)}>‹</button>
          <strong>{mes.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}</strong>
          <button type="button" className="boton boton-secundario" aria-label="Mes siguiente" onClick={() => mover(1)}>›</button>
        </div>
        {fallo && <p className="caja-diferencia mal">No se pudo leer el cronograma: {fallo}</p>}
        <div className="elegir-dia-rejilla">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d}>{d}</span>)}
          {dias.map((d) => {
            const f = iso(d)
            const n = agenda ? delDia(agenda, f).length : 0
            const feriado = feriados.find((x) => x.fecha === f)
            return (
              <button type="button" key={f} aria-pressed={inicial === f} disabled={f < hoy || feriado?.tipo === 'BLOQUEO'}
                title={feriado?.nombre} className={(d.getMonth() !== mes.getMonth() ? 'fuera' : '') + (n ? ' con-citas' : '')}
                onClick={() => setDia(f)}>
                {d.getDate()}
                <small>{feriado ? 'Feriado' : n ? `${n} ${n === 1 ? 'cita' : 'citas'}` : ''}</small>
              </button>
            )
          })}
        </div>
        </div>
      </section>

      {dia && (
        <div className="notificacion-fondo aviso-encima" onMouseDown={(e) => { parar(e); setDia('') }}>
          <section className="confirmacion-modal elegir-dia-detalle" role="dialog" aria-modal="true" aria-label={largo(dia)} onMouseDown={parar}>
            <div className="confirmacion-modal-cabecera">
              <h3>{largo(dia)}</h3>
              <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setDia('')}>×</button>
            </div>
            <div className="modal-cuerpo">
            <div className="elegir-dia-citas">
              {!agenda && <p>Cargando las sesiones…</p>}
              {agenda && !citas.length && <p>Día libre, sin sesiones.</p>}
              {citas.map((c) => (
                <p key={c.id}><b>{hora(c.inicio)} a {hora(c.fin)}</b><br />{c.cliente} · {c.asunto}</p>
              ))}
            </div>
            </div>
            <div className="confirmacion-modal-acciones">
              <button type="button" className="boton boton-secundario" onClick={() => setDia('')}>Cerrar</button>
              <button type="button" className="boton" autoFocus onClick={() => onElegir(dia)}>Elegir este día</button>
            </div>
          </section>
        </div>
      )}
    </div>,
    document.body,
  )
}

/**
 * Fecha y horas de un servicio de la venta. El día se elige en el cronograma
 * y la hora de fin sale sola: inicio + horas del paquete + horas adicionales.
 * Dice si se cruza con otra sesión. Los campos llevan
 * `name` porque la venta se arma leyendo el formulario.
 */
export default function ProgramarServicio({ token, indice, nombre, a24, horas = 1, extra = 0, onHorario }) {
  const [v, setV] = useState({ fecha: '', inicio: '', inicioAm: '', lugar: 'ESTUDIO', direccion: '', regreso: '', viaticos: '' })
  // lugares de exterior frecuentes; «nuevo» = escribir la dirección y agregarla a la lista
  const [lugares, setLugares] = useState([])
  const [lugarId, setLugarId] = useState('')
  const [nombreLugar, setNombreLugar] = useState('')
  const [avisoLugar, setAvisoLugar] = useState('')
  useEffect(() => { listarLugares(token).then((d) => setLugares(Array.isArray(d) ? d : [])).catch(() => {}) }, [token])
  const deZona = lugares.filter((l) => l.zona === v.lugar)
  const elegirLugar = (id) => {
    setLugarId(id)
    setAvisoLugar('')
    const l = lugares.find((x) => String(x.id) === String(id))
    setV({ ...v, direccion: l ? l.direccion : '' })
  }
  const guardarLugar = async () => {
    setAvisoLugar('')
    try {
      const nuevo = await agregarLugar(token, { nombre: nombreLugar.trim() || null, direccion: v.direccion.trim(), zona: v.lugar })
      setLugares((xs) => [...xs, nuevo])
      setLugarId(String(nuevo.id))
      setNombreLugar('')
      setAvisoLugar('Lugar agregado a la lista.')
    } catch (e) { setAvisoLugar(e.message) }
  }
  const [abierto, setAbierto] = useState(false)
  const [agenda, setAgenda] = useState(null)
  const campo = (k) => ({ required: true, name: `sesion-${indice}-${k}`, value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) })
  const campoHora = (k) => ({ ...CAMPO_HORA, ...campo(k), onChange: (e) => setV({ ...v, [k]: escribirHora(e.target.value, v[k]) }) })

  const fuera = v.lugar === 'FUERA'
  const regreso = fuera ? Math.round((Number(v.regreso) || 0) * 60) : 0
  const completas = Boolean(v.inicio && v.inicioAm)
  // fecha y hora en que empieza y termina; '' mientras la hora esté a medias
  const empieza = v.fecha && completas && /^([01]\d|2[0-3]):[0-5]\d$/.test(a24(v.inicio, v.inicioAm) || '') ? `${v.fecha}T${a24(v.inicio, v.inicioAm)}` : ''
  const termina = empieza && mas(empieza, (horas + extra) * 60)
  const h24 = termina ? Number(termina.slice(11, 13)) : 0
  const fin12 = termina && [`${String(h24 % 12 || 12).padStart(2, '0')}:${termina.slice(14, 16)}`, h24 < 12 ? 'AM' : 'PM']

  useEffect(() => {
    if (!v.fecha) { setAgenda(null); return undefined }
    let vivo = true
    setAgenda(null)
    // tres días antes y después, por los que aún vienen de regreso
    listarSesiones(token, { desde: mas(`${v.fecha}T12:00`, -4320).slice(0, 10), hasta: mas(`${v.fecha}T12:00`, 4320).slice(0, 10) })
      .then((d) => { if (vivo) setAgenda(d.filter(viva)) })
      .catch(() => { if (vivo) setAgenda(undefined) })
    return () => { vivo = false }
  }, [token, v.fecha])

  // Avisa a la venta qué fotógrafos ya tienen sesión a esa hora
  useEffect(() => {
    const cruces = agenda && termina ? ocupadas(agenda, empieza, mas(termina, regreso)) : []
    onHorario(indice, { fecha: v.fecha, empieza, ocupados: cruces.map((s) => s.fotografoId).filter(Boolean), viaticos: v.lugar === 'ESTUDIO' ? 0 : Number(v.viaticos) || 0 })
  }, [v, agenda, termina])

  const marca = () => {
    if (!v.fecha) return null
    if (agenda === undefined) return ['mal', 'No se pudo revisar el cronograma. Vuelve a elegir el día.']
    if (!agenda) return null
    const ocupado = delDia(agenda, v.fecha)
    if (!completas) {
      return ['', ocupado.length ? `Ese día ya hay: ${ocupado.map((s) => `${hora(s.inicio)} a ${hora(s.fin)}`).join(', ')} Pon la hora de inicio y elige AM o PM.` : 'Día libre. Pon la hora de inicio y elige AM o PM.']
    }
    if (!termina) return ['mal', 'Completa la hora, por ejemplo 04:30']
    const cruces = ocupadas(agenda, empieza, mas(termina, regreso))
    return cruces.length
      ? ['mal', `Hay cruce con ${cruces.map((s) => `${s.cliente} (${hora(s.inicio)} a ${hora(s.fin)}${s.regresoMinutos ? ` más ${s.regresoMinutos / 60} h de regreso` : ''}${s.fotografo ? `, ${s.fotografo}` : ''})`).join(', ')}.`]
      : ['bien', 'Sin cruce: ese horario está libre.']
  }
  const m = marca()

  return (
    <div className="venta-servicio-fila">
      <span className="venta-servicio-nombre">{nombre}</span>
      <div className="venta-servicio-fecha venta-servicio-dia">
        <button type="button" className="boton boton-secundario" onClick={() => setAbierto(true)}>Ver cronograma</button>
        <input type="date" aria-label={`Fecha de ${nombre}`} min={hoyLocal()} {...campo('fecha')} />
      </div>
      <div className="hora-eleccion hora-inicio">
        <input placeholder="01:00" aria-label="Hora de inicio" {...campoHora('inicio')} />
        <select aria-label="Inicio AM o PM" {...campo('inicioAm')}><option value="">--</option><option>AM</option><option>PM</option></select>
      </div>
      <div className="hora-eleccion hora-fin" title={`${horas} h del paquete${extra > 0 ? ` + ${extra} h más` : ''}`}>
        <input readOnly tabIndex={-1} placeholder="--:--" aria-label="Hora de fin, calculada" value={fin12 ? fin12[0] : ''} />
        <select disabled aria-label="Fin AM o PM" value={fin12 ? fin12[1] : ''}><option value="">--</option><option>AM</option><option>PM</option></select>
      </div>
      <input type="hidden" name={`sesion-${indice}-servicio`} value={nombre} />
      <div className="venta-lugar">
        <label className="campo"><span>¿Dónde es? *</span>
          <select className="selector" {...campo('lugar')} onChange={(e) => { setV({ ...v, lugar: e.target.value, direccion: '' }); setLugarId('') }}>
            <option value="ESTUDIO">En el estudio</option>
            <option value="CIUDAD">Exterior, en Chiclayo</option>
            <option value="FUERA">Exterior, fuera de la ciudad</option>
          </select></label>
        {v.lugar !== 'ESTUDIO' && (
          <>
            <label className="campo"><span>Lugar *</span>
              <select className="selector" required value={lugarId} onChange={(e) => elegirLugar(e.target.value)}>
                <option value="">Elige el lugar</option>
                {deZona.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                <option value="nuevo">➕ Otro lugar: escribir la dirección</option>
              </select></label>
            {lugarId && (
              <label className="campo venta-direccion"><span>Dirección *</span>
                <input maxLength={300} placeholder="Calle, número, referencia y distrito" {...campo('direccion')} /></label>
            )}
            {lugarId === 'nuevo' && (
              <div className="lugar-nuevo">
                <label className="campo"><span>Nombre para la lista (opcional)</span>
                  <input maxLength={120} placeholder="Ej.: Casa hacienda Santa Rosa" value={nombreLugar} onChange={(e) => setNombreLugar(e.target.value)} /></label>
                <button type="button" className="boton boton-secundario" disabled={v.direccion.trim().length < 5} onClick={guardarLugar}>Agregar a la lista</button>
                <small className="campo-ayuda">Así la próxima vez solo lo eliges.</small>
              </div>
            )}
            {avisoLugar && <small className="campo-ayuda">{avisoLugar}</small>}
            {fuera && (
              <label className="campo"><span>Horas de regreso *</span>
                <input type="number" min="0.5" max="72" step="0.5" placeholder="Ej. 3" title="escribe las horas que tarda en regresar, por ejemplo 3 o 1.5" {...campo('regreso')} /></label>
            )}
            <label className="campo"><span>Viáticos (S/){fuera ? ' *' : ''}</span>
              <input type="number" min={fuera ? '0.01' : '0'} step="0.01" placeholder="0.00" {...campo('viaticos')} required={fuera} /></label>
          </>
        )}
      </div>
      {m && <p className={`caja-diferencia venta-cruce ${m[0]}`} role="status">{m[1]}</p>}
      {abierto && (
        <Calendario token={token} inicial={v.fecha} onCerrar={() => setAbierto(false)}
          onElegir={(fecha) => { setV({ ...v, fecha }); setAbierto(false) }} />
      )}
    </div>
  )
}
