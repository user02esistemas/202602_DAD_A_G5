import Aviso from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import { reporteResumen, reporteVentas, reporteSesiones } from '../../api.js'

/**
 * Módulo REPORTES — ventas, sesiones atendidas y estadísticas del estudio.
 *
 *   · Periodo con presets (mes, trimestre, año, 12 meses) y rango a mano
 *   · Cifras grandes: lo vendido, lo cobrado, el ticket medio, las
 *     sesiones completadas y las horas de cámara
 *   · Gráficas dibujadas con CSS (no hay librería de gráficos en el
 *     proyecto): barras por mes, reparto por estado/destino y por día
 *
 * Lectura: `reportes.ver` (administrador y vendedor). El camarógrafo
 * no tiene ese permiso y por tanto ni ve el módulo ni puede llamarlo.
 */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
               'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']

const ESTADOS = {
  PENDIENTE: 'Pendientes',
  CONFIRMADA: 'Confirmadas',
  COMPLETADA: 'Completadas',
  CANCELADA: 'Canceladas',
}
const DESTINOS = {
  ESTUDIO: 'En nuestro local',
  DOMICILIO: 'Fuera del local',
  ONLINE: 'Videollamada',
}
const MODALIDADES = { UNICO: 'Pago único', DOS: '2 cuotas', TRES: '3 cuotas', CUOTAS: '4 cuotas o más' }
const COBROS = { PENDIENTE: 'Por cobrar', PARCIAL: 'Cobro parcial', PAGADO: 'Pagado' }

const PRESETS = [
  ['mes', 'Este mes'],
  ['trimestre', 'Últimos 3 meses'],
  ['ano', 'Este año'],
  ['doce', 'Últimos 12 meses'],
  ['personalizado', 'Personalizado'],
]

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const diaSiguiente = (fecha) =>
  iso(new Date(new Date(`${fecha}T12:00:00`).getTime() + 86400000))

const fechaTexto = (fecha) => {
  if (!fecha) return '—'
  const [, m, d] = fecha.split('-').map(Number)
  return `${d} de ${MESES[m - 1]}`
}

const soles = (v) => `S/ ${Number(v || 0).toFixed(2)}`
const num = (v) => Number(v || 0)

/** Periodo elegido → [desde, hasta] con `hasta` el último día visible. */
function rangoDe(preset, desde, hasta) {
  const ahora = new Date()
  const primeroDelMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
  const ultimoDelMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)
  const inicioAno = new Date(ahora.getFullYear(), 0, 1)
  const haceMeses = (n) => new Date(ahora.getFullYear(), ahora.getMonth() - n + 1, 1)

  if (preset === 'mes') return { desde: iso(primeroDelMes), hasta: iso(ultimoDelMes) }
  if (preset === 'trimestre') return { desde: iso(haceMeses(3)), hasta: iso(ahora) }
  if (preset === 'ano') return { desde: iso(inicioAno), hasta: iso(ahora) }
  if (preset === 'doce') return { desde: iso(haceMeses(12)), hasta: iso(ahora) }
  return { desde, hasta }
}

/** Barras verticales (facturación por mes, sesiones por día). */
function Barras({ puntos, vacio }) {
  const hayDatos = puntos.some((p) => p.valor > 0)
  if (!puntos.length || !hayDatos) return <p className="modulo-estado">{vacio}</p>
  const max = Math.max(...puntos.map((p) => p.valor), 1)

  return (
    <div className="reporte-barras">
      {puntos.map((p) => (
        <div className="reporte-barra-envoltura" key={p.clave}>
          <span className="reporte-barra-valor">{p.texto}</span>
          <div
            className="reporte-barra"
            style={{ height: `${Math.max(4, (p.valor / max) * 100)}%` }}
            title={p.titulo}
          />
          <span className="reporte-barra-etiqueta">{p.etiqueta}</span>
        </div>
      ))}
    </div>
  )
}

/** Reparto horizontal (estado del cobro, estados y destinos de sesión). */
function Reparto({ filas, vacio }) {
  const hayDatos = filas.some((f) => f.valor > 0)
  if (!filas.length || !hayDatos) return <p className="modulo-estado">{vacio}</p>
  const max = Math.max(...filas.map((f) => f.valor), 1)

  return (
    <ul className="reporte-reparto">
      {filas.map((f) => (
        <li key={f.clave}>
          <div className="reporte-reparto-cabecera">
            <span>{f.clave}</span>
            <strong>{f.texto}</strong>
          </div>
          <div className="reporte-reparto-pista">
            <span style={{ width: `${Math.max(3, (f.valor / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Tabla corta de los primeros puestos (paquetes, clientes). */
function Top({ titulo, filas, dinero }) {
  if (!filas.length) return <p className="modulo-estado">Sin datos en este periodo.</p>
  return (
    <table className="tabla">
      <thead>
        <tr><th>{titulo}</th><th>Ventas</th><th>Total</th></tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.clave}>
            <td><strong>{f.clave}</strong></td>
            <td>{f.cantidad}</td>
            <td>{soles(f.total)}{dinero && f.cobrado !== undefined ? <small className="tabla-nota"> · cobrado {soles(f.cobrado)}</small> : null}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Reportes({ sesion, permisos }) {
  const token = sesion?.token
  const puedeVer = (permisos || []).includes('reportes.ver')

  const [preset, setPreset] = useState('ano')
  const [desde, setDesde] = useState(`${new Date().getFullYear()}-01-01`)
  const [hasta, setHasta] = useState(iso(new Date()))
  const [recarga, setRecarga] = useState(0)
  const [resumen, setResumen] = useState(null)
  const [ventas, setVentas] = useState(null)
  const [sesiones, setSesiones] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const periodo = rangoDe(preset, desde, hasta)

  useEffect(() => {
    if (!puedeVer) return undefined
    if (!periodo.desde || !periodo.hasta) { setCargando(false); return undefined }
    let vivo = true
    setCargando(true)
    const p = { desde: periodo.desde, hasta: diaSiguiente(periodo.hasta) }
    Promise.all([reporteResumen(token, p), reporteVentas(token, p), reporteSesiones(token, p)])
      .then(([r, v, s]) => {
        if (!vivo) return
        setResumen(r); setVentas(v); setSesiones(s); setError('')
      })
      .catch((e) => { if (vivo) setError(e.message) })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, periodo.desde, periodo.hasta, recarga, puedeVer])

  if (!puedeVer) {
    return (
      <div className="pagina pagina-reportes">
        <Aviso texto={error} onCerrar={() => setError('')} />
        <p className="modulo-estado">No tienes permiso para ver reportes.</p>
      </div>
    )
  }

  const r = resumen
  const hayDatos = r && (num(r.ventas.cantidad) > 0 || num(r.sesiones.total) > 0)

  return (
    <div className="pagina pagina-reportes">
      <Aviso texto={error} onCerrar={() => setError('')} />
      {/* ── barra: periodo ── */}
      <div className="pagina-barra">
        <h3 className="bloque-titulo">Reportes del estudio</h3>

        <div className="reporte-periodo">
          <label className="campo">
            <span>Periodo</span>
            <select
              className="selector"
              data-campo="periodo"
              value={preset}
              onChange={(e) => { setPreset(e.target.value); setError('') }}
            >
              {PRESETS.map(([valor, texto]) => (
                <option key={valor} value={valor}>{texto}</option>
              ))}
            </select>
          </label>

          {preset === 'personalizado' && (
            <>
              <label className="campo">
                <span>Desde</span>
                <input
                  type="date"
                  data-campo="desde"
                  value={desde}
                  max={hasta}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </label>
              <label className="campo">
                <span>Hasta</span>
                <input
                  type="date"
                  data-campo="hasta"
                  value={hasta}
                  min={desde}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </label>
            </>
          )}

          <button
            type="button"
            className="boton"
            onClick={() => { setError(''); setRecarga((n) => n + 1) }}
          >
            Actualizar
          </button>
        </div>
      </div>

      <p className="reporte-rango">
        Del {fechaTexto(periodo.desde)} al {fechaTexto(periodo.hasta)} de {periodo.hasta.slice(0, 4)}
      </p>

      {cargando && !r && <p className="modulo-estado">Cargando reportes…</p>}

      {r && (
        <>
          {/* ── cifras grandes ── */}
          <div className="reporte-kpis">
            <div className="reporte-kpi">
              <span>Ventas</span>
              <strong>{num(r.ventas.cantidad)}</strong>
              <small>{soles(r.ventas.total)} facturados</small>
            </div>
            <div className="reporte-kpi">
              <span>Cobrado</span>
              <strong>{soles(r.ventas.cobrado)}</strong>
              <small>quedan {soles(r.ventas.pendiente)} por cobrar</small>
            </div>
            <div className="reporte-kpi">
              <span>Ticket medio</span>
              <strong>{soles(r.ventas.ticketMedio)}</strong>
              <small>por venta registrada</small>
            </div>
            <div className="reporte-kpi">
              <span>Sesiones atendidas</span>
              <strong>{num(r.sesiones.completadas)} <small>/ {num(r.sesiones.total)}</small></strong>
              <small>completadas de {num(r.sesiones.confirmadas)} confirmadas</small>
            </div>
            <div className="reporte-kpi">
              <span>Horas de cámara</span>
              <strong>{num(r.sesiones.horas)} h</strong>
              <small>{r.sesiones.personasMedia != null ? `${r.sesiones.personasMedia} personas de media` : 'sin datos de personas'}</small>
            </div>
            <div className="reporte-kpi">
              <span>Clientes nuevos</span>
              <strong>{num(r.clientes.nuevos)}</strong>
              <small>{num(r.clientes.total)} dados de alta en total</small>
            </div>
          </div>

          {!hayDatos && (
            <p className="modulo-estado">
              No hay ventas ni sesiones en este periodo. Prueba con otro rango de fechas.
            </p>
          )}

          {/* ── ventas ── */}
          {ventas && num(r.ventas.cantidad) > 0 && (
            <>
              <div className="reporte-seccion">
                <h4>Ventas</h4>
                <div className="reporte-rejilla">
                  <div className="reporte-tarjeta">
                    <h5>Facturación por mes</h5>
                    <Barras
                      vacio="Sin facturación en este periodo."
                      puntos={(ventas.meses || []).map((m) => ({
                        clave: m.mes,
                        etiqueta: MESES[Number(m.mes.slice(5)) - 1],
                        valor: num(m.total),
                        texto: m.cantidad > 0 ? String(m.cantidad) : '',
                        titulo: `${m.mes}: ${m.cantidad} ventas · ${soles(m.total)}`,
                      }))}
                    />
                  </div>

                  <div className="reporte-tarjeta">
                    <h5>Estado del cobro</h5>
                    <Reparto
                      vacio="Sin ventas en este periodo."
                      filas={(ventas.estados || []).map((e) => ({
                        clave: COBROS[e.clave] || e.clave,
                        valor: num(e.total),
                        texto: `${e.cantidad} · ${soles(e.total)}`,
                      }))}
                    />
                  </div>

                  <div className="reporte-tarjeta">
                    <h5>Modalidad de pago</h5>
                    <Reparto
                      vacio="Sin ventas en este periodo."
                      filas={(ventas.modalidades || []).map((m) => ({
                        clave: MODALIDADES[m.clave] || m.clave.toLowerCase(),
                        valor: num(m.total),
                        texto: `${m.cantidad} · ${soles(m.total)}`,
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div className="reporte-rejilla">
                <div className="reporte-tarjeta">
                  <h5>Paquetes vendidos</h5>
                  <Top titulo="Paquete" filas={ventas.paquetes || []} />
                </div>
                <div className="reporte-tarjeta">
                  <h5>Clientes que más compraron</h5>
                  <Top titulo="Cliente" filas={ventas.topClientes || []} dinero />
                </div>
              </div>
            </>
          )}

          {/* ── sesiones atendidas ── */}
          {sesiones && num(r.sesiones.total) > 0 && (
            <div className="reporte-seccion">
              <h4>Sesiones atendidas</h4>
              <div className="reporte-rejilla">
                <div className="reporte-tarjeta">
                  <h5>Por estado</h5>
                  <Reparto
                    vacio="Sin sesiones en este periodo."
                    filas={(sesiones.estados || []).map((e) => ({
                      clave: ESTADOS[e.estado] || e.estado,
                      valor: num(e.cantidad),
                      texto: String(e.cantidad),
                    }))}
                  />
                </div>

                <div className="reporte-tarjeta">
                  <h5>Por lugar</h5>
                  <Reparto
                    vacio="Sin sesiones en este periodo."
                    filas={(sesiones.destinos || []).map((d) => ({
                      clave: DESTINOS[d.destino] || d.destino,
                      valor: num(d.cantidad),
                      texto: String(d.cantidad),
                    }))}
                  />
                </div>

                <div className="reporte-tarjeta">
                  <h5>Sesiones por día de la semana</h5>
                  <Barras
                    vacio="Sin sesiones con fecha en este periodo."
                    puntos={(sesiones.dias || []).map((d) => ({
                      clave: `dia-${d.dia}`,
                      etiqueta: DIAS[num(d.dia) - 1] || d.dia,
                      valor: num(d.cantidad),
                      texto: d.cantidad > 0 ? String(d.cantidad) : '',
                      titulo: `${DIAS[num(d.dia) - 1]}: ${d.cantidad} sesiones`,
                    }))}
                  />
                </div>
              </div>

              <p className="reporte-nota">
                {num(sesiones.horas)} horas de rodaje ·{' '}
                {sesiones.personasMedia != null ? `${sesiones.personasMedia} personas de media por sesión · ` : ''}
                {num(sesiones.sinFecha)} sesión(es) todavía sin día asignado
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
