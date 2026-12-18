import { useEffect, useState } from 'react'
import Aviso from './Aviso.jsx'
import Icono from './Icono.jsx'
import { conToken, pedir } from '../api.js'
import { CAPTURA_FIJA, listarMetodos } from './MetodoPago.jsx'

const VACIO = { codigo: '', nombre: '', pideComprobante: true, activo: true }

/** TIPOS DE PAGO — los que salen al vender y al cobrar. */
export default function TiposPago({ token }) {
  const [lista, setLista] = useState(null)
  const [form, setForm] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [fallo, setFallo] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => { listarMetodos(token).then(setLista).catch((e) => { setLista([]); setFallo(e.message) }) }, [token])

  async function guardar(m, mensaje) {
    setOcupado(true)
    try {
      await pedir(`/api/metodos-pago${m.codigo ? `/${m.codigo}` : ''}`, {
        method: m.codigo ? 'PUT' : 'POST', headers: conToken(token),
        body: JSON.stringify({ nombre: m.nombre, pideComprobante: m.pideComprobante, activo: m.activo }),
      })
      setLista(await listarMetodos(token))
      setForm(null)
      setOk(mensaje)
    } catch (e) { setFallo(e.message) }
    setOcupado(false)
  }

  return (
    <>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />
      <div className="pagina-barra">
        <h3 className="bloque-titulo">Tipos de pago</h3>
        <button type="button" className="boton" onClick={() => setForm(VACIO)}>Nuevo tipo de pago</button>
      </div>
      {lista === null && <p className="modulo-estado">Cargando tipos de pago…</p>}
      {lista?.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Nombre</th><th>Foto del comprobante</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.codigo}>
                  <td><strong>{m.nombre}</strong></td>
                  <td>{CAPTURA_FIJA.includes(m.codigo) ? 'Obligatoria siempre' : m.pideComprobante ? 'Obligatoria' : 'No se pide'}</td>
                  <td><span className={`pastilla ${m.activo ? 'verde' : 'neutro'}`}>{m.activo ? 'Activo' : 'Desactivado'}</span></td>
                  <td className="tabla-acciones">
                    {m.codigo === 'EFECTIVO' ? <span className="tabla-nota">Fijo: lo usa la caja</span> : (
                      <>
                        <button type="button" className="enlace accion-icono" aria-label={`Editar ${m.nombre}`} title="Editar" onClick={() => setForm(m)}><Icono nombre="editar" tamano={17} /></button>
                        <button type="button" className="boton boton-secundario" disabled={ocupado}
                          onClick={() => guardar({ ...m, activo: !m.activo }, m.activo ? `${m.nombre} ya no saldrá en las ventas.` : `${m.nombre} ya sale en las ventas.`)}>
                          {m.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form && (
        <div className="notificacion-fondo">
          <form className="confirmacion-modal" role="dialog" aria-modal="true" aria-label="Tipo de pago"
            onSubmit={(e) => { e.preventDefault(); guardar(form, 'Tipo de pago guardado.') }}>
            <div className="confirmacion-modal-cabecera">
              <h3>{form.codigo ? 'Editar tipo de pago' : 'Nuevo tipo de pago'}</h3>
              <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setForm(null)}>×</button>
            </div>
            <div className="modal-cuerpo">
            <label className="campo"><span>Nombre *</span>
              <input autoFocus required maxLength={40} placeholder="Depósito BCP" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label>
            <label className="tipo-pago-foto">
              <input type="checkbox" checked={CAPTURA_FIJA.includes(form.codigo) || form.pideComprobante} disabled={CAPTURA_FIJA.includes(form.codigo)}
                onChange={(e) => setForm({ ...form, pideComprobante: e.target.checked })} />
              {CAPTURA_FIJA.includes(form.codigo) ? 'La captura es obligatoria siempre en Yape y Plin' : 'Pedir la foto del comprobante'}
            </label>
            </div>
            <div className="confirmacion-modal-acciones">
              <button type="button" className="boton boton-secundario" onClick={() => setForm(null)}>Cancelar</button>
              <button className="boton" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
