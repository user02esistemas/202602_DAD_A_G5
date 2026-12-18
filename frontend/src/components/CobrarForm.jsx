import { useState } from 'react'
import Aviso from './Aviso.jsx'
import ComprobanteCampo from './ComprobanteCampo.jsx'
import { SelectorMetodo, textosComprobante, useMetodos } from './MetodoPago.jsx'
import { cuantas, hoyLocal } from '../galerias.js'

/**
 * Registrar un cobro sobre una venta: total o parcial.
 *
 * El monto sale PUESTO con lo que falta de la cuota viva siguiente (o
 * con todo el saldo, si el plan ya terminó). Si el cliente entrega sólo
 * la mitad, se cambia el monto y lo que sobre va quedando como saldo.
 */
export default function CobrarForm({ token, venta, pagos, onClose, onCobrar }) {
  const metodos = useMetodos(token)
  const saldo = Number(venta.saldo)
  const cuotas = Array.isArray(venta.cuotas) ? venta.cuotas : []
  const viva = cuotas.find(c => Number(c.monto) - Number(c.pagado) > 0)
  const sugerido = viva ? Number(viva.monto) - Number(viva.pagado) : saldo
  const [monto, setMonto] = useState(Number(sugerido || 0).toFixed(2))
  const [fecha, setFecha] = useState(hoyLocal())
  const [metodo, setMetodo] = useState('EFECTIVO')
  const [concepto, setConcepto] = useState(viva ? `Cuota ${viva.numero}` : 'Pago total')
  const [comprobante, setComprobante] = useState('')
  const [fallo, setFallo] = useState('')

  const enviar = async (e) => {
    e.preventDefault()
    const m = Number(monto)
    if (!(m > 0)) { setFallo('El monto debe ser mayor que cero'); return }
    if (m > saldo + 0.004) { setFallo(`El monto supera la deuda (S/ ${saldo.toFixed(2)})`); return }
    if (metodos.pide(metodo) && !comprobante) {
      setFallo(metodo === 'EFECTIVO' ? 'Adjunta la foto de la boleta.' : metodo === 'YAPE' ? 'Adjunta la captura del Yape: es obligatoria.' : metodo === 'PLIN' ? 'Adjunta la captura del Plin: es obligatoria.' : 'Adjunta la foto de la evidencia del pago.')
      return
    }
    setFallo('')
    try {
      await onCobrar(venta.id, {
        fecha, monto: m, metodo, concepto: concepto.trim() || null,
        comprobante: metodos.pide(metodo) ? comprobante : null,
      })
    } catch (err) {
      setFallo(err.message)
    }
  }

  const estadoDe = (c) => Number(c.pagado) >= Number(c.monto) ? 'PAGADA' : Number(c.pagado) > 0 ? 'PARCIAL' : 'PENDIENTE'
  const claseDe = (e) => e === 'PAGADA' ? 'pastilla dorado' : e === 'PARCIAL' ? 'pastilla plata' : 'pastilla neutro'
  const textoDe = (e) => e === 'PAGADA' ? 'Pagada' : e === 'PARCIAL' ? 'Parcial' : 'Pendiente'
  // es una fecha sin hora: convertirla con Date la atrasaría un día en Perú
  const fechaCorta = (iso) => String(iso).slice(0, 10).split('-').reverse().join('/')
  const historial = Array.isArray(pagos) ? [...pagos].reverse() : []

  return (
    <form className="formulario venta-formulario" onSubmit={enviar}>
      <div className="formulario-titulo">
        <h3>Cobrar · {venta.cliente}</h3>
        <button type="button" className="modal-cerrar" onClick={onClose}>×</button>
      </div>
      <div className="modal-cuerpo">
      <div className="venta-form-container">
        <section className="venta-form-card">
          <h4>Plan de pagos</h4>
          <p className="campo-ayuda">
            {venta.codigo} · {venta.detalle} ·{' '}
            {cuotas.length > 1 ? cuantas(cuotas.length, 'cuota', 'cuotas') : 'pago único'}
          </p>
          {cuotas.length ? cuotas.map(c => {
            const est = estadoDe(c)
            return (
              <div className="venta-cuota-fila" key={c.id}>
                <strong>Cuota {c.numero}</strong>
                <span>S/ {Number(c.monto).toFixed(2)}</span>
                <span className="cuota-estado">
                  {c.vencimiento ? `Vence ${fechaCorta(c.vencimiento)}` : `Pagado S/ ${Number(c.pagado).toFixed(2)}`}
                </span>
                <span className={claseDe(est)}>{textoDe(est)}</span>
              </div>
            )
          }) : <p className="campo-ayuda">Esta venta todavía no tiene cuotas.</p>}
          <div className="venta-pagos">
            <h5>Pagos registrados</h5>
            {pagos === undefined && <p className="campo-ayuda">Cargando los pagos de esta venta…</p>}
            {pagos === null && <p className="campo-ayuda">No se pudieron cargar los pagos de esta venta.</p>}
            {Array.isArray(pagos) && !pagos.length && (
              <p className="campo-ayuda">Todavía no consta ningún pago en esta venta.</p>
            )}
            {historial.map(p => (
              <div className="venta-pago-fila" key={p.id}>
                <span>{fechaCorta(p.fecha)}</span>
                <strong>S/ {Number(p.monto).toFixed(2)}</strong>
                <span className="pastilla plata">{metodos.nombre(p.metodo)}</span>
                <span className="cuota-estado">{p.concepto || ''}</span>
                {p.comprobante ? (
                  <a className="comprobante-miniatura" href={p.comprobante} target="_blank" rel="noreferrer"
                     title="Ver el comprobante a tamaño completo">
                    <img src={p.comprobante} alt={`Comprobante del pago del ${fechaCorta(p.fecha)}`} />
                  </a>
                ) : <span className="cuota-estado">sin comprobante</span>}
              </div>
            ))}
          </div>
        </section>

        <section className="venta-form-card">
          <h4>Registrar cobro</h4>
          <div className="resumen-cobro">
            <div><small>Total</small><strong>S/ {Number(venta.total).toFixed(2)}</strong></div>
            <div><small>Cobrado</small><strong>S/ {Number(venta.pagado).toFixed(2)}</strong></div>
            <div className="resumen-saldo"><small>Deuda</small><strong>S/ {saldo.toFixed(2)}</strong></div>
          </div>
          <label className="campo">
            <span>Fecha del cobro *</span>
            <input type="date" required value={fecha} onChange={e => setFecha(e.target.value)} />
          </label>
          <label className="campo">
            <span>Monto a cobrar (S/) *</span>
            <input type="number" min="0.01" step="0.01" required value={monto}
              onChange={e => setMonto(e.target.value)} data-campo="monto" />
          </label>
          <label className="campo">
            <span>Método de pago *</span>
            <SelectorMetodo metodos={metodos} value={metodo} data-campo="metodo-cobro"
              onChange={e => { setMetodo(e.target.value); setFallo('') }} />
          </label>
          <label className="campo">
            <span>Concepto</span>
            <input value={concepto} onChange={e => setConcepto(e.target.value)}
              placeholder="Cuota 1, Adelanto, Pago total…" maxLength={255} />
          </label>
          {metodos.pide(metodo) && (
            <ComprobanteCampo {...textosComprobante(metodo)} comprobante={comprobante} onChange={v => { setComprobante(v); setFallo('') }} onFallo={setFallo} />
          )}
          <Aviso texto={fallo} onCerrar={() => setFallo('')} />
          <p className="campo-ayuda">
            El cobro se aplica empezando por la primera cuota viva: si no alcanza
            para terminarla, esa queda PARCIAL y el resto va a la siguiente.
          </p>
        </section>
      </div>
      </div>
      <div className="formulario-pie">
        <button className="boton" type="submit">Registrar cobro</button>
        <button className="boton boton-secundario" type="button" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  )
}
