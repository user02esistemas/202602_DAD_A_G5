import { useEffect, useMemo, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { miAgenda } from '../../api.js'
import Cronograma from './Cronograma.jsx'

/**
 * MI AGENDA del fotógrafo: sus sesiones en el CALENDARIO del mes (el mismo del
 * Cronograma, sólo con las suyas) o en LISTA por día. «Ver detalle» abre la sesión en el módulo Asistencia.
 */
const LUGARES = { ESTUDIO: 'Estudio', CIUDAD: 'En la ciudad', FUERA: 'Fuera de la ciudad' }

const dos = (n) => String(n).padStart(2, '0')
const aFecha = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const sumar = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const lunesDe = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return sumar(x, -((x.getDay() + 6) % 7)) }
const hora = (iso) => String(iso || '').slice(11, 16)

/** Estado que ve el fotógrafo: Realizada, No asistió, Cancelada o Programada. */
export function estadoSesion(s) {
  if (s.estado === 'CANCELADA' || s.estado === 'REPROGRAMADA') return { texto: s.estado === 'CANCELADA' ? 'Cancelada' : 'Reprogramada', clase: 'cancelada' }
  if (s.estado === 'COMPLETADA') return { texto: 'Realizada', clase: 'realizada' }
  if (s.asistencia === 'NO_ASISTIO') return { texto: 'No asistió', clase: 'falta' }
  return { texto: 'Programada', clase: 'programada' }
}

export function Asistio({ valor }) {
  if (valor === 'ASISTIO') return <span className="pastilla-asistencia si">✓ Asistió</span>
  if (valor === 'NO_ASISTIO') return <span className="pastilla-asistencia no">✕ No asistió</span>
  return <span className="pastilla-asistencia pendiente">— Pendiente</span>
}

const verDetalle = (id) => { window.location.hash = `#panel/asistencia/${id}` }

export default function MiAgenda({ sesion, permisos }) {
  const token = sesion.token
  const [vista, setVista] = useState(() => { try { return localStorage.getItem('fotoarte_mi_agenda') || 'calendario' } catch { return 'calendario' } })
  const [fecha, setFecha] = useState(aFecha(new Date()))
  const [estado, setEstado] = useState('')
  const [buscar, setBuscar] = useState('')
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const hoy = aFecha(new Date())

  const cambiarVista = (v) => { setVista(v); try { localStorage.setItem('fotoarte_mi_agenda', v) } catch { /* sin almacenamiento */ } }

  // calendario: la semana visible · lista: la semana del día elegido
  const semana = lunesDe(new Date(`${fecha}T12:00:00`))
  const desde = aFecha(semana)
  const hasta = aFecha(sumar(semana, 6))

  useEffect(() => {
    let vivo = true
    setFilas(null)
    miAgenda(token, desde, hasta)
      .then((d) => { if (vivo) { setFilas(Array.isArray(d) ? d : []); setError('') } })
      .catch((e) => { if (vivo) { setFilas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, desde, hasta])

  const visibles = useMemo(() => {
    const t = buscar.trim().toLowerCase()
    return (filas || []).filter((s) =>
      (!estado || estadoSesion(s).clase === estado)
      && (!t || `${s.codigo} ${s.cliente} ${s.paquete || ''}`.toLowerCase().includes(t)))
  }, [filas, estado, buscar])


  const filtros = (
    <>
      <label className="campo agenda-filtro"><span>Estado</span>
        <select className="selector" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos</option><option value="programada">Programada</option><option value="realizada">Realizada</option>
          <option value="falta">No asistió</option><option value="cancelada">Cancelada</option>
        </select>
      </label>
      <label className="campo agenda-filtro agenda-buscar"><span>Buscar sesión o cliente</span>
        <div className="agenda-buscar-caja"><Icono nombre="buscar" tamano={16} />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar sesión/cliente" /></div>
      </label>
    </>
  )

  const pestanas = (
    <div className="pestanas mi-agenda-vistas" role="tablist">
      <button type="button" role="tab" aria-selected={vista === 'calendario'} className={'pestana' + (vista === 'calendario' ? ' activa' : '')} onClick={() => cambiarVista('calendario')}>
        <Icono nombre="cronograma" tamano={16} /> Calendario</button>
      <button type="button" role="tab" aria-selected={vista === 'lista'} className={'pestana' + (vista === 'lista' ? ' activa' : '')} onClick={() => cambiarVista('lista')}>
        <Icono nombre="menu" tamano={16} /> Lista</button>
    </div>
  )

  return (
    <div className="pagina mi-agenda">
      <Aviso texto={error} onCerrar={() => setError('')} />
      {vista === 'calendario' ? (
        <Cronograma sesion={sesion} permisos={permisos} soloMias pestanas={pestanas} />
      ) : (
        <>
          {pestanas}
          <div className="mi-agenda-filtros mi-agenda-filtros-lista">
            <label className="campo agenda-filtro"><span>Fecha</span>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value || hoy)} /></label>
            {filtros}
          </div>
          <div className="tabla-envoltura">
            <table className="tabla mi-agenda-tabla">
              <thead><tr><th>SESIÓN</th><th>CLIENTE</th><th>HORARIO</th><th>LUGAR</th><th>ASISTENCIA</th><th>ESTADO</th><th>ACCIÓN</th></tr></thead>
              <tbody>
                {filas === null && <tr><td colSpan="7" className="tabla-vacia">Cargando…</td></tr>}
                {filas !== null && (() => {
                  const delDia = visibles.filter((s) => (s.inicio || '').slice(0, 10) === fecha)
                  if (!delDia.length) return <tr><td colSpan="7" className="tabla-vacia">No tienes sesiones este día.</td></tr>
                  return delDia.map((s) => {
                    const e = estadoSesion(s)
                    return (
                      <tr key={s.id}>
                        <td><strong>{s.codigo}</strong></td>
                        <td><strong>{s.cliente}</strong><span className="tabla-nota">{s.paquete}{s.tematica ? ` · ${s.tematica}` : ''}{s.fotosTomar ? ` · aprox. ${s.fotosTomar} fotos` : ''}</span></td>
                        <td>{hora(s.inicio)} – {hora(s.fin)}</td>
                        <td>{LUGARES[s.lugar] || 'Estudio'}{s.direccion && <span className="tabla-nota">{s.direccion}</span>}</td>
                        <td><Asistio valor={s.asistencia} /></td>
                        <td><span className={'pastilla-estado ' + e.clase}>{e.texto}</span></td>
                        <td><button type="button" className="boton boton-secundario boton-chico" onClick={() => verDetalle(s.id)}>Ver detalle</button></td>
                      </tr>
                    )
                  })
                })()}
              </tbody>
            </table>
          </div>
          <p className="campo-ayuda mi-agenda-nota"><Icono nombre="ayuda" tamano={16} /> El detalle incluye teléfono, Llamar, WhatsApp y registro de asistencia.</p>
        </>
      )}
    </div>
  )
}
