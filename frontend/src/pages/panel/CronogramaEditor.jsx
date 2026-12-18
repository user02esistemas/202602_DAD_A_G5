import { useEffect, useMemo, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { cronogramaEdicion } from '../../api.js'

/**
 * CRONOGRAMA del EDITOR — sus trabajos en el calendario con dos fechas:
 *   · «Subir a más tardar» (dorado): hasta cuándo debe subir lo editado.
 *   · «Entrega al cliente» (rojo): el día que el cliente recibe su pedido.
 * Lo vencido sale en rojo. Debajo, la lista ordenada por lo más urgente.
 * Los trabajos los asigna el sistema solo al editor con menos carga.
 */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const dos = (n) => String(n).padStart(2, '0')
const aFecha = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const corta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—')
const diasHasta = (iso, hoy) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000)
const abrir = (id) => { window.location.hash = `#panel/fotos/${id}` }

/** Qué le toca al editor con ese trabajo, en palabras simples. */
function tarea(t) {
  if (t.revision === 'CORRECCION' || t.produccion === 'CORRECCION') return { texto: 'Corrección pedida', clase: 'mal', urgente: true }
  if (t.estado === 'TOMA') return { texto: 'Por llegar: aún no elige el cliente', clase: 'espera' }
  if (t.estado === 'ABIERTA') return { texto: `Cliente eligiendo (${t.elegidas} de ${t.tomadas})`, clase: 'espera' }
  if (t.estado === 'EDICION' && t.revision === 'EN_REVISION') return { texto: 'En revisión del vendedor', clase: 'revision' }
  if (t.produccion === 'LISTO_REVISION') return { texto: 'Producción en revisión', clase: 'revision' }
  if (['POR_IMPRIMIR', 'EN_IMPRESION', 'EN_ARMADO'].includes(t.produccion)) {
    return { texto: { POR_IMPRIMIR: 'Producción: por imprimir', EN_IMPRESION: 'Producción: imprimiendo', EN_ARMADO: 'Producción: armando' }[t.produccion], clase: 'trabajo', urgente: true }
  }
  if (t.estado === 'EDICION') return { texto: `Editar · ${t.editadas} de ${t.elegidas}`, clase: 'trabajo', urgente: true }
  if (t.estado === 'ENVIADA') return { texto: 'Listo · esperando pago', clase: 'listo' }
  if (t.estado === 'ENTREGADA') return { texto: 'Entregado', clase: 'listo' }
  return { texto: 'Listo', clase: 'listo' }
}

/** Cómo va el plazo para subir: vencido, hoy, pronto o con tiempo. */
function plazo(t, hoy) {
  const x = tarea(t)
  if (!t.limiteSubir) return { texto: 'Sin fecha', clase: '' }
  if (!x.urgente) return { texto: corta(t.limiteSubir), clase: '' }
  const d = diasHasta(t.limiteSubir, hoy)
  if (d < 0) return { texto: `Vencido hace ${-d} ${-d === 1 ? 'día' : 'días'}`, clase: 'vencido' }
  if (d === 0) return { texto: 'Hoy', clase: 'hoy' }
  if (d <= 2) return { texto: `En ${d} ${d === 1 ? 'día' : 'días'}`, clase: 'pronto' }
  return { texto: `En ${d} días`, clase: '' }
}

export default function CronogramaEditor({ token }) {
  const hoyD = new Date()
  const hoy = aFecha(hoyD)
  const [mes, setMes] = useState(new Date(hoyD.getFullYear(), hoyD.getMonth(), 1))
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    setFilas(null)
    const desde = aFecha(new Date(mes.getFullYear(), mes.getMonth(), 1))
    const hasta = aFecha(new Date(mes.getFullYear(), mes.getMonth() + 1, 0))
    cronogramaEdicion(token, desde, hasta)
      .then((d) => { if (vivo) { setFilas(Array.isArray(d) ? d : []); setError('') } })
      .catch((e) => { if (vivo) { setFilas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, mes])

  const lista = filas || []
  const porHacer = lista.filter((t) => tarea(t).urgente)
  const vencidos = porHacer.filter((t) => t.limiteSubir && t.limiteSubir < hoy)
  const semana = aFecha(new Date(hoyD.getTime() + 7 * 86400000))
  const entregasSemana = lista.filter((t) => t.fechaEntrega && t.fechaEntrega >= hoy && t.fechaEntrega <= semana && t.estado !== 'ENTREGADA')
  const porLlegar = lista.filter((t) => ['TOMA', 'ABIERTA'].includes(t.estado))

  // lo más urgente primero: por hacer (por su fecha límite), luego lo demás
  const ordenada = useMemo(() => [...lista].sort((a, b) => {
    const ua = tarea(a).urgente ? 0 : 1; const ub = tarea(b).urgente ? 0 : 1
    if (ua !== ub) return ua - ub
    return (a.limiteSubir || '9999').localeCompare(b.limiteSubir || '9999')
  }), [lista])

  const celdas = useMemo(() => {
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const inicio = new Date(primero); inicio.setDate(1 - ((primero.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(inicio); d.setDate(inicio.getDate() + i); return d })
  }, [mes])

  return (
    <div className="pagina ced">
      <Aviso texto={error} onCerrar={() => setError('')} />

      <div className="ced-resumen">
        <div><Icono nombre="editar" tamano={20} /><span><strong>{porHacer.length}</strong><small>Por hacer</small></span></div>
        <div className={vencidos.length ? 'mal' : ''}><Icono nombre="reloj" tamano={20} /><span><strong>{vencidos.length}</strong><small>Vencidos para subir</small></span></div>
        <div><Icono nombre="pedidos" tamano={20} /><span><strong>{entregasSemana.length}</strong><small>Entregas esta semana</small></span></div>
        <div><Icono nombre="sesiones" tamano={20} /><span><strong>{porLlegar.length}</strong><small>Por llegar</small></span></div>
      </div>

      <div className="ced-barra">
        <div className="calendario-nav ced-nav">
          <button type="button" className="boton boton-secundario" aria-label="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>‹</button>
          <h3 className="calendario-titulo">{MESES[mes.getMonth()][0].toUpperCase() + MESES[mes.getMonth()].slice(1)} de {mes.getFullYear()}</h3>
          <button type="button" className="boton boton-secundario" aria-label="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>›</button>
          <button type="button" className="boton boton-secundario boton-chico" onClick={() => setMes(new Date(hoyD.getFullYear(), hoyD.getMonth(), 1))}>Hoy</button>
        </div>
        <div className="ced-leyenda">
          <span><i className="subir" /> Subir a más tardar</span>
          <span><i className="entrega" /> Entrega al cliente</span>
          <span><i className="vencido" /> Vencido</span>
        </div>
      </div>

      <div className="ced-mes">
        {DIAS.map((d) => <span key={d} className="ced-cab">{d}</span>)}
        {celdas.map((d) => {
          const f = aFecha(d)
          const subir = lista.filter((t) => t.limiteSubir === f)
          const entrega = lista.filter((t) => t.fechaEntrega === f)
          return (
            <div key={f} className={'ced-dia' + (d.getMonth() !== mes.getMonth() ? ' fuera' : '') + (f === hoy ? ' hoy' : '')}>
              <span className="ced-num">{d.getDate()}</span>
              {subir.map((t) => {
                const venc = tarea(t).urgente && f < hoy
                return (
                  <button key={`s${t.id}`} type="button" className={'ced-chip subir' + (venc ? ' vencido' : '') + (tarea(t).urgente ? '' : ' hecho')}
                    onClick={() => abrir(t.id)} title={`Subir a más tardar · ${t.codigo} · ${t.cliente} · ${tarea(t).texto}`}>
                    <Icono nombre="mas" tamano={12} /> <b>{t.codigo}</b> <span>Subir</span>
                  </button>
                )
              })}
              {entrega.map((t) => (
                <button key={`e${t.id}`} type="button" className={'ced-chip entrega' + (t.estado === 'ENTREGADA' ? ' hecho' : '')}
                  onClick={() => abrir(t.id)} title={`Entrega al cliente · ${t.codigo} · ${t.cliente}`}>
                  <Icono nombre="pedidos" tamano={12} /> <b>{t.codigo}</b> <span>Entrega</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>

      <h3 className="ced-titulo">Tus trabajos, de lo más urgente a lo menos</h3>
      <div className="tabla-envoltura">
        <table className="tabla ced-tabla">
          <thead><tr><th>Sesión</th><th>Cliente</th><th>Qué te toca</th><th>Subir a más tardar</th><th>Entrega al cliente</th><th /></tr></thead>
          <tbody>
            {filas === null && <tr><td colSpan="6" className="tabla-vacia">Cargando…</td></tr>}
            {filas?.length === 0 && <tr><td colSpan="6" className="tabla-vacia">No tienes trabajos asignados. El sistema te los asigna solo cuando el fotógrafo sube las fotos.</td></tr>}
            {ordenada.map((t) => {
              const x = tarea(t)
              const p = plazo(t, hoy)
              return (
                <tr key={t.id} className={p.clase === 'vencido' ? 'fila-vencida' : ''}>
                  <td><strong>{t.codigo}</strong><span className="tabla-nota">{t.venta || 'Sin venta'}{t.fechaSesion ? ` · sesión ${corta(t.fechaSesion)}` : ''}</span></td>
                  <td><strong>{t.cliente}</strong><span className="tabla-nota">{t.paquete}{t.conFisicas ? ' · con impresos' : ''}{t.tematica ? ` · ${t.tematica}` : ''}</span></td>
                  <td><span className={'ced-tarea ' + x.clase}>{x.texto}</span>{t.correcciones > 0 && <span className="tabla-nota texto-mal">{t.correcciones} corrección(es) por resolver</span>}</td>
                  <td><span className={'ced-plazo ' + p.clase}>{p.texto}</span>{t.limiteSubir && x.urgente && <span className="tabla-nota">{corta(t.limiteSubir)}</span>}</td>
                  <td>{t.fechaEntrega ? <span className={'ced-entrega' + (t.fechaEntrega < hoy && t.estado !== 'ENTREGADA' ? ' mal' : '')}>{corta(t.fechaEntrega)}</span> : '—'}</td>
                  <td><button type="button" className={'boton boton-chico' + (x.urgente ? '' : ' boton-secundario')} onClick={() => abrir(t.id)}>{x.urgente ? 'Trabajar' : 'Ver'}</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="campo-ayuda ced-nota"><Icono nombre="info" tamano={15} /> «Subir a más tardar»: el día después de que el cliente elige y, si hay tiempo, 1 día antes de la entrega (3 si hay impresos, para la producción). El sistema te asigna los trabajos solo, al editor con menos carga, cuando el fotógrafo sube las fotos.</p>
    </div>
  )
}
