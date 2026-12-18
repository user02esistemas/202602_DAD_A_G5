import { useEffect, useState } from 'react'
import { enApp, imprimirEnApp } from '../movil.js'
import QRCode from 'qrcode'
import { createPortal } from 'react-dom'
import Icono from './Icono.jsx'
import { conToken, pedir } from '../api.js'
import { CONTACTO, UBICACION } from '../portalDatos.js'

/**
 * COMPROBANTE de un pago con el logo de FotoArte: boleta o factura electrónica
 * (los pagos anteriores a la facturación muestran su constancia). Lo usan el
 * vendedor (al cobrar, en la venta y en Caja) y el cliente (en Mis pagos).
 * Se imprime o se guarda como PDF desde el mismo botón.
 */
const TIPOS = { '01': 'Factura electrónica', '03': 'Boleta de venta electrónica' }
const ESTADOS = { ACEPTADO: ['verde', 'Aceptado por SUNAT'], PENDIENTE: ['dorado', 'Enviando a SUNAT…'], RECHAZADO: ['rojo', 'Rechazado por SUNAT'] }

export function EstadoSunat({ estado, corto }) {
  if (!ESTADOS[estado]) return null
  return <span className={`pastilla ${ESTADOS[estado][0]}`}>{corto ? ESTADOS[estado][1].replace(/ (por|a) SUNAT…?/, '') : ESTADOS[estado][1]}</span>
}

const METODOS = { EFECTIVO: 'Efectivo', YAPE: 'Yape', TRANSFERENCIA: 'Transferencia', PLIN: 'Plin', TARJETA: 'Tarjeta' }
const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`
const fechaLarga = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

export default function Boleta({ token, pagoId, onCerrar, onVerFoto, titulo }) {
  const [b, setB] = useState(null)
  const [error, setError] = useState('')
  const [qr, setQr] = useState('')
  useEffect(() => {
    let vivo = true
    let reloj
    // mientras SUNAT no responde, se vuelve a consultar sola
    const traer = () => pedir(`/api/boletas/${pagoId}`, { headers: conToken(token), cache: 'no-store' }).then((d) => {
      if (!vivo) return
      setB(d)
      if (d.estado === 'PENDIENTE') reloj = setTimeout(() => traer().catch(() => {}), 2500)
    })
    traer().catch((e) => vivo && setError(e.message))
    return () => { vivo = false; clearTimeout(reloj) }
  }, [token, pagoId])
  useEffect(() => {
    if (b?.qr) QRCode.toDataURL(b.qr, { margin: 0, width: 220 }).then(setQr).catch(() => {})
  }, [b?.qr])

  const imprimir = () => {
    document.body.classList.add('imprimiendo-boleta')
    const quitar = () => { document.body.classList.remove('imprimiendo-boleta'); window.removeEventListener('afterprint', quitar) }
    // la app no imprime con window.print(): lo hace Android, que también guarda en PDF
    if (enApp()) {
      imprimirEnApp(`${nombre} ${b?.numero || ''}`.trim()).catch(() => {}).finally(quitar)
      return
    }
    window.addEventListener('afterprint', quitar)
    window.print()
  }
  const oficial = TIPOS[b?.tipo]
  const nombre = oficial || 'Constancia de pago'

  return createPortal(
    <div className="notificacion-fondo pc-boleta-fondo" onMouseDown={onCerrar}>
      <section className="pc-boleta-ventana" role="dialog" aria-modal="true" aria-label="Comprobante de pago" onMouseDown={(e) => e.stopPropagation()}>
        {titulo && <p className="boleta-titulo-ok"><Icono nombre="check" tamano={18} /> {titulo}</p>}
        {error && <p className="boleta-error">{error}</p>}
        {!b && !error && <p className="modulo-estado">Preparando el comprobante…</p>}
        {b?.estado && (
          <div className="boleta-estado">
            <EstadoSunat estado={b.estado} />
            {b.estado === 'RECHAZADO' && b.mensaje && <small>{b.mensaje}</small>}
          </div>
        )}
        {b && (
          <article className="pc-boleta">
            <header>
              <div className="boleta-estudio">
                <img src="/logo-gris-oscuro.svg" alt="Foto Arte" className="boleta-logo" />
                {oficial && <small><strong>{b.razonSocial}</strong></small>}
                <small>{UBICACION.direccion}</small>
                {CONTACTO.telefono && <small>Tel. {CONTACTO.telefono}</small>}
              </div>
              <div className="pc-boleta-numero">{oficial && <span>RUC {b.ruc}</span>}<small>{nombre.toUpperCase()}</small><strong>{b.numero}</strong></div>
            </header>
            <dl className="pc-boleta-datos">
              <div><dt>Fecha</dt><dd>{fechaLarga(b.fechaEmision || b.fecha)}{b.hora ? ` · ${b.hora}` : ''}</dd></div>
              <div><dt>Cliente</dt><dd>{b.cliente}</dd></div>
              {b.documento && b.documento !== '-' && <div><dt>{b.documentoTipo || 'Documento'}</dt><dd>{b.documento}</dd></div>}
              <div><dt>Pedido</dt><dd>{b.pedido} · {b.paquete}</dd></div>
            </dl>
            <table>
              <thead><tr><th>Descripción</th><th>Importe</th></tr></thead>
              <tbody><tr><td>{b.descripcion}</td><td>{soles(b.monto)}</td></tr></tbody>
              <tfoot>
                <tr><td>Método de pago</td><td>{METODOS[b.metodo] || b.metodo}</td></tr>
                {oficial && <tr><td>Op. gravada</td><td>{soles(b.base)}</td></tr>}
                {oficial && <tr><td>IGV (18 %)</td><td>{soles(b.igv)}</td></tr>}
                <tr className="total"><td>Total pagado</td><td>{soles(b.monto)}</td></tr>
              </tfoot>
            </table>
            <dl className="pc-boleta-resumen">
              <div><dt>Total del pedido</dt><dd>{soles(b.total)}</dd></div>
              <div><dt>Pagado a la fecha</dt><dd>{soles(b.acumulado)}</dd></div>
              <div><dt>Saldo</dt><dd className={Number(b.saldo) > 0 ? 'boleta-debe' : 'boleta-ok'}>{Number(b.saldo) > 0 ? soles(b.saldo) : 'Cancelado ✓'}</dd></div>
            </dl>
            {oficial ? (
              <div className="boleta-sunat">
                {qr && <img src={qr} alt="Código QR del comprobante" />}
                <p>
                  Representación impresa de la {oficial.toLowerCase()}.{b.sinValor && ' Sin valor tributario.'}
                  {b.hash && <small>Resumen: {b.hash}</small>}
                </p>
              </div>
            ) : <p className="pc-boleta-pie">Gracias por confiar en FotoArte. No es un comprobante de pago.</p>}
            <p className="boleta-condicion">El adelanto no es reembolsable si el cliente cancela.</p>
          </article>
        )}
        <div className="pc-fila-botones pc-boleta-botones">
          {b?.tieneComprobante && onVerFoto && <button type="button" className="boton boton-secundario" onClick={onVerFoto}><Icono nombre="ojo" tamano={16} /> Ver foto del pago</button>}
          <button type="button" className="boton boton-secundario" onClick={onCerrar}>Cerrar</button>
          {b && <button type="button" className="boton" onClick={imprimir}><Icono nombre="imprimir" tamano={16} /> Imprimir o guardar PDF</button>}
        </div>
      </section>
    </div>,
    document.body,
  )
}
