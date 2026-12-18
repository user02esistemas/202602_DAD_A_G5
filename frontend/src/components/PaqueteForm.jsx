import { useState } from 'react'
import Icono from './Icono.jsx'
import PlanCuotas from './PlanCuotas.jsx'
import { crearCatalogo } from '../api.js'

const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`

/**
 * Formulario del PAQUETE, en cuatro bloques y en orden:
 *   1 Datos · 2 Qué incluye (servicios y productos que ya existen, o uno nuevo
 *   creado aquí mismo) · 3 Precio y fotos · 4 Cuotas.
 * Sólo lo necesario: lo demás es opcional y está marcado así.
 */
export default function PaqueteForm({ token, form, setForm, opciones, setOpciones, set, onFallo }) {
  const [agregando, setAgregando] = useState(null)   // null | 'SERVICIO' | 'PRODUCTO'
  const [buscar, setBuscar] = useState('')
  const [nuevo, setNuevo] = useState(null)            // { nombre, precio } al crear uno nuevo
  const [creando, setCreando] = useState(false)

  const listaDe = (tipo) => (tipo === 'PRODUCTO' ? opciones.productos : opciones.servicios)
  const datoDe = (c) => listaDe(c.tipo).find((x) => Number(x.id) === Number(c.id))
  const componentes = form.componentes || []
  const suma = componentes.reduce((t, c) => t + Number(datoDe(c)?.precio || 0) * (Number(c.cantidad) || 1), 0)

  // el precio sigue a la suma mientras nadie lo haya cambiado a mano
  const poner = (lista) => {
    const siguiendo = form.precio === '' || form.precio == null || Number(form.precio) === Number(suma.toFixed(2))
    const nuevaSuma = lista.reduce((t, c) => t + Number(datoDe(c)?.precio || 0) * (Number(c.cantidad) || 1), 0)
    setForm({ ...form, componentes: lista, precio: siguiendo ? nuevaSuma.toFixed(2) : form.precio })
  }
  const yaEsta = (tipo, id) => componentes.some((c) => c.tipo === tipo && Number(c.id) === Number(id))
  const agregar = (tipo, id) => {
    if (!yaEsta(tipo, id)) poner([...componentes, { tipo, id: Number(id), cantidad: 1 }])
    setAgregando(null); setBuscar(''); setNuevo(null)
  }
  const crear = async () => {
    if (!nuevo?.nombre?.trim()) { onFallo('Escribe el nombre.'); return }
    if (nuevo.precio === '' || !(Number(nuevo.precio) >= 0)) { onFallo('Escribe el precio (puede ser 0).'); return }
    setCreando(true)
    try {
      const coleccion = agregando === 'PRODUCTO' ? 'productos' : 'servicios'
      const item = await crearCatalogo(token, coleccion, { nombre: nuevo.nombre.trim(), descripcion: null, precio: String(nuevo.precio), imagenes: [] })
      setOpciones((o) => ({ ...o, [coleccion]: [item, ...o[coleccion]] }))
      const lista = [...componentes, { tipo: agregando, id: Number(item.id), cantidad: 1 }]
      const nuevaSuma = suma + Number(item.precio || 0)
      const siguiendo = form.precio === '' || form.precio == null || Number(form.precio) === Number(suma.toFixed(2))
      setForm({ ...form, componentes: lista, precio: siguiendo ? nuevaSuma.toFixed(2) : form.precio })
      setAgregando(null); setBuscar(''); setNuevo(null)
    } catch (e) { onFallo(e.message) }
    setCreando(false)
  }

  const candidatos = agregando
    ? listaDe(agregando).filter((x) => !yaEsta(agregando, x.id) && x.nombre.toLowerCase().includes(buscar.trim().toLowerCase()))
    : []
  const sugeridas = form.fotos ? Number(form.fotos) * 3 : ''

  return (
    <div className="paquete-form">
      <section className="paquete-bloque">
        <h4><span>1</span> Datos del paquete</h4>
        <label className="campo"><span>Nombre *</span>
          <input value={form.nombre || ''} onChange={set('nombre')} placeholder="Ej.: Quinceañera, Familiar, Graduación" required /></label>
        <label className="campo"><span>Descripción <em>(opcional)</em></span>
          <input value={form.descripcion || ''} onChange={set('descripcion')} placeholder="Lo que verá el cliente al elegirlo" /></label>
      </section>

      <section className="paquete-bloque">
        <h4><span>2</span> ¿Qué incluye?</h4>
        {!componentes.length && <p className="paquete-vacio">Todavía no tiene nada. Agrega al menos un servicio (la sesión de fotos).</p>}
        <ul className="paquete-items">
          {componentes.map((c, i) => {
            const d = datoDe(c)
            const producto = c.tipo === 'PRODUCTO'
            return (
              <li key={`${c.tipo}-${c.id}-${i}`}>
                <span className={'paquete-tipo ' + (producto ? 'producto' : 'servicio')}>{producto ? 'Producto' : 'Servicio'}</span>
                <span className="paquete-item-nombre">{d?.nombre || 'Sin nombre'}<small>{soles(d?.precio)}{producto ? ' c/u' : ''}</small></span>
                <span className="paquete-cantidad" aria-label="Cantidad">
                  <button type="button" onClick={() => poner(componentes.map((x, j) => (j === i ? { ...x, cantidad: Math.max(1, (Number(x.cantidad) || 1) - 1) } : x)))} aria-label="Menos">−</button>
                  <b>{c.cantidad || 1}</b>
                  <button type="button" onClick={() => poner(componentes.map((x, j) => (j === i ? { ...x, cantidad: (Number(x.cantidad) || 1) + 1 } : x)))} aria-label="Más">+</button>
                </span>
                <button type="button" className="paquete-quitar" aria-label={`Quitar ${d?.nombre || ''}`} onClick={() => poner(componentes.filter((_, j) => j !== i))}>
                  <Icono nombre="eliminar" tamano={16} /></button>
              </li>
            )
          })}
        </ul>
        {componentes.some((c) => c.tipo === 'PRODUCTO') && <p className="campo-ayuda">Los productos se entregan a cada persona: en la venta se multiplican por el número de integrantes.</p>}

        {!agregando ? (
          <div className="paquete-agregar">
            <button type="button" className="boton boton-secundario" onClick={() => setAgregando('SERVICIO')}><Icono nombre="mas" tamano={16} /> Servicio</button>
            <button type="button" className="boton boton-secundario" onClick={() => setAgregando('PRODUCTO')}><Icono nombre="mas" tamano={16} /> Producto</button>
          </div>
        ) : (
          <div className="paquete-selector">
            <header>
              <strong>Agregar {agregando === 'PRODUCTO' ? 'un producto' : 'un servicio'}</strong>
              <button type="button" className="enlace" onClick={() => { setAgregando(null); setBuscar(''); setNuevo(null) }}>Cerrar</button>
            </header>
            {!nuevo ? (
              <>
                <input className="buscar" autoFocus placeholder="Buscar…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
                <div className="paquete-opciones">
                  {candidatos.map((x) => (
                    <button key={x.id} type="button" onClick={() => agregar(agregando, x.id)}>
                      <span>{x.nombre}</span><small>{soles(x.precio)}</small>
                    </button>
                  ))}
                  {!candidatos.length && <p className="campo-ayuda">No hay {agregando === 'PRODUCTO' ? 'productos' : 'servicios'} con ese nombre.</p>}
                </div>
                <button type="button" className="boton boton-chico" onClick={() => setNuevo({ nombre: buscar.trim(), precio: '' })}>
                  <Icono nombre="mas" tamano={15} /> Crear {agregando === 'PRODUCTO' ? 'un producto' : 'un servicio'} nuevo</button>
              </>
            ) : (
              <div className="paquete-nuevo">
                <label className="campo"><span>Nombre *</span>
                  <input autoFocus value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                    placeholder={agregando === 'PRODUCTO' ? 'Ej.: Cuadro 30 × 40' : 'Ej.: Sesión en playa'} /></label>
                <label className="campo"><span>Precio (S/) *</span>
                  <input type="number" min="0" step="0.01" value={nuevo.precio} onChange={(e) => setNuevo({ ...nuevo, precio: e.target.value })} /></label>
                <div className="paquete-nuevo-botones">
                  <button type="button" className="boton" disabled={creando} onClick={crear}>{creando ? 'Creando…' : 'Crear y agregar'}</button>
                  <button type="button" className="boton boton-secundario" onClick={() => setNuevo(null)}>Volver a la lista</button>
                </div>
                <small className="campo-ayuda">Queda guardado también en la pestaña {agregando === 'PRODUCTO' ? 'Productos' : 'Servicios'}.</small>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="paquete-bloque">
        <h4><span>3</span> Precio, horas y fotos</h4>
        <div className="paquete-rejilla">
          <label className="campo"><span>Precio para una persona (S/) *</span>
            <input type="number" min="0" step="0.01" value={form.precio ?? ''} onChange={set('precio')} required />
            <small className="campo-ayuda">Lo incluido suma {soles(suma)}.{Number(form.precio) !== Number(suma.toFixed(2)) && suma > 0 && <> <button type="button" className="enlace" onClick={() => setForm({ ...form, precio: suma.toFixed(2) })}>Usar la suma</button></>}</small></label>
          <label className="campo"><span>Horas de cada sesión *</span>
            <input type="number" min="0.5" max="24" step="0.5" value={form.horas ?? 1} onChange={set('horas')} required />
            <small className="campo-ayuda">Al vender, la hora de fin se calcula sola.</small></label>
          <label className="campo"><span>Fotos que elige el cliente <em>(opcional)</em></span>
            <input type="number" min="1" step="1" placeholder="Vacío: las que quiera" value={form.fotos ?? ''} onChange={set('fotos')} /></label>
          <label className="campo"><span>Fotos a tomar <em>(aprox.)</em></span>
            <input type="number" min="1" step="1" placeholder={sugeridas ? `Sugerido: ${sugeridas}` : 'Ej.: 60'} value={form.fotosTomar ?? ''} onChange={set('fotosTomar')} />
            {sugeridas && !form.fotosTomar && <small className="campo-ayuda"><button type="button" className="enlace" onClick={() => setForm({ ...form, fotosTomar: String(sugeridas) })}>Usar {sugeridas}</button> (3 por cada foto que elige)</small>}</label>
        </div>
      </section>

      <section className="paquete-bloque">
        <h4><span>4</span> Cuotas</h4>
        <PlanCuotas plan={form.cuotas} precio={form.precio} onChange={(cuotas) => setForm({ ...form, cuotas })} />
      </section>
    </div>
  )
}
