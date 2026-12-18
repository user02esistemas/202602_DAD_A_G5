import { Fragment, useEffect, useState } from 'react'
import Aviso from './Aviso.jsx'
import { agendaLista } from '../api.js'

const LUGARES = { ESTUDIO: 'Estudio', CIUDAD: 'En la ciudad', FUERA: 'Fuera de la ciudad' }
const ESTADOS = {
  PENDIENTE: 'Programada', CONFIRMADA: 'Confirmada', COMPLETADA: 'Atendida',
  CANCELADA: 'Cancelada', REPROGRAMADA: 'Reprogramada',
}


/** «10:00» → «10:00 a. m.» */
function hora12(iso) {
  const m = /T?(\d{2}):(\d{2})/.exec(String(iso || '').slice(10))
  if (!m) return ''
  const h = Number(m[1])
  return `${(h % 12) || 12}:${m[2]} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/**
 * Sesiones de un día del Cronograma en LISTA, en orden de hora: código de
 * venta, cliente, fotógrafo, lugar, paquete y lo que incluye. Se abre al
 * elegir el día en el calendario. `acciones(id)` pinta los botones de cada fila.
 */
export default function AgendaLista({ token, dia, feriados = [], recarga, acciones, fotografoId }) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    setFilas(null)
    agendaLista(token, dia, dia)
      .then((d) => { if (vivo) { setFilas((Array.isArray(d) ? d : []).filter((s) => !fotografoId || Number(s.fotografoId) === Number(fotografoId))); setError('') } })
      .catch((e) => { if (vivo) { setFilas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, dia, recarga, fotografoId])

  const feriado = feriados.find((x) => x.fecha === dia)

  return (
    <section className="agenda-lista">
      <Aviso texto={error} onCerrar={() => setError('')} />
      {feriado && <p><span className="pastilla feriado">Feriado · {feriado.nombre}</span></p>}
      {filas === null && <p className="modulo-estado">Cargando las sesiones del día…</p>}
      {filas !== null && !filas.length && <p className="modulo-estado">Sin sesiones para este día.</p>}
      {filas !== null && filas.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla agenda-tabla">
            <thead>
              <tr><th>HORA</th><th>VENTA</th><th>CLIENTE</th><th>FOTÓGRAFO</th><th>LUGAR</th><th>PAQUETE</th><th>PRODUCTOS Y SERVICIOS</th><th>ESTADO</th></tr>
            </thead>
            <tbody>
              {filas.map((s) => {
                const apagada = s.estado === 'CANCELADA' || s.ventaEstado === 'ANULADA'
                const botones = acciones ? acciones(s.id) : null
                return (
                  <Fragment key={s.id}>
                  <tr className={(apagada ? 'fila-anulada' : '') + (botones ? ' con-acciones' : '')}>
                    <td className="agenda-hora">{hora12(s.inicio)}<span className="tabla-nota">a {hora12(s.fin)}</span></td>
                    <td>{s.venta || <span className="tabla-nota">Sin venta</span>}<span className="tabla-nota">{s.codigo}</span></td>
                    <td>{s.cliente}{s.personas > 1 && <span className="tabla-nota">{s.personas} personas</span>}</td>
                    <td>{s.fotografo || <span className="tabla-nota">Sin asignar</span>}</td>
                    <td>{LUGARES[s.lugar] || s.lugar || 'Estudio'}{s.direccion && <span className="tabla-nota">{s.direccion}</span>}</td>
                    <td>{s.paquete || s.asunto}{s.tematica && <span className="tabla-nota">Temática: {s.tematica}</span>}{s.fotosTomar && <span className="tabla-nota">Aprox. {s.fotosTomar} fotos</span>}</td>
                    <td>{(s.incluye || []).length ? <ul className="agenda-incluye">{s.incluye.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="tabla-nota">—</span>}</td>
                    <td><span className={'pastilla ' + (apagada ? 'neutro' : s.estado === 'COMPLETADA' ? 'dorado' : 'plata')}>
                      {s.ventaEstado === 'ANULADA' ? 'Venta anulada' : ESTADOS[s.estado] || s.estado}
                    </span></td>
                  </tr>
                  {botones && <tr className="fila-acciones"><td colSpan="8">{botones}</td></tr>}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
