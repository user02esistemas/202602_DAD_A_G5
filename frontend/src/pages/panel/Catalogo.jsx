import Aviso, { preguntar } from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import {
  obtenerCatalogo, obtenerProductos, obtenerModuloCatalogo, crearCatalogo, editarCatalogo, eliminarCatalogo,
  guardarTamano, eliminarTamano, calcularImpresion,
} from '../../api.js'
import Icono from '../../components/Icono.jsx'
import PlanCuotas from '../../components/PlanCuotas.jsx'
import PaqueteForm from '../../components/PaqueteForm.jsx'
import { cuandoPaga, leerPlan, repartir, revisarPlan } from '../../planPagos.js'

/**
 * Módulo CATÁLOGO — todos los precios del estudio.
 *
 *   · Paquetes escolares, promociones, piezas de evento y productos
 *   · Escalas de impresión con sus TRAMOS (10x15: 1-12 → S/7, 13-49 → S/5, 50+ → S/3)
 *   · Calculadora de impresión (el tramo se aplica a TODAS las fotos:
 *     8 fotos = S/56 · 30 = S/150 · 50 = S/150)
 *
 * Se abre desde el menú con `configuracion.gestionar`; el camarógrafo no lo
 * ve en el menú y, aunque lo llamara a mano, el servidor le contesta 403.
 */

const PESTANAS = [
  { id: 'paquetes', titulo: 'Paquetes' },
]

/** Las fotos guardadas de un producto o servicio. */
const fotosDe = (fila) => {
  const v = fila?.imagenes_json
  try { return Array.isArray(v) ? v : (JSON.parse(v || '[]') || []) } catch { return [] }
}

/** La primera foto, pequeña, al inicio de cada fila del catálogo. */
function Miniatura({ fila }) {
  const [primera] = fotosDe(fila)
  return primera ? <img className="catalogo-miniatura" src={primera} alt="" loading="lazy" />
    : <span className="catalogo-miniatura vacia" aria-hidden="true"><Icono nombre="imagen" tamano={18} /></span>
}

/** Reduce la foto en el navegador (máx. 1200 px, WEBP) antes de guardarla. */
const reducir = (archivo) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(archivo)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('El archivo no es una imagen válida')) }
  img.onload = () => {
    const escala = Math.min(1, 1200 / Math.max(img.width, img.height))
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.round(img.width * escala); lienzo.height = Math.round(img.height * escala)
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height)
    URL.revokeObjectURL(url)
    resolve(lienzo.toDataURL('image/webp', 0.82))
  }
  img.src = url
})

/** Fotos del paquete: una fila de miniaturas, la primera es la portada. */
function FotosPaquete({ imagenes, onCambio, onFallo }) {
  const subir = async (e) => {
    const archivos = [...(e.target.files || [])]
    e.target.value = ''
    try { onCambio([...imagenes, ...(await Promise.all(archivos.map(reducir)))]) } catch (err) { onFallo(err.message) }
  }
  return (
    <div className="paquete-fotos">
      <span className="paquete-fotos-titulo">Fotos del paquete <small>· la primera es la portada</small></span>
      <div className="paquete-fotos-fila">
        {imagenes.map((src, i) => (
          <figure key={i} className={i === 0 ? 'portada' : ''}>
            <img src={src} alt={`Foto ${i + 1}`} />
            {i > 0 && <button type="button" className="paquete-foto-portada" title="Usar de portada"
              onClick={() => onCambio([src, ...imagenes.filter((_, j) => j !== i)])}>★</button>}
            <button type="button" className="paquete-foto-quitar" aria-label={`Quitar foto ${i + 1}`}
              onClick={() => onCambio(imagenes.filter((_, j) => j !== i))}>×</button>
          </figure>
        ))}
        <label className="paquete-fotos-subir">
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={subir} />
          <Icono nombre="subir" tamano={20} /><span>{imagenes.length ? 'Agregar' : 'Subir fotos'}</span>
        </label>
      </div>
    </div>
  )
}

const soles = (v) => `S/ ${Number(v).toFixed(2)}`

const fechaCorta = (v) => {
  if (!v) return '—'
  const [a, m, d] = String(v).split('-')
  return `${d}/${m}/${a}`
}

/** Descripción de cada colección plana: campos del formulario y columnas. */
const FORMS = {
  servicios: {
    etiqueta: 'servicio', nuevo: 'Nuevo servicio',
    campos: [
      { id: 'nombre', etiqueta: 'Nombre *', tipo: 'texto', requerido: true },
      { id: 'descripcion', etiqueta: 'Descripción', tipo: 'texto' },
      { id: 'imagen', etiqueta: 'Imagen', tipo: 'imagen' },
      { id: 'precio', etiqueta: 'Precio base (S/)', tipo: 'numero' },
    ],
    columnas: [
      { id: 'imagenes_json', etiqueta: '', render: (v, f) => <Miniatura fila={f} /> },
      { id: 'nombre', etiqueta: 'Servicio', fuerte: true },
      { id: 'descripcion', etiqueta: 'Descripción' },
      { id: 'precio', etiqueta: 'Precio base', render: soles },
    ],
  },
  paquetes: {
    etiqueta: 'paquete',
    nuevo: 'Nuevo paquete',
    campos: [
      { id: 'nombre', etiqueta: 'Nombre *', tipo: 'texto', requerido: true },
      { id: 'descripcion', etiqueta: 'Descripción', tipo: 'texto' },
      { id: 'precio', etiqueta: 'Precio (S/)', tipo: 'numero' },
    ],
    columnas: [
      { id: 'imagenes_json', etiqueta: '', render: (v, f) => <Miniatura fila={f} /> },
      { id: 'nombre', etiqueta: 'Nombre', fuerte: true },
      { id: 'descripcion', etiqueta: 'Descripción' },
      { id: 'precio', etiqueta: 'Precio', render: soles },
      { id: 'horas', etiqueta: 'Horas', render: (v) => `${Number(v)} h` },
      { id: 'serviciosIncluidos', etiqueta: 'Servicios' },
      { id: 'productosIncluidos', etiqueta: 'Productos' },
      { id: 'cuotas_json', etiqueta: 'Cuotas', render: (v) => leerPlan(v).length || 'Al vender' },
    ],
  },
  promociones: {
    etiqueta: 'promoción',
    nuevo: 'Nueva promoción',
    campos: [
      { id: 'nombre', etiqueta: 'Nombre *', tipo: 'texto', requerido: true },
      { id: 'precioBase', etiqueta: 'Precio base (S/)', tipo: 'numero' },
      { id: 'incremento', etiqueta: 'Sube S/ cada mes', tipo: 'numero' },
      { id: 'incrementoDesde', etiqueta: 'Empieza a subir desde', tipo: 'fecha' },
    ],
    columnas: [
      { id: 'nombre', etiqueta: 'Modelo', fuerte: true },
      { id: 'precioBase', etiqueta: 'Precio base', render: soles },
      { id: 'incremento', etiqueta: 'Incremento mensual',
        render: (v) => (Number(v) > 0 ? `+${soles(v)} / mes` : 'fijo') },
      { id: 'incrementoDesde', etiqueta: 'Sube desde', render: fechaCorta },
    ],
  },
  piezas: {
    etiqueta: 'pieza',
    nuevo: 'Nueva pieza',
    campos: [
      { id: 'tipo', etiqueta: 'Tipo *', tipo: 'select', requerido: true,
        opciones: [['FOTO', 'Fotografía'], ['VIDEO', 'Video'],
                   ['EXTRA_EDITADA', 'Foto editada extra']] },
      { id: 'nombre', etiqueta: 'Nombre *', tipo: 'texto', requerido: true },
      { id: 'precio', etiqueta: 'Precio (S/)', tipo: 'numero' },
    ],
    columnas: [
      { id: 'tipo', etiqueta: 'Tipo', render: (v) => (
          <span className={'pastilla ' + (v === 'VIDEO' ? 'plata' : 'dorado')}>
            {v === 'EXTRA_EDITADA' ? 'extra editada' : v.toLowerCase()}
          </span>
        ) },
      { id: 'nombre', etiqueta: 'Pieza', fuerte: true },
      { id: 'precio', etiqueta: 'Precio', render: soles },
    ],
  },
  productos: {
    etiqueta: 'producto',
    nuevo: 'Nuevo producto',
    campos: [
      { id: 'nombre', etiqueta: 'Nombre *', tipo: 'texto', requerido: true },
      { id: 'descripcion', etiqueta: 'Descripción', tipo: 'texto' },
      { id: 'imagen', etiqueta: 'Imagen del producto', tipo: 'imagen' },
      { id: 'precio', etiqueta: 'Precio (S/)', tipo: 'numero' },
    ],
    columnas: [
      { id: 'imagenes_json', etiqueta: '', render: (v, f) => <Miniatura fila={f} /> },
      { id: 'nombre', etiqueta: 'Producto', fuerte: true },
      { id: 'descripcion', etiqueta: 'Descripción' },
      { id: 'precio', etiqueta: 'Precio', render: soles },

    ],
  },
}

const VACIO_TRAMO = { desde: '', hasta: '', precio: '' }

/** Texto de los tramos de un tamaño: «1-12 → S/7 · 13-49 → S/5 · 50-∞ → S/3». */
function textoTramos(t) {
  return t.tramos
    .map((x) => `${x.desde}-${x.hasta == null ? '∞' : x.hasta} → ${soles(x.precio)}`)
    .join('   ·   ')
}

export default function Catalogo({ sesion, permisos, seccionInicial = 'paquetes', soloSeccion = false }) {
  const token = sesion?.token
  // paquetes, servicios y productos: también el vendedor; lo demás, sólo el administrador
  const puedeEditar = (permisos || []).includes('configuracion.gestionar')
    || (['paquetes', 'servicios', 'productos'].includes(seccionInicial) && (permisos || []).includes('ventas.gestionar'))

  const [datos, setDatos] = useState(null)   // null = cargando
  const [recarga, setRecarga] = useState(0)
  const [pestana, setPestana] = useState(seccionInicial)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [busquedaAplicada, setBusquedaAplicada] = useState('')
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [imagenActiva, setImagenActiva] = useState(0)
  const [opcionesComponentes, setOpcionesComponentes] = useState({ productos: [], servicios: [] })
  const [detalle, setDetalle] = useState(null)

  // calculadora de impresión (criterio 6)
  const [calcTamano, setCalcTamano] = useState('')
  const [calcFotos, setCalcFotos] = useState('')
  const [calcRes, setCalcRes] = useState(null)

  useEffect(() => {
    let vivo = true;
    (seccionInicial === 'paquetes'
      ? Promise.all([obtenerModuloCatalogo(token, 'paquetes'), obtenerModuloCatalogo(token, 'productos'), obtenerModuloCatalogo(token, 'servicios')]).then(([paquetes, productos, servicios]) => { setOpcionesComponentes({ productos, servicios }); return { paquetes } })
      : ['productos','servicios'].includes(seccionInicial) ? obtenerModuloCatalogo(token, seccionInicial).then((rows) => ({ [seccionInicial]: rows })) : obtenerCatalogo(token))
      .then((d) => { if (vivo) { setDatos(d); setError('') } })
      .catch((e) => { if (vivo) { setDatos({}); setError(e.message) } })
    return () => { vivo = false }
  }, [token, recarga])

  const recargar = () => setRecarga((n) => n + 1)

  // ── formularios ─────────────────────────────────────────
  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  const abrirNuevo = (coleccion) => {
    setError(''); setAviso('')
    if (coleccion === 'tamanos') {
      setForm({
        coleccion: 'tamanos', id: null, tamanio: '', unidad: 'UNIDAD',
        tramos: [{ ...VACIO_TRAMO }],
      })
      return
    }
    const base = { coleccion, id: null, componentes: [], cuotas: [], fotos: '' }
    FORMS[coleccion].campos.forEach((c) => {
      base[c.id] = c.tipo === 'select' ? c.opciones[0][0] : ''
    })
    setImagenActiva(0)
    setForm(base)
  }

  const abrirEdicion = (coleccion, fila) => {
    setError(''); setAviso('')
    if (coleccion === 'tamanos') {
      setForm({
        coleccion: 'tamanos', id: fila.id, tamanio: fila.tamanio, unidad: fila.unidad,
        tramos: fila.tramos.map((t) => ({
          desde: String(t.desde),
          hasta: t.hasta == null ? '' : String(t.hasta),
          precio: String(t.precio),
        })),
      })
      return
    }
    const base = { coleccion, id: fila.id }
    FORMS[coleccion].campos.forEach((c) => { base[c.id] = c.tipo === 'numero' && fila[c.id] != null ? String(fila[c.id]) : fila[c.id] ?? '' })
    if (['productos', 'servicios', 'paquetes'].includes(coleccion)) {
      base.imagenes = fotosDe(fila)
      base.imagen = base.imagenes[0] || ''
      setImagenActiva(0)
    }
    if (coleccion === 'paquetes') {
      try { base.componentes = fila.componentes_json ? JSON.parse(fila.componentes_json) : [] } catch { base.componentes = [] }
      base.cuotas = leerPlan(fila.cuotas_json)
      base.fotos = fila.cantidad_fotos ?? ''
      base.fotosTomar = fila.fotos_tomar ?? ''
      base.horas = Number(fila.horas) || 1
    }
    setForm(base)
  }

  function aPayload() {
    if (form.coleccion === 'tamanos') {
      return {
        tamanio: form.tamanio.trim(),
        unidad: form.unidad,
        tramos: form.tramos.map((t) => ({
          desde: t.desde,
          hasta: t.hasta === '' ? null : t.hasta,
          precio: t.precio,
        })),
      }
    }
    const cuerpo = {}
    FORMS[form.coleccion].campos.forEach((c) => {
      const v = form[c.id]
      cuerpo[c.id] = c.tipo === 'numero'
        ? (v === '' || v === null || v === undefined ? null : String(v))
        : (v || null)
    })
    if (['productos', 'servicios', 'paquetes'].includes(form.coleccion)) cuerpo.imagenes = form.imagenes || (form.imagen ? [form.imagen] : [])
    if (form.coleccion === 'paquetes') {
      cuerpo.componentes = JSON.stringify(form.componentes || [])
      cuerpo.cantidadFotos = form.fotos === '' ? null : String(form.fotos)
      cuerpo.fotosTomar = form.fotosTomar === '' || form.fotosTomar == null ? null : String(form.fotosTomar)
      cuerpo.horas = form.horas == null ? '1' : String(form.horas)
      cuerpo.cuotas = JSON.stringify(form.cuotas.map((c) => ({
        porcentaje: Number(c.porcentaje), cuando: c.cuando, dias: c.cuando === 'DIAS' ? Number(c.dias) : null,
      })))
    }
    return cuerpo
  }

  async function guardar(e) {
    e.preventDefault()
    setError(''); setAviso('')
    if (['productos', 'servicios'].includes(form.coleccion) && !String(form.nombre || '').trim()) { setError('El nombre es obligatorio'); return }
    if (['productos', 'servicios'].includes(form.coleccion) && (form.precio === '' || form.precio === null || form.precio === undefined)) { setError('El precio es obligatorio'); return }
    if (form.coleccion === 'paquetes') {
      const falta = !String(form.nombre || '').trim() ? 'Escribe el nombre del paquete.'
        : !(Number(form.precio) > 0) ? 'Escribe el precio del paquete.'
          : !form.componentes.length ? 'Agrega al menos un servicio o producto al paquete.'
          : form.componentes.some((c) => !c.id || !(Number(c.cantidad) >= 1)) ? 'Completa los servicios y productos del paquete.'
            : revisarPlan(form.cuotas)
      if (falta) { setError(falta); return }
    }
    try {
      const cuerpo = aPayload()
      if (form.coleccion === 'tamanos') {
        await guardarTamano(token, form.id, cuerpo)
      } else if (form.id) {
        await editarCatalogo(token, form.coleccion, form.id, cuerpo)
      } else {
        await crearCatalogo(token, form.coleccion, cuerpo)
      }
      setForm(null)
      setAviso('Catálogo guardado correctamente')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function eliminar(coleccion, fila) {
    if (!await preguntar(`¿Eliminar «${fila.nombre}»?`, { si: 'Eliminar' })) return
    setError(''); setAviso('')
    try {
      if (coleccion === 'tamanos') await eliminarTamano(token, fila.id)
      else await eliminarCatalogo(token, coleccion, fila.id)
      setAviso(`Se quitó «${fila.nombre}» del catálogo`)
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function calcular() {
    setError('')
    setCalcRes(null)
    if (!calcTamano || !calcFotos) { setError('Elige el tamaño e indica cuántas fotos'); return }
    try {
      setCalcRes(await calcularImpresion(token, calcTamano, calcFotos))
    } catch (err) {
      setError(err.message)
    }
  }

  // ── tramos del formulario ───────────────────────────────
  const setTramo = (i, campo, valor) => {
    const tramos = form.tramos.map((t, j) => (j === i ? { ...t, [campo]: valor } : t))
    setForm({ ...form, tramos })
  }

  const filas = Array.isArray(datos?.[pestana]) ? datos[pestana] : []
  const termino = busquedaAplicada.toLowerCase()
  const filasVisibles = (filas || []).filter((fila) => {
    const coincideTexto = !termino || Object.values(fila).some((valor) => String(valor ?? '').toLowerCase().includes(termino))
    const coincideEstado = !estadoFiltro || (estadoFiltro === 'ACTIVO' ? fila.activo !== false : fila.activo === false)
    return coincideTexto && coincideEstado
  })
  const sumaDe = (componentes) => (componentes || []).reduce((total, c) => {
    const lista = c.tipo === 'PRODUCTO' ? opcionesComponentes.productos : opcionesComponentes.servicios
    const item = lista.find(x => Number(x.id) === Number(c.id))
    return total + (Number(item?.precio || 0) * (Number(c.cantidad) || 1))
  }, 0)
  const precioEstimadoPaquete = sumaDe(form?.componentes)
  // el precio sigue a la suma mientras nadie lo haya cambiado a mano
  const ponerComponentes = (componentes) => {
    const siguiendo = form.precio === '' || Number(form.precio) === precioEstimadoPaquete
    setForm({ ...form, componentes, precio: siguiendo ? sumaDe(componentes).toFixed(2) : form.precio })
  }
  const def = pestana === 'tamanos' ? null : FORMS[pestana]

  return (
    <div className="pagina pagina-catalogo">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      {/* ── pestañas de secciones ── */}
      {!soloSeccion && PESTANAS.length > 1 && <div className="pestanas" role="tablist" aria-label="Secciones del catálogo">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            className={'pestana' + (pestana === p.id ? ' activa' : '')}
            data-pestana={p.id}
            onClick={() => { setPestana(p.id); setForm(null); setError(''); setAviso('') }}
          >
            {p.titulo}
          </button>
        ))}
      </div>}


      {/* ── formulario de alta / edición ── */}
      {form && (
        <form noValidate={['productos', 'servicios'].includes(form.coleccion)} className={`formulario catalogo-formulario ${['productos', 'servicios'].includes(form.coleccion) ? 'catalogo-producto-form' : ''}`} onSubmit={guardar}>
          <div className="formulario-titulo">
            <h3>
              {form.id ? 'Editar ' : 'Nuevo '}
              {form.coleccion === 'tamanos' ? 'tamaño' : FORMS[form.coleccion].etiqueta}
            </h3>
            <button
              type="button"
              className="modal-cerrar"
              aria-label="Cerrar formulario de catálogo"
              onClick={() => { setForm(null); setError('') }}
            >
              ×
            </button>
          </div>

          <div className="modal-cuerpo">
          {['productos', 'servicios'].includes(form.coleccion) && (() => {
            const imagenes = form.imagenes || (form.imagen ? [form.imagen] : [])
            const actual = imagenes[imagenActiva] || ''
            const abrirFotos = () => document.getElementById('producto-imagenes')?.click()
            return <div className="modal-body producto-modal-body">
              <div className="col-imagenes">
                {actual ? <>
                  <div className="producto-preview-box">
                    {imagenes.length > 1 && <button type="button" aria-label="Foto anterior" onClick={() => setImagenActiva((i) => (i - 1 + imagenes.length) % imagenes.length)}>◀</button>}
                    <img src={actual} alt="Vista previa" />
                    {imagenes.length > 1 && <button type="button" aria-label="Foto siguiente" onClick={() => setImagenActiva((i) => (i + 1) % imagenes.length)}>▶</button>}
                  </div>
                  <p className="catalogo-foto-lista"><Icono nombre="check" tamano={18} /> {imagenes.length > 1 ? `Foto ${imagenActiva + 1} de ${imagenes.length}` : 'Foto lista'}</p>
                  <div className="catalogo-foto-botones">
                    <button type="button" className="boton boton-secundario" onClick={abrirFotos}>Agregar otra</button>
                    <button type="button" className="boton boton-secundario" onClick={() => { const n = imagenes.filter((_, i) => i !== imagenActiva); setImagenActiva(0); setForm({ ...form, imagenes: n, imagen: n[0] || '' }) }}>Quitar</button>
                  </div>
                </> : (
                  <button type="button" className="catalogo-foto-caja" onClick={abrirFotos}>
                    <span className="catalogo-foto-icono"><Icono nombre="sesiones" tamano={26} /></span>
                    <strong>Subir fotos</strong>
                    <small>JPG, PNG o WEBP. Puedes elegir varias.</small>
                  </button>
                )}
              </div>
              <div className="col-datos">
                <label className="campo"><span>Nombre *</span><input value={form.nombre || ''} onChange={set('nombre')} required /></label>
                <label className="campo"><span>Descripción</span><input value={form.descripcion || ''} onChange={set('descripcion')} /></label>
                <label className="campo"><span>Precio (S/) *</span><input type="number" min="0" step="0.01" value={form.precio || ''} onChange={set('precio')} required /></label>
              </div>
            </div>
          })()}
          {form.coleccion === 'paquetes' && (
            <FotosPaquete imagenes={form.imagenes || []} onCambio={(imagenes) => setForm({ ...form, imagenes })} onFallo={setError} />
          )}
          {form.coleccion === 'paquetes' && (
            <PaqueteForm token={token} form={form} setForm={setForm} set={set} onFallo={setError}
              opciones={opcionesComponentes} setOpciones={setOpcionesComponentes} />
          )}

          <div className="formulario-rejilla">
            {form.coleccion !== 'tamanos' && form.coleccion !== 'paquetes' && def.campos.map((c) => (
              <label className="campo" key={c.id}>
                <span>{c.etiqueta}</span>
                {c.tipo === 'select' ? (
                  <select
                    className="selector"
                    data-campo={c.id}
                    value={form[c.id]}
                    onChange={set(c.id)}
                  >
                    {c.opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                ) : c.tipo === 'imagen' ? (
                  <>
                    <input id="producto-imagenes" data-campo={c.id} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => {
                      const archivos = Array.from(e.target.files || [])
                      e.target.value = ''
                      Promise.all(archivos.map((archivo) => new Promise((resolve) => {
                        const lector = new FileReader()
                        lector.onload = () => resolve(lector.result)
                        lector.readAsDataURL(archivo)
                      }))).then((imagenes) => {
                        const anteriores = form.imagenes || (form.imagen ? [form.imagen] : [])
                        const acumuladas = [...anteriores, ...imagenes]
                        setImagenActiva(anteriores.length)
                        setForm({ ...form, imagenes: acumuladas, imagen: acumuladas[0] || '' })
                      })
                    }} />
                    {(() => { const imagenes = form.imagenes || (form.imagen ? [form.imagen] : []); const actual = imagenes[imagenActiva] || ''
                      return <>
                        <div className={`producto-galeria-marco ${imagenes.length ? '' : 'sin-imagenes'}`}>
                          {imagenes.length > 0 && <button type="button" aria-label="Imagen anterior" onClick={() => setImagenActiva((i) => (i - 1 + imagenes.length) % imagenes.length)}>◀</button>}
                          <div className="producto-galeria-preview">{actual ? <img src={actual} alt="Vista previa del producto" /> : <span>Sin imágenes</span>}{imagenes.length > 0 && <small>{`${imagenActiva + 1} / ${imagenes.length}`}</small>}</div>
                          {imagenes.length > 0 && <button type="button" aria-label="Imagen siguiente" onClick={() => setImagenActiva((i) => (i + 1) % imagenes.length)}>▶</button>}
                        </div>
                        <div className="producto-galeria-miniaturas">{imagenes.map((imagen, i) => <button type="button" key={i} className={i === imagenActiva ? 'activa' : ''} onClick={() => setImagenActiva(i)}><img src={imagen} alt={`Miniatura ${i + 1}`} /></button>)}<label className="boton boton-secundario" htmlFor="producto-imagenes">+ Agregar</label><button type="button" className="enlace peligro" onClick={() => setForm({ ...form, imagenes: imagenes.filter((_, i) => i !== imagenActiva), imagen: imagenes.filter((_, i) => i !== imagenActiva)[0] || '' })}>Quitar</button></div>
                      </> })()}
                  </>
                ) : (
                  <input
                    data-campo={c.id}
                    type={c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : 'text'}
                    step={c.tipo === 'numero' ? '0.01' : undefined}
                    min={c.tipo === 'numero' ? '0' : undefined}
                    required={c.requerido && !['productos', 'servicios'].includes(form.coleccion)}
                    value={form[c.id]}
                    onChange={set(c.id)}
                  />
                )}
              </label>
            ))}

            {form.coleccion === 'tamanos' && (
              <>
                <label className="campo">
                  <span>Tamaño *</span>
                  <input
                    data-campo="tamanio"
                    placeholder="10x15"
                    required
                    value={form.tamanio}
                    onChange={set('tamanio')}
                  />
                </label>
                <label className="campo">
                  <span>El precio es…</span>
                  <select
                    className="selector"
                    data-campo="unidad"
                    value={form.unidad}
                    onChange={set('unidad')}
                  >
                    <option value="UNIDAD">Por cada foto</option>
                    <option value="DOCENA">Por docena (12 fotos)</option>
                  </select>
                </label>
              </>
            )}
          </div>

          {form.coleccion === 'tamanos' && (
            <>
              <h4 className="subtitulo">Tramos de precio</h4>
              {form.tramos.map((t, i) => (
                <div className="fila-hija fila-tramo" data-hija="tramos" data-fila={i} key={`t${i}`}>
                  <input
                    className="tramo-desde"
                    placeholder="Desde (fotos)"
                    type="number" min="1"
                    value={t.desde}
                    onChange={(e) => setTramo(i, 'desde', e.target.value)}
                  />
                  <input
                    className="tramo-hasta"
                    placeholder="Hasta (vacío = sin límite)"
                    type="number" min="1"
                    value={t.hasta}
                    onChange={(e) => setTramo(i, 'hasta', e.target.value)}
                  />
                  <input
                    className="tramo-precio"
                    placeholder="Precio S/"
                    type="number" min="0" step="0.01"
                    value={t.precio}
                    onChange={(e) => setTramo(i, 'precio', e.target.value)}
                  />
                  <button
                    type="button"
                    className="enlace"
                    onClick={() => setForm({
                      ...form,
                      tramos: form.tramos.filter((_, j) => j !== i),
                    })}
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="boton boton-secundario"
                onClick={() => setForm({ ...form, tramos: [...form.tramos, { ...VACIO_TRAMO }] })}
              >
                Añadir tramo
              </button>
              <p className="campo-ayuda">
                El precio del tramo se aplica a TODAS las fotos del pedido
                (8 fotos de 10x15 → 8 × S/7 = S/56).
              </p>
            </>
          )}
          </div>

          <div className="formulario-pie">
            <button type="button" className="boton" onClick={() => guardar({ preventDefault() {} })}>Guardar</button>
            <button
              type="button"
              className="boton boton-secundario"
              onClick={() => { setForm(null); setError('') }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* ── barra de la pestaña activa ── */}
      {puedeEditar && (
        <div className="pagina-barra">
          <div className="catalogo-busqueda">
            <input
              className="buscar"
              type="search"
              placeholder={`Buscar ${PESTANAS.find((p) => p.id === pestana)?.titulo.toLowerCase() || 'elemento'}…`}
              aria-label="Buscar en el catálogo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') setBusquedaAplicada(busqueda.trim()) }}
            />
            <button type="button" className="boton boton-buscar-documento" aria-label="Buscar" title="Buscar" onClick={() => setBusquedaAplicada(busqueda.trim())}><Icono nombre="buscar" tamano={18} /></button>
          </div>
          <button type="button" className="boton boton-filtros-clientes" aria-label="Mostrar filtros" title="Mostrar filtros" aria-expanded={filtrosAbiertos} onClick={() => setFiltrosAbiertos((v) => !v)}>
            <Icono nombre="filtros" tamano={18} />
          </button>
          <button
            type="button"
            className="boton boton-nuevo-cliente"
            onClick={() => abrirNuevo(pestana)}
          >
            {pestana === 'tamanos' ? 'Nuevo tamaño' : FORMS[pestana].nuevo}
          </button>
        </div>
      )}
      {filtrosAbiertos && (
        <div className="clientes-filtros-desplegable catalogo-filtros">
          <label className="campo">
            <span>Filtrar por estado</span>
            <select className="selector" value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
              <option value="">Todos</option><option value="ACTIVO">Activos</option><option value="INACTIVO">Inactivos</option>
            </select>
          </label>
        </div>
      )}

      {/* ── listados ── */}
      {datos === null && <p className="modulo-estado">Cargando catálogo…</p>}

      {datos && (
        <>
          {pestana === 'tamanos' ? (
            <>
              <div className="tabla-envoltura">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Tamaño</th>
                      <th>Precio por</th>
                      <th>Tramos</th>
                      {puedeEditar && <th aria-label="Acciones" />}
                    </tr>
                  </thead>
                  <tbody>
                    {filasVisibles.map((t) => (
                      <tr key={t.id}>
                        <td><strong>{t.tamanio}</strong></td>
                        <td>
                          <span className={'pastilla ' + (t.unidad === 'DOCENA' ? 'plata' : 'dorado')}>
                            {t.unidad === 'DOCENA' ? 'docena' : 'foto'}
                          </span>
                        </td>
                        <td>{textoTramos(t)}</td>
                        {puedeEditar && (
                          <td className="tabla-acciones">
                            <button
                              type="button"
                              className="enlace"
                              onClick={() => abrirEdicion('tamanos', t)}
                              aria-label="Editar" title="Editar">
                              <Icono nombre="editar" tamano={17} />
                            </button>
                            <button
                              type="button"
                              className="enlace peligro"
                              onClick={() => eliminar('tamanos', t)}
                              aria-label="Eliminar" title="Eliminar">
                              <Icono nombre="eliminar" tamano={17} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* calculadora (criterio 6) */}
              <div className="calculadora">
                <h4 className="subtitulo">Calculadora de impresión</h4>
                <div className="calculadora-rejilla">
                  <label className="campo">
                    <span>Tamaño</span>
                    <select
                      className="selector"
                      data-campo="calc-tamano"
                      value={calcTamano}
                      onChange={(e) => setCalcTamano(e.target.value)}
                    >
                      <option value="">Elige…</option>
                      {(datos.tamanos || []).map((t) => (
                        <option key={t.id} value={t.tamanio}>{t.tamanio}</option>
                      ))}
                    </select>
                  </label>
                  <label className="campo">
                    <span>Fotos</span>
                    <input
                      data-campo="calc-fotos"
                      type="number" min="1"
                      placeholder="8"
                      value={calcFotos}
                      onChange={(e) => setCalcFotos(e.target.value)}
                    />
                  </label>
                  <button type="button" className="boton" data-campo="calc-calcular" onClick={calcular}>
                    Calcular
                  </button>
                </div>
                <p className="calculadora-total" data-campo="calc-total">
                  {calcRes
                    ? `${calcRes.detalle} = ${soles(calcRes.total)}`
                    : 'Indica el tamaño y el número de fotos.'}
                </p>
              </div>
            </>
          ) : filasVisibles.length === 0 ? (
            <p className="modulo-estado">Todavía no hay nada en esta sección del catálogo.</p>
          ) : (
            <div className="tabla-envoltura">
              <table className="tabla">
                <thead>
                  <tr>
                    {def.columnas.map((c) => <th key={c.id} className={c.id === 'imagenes_json' ? 'col-foto' : undefined}>{c.etiqueta}</th>)}
                    {puedeEditar && <th aria-label="Acciones" />}
                  </tr>
                </thead>
                <tbody>
                  {filasVisibles.map((f) => (
                    <tr key={f.id}>
                      {def.columnas.map((c) => (
                        <td key={c.id}>
                          {c.id === 'serviciosIncluidos'
                            ? ((() => { let cs=[]; try { cs=JSON.parse(f.componentes_json || '[]') } catch {} return cs.filter(x=>x.tipo==='SERVICIO').length || '—' })())
                            : c.id === 'productosIncluidos'
                              ? ((() => { let cs=[]; try { cs=JSON.parse(f.componentes_json || '[]') } catch {} return cs.filter(x=>x.tipo==='PRODUCTO').length || '—' })())
                              : c.render
                            ? c.render(f[c.id], f)
                            : (f[c.id] || '—')}
                        </td>
                      ))}
                      {puedeEditar && (
                        <td className="tabla-acciones">
                          <button type="button" className="enlace ver-detalle" onClick={() => setDetalle(f)} aria-label="Ver detalle" title="Ver detalle">
                            <Icono nombre="ojo" tamano={17} />
                          </button>
                          <button
                            type="button"
                            className="enlace editar"
                            onClick={() => abrirEdicion(pestana, f)}
                            aria-label="Editar" title="Editar">
                            <Icono nombre="editar" tamano={17} />
                          </button>
                          <button
                            type="button"
                            className="enlace peligro"
                            onClick={() => eliminar(pestana, f)}
                            aria-label="Eliminar" title="Eliminar">
                            <Icono nombre="eliminar" tamano={17} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {detalle && (
        <div className="notificacion-fondo" role="presentation" onMouseDown={() => setDetalle(null)}>
          <section className="confirmacion-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="confirmacion-modal-cabecera"><h3>Detalle del {pestana === 'paquetes' ? 'paquete' : FORMS[pestana].etiqueta}</h3><button type="button" className="modal-cerrar" aria-label="Cerrar detalle" onClick={() => setDetalle(null)}>×</button></div>
            <div className="modal-cuerpo">
            {fotosDe(detalle).length > 0 && <div className="detalle-fotos">{fotosDe(detalle).slice(0, 3).map((u, i) => <img key={i} src={u} alt="" />)}</div>}
            <p><strong>{detalle.nombre}</strong></p>
            <p>{detalle.descripcion || 'Sin descripción'}</p>
            <p>Precio: {soles(detalle.precio)}</p>
            {detalle.cuotas_json && <p>{(() => { const plan = leerPlan(detalle.cuotas_json); const montos = repartir(detalle.precio, plan); return plan.map((c, i) => `${soles(montos[i])} ${cuandoPaga(c).toLowerCase()}`).join(' · ') })()}</p>}
            {pestana === 'paquetes' && (() => {
              let componentes = []
              try { componentes = JSON.parse(detalle.componentes_json || '[]') } catch {}
              const servicios = componentes.filter(x => x.tipo === 'SERVICIO')
              const productos = componentes.filter(x => x.tipo === 'PRODUCTO')
              const nombre = (item, lista, etiqueta) => {
                const encontrado = lista.find(x => x.id === Number(item.id))
                return `${encontrado?.nombre || etiqueta} ×${Number(item.cantidad) || 1}`
              }
              return <div className="detalle-componentes">
                <p><strong>Servicios ({servicios.length})</strong></p>
                <p>{servicios.length ? servicios.map(x => nombre(x, opcionesComponentes.servicios, 'Servicio')).join(', ') : 'Ninguno'}</p>
                <p><strong>Productos ({productos.length})</strong></p>
                <p>{productos.length ? productos.map(x => nombre(x, opcionesComponentes.productos, 'Producto')).join(', ') : 'Ninguno'}</p>
              </div>
            })()}
            </div>
            <div className="confirmacion-modal-acciones"><button type="button" className="boton" onClick={() => setDetalle(null)}>Aceptar</button></div>
          </section>
        </div>
      )}
    </div>
  )
}
