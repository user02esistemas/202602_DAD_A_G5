import { useCallback, useEffect, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import CajaTurno, { Cierres, soles } from '../../components/CajaTurno.jsx'
import CobrarForm from '../../components/CobrarForm.jsx'
import Boleta, { EstadoSunat } from '../../components/Boleta.jsx'
import Icono from '../../components/Icono.jsx'
import { useMetodos } from '../../components/MetodoPago.jsx'
import { Cobrar } from './Fotos.jsx'
import { cobrarVenta, verVenta } from '../../api.js'
import { avanzar, cuantas, hoyLocal, nombreSesion, verCaja } from '../../galerias.js'

const dia = (iso) => iso.split('-').reverse().join('/')

/** CAJA — abrir y cerrar; lo que falta cobrar; lo cobrado en el día; los cierres. */
export default function Caja({ token }) {
  const metodos = useMetodos(token)
  const [fecha, setFecha] = useState(hoyLocal)
  const [caja, setCaja] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [fotos, setFotos] = useState(null)
  const [venta, setVenta] = useState(null)
  const [boleta, setBoleta] = useState(null)
  const hoy = hoyLocal()

  const cargar = useCallback(async () => {
    const d = await verCaja(token, fecha)
    setCaja(d)
    setError('')
  }, [token, fecha])

  // se refresca sola: la selección de un cliente aparece al enviarla
  useEffect(() => {
    let vivo = true
    const traer = () => verCaja(token, fecha).then((d) => { if (vivo) setCaja(d) })
    traer().catch((e) => { if (vivo) setError(e.message) })
    // un fallo del refresco automático se reintenta solo: no abre un aviso cada vez
    const reloj = setInterval(() => { if (!document.hidden) traer().catch(() => {}) }, 8000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [token, fecha])

  async function abrirVenta(v) {
    setAviso('')
    try { setVenta(await verVenta(token, v.id)) } catch (e) { setError(e.message) }
  }

  function cobrado(cliente, monto) {
    setFotos(null)
    setVenta(null)
    setAviso(`Cobraste ${soles(monto)} a ${cliente}.`)
    cargar().catch((e) => setError(e.message))
  }

  if (!caja) return error ? <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} /> : <p className="modulo-estado">Cargando caja…</p>
  const pendientes = caja.fotos.length + caja.ventas.length

  return (
    <div className="pagina pagina-caja">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso tipo="ok" titulo="Cobro registrado" texto={aviso} onCerrar={() => setAviso('')} />

      <CajaTurno token={token} turno={caja.turno} onCambio={() => cargar().catch((e) => setError(e.message))} />

      <h3 className="bloque-titulo">Por cobrar</h3>
      {!pendientes && <p className="modulo-estado">Nadie debe nada.</p>}
      {pendientes > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Cliente</th><th>Qué paga</th><th>Debe</th><th>Acciones</th></tr></thead>
            <tbody>
              {caja.fotos.map((f) => (
                <tr key={`f${f.id}`}>
                  <td><strong>{f.cliente}</strong><small className="tabla-nota">{f.codigo}</small></td>
                  <td>Imprimir {cuantas(f.elegidas, 'foto', 'fotos')}<small className="tabla-nota">{nombreSesion(f.inicio)}</small></td>
                  <td>{f.conVenta ? soles(f.saldo) : 'Por definir'}</td>
                  <td className="tabla-acciones"><button type="button" className="boton" onClick={() => { setAviso(''); setFotos(f) }}>Cobrar</button></td>
                </tr>
              ))}
              {caja.ventas.map((v) => (
                <tr key={`v${v.id}`}>
                  <td><strong>{v.cliente}</strong><small className="tabla-nota">{v.codigo}</small></td>
                  <td>
                    {v.detalle}
                    {v.vence && <small className="tabla-nota">{v.vence < hoy ? 'Venció' : 'Vence'} el {dia(v.vence)}</small>}
                  </td>
                  <td>{soles(v.saldo)}{v.vence && v.vence < hoy && <> <span className="pastilla rojo">Vencida</span></>}</td>
                  <td className="tabla-acciones"><button type="button" className="boton" onClick={() => abrirVenta(v)}>Cobrar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pagina-barra">
        <h3 className="bloque-titulo">{fecha === hoy ? 'Cobrado hoy' : `Cobrado el ${dia(fecha)}`}</h3>
        <label className="campo">
          <input type="date" aria-label="Ver otro día" max={hoy} value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        </label>
      </div>

      <div className="caja-resumen">
        <div className="caja-total"><small>Total</small><strong>{soles(caja.total)}</strong></div>
        {caja.metodos.map((m) => (
          <div key={m.metodo}><small>{metodos.nombre(m.metodo)} · {cuantas(m.cantidad, 'cobro', 'cobros')}</small><strong>{soles(m.total)}</strong></div>
        ))}
      </div>

      {!caja.pagos.length && <p className="modulo-estado">No hay cobros este día.</p>}
      {caja.pagos.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Hora</th><th>Cliente</th><th>Concepto</th><th>Método</th><th className="monto">Monto</th><th>Comprobante</th></tr></thead>
            <tbody>
              {caja.pagos.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.creadoEn).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })}</td>
                  <td><strong>{p.cliente}</strong><small className="tabla-nota">{p.codigo}</small></td>
                  <td>{p.concepto || 'Pago'}</td>
                  <td>{metodos.nombre(p.metodo)}</td>
                  <td className="monto"><strong>{soles(p.monto)}</strong></td>
                  <td className="caja-comprobante"><button type="button" className="enlace boleta-enlace" onClick={() => setBoleta({ id: p.id })}><Icono nombre="archivo" tamano={14} /> {p.numero || 'Constancia'}</button>{p.estadoSunat && <small className="tabla-nota"><EstadoSunat estado={p.estadoSunat} corto /></small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Cierres lista={caja.cierres} />

      {fotos && (
        <Cobrar token={token} galeria={fotos} elegidas={fotos.elegidas} onCerrar={() => setFotos(null)}
          onCobrar={async (datos) => {
            await avanzar(token, fotos.id, 'cobrar', datos)
            cobrado(fotos.cliente, datos.total)
          }} />
      )}
      {boleta && <Boleta token={token} pagoId={boleta.id} titulo={boleta.titulo} onCerrar={() => setBoleta(null)} />}
      {venta && (
        <CobrarForm token={token} venta={venta} pagos={venta.pagos || []} onClose={() => setVenta(null)}
          onCobrar={async (id, datos) => {
            const actualizada = await cobrarVenta(token, id, datos)
            cobrado(venta.cliente, datos.monto)
            const nuevo = (actualizada?.pagos || []).reduce((m, x) => (Number(x.id) > Number(m?.id || 0) ? x : m), null)
            if (nuevo) setBoleta({ id: nuevo.id, titulo: 'Cobro registrado' })
          }} />
      )}
    </div>
  )
}
