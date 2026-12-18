import Aviso, { preguntar } from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import {
  agregarCobro,
  agregarLinea,
  catalogoTrabajos,
  crearTrabajo,
  editarTrabajo,
  eliminarCobro,
  eliminarLinea,
  eliminarTrabajo,
  listarClientes,
  listarTrabajos,
} from '../../api.js'

/**
 * Módulo TRABAJOS — contratos, conceptos facturados y COBRO.
 *
 * Dos vistas según el rol, decididas por PERMISOS:
 *
 *  · `ventas.gestionar` (vendedor y administrador) → todo: precios
 *    congelados al firmar, líneas, cobros y saldos.
 *  · el resto con `fotos.ver` (camarógrafo y cliente) → sólo el resumen.
 *    La API ya les devuelve un JSON sin dinero, así que aquí no hay
 *    nada que ocultar: las columnas de dinero ni siquiera se piden.
 */

const hoy = () => new Date().toISOString().slice(0, 10)
const soles = (v) => `S/ ${Number(v || 0).toFixed(2)}`
const numero = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

const ESTADOS = [
  ['BORRADOR', 'Borrador'],
  ['FIRMADO', 'Firmado'],
  ['EN_EDICION', 'En edición'],
  ['ENTREGADO', 'Entregado'],
  ['CANCELADO', 'Cancelado'],
]
const ETIQUETA_ESTADO = Object.fromEntries(ESTADOS)

const TIPOS_LINEA = [
  ['PROMOCION', 'Promoción'],
  ['PAQUETE', 'Paquete escolar'],
  ['PIEZA', 'Pieza de evento'],
  ['PRODUCTO', 'Producto'],
  ['IMPRESION', 'Impresión (escala por tramos)'],
  ['OTRO', 'Otro concepto'],
]

const METODOS = [
  ['EFECTIVO', 'Efectivo'],
  ['YAPE', 'Yape'],
  ['PLIN', 'PLIN'],
  ['TRANSFERENCIA', 'Transferencia'],
  ['TARJETA', 'Tarjeta'],
]

const VACIO = {
  clienteId: '',
  concepto: '',
  promocionId: '',
  fechaFirma: hoy(),
  precioUnitario: '',
  cantidad: '',
  estado: 'FIRMADO',
  notas: '',
}

export default function Trabajos({ sesion, permisos }) {
  const token = sesion?.token
  const conDinero = (permisos || []).includes('ventas.gestionar')
  const puedeCobrar = (permisos || []).includes('pedidos.gestionar')

  const [lista, setLista] = useState(null)     // null = cargando
  const [recarga, setRecarga] = useState(0)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')

  const [detalle, setDetalle] = useState(null)  // trabajo abierto (sólo dinero)
  const [nuevo, setNuevo] = useState(null)
  const [clientes, setClientes] = useState([])
  const [cat, setCat] = useState(null)

  const [linea, setLinea] = useState({
    tipo: 'PIEZA', referenciaId: '', cantidad: '', descripcion: '', precioUnitario: '',
  })
  const [cobro, setCobro] = useState({
    fecha: hoy(), monto: '', metodo: 'EFECTIVO', concepto: 'Adelanto', notas: '',
  })

  // búsqueda con 300 ms de espera
  useEffect(() => {
    const t = setTimeout(() => setTexto(busqueda.trim()), 300)
    return () => clearTimeout(t)
  }, [busqueda])

  useEffect(() => {
    let vivo = true
    listarTrabajos(token, { buscar: texto, estado: estadoFiltro })
      .then((d) => { if (vivo) { setLista(d); setError('') } })
      .catch((e) => { if (vivo) { setLista([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, texto, estadoFiltro, recarga])

  // el catálogo de líneas y los clientes sólo los pide quien ve dinero
  useEffect(() => {
    if (!conDinero) return undefined
    let vivo = true
    Promise.all([catalogoTrabajos(token), listarClientes(token)])
      .then(([c, cl]) => {
        if (!vivo) return
        setCat(c)
        setClientes(Array.isArray(cl) ? cl : [])
      })
      .catch((e) => vivo && setError(e.message))
    return () => { vivo = false }
  }, [token, conDinero])

  const recargar = () => setRecarga((n) => n + 1)
  const limpiar = () => { setError(''); setAviso('') }

  // ── apertura ──────────────────────────────────────────
  function abrirNuevo() {
    limpiar()
    setDetalle(null)
    setNuevo({ ...VACIO })
  }

  function abrir(t) {
    limpiar()
    setDetalle(t)
    setNuevo(null)
    setLinea({ tipo: 'PIEZA', referenciaId: '', cantidad: '', descripcion: '', precioUnitario: '' })
    setCobro({ fecha: hoy(), monto: '', metodo: 'EFECTIVO', concepto: 'Adelanto', notas: '' })
  }

  function cerrar() {
    limpiar()
    setDetalle(null)
    setNuevo(null)
    recargar()
  }

  // ── alta / edición ────────────────────────────────────
  async function guardarNuevo(e) {
    e.preventDefault()
    limpiar()
    if (!nuevo.clienteId) { setError('Debes elegir un cliente'); return }
    if (!nuevo.concepto.trim()) { setError('El concepto es obligatorio'); return }
    if (!nuevo.promocionId && nuevo.precioUnitario === '') {
      setError('Elige una promoción o escribe el precio unitario'); return
    }
    try {
      const t = await crearTrabajo(token, {
        clienteId: Number(nuevo.clienteId),
        concepto: nuevo.concepto.trim(),
        promocionId: numero(nuevo.promocionId),
        fechaFirma: nuevo.fechaFirma,
        precioUnitario: numero(nuevo.precioUnitario),
        cantidad: Number(nuevo.cantidad || 0),
        estado: nuevo.estado,
        notas: nuevo.notas.trim() || null,
      })
      setNuevo(null)
      setDetalle(t)
      setLinea({ tipo: 'PIEZA', referenciaId: '', cantidad: '', descripcion: '', precioUnitario: '' })
      setCobro({ fecha: hoy(), monto: '', metodo: 'EFECTIVO', concepto: 'Adelanto', notas: '' })
      setAviso(`Trabajo ${t.numero} creado`)
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function guardarEdicion() {
    limpiar()
    try {
      const t = await editarTrabajo(token, detalle.id, {
        clienteId: numero(detalle.clienteId),
        concepto: detalle.concepto,
        promocionId: numero(detalle.promocionId),
        fechaFirma: detalle.fechaFirma,
        precioUnitario: numero(detalle.precioUnitario),
        cantidad: Number(detalle.cantidad || 0),
        estado: detalle.estado,
        notas: detalle.notas,
      })
      setDetalle(t)
      setAviso('Trabajo guardado')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function borrarTrabajo() {
    if (!await preguntar(`¿Eliminar el trabajo ${detalle.numero}?`)) return
    limpiar()
    try {
      await eliminarTrabajo(token, detalle.id)
      setDetalle(null)
      setAviso('Trabajo eliminado')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── líneas ────────────────────────────────────────────
  async function anadirLinea(e) {
    e.preventDefault()
    limpiar()
    if (linea.tipo !== 'OTRO' && !linea.referenciaId) {
      setError('Elige el concepto a facturar'); return
    }
    if (!linea.cantidad || Number(linea.cantidad) < 1) {
      setError('La cantidad debe ser al menos 1'); return
    }
    try {
      const t = await agregarLinea(token, detalle.id, {
        tipo: linea.tipo,
        referenciaId: numero(linea.referenciaId),
        descripcion: linea.descripcion.trim() || null,
        cantidad: Number(linea.cantidad),
        precioUnitario: numero(linea.precioUnitario),
      })
      setDetalle(t)
      setAviso('Línea añadida')
      setLinea({ tipo: 'PIEZA', referenciaId: '', cantidad: '', descripcion: '', precioUnitario: '' })
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function quitarLinea(l) {
    if (!await preguntar(`¿Quitar «${l.descripcion}» del trabajo?`)) return
    limpiar()
    try {
      const t = await eliminarLinea(token, detalle.id, l.id)
      setDetalle(t)
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── cobros ────────────────────────────────────────────
  async function anadirCobro(e) {
    e.preventDefault()
    limpiar()
    if (!cobro.monto || Number(cobro.monto) <= 0) {
      setError('El monto del cobro debe ser mayor que cero'); return
    }
    try {
      const t = await agregarCobro(token, detalle.id, {
        fecha: cobro.fecha,
        monto: Number(cobro.monto),
        metodo: cobro.metodo,
        concepto: cobro.concepto.trim() || null,
        notas: cobro.notas.trim() || null,
      })
      setDetalle(t)
      setAviso('Cobro registrado')
      setCobro({ fecha: hoy(), monto: '', metodo: 'EFECTIVO', concepto: 'Pago', notas: '' })
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function quitarCobro(c) {
    if (!await preguntar(`¿Anular el cobro de ${soles(c.monto)} del ${c.fecha}?`)) return
    limpiar()
    try {
      const t = await eliminarCobro(token, detalle.id, c.id)
      setDetalle(t)
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── opciones de los selectores de línea ───────────────
  const opcionesLinea = () => {
    const c = cat || {}
    switch (linea.tipo) {
      case 'PROMOCION': return c.promociones || []
      case 'PAQUETE': return c.paquetes || []
      case 'PIEZA': return c.piezas || []
      case 'PRODUCTO': return c.productos || []
      case 'IMPRESION': return (c.tamanos || []).map((t) => ({
        id: t.id, nombre: `${t.tamanio} (${t.unidad === 'DOCENA' ? 'por docena' : 'por foto'})`,
      }))
      default: return []
    }
  }

  const etiqueta = (o) => (o.precio !== undefined ? `${o.nombre} · ${soles(o.precio)}` : o.nombre)

  // ══════════════════════════════════════════════════════
  //  VISTA 1 · camarógrafo y cliente: SÓLO resumen
  // ══════════════════════════════════════════════════════
  if (!conDinero) {
    return (
      <div className="pagina">
        <Aviso texto={error} onCerrar={() => setError('')} />
        <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
        <div className="pagina-barra">
          <input
            className="buscar"
            type="search"
            placeholder="Buscar trabajo por número, cliente o concepto…"
            aria-label="Buscar trabajo"
            data-campo="buscar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <select
            className="selector"
            aria-label="Filtrar por estado"
            data-campo="filtro-estado"
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value)}
          >
            <option value="">Todos los estados</option>
            {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>


        <p className="campo-ayuda">
          Aquí sólo se ve el estado de cada trabajo: los importes y los cobros
          los lleva la oficina.
        </p>

        {lista === null && <p className="modulo-estado">Cargando trabajos…</p>}

        {lista && lista.length === 0 && (
          <p className="modulo-estado">Ningún trabajo coincide con la búsqueda.</p>
        )}

        {lista && lista.length > 0 && (
          <div className="tabla-envoltura">
            <table className="tabla" data-tabla="trabajos">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Cliente</th>
                  <th>Concepto</th>
                  <th>Fecha de firma</th>
                  <th>Alumnos / fotos</th>
                  <th>Estado</th>
                  <th>Notas</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((t) => (
                  <tr key={t.id} data-trabajo={t.id}>
                    <td><strong>{t.numero}</strong></td>
                    <td>{t.cliente}</td>
                    <td>{t.concepto}</td>
                    <td>{t.fechaFirma}</td>
                    <td>{t.cantidad}</td>
                    <td>
                      <span className={'pastilla ' + pastilla(t.estado)}>
                        {ETIQUETA_ESTADO[t.estado] || t.estado}
                      </span>
                    </td>
                    <td className="tabla-nota">{t.notas || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  // ══════════════════════════════════════════════════════
  //  VISTA 2 · vendedor y administrador: todo
  // ══════════════════════════════════════════════════════
  return (
    <div className="pagina">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      <div className="pagina-barra">
        <input
          className="buscar"
          type="search"
          placeholder="Buscar trabajo por número, cliente o concepto…"
          aria-label="Buscar trabajo"
          data-campo="buscar"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />

        <select
          className="selector"
          aria-label="Filtrar por estado"
          data-campo="filtro-estado"
          value={estadoFiltro}
          onChange={(e) => setEstadoFiltro(e.target.value)}
        >
          <option value="">Todos los estados</option>
          {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>

        {!detalle && !nuevo && (
          <button type="button" className="boton" data-campo="nuevo" onClick={abrirNuevo}>
            Nuevo trabajo
          </button>
        )}
      </div>


      {/* ── alta ── */}
      {nuevo && (
        <form className="formulario" onSubmit={guardarNuevo} data-form="nuevo">
          <div className="formulario-titulo">
            <h3>Nuevo trabajo</h3>
            <button type="button" className="enlace" onClick={() => { setNuevo(null); limpiar() }}>
              Cancelar
            </button>
          </div>

          <div className="formulario-rejilla">
            <label className="campo">
              <span>Cliente *</span>
              <select
                className="selector"
                data-campo="cliente"
                value={nuevo.clienteId}
                onChange={(e) => setNuevo({ ...nuevo, clienteId: e.target.value })}
                required
              >
                <option value="">Elige un cliente…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>

            <label className="campo">
              <span>Concepto *</span>
              <input
                data-campo="concepto"
                value={nuevo.concepto}
                onChange={(e) => setNuevo({ ...nuevo, concepto: e.target.value })}
                placeholder="Fotografía anual 2026"
                maxLength={150}
                required
              />
            </label>

            <label className="campo">
              <span>Promoción</span>
              <select
                className="selector"
                data-campo="promocion"
                value={nuevo.promocionId}
                onChange={(e) => setNuevo({ ...nuevo, promocionId: e.target.value })}
              >
                <option value="">— sin promoción (precio a mano) —</option>
                {(cat?.promociones || []).map((m) => (
                  <option key={m.id} value={m.id}>{m.nombre}</option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>Fecha de firma *</span>
              <input
                type="date"
                data-campo="fechaFirma"
                value={nuevo.fechaFirma}
                onChange={(e) => setNuevo({ ...nuevo, fechaFirma: e.target.value })}
                required
              />
            </label>

            {!nuevo.promocionId && (
              <label className="campo">
                <span>Precio unitario (S/)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  data-campo="precioUnitario"
                  value={nuevo.precioUnitario}
                  onChange={(e) => setNuevo({ ...nuevo, precioUnitario: e.target.value })}
                />
              </label>
            )}

            <label className="campo">
              <span>Alumnos / fotos</span>
              <input
                type="number"
                min="0"
                data-campo="cantidad"
                value={nuevo.cantidad}
                onChange={(e) => setNuevo({ ...nuevo, cantidad: e.target.value })}
              />
            </label>

            <label className="campo">
              <span>Estado</span>
              <select
                className="selector"
                data-campo="estado"
                value={nuevo.estado}
                onChange={(e) => setNuevo({ ...nuevo, estado: e.target.value })}
              >
                {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          </div>

          <label className="campo">
            <span>Notas</span>
            <textarea
              data-campo="notas"
              rows={2}
              value={nuevo.notas}
              onChange={(e) => setNuevo({ ...nuevo, notas: e.target.value })}
            />
          </label>

          <p className="campo-ayuda">
            Con promoción el precio lo calcula el sistema con la FECHA DE FIRMA y
            ahí queda congelado: julio S/110 · agosto S/115 · setiembre S/120…
          </p>

          <div className="formulario-pie">
            <button type="submit" className="boton">Crear trabajo</button>
            <button
              type="button"
              className="boton boton-secundario"
              onClick={() => { setNuevo(null); limpiar() }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* ── detalle ── */}
      {detalle && !nuevo && (
        <div className="formulario" data-detalle={detalle.id}>
          <div className="formulario-titulo">
            <h3>{detalle.numero} · {detalle.cliente}</h3>
            <button type="button" className="enlace" onClick={cerrar}>Volver</button>
          </div>

          <div className="formulario-rejilla">
            <label className="campo">
              <span>Cliente</span>
              <select
                className="selector"
                data-campo="cliente"
                value={detalle.clienteId}
                onChange={(e) => setDetalle({ ...detalle, clienteId: Number(e.target.value) })}
              >
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>

            <label className="campo">
              <span>Concepto</span>
              <input
                data-campo="concepto"
                value={detalle.concepto}
                onChange={(e) => setDetalle({ ...detalle, concepto: e.target.value })}
                maxLength={150}
              />
            </label>

            <label className="campo">
              <span>Fecha de firma</span>
              <input
                type="date"
                data-campo="fechaFirma"
                value={detalle.fechaFirma}
                onChange={(e) => setDetalle({ ...detalle, fechaFirma: e.target.value })}
              />
            </label>

            <label className="campo">
              <span>Alumnos / fotos</span>
              <input
                type="number"
                min="0"
                data-campo="cantidad"
                value={detalle.cantidad}
                onChange={(e) => setDetalle({ ...detalle, cantidad: e.target.value })}
              />
            </label>

            <label className="campo">
              <span>Estado</span>
              <select
                className="selector"
                data-campo="estado"
                value={detalle.estado}
                onChange={(e) => setDetalle({ ...detalle, estado: e.target.value })}
              >
                {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>

            <div className="campo">
              <span>Precio unitario (congelado)</span>
              <p className="campo-solo-lectura" data-campo="precio-unitario">
                {soles(detalle.precioUnitario)}
                {detalle.promocion ? ` · ${detalle.promocion}` : ' · precio acordado'}
              </p>
            </div>
          </div>

          <label className="campo">
            <span>Notas</span>
            <textarea
              data-campo="notas"
              rows={2}
              value={detalle.notas || ''}
              onChange={(e) => setDetalle({ ...detalle, notas: e.target.value })}
            />
          </label>

          <div className="formulario-pie">
            <button type="button" className="boton" data-campo="guardar" onClick={guardarEdicion}>
              Guardar cambios
            </button>
            {detalle.estado === 'BORRADOR' && (
              <button type="button" className="boton boton-secundario" onClick={borrarTrabajo}>
                Eliminar
              </button>
            )}
          </div>

          {/* ── conceptos facturados ── */}
          <h4 className="subtitulo">Conceptos facturados</h4>
          {detalle.lineas.length === 0 && (
            <p className="campo-ayuda">Sólo la promoción; aún no se han añadido conceptos.</p>
          )}
          {detalle.lineas.length > 0 && (
            <div className="tabla-envoltura">
              <table className="tabla" data-tabla="lineas">
                <thead>
                  <tr>
                    <th>Concepto</th>
                    <th>Cantidad</th>
                    <th>P. unitario</th>
                    <th>Subtotal</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {detalle.lineas.map((l) => (
                    <tr key={l.id} data-linea={l.id}>
                      <td>
                        <span className="pastilla plata">{l.tipo}</span> {l.descripcion}
                      </td>
                      <td>{l.cantidad}</td>
                      <td>{soles(l.precioUnitario)}</td>
                      <td><strong>{soles(l.subtotal)}</strong></td>
                      <td className="tabla-acciones">
                        <button type="button" className="enlace peligro" onClick={() => quitarLinea(l)}>
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form className="fila-linea" data-form="linea" onSubmit={anadirLinea}>
            <select
              className="selector"
              aria-label="Tipo de concepto"
              data-campo="linea-tipo"
              value={linea.tipo}
              onChange={(e) => setLinea({ ...linea, tipo: e.target.value, referenciaId: '' })}
            >
              {TIPOS_LINEA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>

            {linea.tipo === 'OTRO' ? (
              <>
                <input
                  placeholder="Descripción"
                  data-campo="linea-descripcion"
                  value={linea.descripcion}
                  onChange={(e) => setLinea({ ...linea, descripcion: e.target.value })}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Precio S/"
                  data-campo="linea-precio"
                  value={linea.precioUnitario}
                  onChange={(e) => setLinea({ ...linea, precioUnitario: e.target.value })}
                />
              </>
            ) : (
              <select
                className="selector"
                aria-label="Concepto del catálogo"
                data-campo="linea-referencia"
                value={linea.referenciaId}
                onChange={(e) => setLinea({ ...linea, referenciaId: e.target.value })}
              >
                <option value="">Elige…</option>
                {opcionesLinea().map((o) => (
                  <option key={o.id} value={o.id}>{etiqueta(o)}</option>
                ))}
              </select>
            )}

            <input
              type="number"
              min="1"
              placeholder={linea.tipo === 'IMPRESION' ? 'Fotos' : 'Cant.'}
              aria-label="Cantidad"
              data-campo="linea-cantidad"
              value={linea.cantidad}
              onChange={(e) => setLinea({ ...linea, cantidad: e.target.value })}
            />

            <button type="submit" className="boton boton-secundario" data-campo="linea-guardar">
              Añadir
            </button>
          </form>

          {linea.tipo === 'IMPRESION' && (
            <p className="campo-ayuda">
              El precio del TRAMO se aplica a TODAS las fotos: 10x15 1-12 → S/7 ·
              13-49 → S/5 · 50 o más → S/3 (40 fotos = S/200).
            </p>
          )}

          {/* ── cobros ── */}
          <h4 className="subtitulo">Cobros</h4>
          {detalle.cobros.length === 0 && (
            <p className="campo-ayuda">Sin cobros registrados todavía.</p>
          )}
          {detalle.cobros.length > 0 && (
            <div className="tabla-envoltura">
              <table className="tabla" data-tabla="cobros">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Concepto</th>
                    <th>Método</th>
                    <th>Monto</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {detalle.cobros.map((c) => (
                    <tr key={c.id} data-cobro={c.id}>
                      <td>{c.fecha}</td>
                      <td>{c.concepto || '—'}</td>
                      <td>{c.metodo}</td>
                      <td><strong>{soles(c.monto)}</strong></td>
                      <td className="tabla-acciones">
                        <button type="button" className="enlace peligro" onClick={() => quitarCobro(c)}>
                          Anular
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {puedeCobrar && (
            <form className="fila-linea" data-form="cobro" onSubmit={anadirCobro}>
              <input
                type="date"
                aria-label="Fecha del cobro"
                data-campo="cobro-fecha"
                value={cobro.fecha}
                onChange={(e) => setCobro({ ...cobro, fecha: e.target.value })}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Monto S/"
                aria-label="Monto"
                data-campo="cobro-monto"
                value={cobro.monto}
                onChange={(e) => setCobro({ ...cobro, monto: e.target.value })}
              />
              <select
                className="selector"
                aria-label="Método de pago"
                data-campo="cobro-metodo"
                value={cobro.metodo}
                onChange={(e) => setCobro({ ...cobro, metodo: e.target.value })}
              >
                {METODOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <input
                placeholder="Concepto (Adelanto, Pago…)"
                aria-label="Concepto"
                data-campo="cobro-concepto"
                value={cobro.concepto}
                onChange={(e) => setCobro({ ...cobro, concepto: e.target.value })}
              />
              <button type="submit" className="boton boton-secundario" data-campo="cobro-guardar">
                Registrar
              </button>
            </form>
          )}

          {/* ── resumen del cobro ── */}
          <div className="resumen-cobro" data-resumen="cobro">
            <div>
              <small>Precio × cantidad</small>
              <strong>{soles(detalle.subtotal)}</strong>
            </div>
            <div>
              <small>Conceptos extra</small>
              <strong>{soles(Number(detalle.total) - Number(detalle.subtotal))}</strong>
            </div>
            <div>
              <small>Total del trabajo</small>
              <strong data-resumen="total">{soles(detalle.total)}</strong>
            </div>
            <div>
              <small>Adelanto sugerido</small>
              <strong>{soles(detalle.adelantoSugerido)}</strong>
            </div>
            <div>
              <small>Cobrado</small>
              <strong>{soles(detalle.cobrado)}</strong>
            </div>
            <div className="resumen-saldo">
              <small>Saldo pendiente</small>
              <strong data-resumen="saldo">{soles(detalle.saldo)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* ── listado ── */}
      {!detalle && !nuevo && lista === null && (
        <p className="modulo-estado">Cargando trabajos…</p>
      )}

      {!detalle && !nuevo && lista && lista.length === 0 && (
        <p className="modulo-estado">
          {texto || estadoFiltro
            ? 'Ningún trabajo coincide con la búsqueda.'
            : 'Todavía no hay trabajos registrados.'}
        </p>
      )}

      {!detalle && !nuevo && lista && lista.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla" data-tabla="trabajos">
            <thead>
              <tr>
                <th>Número</th>
                <th>Cliente</th>
                <th>Concepto</th>
                <th>Firma</th>
                <th>Alumnos / fotos</th>
                <th>Total</th>
                <th>Cobrado</th>
                <th>Saldo</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <tr
                  key={t.id}
                  data-trabajo={t.id}
                  className="fila-clicable"
                  onClick={() => abrir(t)}
                >
                  <td><strong>{t.numero}</strong></td>
                  <td>{t.cliente}</td>
                  <td>{t.concepto}</td>
                  <td>{t.fechaFirma}</td>
                  <td>{t.cantidad}</td>
                  <td>{soles(t.total)}</td>
                  <td>{soles(t.cobrado)}</td>
                  <td>
                    <strong className={Number(t.saldo) > 0 ? 'deuda' : 'pagado'}>
                      {soles(t.saldo)}
                    </strong>
                  </td>
                  <td>
                    <span className={'pastilla ' + pastilla(t.estado)}>
                      {ETIQUETA_ESTADO[t.estado] || t.estado}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Color de la pastilla de estado (paleta oro/plata/negro del panel). */
function pastilla(estado) {
  switch (estado) {
    case 'BORRADOR': return 'plata'
    case 'FIRMADO': return 'dorado'
    case 'EN_EDICION': return 'plata'
    case 'ENTREGADO': return 'dorado'
    default: return 'neutro'
  }
}
