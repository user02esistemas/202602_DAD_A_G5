import { useEffect, useMemo, useState } from 'react'
import Aviso, { preguntar } from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { Imagen } from '../../components/Galeria.jsx'
import {
  conToken, guardarProduccion, listarEncargos, pedir, responderCorreccion, resumenEncargos, terminarEncargo, verEncargo,
} from '../../api.js'
import { borrarFoto, fotosDe, guardarEnlace, subirFoto } from '../../galerias.js'
import CronogramaEditor from './CronogramaEditor.jsx'

/**
 * Las pantallas del EDITOR: Inicio, Mis trabajos (lista, edición y corrección)
 * y Producción. Ver el flujo completo en TrabajosController.java.
 */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const fechaCorta = (iso) => {
  if (!iso) return 'Sin fecha'
  const [a, m, d] = String(iso).slice(0, 10).split('-')
  return `${Number(d)} ${MESES[Number(m) - 1]} ${a}`
}
const hora = (iso) => String(iso || '').slice(11, 16)
const ir = (hash) => { window.location.hash = hash }

/** En qué va el trabajo y qué le toca al editor. */
export function estadoTrabajo(t) {
  // ya es tuyo, pero el cliente todavía elige sus fotos
  if (t.estado === 'TOMA' || t.estado === 'ABIERTA') {
    return {
      grupo: 'pendientes', texto: 'Por llegar', clase: 'gris', icono: 'reloj', accion: 'Ver',
      sub: t.estado === 'TOMA' ? `${t.tomadas} fotos subidas · falta avisar al cliente` : `El cliente está eligiendo (${t.elegidas} de ${t.limite || t.tomadas})`,
    }
  }
  if (t.revision === 'CORRECCION' || t.produccion === 'CORRECCION') {
    return { grupo: 'correcciones', texto: 'Corrección solicitada', sub: 'Revisar observaciones', clase: 'rojo', icono: 'editar', accion: 'Ver observación' }
  }
  if (['POR_IMPRIMIR', 'EN_IMPRESION', 'EN_ARMADO'].includes(t.produccion)) {
    const sub = { POR_IMPRIMIR: 'Por imprimir', EN_IMPRESION: 'En impresión', EN_ARMADO: 'En armado' }[t.produccion]
    return { grupo: 'proceso', texto: 'En producción', sub, clase: 'azul', icono: 'pedidos', accion: 'Producción', destino: '#panel/produccion' }
  }
  if (t.revision === 'EN_REVISION' || t.produccion === 'LISTO_REVISION') {
    return { grupo: 'listos', texto: 'En revisión', sub: 'Lo revisa el vendedor', clase: 'gris', icono: 'ojo', accion: 'Ver' }
  }
  if (t.estado === 'EDICION' && !t.revision) {
    return Number(t.editadas) > 0
      ? { grupo: 'proceso', texto: 'En edición', sub: 'Continuar edición', clase: 'azul', icono: 'editar', accion: 'Ver trabajo' }
      : { grupo: 'pendientes', texto: 'Asignado', sub: 'Iniciar edición', clase: 'amarillo', icono: 'reloj', accion: 'Abrir' }
  }
  const sub = { ENVIADA: 'Esperando el pago', PAGADA: 'Pagado', IMPRESA: 'Listo para recoger', ENTREGADA: 'Entregado' }[t.estado] || ''
  return { grupo: 'listos', texto: 'Aprobado', sub, clase: 'verde', icono: 'estrella', accion: 'Ver' }
}

const productosTexto = (t) => {
  const partes = []
  if (Number(t.elegidas) > 0) partes.push(`${t.elegidas} fotos`)
  ;(t.productos || []).forEach((p) => partes.push(`${p.cantidad} ${p.nombre.toLowerCase()}`))
  return partes.join(' + ')
}

function Estado({ e }) {
  return (
    <span className={'estado-trabajo ' + e.clase}>
      <Icono nombre={e.icono} tamano={16} />
      <span><strong>{e.texto}</strong>{e.sub && <small>{e.sub}</small>}</span>
    </span>
  )
}

function useTrabajos(token) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(0)
  useEffect(() => {
    let vivo = true
    listarEncargos(token).then((d) => vivo && setFilas(Array.isArray(d) ? d : [])).catch((e) => { if (vivo) { setFilas([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, recarga])
  return { filas, error, setError, recargar: () => setRecarga((n) => n + 1) }
}

// ═══════════════════════ INICIO ═══════════════════════

export function InicioEditor({ sesion }) {
  const { filas } = useTrabajos(sesion.token)
  const [resumen, setResumen] = useState(null)
  const [avisos, setAvisos] = useState([])
  useEffect(() => {
    resumenEncargos(sesion.token).then(setResumen).catch(() => setResumen({ actividad: [] }))
    pedir('/api/notificaciones', { headers: conToken(sesion.token) }).then((d) => setAvisos(d.lista || [])).catch(() => {})
  }, [sesion.token])
  const lista = (filas || []).map((t) => ({ ...t, e: estadoTrabajo(t) }))
  const pendientes = lista.filter((t) => t.e.grupo === 'pendientes' || (t.e.grupo === 'proceso' && t.estado === 'EDICION' && !t.produccion))
  const producir = lista.filter((t) => ['POR_IMPRIMIR', 'EN_IMPRESION', 'EN_ARMADO'].includes(t.produccion))
  const corregir = lista.filter((t) => t.e.grupo === 'correcciones')
  const prioridades = lista.filter((t) => t.e.grupo !== 'listos').slice(0, 5)

  return (
    <div className="editor-inicio">
      <header className="inicio-cabecera"><div>
        <h2>{new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'}, {sesion.nombre.split(' ')[0]}</h2>
        <p>{new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div></header>

      <section className="editor-cifras">
        {[
          { t: 'Trabajos pendientes', n: pendientes.length, i: 'sesiones', h: '#panel/fotos', tono: 'morado' },
          { t: 'Para producir', n: producir.length, i: 'pedidos', h: '#panel/produccion', tono: 'naranja' },
          { t: 'Por corregir', n: corregir.length, i: 'editar', h: '#panel/fotos', tono: 'rojo' },
        ].map((x) => (
          <a key={x.t} className={`editor-cifra tono-${x.tono}`} href={x.h}>
            <span className="editor-cifra-icono"><Icono nombre={x.i} tamano={24} /></span>
            <strong>{x.t}</strong>
            <b>{filas ? x.n : '—'}</b>
          </a>
        ))}
      </section>

      <div className="editor-columnas">
        <section className="editor-tarjeta">
          <header><Icono nombre="catalogo" tamano={22} /><div><h3>Mis prioridades</h3><small>Tus trabajos más próximos por fecha de compromiso.</small></div></header>
          <table className="tabla editor-tabla-mini">
            <thead><tr><th>Trabajo</th><th>Cliente</th><th>Entrega</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {filas === null && <tr><td colSpan="5" className="tabla-vacia">Cargando…</td></tr>}
              {filas && !prioridades.length && <tr><td colSpan="5" className="tabla-vacia">No tienes trabajos pendientes.</td></tr>}
              {prioridades.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.codigo}</strong></td>
                  <td>{t.cliente}</td>
                  <td>{fechaCorta(t.fechaEntrega)}</td>
                  <td><span className={'pastilla-trabajo ' + t.e.clase}>{t.e.texto}</span></td>
                  <td><button type="button" className="boton-borde" onClick={() => ir(t.e.destino || `#panel/fotos/${t.id}`)}>Abrir ›</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="editor-tarjeta">
          <header><Icono nombre="campana" tamano={22} /><div><h3>Notificaciones</h3></div></header>
          {!avisos.length && <p className="campo-ayuda">No tienes notificaciones.</p>}
          <ul className="editor-avisos">
            {avisos.slice(0, 4).map((n) => (
              <li key={n.id}>
                <Icono nombre="campana" tamano={18} />
                <span><strong>{n.texto}</strong></span>
                <small>{fechaCorta(n.creadoEn)}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="editor-tarjeta">
        <header><Icono nombre="reloj" tamano={22} /><div><h3>Actividad reciente</h3></div></header>
        {resumen && !resumen.actividad.length && <p className="campo-ayuda">Todavía no hay actividad.</p>}
        <ul className="editor-actividad">
          {(resumen?.actividad || []).map((a, i) => (
            <li key={i}><span className="editor-check">✓</span><span>{a.texto}</span><small>{fechaCorta(a.fecha)}</small></li>
          ))}
        </ul>
      </section>
    </div>
  )
}

// ═══════════════════════ MIS TRABAJOS ═══════════════════════

const PESTANAS = [
  { id: 'pendientes', titulo: 'Pendientes', icono: 'menu' },
  { id: 'proceso', titulo: 'En proceso', icono: 'reloj' },
  { id: 'correcciones', titulo: 'Correcciones', icono: 'editar' },
  { id: 'listos', titulo: 'Listos', icono: 'estrella' },
  // sus fechas: cuándo subir y cuándo se entrega cada trabajo
  { id: 'cronograma', titulo: 'Cronograma', icono: 'cronograma' },
]

export function MisTrabajos({ token, detalle }) {
  if (detalle) return <Trabajo key={detalle} token={token} id={detalle} />
  return <ListaTrabajos token={token} />
}

function ListaTrabajos({ token }) {
  const { filas, error, setError } = useTrabajos(token)
  const [pestana, setPestana] = useState('')
  const [tipo, setTipo] = useState('')
  const [buscar, setBuscar] = useState('')
  const lista = useMemo(() => (filas || []).map((t) => ({ ...t, e: estadoTrabajo(t) })), [filas])
  const cuenta = (g) => lista.filter((t) => t.e.grupo === g).length
  // abre en la primera pestaña que tenga algo
  const activa = pestana || PESTANAS.find((p) => p.id !== 'cronograma' && cuenta(p.id))?.id || 'pendientes'
  const visibles = lista.filter((t) => t.e.grupo === activa
    && (!tipo || (tipo === 'fisico' ? t.conFisicas : !t.conFisicas))
    && (!buscar.trim() || `${t.codigo} ${t.cliente} ${t.paquete}`.toLowerCase().includes(buscar.trim().toLowerCase())))

  return (
    <div className="pagina editor-trabajos">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <div className="editor-encabezado"><h2>Mis trabajos</h2><p>Solo tus tareas asignadas.</p></div>
      <div className="editor-pestanas" role="tablist">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={activa === p.id} className={activa === p.id ? 'activa' : ''} onClick={() => setPestana(p.id)}>
            <Icono nombre={p.icono} tamano={18} /> {p.titulo}
            {p.id === 'correcciones' && cuenta(p.id) > 0 && <b>{cuenta(p.id)}</b>}
          </button>
        ))}
      </div>
      {activa === 'cronograma' ? <CronogramaEditor token={token} /> : <>
      <div className="editor-filtros">
        <label>Tipo:
          <select className="selector" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option><option value="digital">Solo fotos</option><option value="fisico">Fotos + impresión</option>
          </select></label>
        <div className="editor-buscar"><Icono nombre="buscar" tamano={18} />
          <input placeholder="Buscar trabajo/cliente…" value={buscar} onChange={(e) => setBuscar(e.target.value)} /></div>
      </div>
      <div className="tabla-envoltura">
        <table className="tabla editor-tabla">
          <thead><tr><th>Trabajo</th><th>Cliente</th><th>Tarea</th><th>Paquete</th><th>Entrega</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>
            {filas === null && <tr><td colSpan="7" className="tabla-vacia">Cargando…</td></tr>}
            {filas && !visibles.length && <tr><td colSpan="7" className="tabla-vacia">No hay trabajos aquí.</td></tr>}
            {visibles.map((t) => (
              <tr key={t.id}>
                <td><span className="codigo-trabajo">{t.codigo}</span></td>
                <td>{t.cliente}</td>
                <td><span className="tarea-trabajo"><Icono nombre="sesiones" tamano={18} /> Fotos</span></td>
                <td>{t.paquete}<span className="tabla-nota">{productosTexto(t)}</span></td>
                <td><span className="tarea-trabajo"><Icono nombre="cronograma" tamano={17} /> {fechaCorta(t.fechaEntrega)}</span></td>
                <td><Estado e={t.e} /></td>
                <td><button type="button" className="boton-borde" onClick={() => ir(t.e.destino || `#panel/fotos/${t.id}`)}>{t.e.accion} ›</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="editor-nota"><Icono nombre="ayuda" tamano={18} /> <strong>Al enviar un trabajo a revisión,</strong> se notificará automáticamente al vendedor para que lo revise y gestione la entrega.</p>
      </>}
    </div>
  )
}

// ═══════════════════════ TRABAJO: EDICIÓN O CORRECCIÓN ═══════════════════════

function Trabajo({ token, id }) {
  const [t, setT] = useState(null)
  const [error, setError] = useState('')
  const [verTrabajoAunque, setVerTrabajoAunque] = useState(false)
  const cargar = () => verEncargo(token, id).then(setT).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [token, id])
  if (!t) return <div className="pagina"><Aviso texto={error} onCerrar={() => setError('')} />{!error && <p className="modulo-estado">Cargando el trabajo…</p>}</div>
  const abierta = (t.correcciones || []).find((k) => k.estado !== 'RESUELTA')
  if (abierta && !verTrabajoAunque) return <Correccion token={token} t={t} k={abierta} onListo={cargar} onVerTrabajo={() => setVerTrabajoAunque(true)} />
  return <Edicion token={token} t={t} onCambio={setT} recargar={cargar} />
}

function Edicion({ token, t, onCambio, recargar }) {
  const [enlace, setEnlace] = useState(t.enlaces?.EDICION || '')
  const [verTodas, setVerTodas] = useState(false)
  const [subida, setSubida] = useState('')
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const e = estadoTrabajo(t)
  const editando = t.estado === 'EDICION' && !t.revision && !t.produccion
  const seleccion = t.seleccion || []
  // las que ya subió el editor; `t` se renueva después de cada subida
  const [editadas, setEditadas] = useState([])
  useEffect(() => {
    let vivo = true
    if (!Number(t.editadas)) { setEditadas([]); return undefined }
    fotosDe(token, t.id).then((fs) => { if (vivo) setEditadas(fs.filter((f) => f.etapa === 'EDICION')) })
      .catch((err) => { if (vivo) setError(err.message) })
    return () => { vivo = false }
  }, [token, t])

  const quitarEditada = async (f) => {
    if (!await preguntar('Se quita de las fotos editadas. Después puedes subir otra en su lugar.', { titulo: `¿Quitar ${f.nombre || 'esta foto'}?`, si: 'Sí, quitar' })) return
    try { await borrarFoto(token, t.id, f.id); recargar() } catch (err) { setError(err.message) }
  }

  const guardarAvance = async () => {
    setError(''); setAviso('')
    if (!enlace.trim()) { setError('Pega el enlace de las fotos editadas en Drive.'); return }
    try { await guardarEnlace(token, t.id, enlace.trim()); setAviso('Avance guardado.'); recargar() } catch (err) { setError(err.message) }
  }
  const subir = async (archivos) => {
    setError('')
    for (let i = 0; i < archivos.length; i += 1) {
      setSubida(`Subiendo ${i + 1} de ${archivos.length}…`)
      try { await subirFoto(token, t.id, archivos[i]) } catch (err) { setError(`${archivos[i].name}: ${err.message}`) }
    }
    setSubida('')
    recargar()
  }
  const terminar = async () => {
    setError(''); setAviso('')
    setOcupado(true)
    try {
      if (enlace.trim() && enlace.trim() !== (t.enlaces?.EDICION || '')) await guardarEnlace(token, t.id, enlace.trim())
      onCambio({ ...t, ...(await terminarEncargo(token, t.id)) })
      recargar()
      setAviso(t.conFisicas ? 'Listo: el trabajo pasó a Producción.' : 'Listo: se envió al vendedor para su revisión.')
    } catch (err) { setError(err.message) }
    setOcupado(false)
  }
  const copiarNombres = async () => {
    const nombres = seleccion.map((f) => (f.nombre || `Foto ${f.orden}`) + (f.comentario ? ` — ${f.comentario}` : '')).join('\n')
    try { await navigator.clipboard.writeText(nombres); setAviso(`Copiaste ${seleccion.length} nombres.`) } catch { setError('No se pudo copiar.') }
  }

  return (
    <div className="pagina editor-edicion">
      <nav className="miga"><a href="#panel/fotos"><Icono nombre="cronograma" tamano={15} /> Mis trabajos</a> / <strong>{t.codigo}</strong></nav>
      <div className="editor-titulo"><h2>Edición de fotografías</h2><Estado e={e} /></div>
      {(t.estado === 'TOMA' || t.estado === 'ABIERTA') && (
        <p className="editor-por-llegar"><Icono nombre="reloj" tamano={18} /> <span><strong>Este trabajo ya es tuyo, pero aún no empieza.</strong> El fotógrafo subió {t.tomadas} fotos y {t.estado === 'TOMA' ? 'falta avisar al cliente para que elija' : `el cliente está eligiendo (${t.elegidas} de ${t.limite || t.tomadas})`}. Te avisaremos cuando envíe su selección para que empieces a editar.</span></p>
      )}
      <div className="editor-infobar">
        <span><Icono nombre="perfil" tamano={18} /> <strong>{t.cliente}</strong></span>
        <span><Icono nombre="catalogo" tamano={18} /> Paquete <strong>{t.paquete}</strong></span>
        <span><Icono nombre="cronograma" tamano={18} /> Entrega <strong className="subrayado">{fechaCorta(t.fechaEntrega)}</strong></span>
      </div>
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />

      <div className="editor-dos">
        <section className="editor-tarjeta">
          <h3>Lo contratado</h3>
          <table className="tabla editor-contratado">
            <thead><tr><th>Ítem</th><th>Cantidad / Detalle</th></tr></thead>
            <tbody>
              <tr><td><Icono nombre="sesiones" tamano={18} /> Fotos editadas</td><td>{t.elegidas} fotos</td></tr>
              {(t.productos || []).map((p, i) => (
                <tr key={i}><td><Icono nombre="pedidos" tamano={18} /> {p.nombre}</td><td>{p.cantidad} {p.cantidad === 1 ? 'unidad' : 'unidades'}{p.medida ? ` ${p.medida}` : ''}<span className="tabla-nota">{p.proceso}</span></td></tr>
              ))}
            </tbody>
          </table>
          {(t.tematica || t.notas) && <p className="editor-notas"><Icono nombre="campana" tamano={18} /> <strong>Notas del cliente:</strong> {[t.tematica, t.notas].filter(Boolean).join(' · ')}</p>}
        </section>
        <section className="editor-tarjeta">
          <h3>Material de trabajo</h3>
          {t.enlaces?.TOMA
            ? <a className="editor-material" href={t.enlaces.TOMA} target="_blank" rel="noopener noreferrer"><Icono nombre="drive" tamano={24} /> Abrir originales en Drive <Icono nombre="externo" tamano={18} /></a>
            : <p className="editor-material vacio"><Icono nombre="drive" tamano={24} /> El fotógrafo no dejó enlace de Drive</p>}
          <button type="button" className="editor-material" onClick={copiarNombres} disabled={!seleccion.length}><Icono nombre="copiar" tamano={22} /> Copiar nombres seleccionados</button>
        </section>
      </div>

      <section className="editor-tarjeta">
        <h3 className="editor-seleccion-titulo"><Icono nombre="sesiones" tamano={20} /> Selección confirmada · {seleccion.length} fotos</h3>
        <div className="editor-seleccion">
          {(verTodas ? seleccion : seleccion.slice(0, 4)).map((f) => (
            <figure key={f.id}>
              <Imagen token={token} ruta={`/${t.id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
              <figcaption>{(f.nombre || `Foto ${f.orden}`).replace(/\.[a-z]+$/i, '')}{f.comentario && <small className="editor-indicacion">💬 «{f.comentario}»</small>}</figcaption>
            </figure>
          ))}
          {seleccion.length > 4 && <button type="button" className="enlace editor-ver-todas" onClick={() => setVerTodas((v) => !v)}>{verTodas ? 'Ver menos' : `Ver las ${seleccion.length} fotos ›`}</button>}
        </div>
        {editando && (
          <div className="editor-editadas">
            <span><strong>Fotos editadas para la app del cliente:</strong> {t.editadas} de {t.elegidas}</span>
            <label className={'boton boton-secundario' + (subida ? ' ocupado' : '')}>{subida || 'Subir editadas'}
              <input type="file" accept="image/jpeg,image/png" multiple disabled={Boolean(subida)} onChange={(ev) => { const a = [...ev.target.files]; ev.target.value = ''; subir(a) }} /></label>
          </div>
        )}
        {editadas.length > 0 && (
          <div className="editor-seleccion editor-subidas">
            {!editando && <strong>Fotos editadas · {editadas.length}</strong>}
            {editadas.map((f, i) => (
              <figure key={f.id}>
                <Imagen token={token} ruta={`/${t.id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto editada ${i + 1}`} />
                {editando && <button type="button" className="editor-quitar" title="Quitar esta foto" aria-label={`Quitar ${f.nombre || `la foto editada ${i + 1}`}`} onClick={() => quitarEditada(f)}>×</button>}
                <figcaption>{(f.nombre || `Editada ${i + 1}`).replace(/\.[a-z]+$/i, '')}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      <div className="editor-enlace">
        <label>Enlace de fotos <u>editadas en Drive</u></label>
        <div className="editor-enlace-campo"><Icono nombre="drive" tamano={18} />
          <input type="url" placeholder="https://drive.google.com/drive/folders/…" value={enlace} disabled={!editando} onChange={(ev) => setEnlace(ev.target.value)} /></div>
      </div>

      {editando ? (
        <div className="editor-pie">
          <p className="editor-nota"><Icono nombre="ayuda" tamano={18} /> {t.conFisicas ? <>Al terminar, el trabajo pasa a <strong>Producción</strong>: {[...new Set((t.productos || []).map((p) => p.proceso))].join(' · ')}.</> : <>Para trabajos <strong>solo digitales</strong>: enviar a revisión del vendedor.</>}</p>
          <button type="button" className="boton-borde grande" onClick={guardarAvance}>Guardar avance</button>
          <button type="button" className="boton grande" disabled={ocupado} onClick={terminar}>
            » {t.conFisicas ? 'Edición terminada · pasar a producción' : 'Edición terminada · enviar a revisión'}</button>
        </div>
      ) : (
        <p className="editor-nota"><Icono nombre="ayuda" tamano={18} /> {e.texto}{e.sub ? ` · ${e.sub}` : ''}.</p>
      )}
    </div>
  )
}

function Correccion({ token, t, k, onListo, onVerTrabajo }) {
  const [respuesta, setRespuesta] = useState(k.respuesta || '')
  const [enlace, setEnlace] = useState(k.enlace || '')
  const [estado, setEstado] = useState(k.estado === 'EN_PROCESO' ? 'EN_PROCESO' : 'EN_PROCESO')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const enviar = async (final) => {
    setError(''); setAviso('')
    if (final && respuesta.trim().length < 5) { setError('Describe qué se corrigió.'); return }
    try {
      await responderCorreccion(token, k.id, { respuesta, enlace, estado, enviar: final || estado === 'CORREGIDO' })
      if (final || estado === 'CORREGIDO') { setAviso('Se envió nuevamente a revisión.'); onListo() } else setAviso('Avance guardado.')
    } catch (err) { setError(err.message) }
  }
  const producto = k.etapa === 'PRODUCCION' ? (t.productos || []).map((p) => p.nombre).join(', ') : 'Edición de fotos'
  return (
    <div className="pagina editor-correccion">
      <nav className="miga"><a href="#panel/inicio"><Icono nombre="inicio" tamano={15} /></a> / <a href="#panel/fotos">Mis trabajos</a> / <a href="#" onClick={(ev) => { ev.preventDefault(); onVerTrabajo() }}>{t.codigo}</a> / <strong>Corrección</strong></nav>
      <div className="editor-titulo">
        <span className="editor-titulo-icono"><Icono nombre="editar" tamano={26} /></span>
        <div><h2>Corrección solicitada <span className="pastilla-trabajo rojo"><Icono nombre="reloj" tamano={15} /> Por corregir</span></h2>
          <p>{t.cliente} · {producto} · Pedido {t.venta || t.codigo}</p></div>
        {t.enlaces?.EDICION && <a className="boton-borde" href={t.enlaces.EDICION} target="_blank" rel="noopener noreferrer"><Icono nombre="ojo" tamano={18} /> Ver diseño aprobado</a>}
      </div>
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />
      <div className="editor-dos">
        <section className="editor-tarjeta">
          <h3><Icono nombre="campana" tamano={20} /> Observación del vendedor</h3>
          <blockquote className="editor-cita">“{k.observacion}”</blockquote>
          <h4>Evidencia</h4>
          <div className="editor-evidencia">
            {k.evidencia ? <a href={k.evidencia} target="_blank" rel="noreferrer"><img src={k.evidencia} alt="Evidencia de la observación" /></a> : <span className="editor-sin-evidencia">Sin foto</span>}
            <div>
              <p><Icono nombre="cronograma" tamano={18} /> {fechaCorta(k.creadoEn)} {hora(k.creadoEn)}</p>
              <p><Icono nombre="perfil" tamano={18} /> Reportado por:<br /><strong>{k.reportadoPor || 'Vendedor'}</strong></p>
            </div>
          </div>
        </section>
        <section className="editor-tarjeta">
          <h3><Icono nombre="llave" tamano={20} /> Tu corrección</h3>
          <label className="campo"><span>¿Qué se corrigió? *</span>
            <textarea rows={3} maxLength={500} value={respuesta} onChange={(ev) => setRespuesta(ev.target.value)}
              placeholder="Describe de forma clara el ajuste realizado (ej. se corrigió el nombre en el diseño y se preparó nuevamente el archivo de impresión)." /></label>
          <label className="campo"><span>Enlace del archivo corregido <em>(opcional)</em></span>
            <input type="url" value={enlace} onChange={(ev) => setEnlace(ev.target.value)} placeholder="Pega aquí el enlace (Drive, Dropbox, etc.)" /></label>
          <label className="campo"><span>Estado de corrección *</span>
            <select className="selector" value={estado} onChange={(ev) => setEstado(ev.target.value)}>
              <option value="EN_PROCESO">En proceso</option><option value="CORREGIDO">Corregido</option>
            </select></label>
          <div className="editor-botones">
            <button type="button" className="boton-borde grande" onClick={() => enviar(false)}>Guardar avance</button>
            <button type="button" className="boton grande" onClick={() => enviar(true)}>Enviar nuevamente a revisión</button>
          </div>
        </section>
      </div>
      <p className="editor-nota"><Icono nombre="ayuda" tamano={18} /> <strong>El vendedor confirma el resultado; reenviar no marca el pedido como entregado.</strong> No se asigna culpa automáticamente ni se cobra al cliente.</p>
    </div>
  )
}

// ═══════════════════════ PRODUCCIÓN ═══════════════════════

const ESTADOS_PRODUCCION = [
  { id: 'POR_IMPRIMIR', titulo: 'Por imprimir' },
  { id: 'EN_IMPRESION', titulo: 'En impresión' },
  { id: 'EN_ARMADO', titulo: 'En armado' },
  { id: 'LISTO_REVISION', titulo: 'Listo para revisión' },
]
const PESTANAS_PRODUCCION = [
  { id: 'imprimir', titulo: 'Por imprimir', estados: ['POR_IMPRIMIR', 'CORRECCION'] },
  { id: 'impresion', titulo: 'En impresión', estados: ['EN_IMPRESION'] },
  { id: 'armar', titulo: 'Por armar', estados: ['EN_ARMADO'] },
  { id: 'listos', titulo: 'Listos', estados: ['LISTO_REVISION', 'APROBADA'] },
]

export function Produccion({ token }) {
  const { filas, error, setError, recargar } = useTrabajos(token)
  const [pestana, setPestana] = useState('')
  const [buscar, setBuscar] = useState('')
  const [elegido, setElegido] = useState(null)
  const enProduccion = (filas || []).filter((t) => t.produccion)
  const deLaPestana = (p) => enProduccion.filter((t) => p.estados.includes(t.produccion))
  const pestanas = PESTANAS_PRODUCCION.filter((p) => p.id === 'listos'
    || (p.id === 'armar' ? enProduccion.some((t) => t.requiereArmado)
      : enProduccion.some((t) => t.requiereImpresion || t.produccion === 'CORRECCION')))
  const activa = pestanas.find((p) => p.id === pestana) || pestanas.find((p) => deLaPestana(p).length) || pestanas[0]
  const visibles = deLaPestana(activa).filter((t) => !buscar.trim() || `${t.codigo} ${t.cliente}`.toLowerCase().includes(buscar.trim().toLowerCase()))
  const t = visibles.find((x) => x.id === elegido) || visibles[0]

  return (
    <div className="pagina editor-produccion">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <div className="produccion-barra">
        {pestanas.map((p) => (
          <button key={p.id} type="button" className={activa.id === p.id ? 'activa' : ''} onClick={() => { setPestana(p.id); setElegido(null) }}>
            {p.id === 'armar' && enProduccion.some((t) => (t.productos || []).some((x) => x.proceso?.includes('encuadernado'))) ? 'Armado / encuadernado' : p.titulo} ({deLaPestana(p).length})</button>
        ))}
        <div className="editor-buscar"><Icono nombre="buscar" tamano={18} /><input placeholder="Buscar por código o cliente…" value={buscar} onChange={(e) => setBuscar(e.target.value)} /></div>
      </div>
      <table className="tabla produccion-tabla">
        <thead><tr><th>TRABAJO</th><th>CLIENTE</th><th>PRODUCTOS</th><th>ENTREGA</th><th>ESTADO</th><th /></tr></thead>
        <tbody>
          {filas === null && <tr><td colSpan="6" className="tabla-vacia">Cargando…</td></tr>}
          {filas && !visibles.length && <tr><td colSpan="6" className="tabla-vacia">No hay trabajos aquí.</td></tr>}
          {visibles.map((x) => (
            <tr key={x.id} className={t && x.id === t.id ? 'elegida' : ''}>
              <td><strong>{x.codigo}</strong></td>
              <td>{x.cliente}</td>
              <td>{(x.productos || []).map((p) => `${p.cantidad} ${p.nombre.toLowerCase()}`).join(' y ') || '—'}</td>
              <td><Icono nombre="cronograma" tamano={16} /> {fechaCorta(x.fechaEntrega)}</td>
              <td><span className={'pastilla-trabajo ' + (x.produccion === 'CORRECCION' ? 'rojo' : 'amarillo')}>
                {x.produccion === 'CORRECCION' ? 'Corrección' : ESTADOS_PRODUCCION.find((s) => s.id === x.produccion)?.titulo || 'Aprobado'}</span></td>
              <td><button type="button" className="boton boton-chico" onClick={() => (x.produccion === 'CORRECCION' ? ir(`#panel/fotos/${x.id}`) : setElegido(x.id))}>
                {x.produccion === 'CORRECCION' ? 'Ver observación' : 'Preparar'}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {t && t.produccion !== 'CORRECCION' && <FichaProduccion key={t.id} token={token} t={t} onCambio={recargar} onError={setError} />}
    </div>
  )
}

function FichaProduccion({ token, t, onCambio, onError }) {
  const estados = ESTADOS_PRODUCCION.filter((s) => (t.estadosProduccion || []).includes(s.id))
  const inicial = ['LISTO_REVISION', 'APROBADA'].includes(t.produccion) ? 'LISTO_REVISION' : t.produccion
  const [estado, setEstado] = useState(estados.some((s) => s.id === inicial) ? inicial : estados[0]?.id)
  const [obs, setObs] = useState(t.produccionObs || '')
  const [aviso, setAviso] = useState('')
  const cerrada = ['LISTO_REVISION', 'APROBADA'].includes(t.produccion)
  const guardar = async (enviar) => {
    setAviso('')
    try {
      await guardarProduccion(token, t.id, { estado: enviar ? 'LISTO_REVISION' : estado, observacion: obs, enviar })
      setAviso(enviar || estado === 'LISTO_REVISION' ? 'Enviado al vendedor para revisión.' : 'Avance guardado.')
      onCambio()
    } catch (e) { onError(e.message) }
  }
  const prep = (p) => cerrada || estado === 'LISTO_REVISION' ? 'Listo'
    : estado === 'EN_ARMADO' ? (p.requiereArmado ? (p.proceso?.includes('encuadernado') ? 'En encuadernado' : 'En armado') : 'Impresión lista')
    : estado === 'EN_IMPRESION' ? (p.requiereImpresion ? 'En impresión' : 'Pendiente de armado')
    : p.requiereImpresion ? 'Por imprimir' : 'Pendiente de armado'
  return (
    <section className="produccion-ficha">
      <div className="produccion-ficha-izq">
        <header>
          <div><h3>{t.codigo} <span>|</span> <small>{t.cliente}</small></h3>
            <p><Icono nombre="cronograma" tamano={16} /> Entrega: {fechaCorta(t.fechaEntrega)}</p></div>
          <span className="diseno-aprobado">✓ Diseño aprobado</span>
        </header>
        <table className="tabla">
          <thead><tr><th>PRODUCTO</th><th>CANTIDAD</th><th>MEDIDA</th><th>PREPARACIÓN</th></tr></thead>
          <tbody>
            {(t.productos || []).map((p, i) => (
              <tr key={i}><td><Icono nombre="pedidos" tamano={18} /> {p.nombre}<span className="tabla-nota">{p.proceso}</span></td><td>{p.cantidad}</td><td>{p.medida || '—'}</td>
                <td><span className={'pastilla-trabajo ' + (prep(p) === 'Por armar' ? 'azul' : prep(p) === 'Listo' ? 'verde' : 'amarillo')}>{prep(p)}</span></td></tr>
            ))}
            {!(t.productos || []).length && <tr><td colSpan="4" className="tabla-vacia">Sin productos físicos.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="produccion-ficha-der">
        <h3>Estado de producción</h3>
        <div className="produccion-estados">
          {estados.map((s) => (
            <label key={s.id} className={estado === s.id ? 'activa' : ''}>
              <input type="radio" name="produccion" checked={estado === s.id} disabled={cerrada} onChange={() => setEstado(s.id)} /> {s.id === 'EN_ARMADO' && (t.productos || []).filter((p) => p.requiereArmado).every((p) => p.proceso?.includes('encuadernado')) ? 'En encuadernado' : s.titulo}
            </label>
          ))}
        </div>
        <label className="campo"><span>Observación (opcional)</span>
          <textarea rows={3} maxLength={500} value={obs} disabled={cerrada} onChange={(e) => setObs(e.target.value)} placeholder="Ej.: Imprimir en papel brillante." /></label>
        {aviso && <p className="perfil-resultado">{aviso}</p>}
        {cerrada ? <p className="campo-ayuda">{t.produccion === 'APROBADA' ? 'El vendedor ya lo aprobó.' : 'Enviado: el vendedor lo está revisando.'}</p> : (
          <div className="editor-botones">
            <button type="button" className="boton-borde grande" onClick={() => guardar(false)}>Guardar avance</button>
            <button type="button" className="boton grande" onClick={() => guardar(true)}>Enviar al vendedor para revisión</button>
          </div>
        )}
      </div>
      <p className="editor-nota produccion-ayuda"><Icono nombre="ayuda" tamano={18} /> <strong>Ayuda:</strong> El vendedor revisa antes de avisar al cliente y registrar la entrega.</p>
    </section>
  )
}
