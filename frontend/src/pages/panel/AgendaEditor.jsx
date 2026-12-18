import { useEffect, useMemo, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { agendaEdicion } from '../../api.js'

/**
 * MI AGENDA del EDITOR: sus trabajos por fecha de ENTREGA.
 *   Calendario: el mes, cada trabajo el día que se entrega.
 *   Lista: cuándo se lo enviaron, cuándo se entrega y qué le toca hacer.
 */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const dos = (n) => String(n).padStart(2, '0')
const aFecha = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const corta = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '—')

/** Qué le toca al editor con ese trabajo. */
export function tareaEditor(t, hoy) {
  const atrasado = t.fechaEntrega && t.fechaEntrega < hoy
  switch (t.estado) {
    case 'EDICION': return { texto: `Editar · ${t.editadas} de ${t.elegidas}`, clase: atrasado ? 'falta' : 'programada', urgente: true, atrasado }
    case 'ENVIADA': return { texto: 'Esperando el pago del cliente', clase: 'cancelada' }
    case 'PAGADA': return t.conFisicas ? { texto: 'Imprimir', clase: atrasado ? 'falta' : 'programada', urgente: true, atrasado } : { texto: 'Entregado en digital', clase: 'realizada' }
    case 'IMPRESA': return { texto: 'Impresas: listas para recoger', clase: 'realizada' }
    case 'ENTREGADA': return { texto: 'Entregado', clase: 'realizada' }
    default: return { texto: t.estado, clase: 'cancelada' }
  }
}

const abrir = (id) => { window.location.hash = `#panel/fotos/${id}` }

export default function AgendaEditor({ token }) {
  const hoyD = new Date()
  const hoy = aFecha(hoyD)
  const [vista, setVista] = useState(() => { try { return localStorage.getItem('fotoarte_agenda_editor') || 'lista' } catch { return 'lista' } })
  const [mes, setMes] = useState(new Date(hoyD.getFullYear(), hoyD.getMonth(), 1))
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const cambiar = (v) => { setVista(v); try { localStorage.setItem('fotoarte_agenda_editor', v) } catch { /* sin almacenamiento */ } }

  useEffect(() => {
    let vivo = true
    const desde = aFecha(new Date(mes.getFullYear(), mes.getMonth(), 1))
    const hasta = aFecha(new Date(mes.getFullYear(), mes.getMonth() + 1, 0))
    agendaEdicion(token, desde, hasta)
      .then((d) => { if (vivo) { setFilas(Array.isArray(d) ? d : []); setError('') } })
      .catch((e) => { if (vivo) { setFilas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, mes])

  const pendientes = (filas || []).filter((t) => tareaEditor(t, hoy).urgente)
  const atrasados = pendientes.filter((t) => tareaEditor(t, hoy).atrasado)

  // celdas del mes empezando en lunes
  const celdas = useMemo(() => {
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const inicio = new Date(primero); inicio.setDate(1 - ((primero.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(inicio); d.setDate(inicio.getDate() + i); return d })
  }, [mes])

  return (
    <div className="pagina agenda-editor">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <div className="agenda-editor-resumen">
        <div><strong>{pendientes.length}</strong><small>por hacer</small></div>
        <div className={atrasados.length ? 'mal' : ''}><strong>{atrasados.length}</strong><small>atrasados</small></div>
        <div><strong>{(filas || []).filter((t) => t.estado === 'ENVIADA').length}</strong><small>esperando pago</small></div>
      </div>

      <div className="pestanas mi-agenda-vistas" role="tablist">
        <button type="button" role="tab" aria-selected={vista === 'lista'} className={'pestana' + (vista === 'lista' ? ' activa' : '')} onClick={() => cambiar('lista')}>
          <Icono nombre="menu" tamano={16} /> Lista</button>
        <button type="button" role="tab" aria-selected={vista === 'calendario'} className={'pestana' + (vista === 'calendario' ? ' activa' : '')} onClick={() => cambiar('calendario')}>
          <Icono nombre="cronograma" tamano={16} /> Calendario de entregas</button>
      </div>

      {vista === 'lista' ? (
        <div className="tabla-envoltura">
          <table className="tabla mi-agenda-tabla">
            <thead><tr><th>SESIÓN</th><th>CLIENTE</th><th>SE TE ENVIÓ</th><th>ENTREGA</th><th>QUÉ TE TOCA</th><th>ACCIÓN</th></tr></thead>
            <tbody>
              {filas === null && <tr><td colSpan="6" className="tabla-vacia">Cargando…</td></tr>}
              {filas?.length === 0 && <tr><td colSpan="6" className="tabla-vacia">No tienes trabajos asignados.</td></tr>}
              {filas?.map((t) => {
                const x = tareaEditor(t, hoy)
                return (
                  <tr key={t.id}>
                    <td><strong>{t.codigo}</strong>{t.venta && <span className="tabla-nota">{t.venta}</span>}</td>
                    <td><strong>{t.cliente}</strong><span className="tabla-nota">{t.paquete}{t.tematica ? ` · ${t.tematica}` : ''}</span></td>
                    <td>{corta(t.enviadaEn)}</td>
                    <td>{corta(t.fechaEntrega)}{x.atrasado && <span className="tabla-nota texto-mal">Atrasado</span>}</td>
                    <td><span className={'pastilla-estado ' + x.clase}>{x.texto}</span></td>
                    <td><button type="button" className={'boton boton-chico' + (x.urgente ? '' : ' boton-secundario')} onClick={() => abrir(t.id)}>{x.urgente ? 'Trabajar' : 'Ver'}</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="calendario-nav agenda-editor-nav">
            <button type="button" className="boton boton-secundario" aria-label="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>‹</button>
            <h3 className="calendario-titulo">{MESES[mes.getMonth()]} de {mes.getFullYear()}</h3>
            <button type="button" className="boton boton-secundario" aria-label="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>›</button>
          </div>
          <div className="mes-editor">
            {DIAS.map((d) => <span key={d} className="mes-editor-cab">{d}</span>)}
            {celdas.map((d) => {
              const f = aFecha(d)
              const delDia = (filas || []).filter((t) => t.fechaEntrega === f)
              return (
                <div key={f} className={'mes-editor-dia' + (d.getMonth() !== mes.getMonth() ? ' fuera' : '') + (f === hoy ? ' hoy' : '')}>
                  <span className="mes-editor-num">{d.getDate()}</span>
                  {delDia.map((t) => {
                    const x = tareaEditor(t, hoy)
                    return (
                      <button key={t.id} type="button" className={'mes-editor-trabajo ' + x.clase} onClick={() => abrir(t.id)} title={`${t.codigo} · ${t.cliente} · ${x.texto}`}>
                        <strong>{t.codigo}</strong><span>{t.cliente}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
          <p className="campo-ayuda">Cada trabajo aparece el día en que se entrega al cliente.</p>
        </>
      )}
    </div>
  )
}
