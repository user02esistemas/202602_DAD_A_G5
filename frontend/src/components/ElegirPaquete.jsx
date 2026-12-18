import { createPortal } from 'react-dom'
import { cuandoPaga, leerPlan } from '../planPagos.js'

const soles = (n) => `S/ ${Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function componentesDe(paquete) {
  try {
    const c = paquete?.componentes_json || '[]'
    return Array.isArray(c) ? c : JSON.parse(c)
  } catch { return [] }
}

/** Emergente con todos los paquetes a la venta y lo que trae cada uno. */
export default function ElegirPaquete({ paquetes, servicios, productos, elegido, precioDe, onElegir, onCerrar }) {
  const nombre = (c) => {
    const x = (c.tipo === 'SERVICIO' ? servicios : productos).find((i) => Number(i.id) === Number(c.id))
    const n = Number(c.cantidad) || 1
    return `${n > 1 ? `${n} × ` : ''}${x?.nombre || (c.tipo === 'SERVICIO' ? 'Servicio' : 'Producto')}`
  }
  const parar = (e) => e.stopPropagation()
  return createPortal(
    <div className="notificacion-fondo aviso-encima" onMouseDown={(e) => { parar(e); onCerrar() }} onClick={parar}
      onKeyDown={(e) => { parar(e); if (e.key === 'Escape') onCerrar() }}>
      <section className="confirmacion-modal paquetes-modal" role="dialog" aria-modal="true" aria-label="Elegir paquete" onMouseDown={parar}>
        <div className="confirmacion-modal-cabecera">
          <h3>Paquetes</h3>
          <button type="button" className="modal-cerrar" aria-label="Cerrar" autoFocus onClick={onCerrar}>×</button>
        </div>
        <div className="modal-cuerpo">
        {!paquetes.length && <p className="modulo-estado">Todavía no hay paquetes para vender.</p>}
        <div className="paquetes-lista">
          {paquetes.map((p) => {
            const trae = componentesDe(p)
            const porPersona = trae.filter((c) => c.tipo === 'PRODUCTO')
            const fijo = trae.filter((c) => c.tipo !== 'PRODUCTO')
            // lo que sube el total cada persona de más
            const extra = precioDe(p, 2) - precioDe(p, 1)
            const base = precioDe(p, 1) - extra
            return (
              <article key={p.id} className={'paquete-tarjeta' + (String(p.id) === String(elegido) ? ' elegido' : '')}>
                <h4>{p.nombre}</h4>
                <strong className="paquete-precio">{extra > 0 && base < 0 ? <>{soles(precioDe(p, 1))} <small>y {soles(extra)} por cada persona más</small></> : extra > 0 ? <>{base > 0 && `${soles(base)} + `}{soles(extra)} <small>por persona</small></> : soles(precioDe(p, 1))}</strong>
                {leerPlan(p.cuotas_json).length > 0 && <p>{leerPlan(p.cuotas_json).map((c) => `${Number(c.porcentaje)} % ${cuandoPaga(c).toLowerCase()}`).join(' · ')}</p>}
                {p.descripcion && <p>{p.descripcion}</p>}
                <ul>
                  {fijo.length > 0 && <li>{Number(p.horas) || 1} h {fijo.length > 1 ? 'por sesión' : 'de sesión'}</li>}
                  {Number(p.cantidad_fotos) > 0 && <li>{p.cantidad_fotos} fotos</li>}
                  {fijo.map((c, i) => <li key={i}>{nombre(c)}</li>)}
                </ul>
                {porPersona.length > 0 && (
                  <>
                    <p><b>Cada persona recibe:</b></p>
                    <ul>{porPersona.map((c, i) => <li key={i}>{nombre(c)}</li>)}</ul>
                  </>
                )}
                <button type="button" className="boton" onClick={() => onElegir(p)}>Elegir</button>
              </article>
            )
          })}
        </div>
        </div>
      </section>
    </div>,
    document.body,
  )
}
