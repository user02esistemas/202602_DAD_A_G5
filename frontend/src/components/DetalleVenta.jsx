import { useEffect, useState } from 'react'
import Aviso from './Aviso.jsx'
import Icono from './Icono.jsx'
import Boleta from './Boleta.jsx'
import { conToken, pedir, verVenta } from '../api.js'
const hora12 = (h) => new Date(`2000-01-01T${h}`).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })

const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`
const dia = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : 'Sin fecha')

/** La venta completa: qué compró, sesiones, entrega, cuotas y pagos. */
export default function DetalleVenta({ token, id, metodos, onCobrar, onCambio, onCerrar }) {
  const [boleta, setBoleta] = useState(null)
  const [v, setV] = useState(null)
  const [entrega, setEntrega] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [fallo, setFallo] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => {
    let vivo = true
    verVenta(token, id).then((d) => { if (vivo) { setV(d); setEntrega(d.fechaEntrega || '') } }).catch((e) => vivo && setFallo(e.message))
    return () => { vivo = false }
  }, [token, id])

  async function guardarEntrega() {
    setOcupado(true)
    try {
      const d = await pedir(`/api/ventas/${id}/entrega`, { method: 'PUT', headers: conToken(token), body: JSON.stringify({ fecha: entrega }) })
      setV(d)
      setOk(`La entrega quedó para el ${dia(d.fechaEntrega)}.`)
      onCambio()
    } catch (e) { setFallo(e.message) }
    setOcupado(false)
  }

  return (
    <div className="notificacion-fondo" onMouseDown={onCerrar}>
      <section className="confirmacion-modal detalle-venta" role="dialog" aria-modal="true" aria-label="Detalle de la venta" onMouseDown={(e) => e.stopPropagation()}>
        <div className="confirmacion-modal-cabecera">
          <h3>{v ? `Venta ${v.codigo}` : 'Venta'}</h3>
          <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
        </div>
        {!v && !fallo && <p className="modulo-estado">Cargando la venta…</p>}
        {v && (
          <>
            <div className="modal-cuerpo">
            <dl className="cuenta-datos">
              <div><dt>Cliente</dt><dd>{v.cliente}</dd></div>
              <div><dt>Teléfono</dt><dd>{v.telefono || '—'}</dd></div>
              <div><dt>Paquete</dt><dd>{v.detalle}</dd></div>
              <div><dt>Vendida el</dt><dd>{dia(v.creadoEn)}</dd></div>
            </dl>
            <div className="resumen-cobro">
              <div><small>Total</small><strong>{soles(v.total)}</strong></div>
              <div><small>Cobrado</small><strong>{soles(v.pagado)}</strong></div>
              <div className="resumen-saldo"><small>Deuda</small><strong>{soles(v.saldo)}</strong></div>
            </div>

            <h4>Fecha de entrega</h4>
            <div className="detalle-entrega">
              <input type="date" aria-label="Fecha de entrega" value={entrega} onChange={(e) => setEntrega(e.target.value)} />
              <button type="button" className="boton" disabled={ocupado || !entrega || entrega === (v.fechaEntrega || '')} onClick={guardarEntrega}>{ocupado ? 'Guardando…' : 'Guardar fecha'}</button>
            </div>

            {v.sesiones.length > 0 && <h4>Sesiones</h4>}
            {v.sesiones.map((s) => (
              <div className="detalle-fila" key={s.id}><strong>{s.servicio}</strong><span>{dia(s.fecha)}{s.inicio && ` · ${hora12(s.inicio)}`} <a className="enlace" href={`#panel/fotos/${s.id}`}>Fotos y entrega</a></span></div>
            ))}

            <h4>Cuotas</h4>
            {v.cuotas.map((c) => {
              const pagada = Number(c.pagado) >= Number(c.monto)
              return (
                <div className="detalle-fila" key={c.id}>
                  <strong>Cuota {c.numero} · {soles(c.monto)}</strong>
                  <span>{pagada ? '' : `${Number(c.pagado) > 0 ? `Falta ${soles(c.monto - c.pagado)} · ` : ''}${c.vencimiento ? `Vence ${dia(c.vencimiento)}` : 'Sin fecha'}`} <span className={`pastilla ${pagada ? 'verde' : 'neutro'}`}>{pagada ? 'Pagada' : 'Pendiente'}</span></span>
                </div>
              )
            })}

            <h4>Pagos</h4>
            {v.pagos.map((p) => (
              <div className="detalle-fila" key={p.id}><strong>{soles(p.monto)} · {metodos.nombre(p.metodo)}</strong><span>{dia(p.fecha)}{p.concepto && ` · ${p.concepto}`}
                <button type="button" className="enlace boleta-enlace" onClick={() => setBoleta(p.id)}><Icono nombre="archivo" tamano={14} /> Comprobante</button></span></div>
            ))}
            </div>

            <div className="confirmacion-modal-acciones">
              <button type="button" className="boton boton-secundario" onClick={onCerrar}>Cerrar</button>
              {Number(v.saldo) > 0 && <button type="button" className="boton" onClick={onCobrar}>Cobrar</button>}
            </div>
          </>
        )}
        <Aviso texto={fallo} onCerrar={() => { setFallo(''); if (!v) onCerrar() }} />
        <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />
        {boleta && <Boleta token={token} pagoId={boleta} onCerrar={() => setBoleta(null)} />}
      </section>
    </div>
  )
}
