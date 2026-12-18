import { useState } from 'react'
import Aviso from './Aviso.jsx'
import { cajaAccion, nombreSesion } from '../galerias.js'

export const soles = (n) => `S/ ${Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const hora = (f) => new Date(f).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })
const centimos = (n) => Math.round(Number(n || 0) * 100)

const FORMAS = {
  abrir: { titulo: 'Abrir caja', boton: 'Abrir caja', monto: '¿Con cuánto efectivo empiezas? (S/) *', ok: 'La caja está abierta.' },
  GASTO: { titulo: 'Sacar dinero', boton: 'Registrar salida', monto: 'Monto que sale (S/) *', ok: 'Salida registrada.' },
  INGRESO: { titulo: 'Meter dinero', boton: 'Registrar entrada', monto: 'Monto que entra (S/) *', ok: 'Entrada registrada.' },
  cerrar: { titulo: 'Cerrar caja', boton: 'Cerrar caja', monto: 'Cuenta los billetes y monedas: ¿cuánto hay? (S/) *', ok: 'La caja quedó cerrada.' },
}

/** Abrir la caja, sacar o meter efectivo, y cerrarla contando el dinero. */
export default function CajaTurno({ token, turno, onCambio }) {
  const [forma, setForma] = useState('')
  const [monto, setMonto] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [fallo, setFallo] = useState('')
  const [aviso, setAviso] = useState('')

  const abrir = (f) => { setMonto(''); setTexto(''); setForma(f) }
  const diferencia = forma === 'cerrar' && monto !== '' ? centimos(monto) - centimos(turno?.esperado) : 0
  const pideTexto = forma === 'GASTO' || forma === 'INGRESO' || diferencia !== 0

  async function enviar(e) {
    e.preventDefault()
    if (enviando) return
    setEnviando(true)
    const valor = Number(monto)
    const nota = texto.trim()
    const [accion, datos] = forma === 'abrir' ? ['abrir', { montoInicial: valor }]
      : forma === 'cerrar' ? ['cerrar', { contado: valor, nota: nota || null }]
        : ['movimientos', { tipo: forma, concepto: nota, monto: valor }]
    try {
      await cajaAccion(token, accion, datos)
      setAviso(forma === 'cerrar' && diferencia
        ? `${FORMAS.cerrar.ok} ${diferencia < 0 ? 'Faltaron' : 'Sobraron'} ${soles(Math.abs(diferencia) / 100)}.`
        : FORMAS[forma].ok)
      setForma('')
      onCambio()
    } catch (err) {
      setFallo(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      <Aviso tipo="ok" texto={aviso} onCerrar={() => setAviso('')} />

      <section className={`caja-turno ${turno ? 'abierta' : ''}`}>
        <div className="caja-turno-cabeza">
          <div>
            <h3>{turno ? 'Caja abierta' : 'Caja cerrada'}</h3>
            <small>{turno
              ? `${turno.abiertoPor} · desde ${nombreSesion(turno.abiertoEn)}`
              : 'Ábrela para poder cobrar en efectivo.'}</small>
          </div>
          <div className="caja-turno-botones">
            {turno ? (
              <>
                <button type="button" className="boton boton-secundario" onClick={() => abrir('INGRESO')}>Meter dinero</button>
                <button type="button" className="boton boton-secundario" onClick={() => abrir('GASTO')}>Sacar dinero</button>
                <button type="button" className="boton" onClick={() => abrir('cerrar')}>Cerrar caja</button>
              </>
            ) : <button type="button" className="boton" onClick={() => abrir('abrir')}>Abrir caja</button>}
          </div>
        </div>
        {turno && (
          <div className="caja-resumen">
            <div><small>Empezó con</small><strong>{soles(turno.montoInicial)}</strong></div>
            <div><small>Cobrado en efectivo</small><strong>{soles(turno.efectivo)}</strong></div>
            <div><small>Entró</small><strong>{soles(turno.ingresos)}</strong></div>
            <div><small>Salió</small><strong>{soles(turno.gastos)}</strong></div>
            <div className="caja-total"><small>Debe haber en caja</small><strong>{soles(turno.esperado)}</strong></div>
          </div>
        )}
        {turno?.movimientos.length > 0 && (
          <ul className="caja-movimientos">
            {turno.movimientos.map((m) => (
              <li key={m.id}>
                <span>{hora(m.creadoEn)}</span><span>{m.concepto}<small>{m.usuario}</small></span>
                <strong>{m.tipo === 'GASTO' ? '−' : '+'} {soles(m.monto)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      {forma && (
        <div className="notificacion-fondo" onMouseDown={(e) => e.target === e.currentTarget && !enviando && setForma('')}>
          <section className="confirmacion-modal caja-forma" role="dialog" aria-modal="true" aria-label={FORMAS[forma].titulo}>
            <div className="formulario-titulo">
              <h3>{FORMAS[forma].titulo}</h3>
              <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setForma('')}>×</button>
            </div>
            <form onSubmit={enviar}>
              <div className="modal-cuerpo">
              {forma === 'cerrar' && <p className="caja-esperado">Debe haber <strong>{soles(turno?.esperado)}</strong></p>}
              <label className="campo">
                <span>{FORMAS[forma].monto}</span>
                <input type="number" inputMode="decimal" step="0.01" max="999999.99" required autoFocus
                  min={forma === 'GASTO' || forma === 'INGRESO' ? '0.01' : '0'}
                  value={monto} onChange={(e) => setMonto(e.target.value)} />
              </label>
              {forma === 'cerrar' && monto !== '' && (
                <p className={`caja-diferencia ${diferencia ? 'mal' : 'bien'}`}>
                  {!diferencia ? 'Cuadra exacto.' : `${diferencia < 0 ? 'Faltan' : 'Sobran'} ${soles(Math.abs(diferencia) / 100)}`}
                </p>
              )}
              {pideTexto && (
                <label className="campo">
                  <span>{forma === 'cerrar' ? '¿Por qué no cuadra? *' : '¿Para qué? *'}</span>
                  <input required maxLength={200} value={texto} onChange={(e) => setTexto(e.target.value)} />
                </label>
              )}
              </div>
              <div className="confirmacion-modal-acciones">
                <button type="button" className="boton boton-secundario" onClick={() => setForma('')}>Cancelar</button>
                <button type="submit" className="boton" disabled={enviando}>{enviando ? 'Guardando…' : FORMAS[forma].boton}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

/** Los últimos cierres, con lo que faltó o sobró. */
export function Cierres({ lista }) {
  if (!lista?.length) return null
  return (
    <>
      <h3 className="bloque-titulo">Últimos cierres</h3>
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead><tr><th>Abrió</th><th>Cerró</th><th>Debía haber</th><th>Contado</th><th>Diferencia</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td><strong>{nombreSesion(c.abiertoEn)}</strong><small className="tabla-nota">{c.abiertoPor}</small></td>
                <td>{nombreSesion(c.cerradoEn)}<small className="tabla-nota">{c.cerradoPor}</small></td>
                <td>{soles(c.esperado)}</td>
                <td>{soles(c.contado)}</td>
                <td>
                  {Number(c.diferencia) === 0 ? <span className="pastilla verde">Cuadró</span>
                    : <span className="pastilla rojo">{c.diferencia < 0 ? 'Faltó' : 'Sobró'} {soles(Math.abs(c.diferencia))}</span>}
                  {c.nota && <small className="tabla-nota">{c.nota}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
