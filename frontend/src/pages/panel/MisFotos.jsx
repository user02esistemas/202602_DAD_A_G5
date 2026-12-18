import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { Confirmar, Imagen, useGaleria } from '../../components/Galeria.jsx'
import { avanzar, comentarFoto, cuantas, marcarFavorita, misGalerias } from '../../galerias.js'
import { AvancePedido, usePortal } from './Portal.jsx'
import { HORA_LIMITE_ELEGIR } from '../../portalDatos.js'

/**
 * MIS FOTOS — tres pestañas:
 *  · Por elegir: vistas previas con marca de agua; corazón hasta el límite.
 *  · Elegidas: lo que eligió (con su indicación opcional).
 *  · Descargar alta calidad: Drive de editadas y originales, SOLO con todo pagado.
 * Al aceptar la selección ya no se puede cambiar (aviso + casilla).
 */
const dosDig = (n) => String(n).padStart(2, '0')
const ddmm = (d) => `${dosDig(d.getDate())}/${dosDig(d.getMonth() + 1)}`
const numero = (n) => `Foto ${dosDig(n)}`
const ir = (hash) => { window.location.hash = hash }
const nombreSesion = (g) => {
  const t = (g.paquete || g.asunto || 'Sesión').split(' - ')[0].trim()
  return /^sesi[oó]n/i.test(t) ? t : `Sesión ${t.toLowerCase()}`
}

export default function MisFotos({ token, detalle }) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!detalle) misGalerias(token).then(setLista).catch((e) => setError(e.message))
  }, [token, detalle])

  if (detalle) return <MiSesion key={detalle} token={token} id={detalle} />
  if (error) return <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} />
  if (!lista) return <p className="modulo-estado">Cargando tus fotos…</p>
  if (lista.length === 1) return <MiSesion key={lista[0].id} token={token} id={String(lista[0].id)} />

  const estadoCliente = (g) => {
    if (g.estado === 'ABIERTA') return g.limite && g.favoritas >= g.limite ? ['Lista para enviar', 'dorada'] : ['Por elegir', 'dorada']
    if (g.estado === 'TOMA') return ['Pronto tus fotos', '']
    if (g.estado === 'EDICION') return ['Editando', 'azul']
    if (g.estado === 'ENVIADA') return ['Editadas · falta pago', 'ambar']
    return ['Lista', 'verde']
  }
  const porElegir = lista.filter((g) => g.estado === 'ABIERTA')
  return (
    <div className="pc">
      <div className="pc-fotos-cabecera">
        <h2>Tus sesiones de fotos</h2>
        <p className="pc-gris">{porElegir.length
          ? `Tienes ${porElegir.length === 1 ? '1 sesión' : `${porElegir.length} sesiones`} para elegir fotos. Entra a cada una y toca el corazón en tus favoritas.`
          : 'Aquí verás tus fotos de cada sesión.'}</p>
      </div>
      {!lista.length && <p className="pc-vacio">Todavía no tienes fotos. Aparecerán aquí después de tu sesión.</p>}
      <div className="pc-sesiones-fotos">
        {lista.map((g) => {
          const [estado, clase] = estadoCliente(g)
          const pct = g.limite ? Math.min(100, Math.round((g.favoritas / g.limite) * 100)) : 0
          return (
            <a key={g.id} className="pc-sesion-foto" href={`#panel/mis-fotos/${g.id}`}>
              <span className="pc-sesion-foto-portada">
                {g.portada ? <Imagen token={token} ruta={`/${g.id}/fotos/${g.portada}/vista`} alt="" /> : <Icono nombre="imagen" tamano={40} />}
                <span className={'pc-pastilla ' + clase}>{estado}</span>
              </span>
              <span className="pc-sesion-foto-cuerpo">
                <strong>{nombreSesion(g)}</strong>
                <small className="pc-gris">{ddmm(new Date(g.inicio))} · {cuantas(g.totalFotos, 'foto', 'fotos')}</small>
                {g.estado === 'ABIERTA' && g.limite > 0 && <>
                  <span className="pc-sesion-foto-meta">Elige <b>{g.limite}</b> fotos · llevas <b>{g.favoritas}</b></span>
                  <span className="pc-progreso-fotos"><span style={{ width: `${pct}%` }} /></span>
                </>}
                <span className={'pc-sesion-foto-boton' + (g.estado === 'ABIERTA' ? ' principal' : '')}>
                  {g.estado === 'ABIERTA' ? <><Icono nombre="corazon" tamano={16} /> Elegir fotos</> : 'Ver fotos'} ›
                </span>
              </span>
            </a>
          )
        })}
      </div>
    </div>
  )
}

function MiSesion({ token, id }) {
  const { galeria, setGaleria, fotos, setFotos, error, cargar, tocar } = useGaleria(token, id)
  const [pestana, setPestana] = useState('')
  const [abierta, setAbierta] = useState(null)
  const [confirmar, setConfirmar] = useState(false)
  const [enviada, setEnviada] = useState(false)
  const [aviso, setAviso] = useState('')
  const guardando = useRef(new Set())
  const { d: portal } = usePortal(token, galeria?.estado)
  const pedido = portal?.pedidos.find((p) => String(p.sesionId) === String(id))

  if (error && !galeria) return <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} />
  if (!galeria || !fotos) return <p className="modulo-estado">Cargando fotos…</p>

  const puede = galeria.estado === 'ABIERTA' && galeria.pagoParaElegir == null
  const limite = galeria.limite || 0
  const originales = fotos.filter((f) => f.etapa !== 'EDICION')
  const editadas = fotos.filter((f) => f.etapa === 'EDICION')
  const listaElegidas = originales.filter((f) => f.favorita)
  const elegidas = listaElegidas.length
  const completa = elegidas > 0 && (!limite || elegidas === limite)
  const faltan = limite ? Math.max(0, limite - elegidas) : 0
  const driveEditadas = galeria.enlaces?.EDICION
  const driveOriginales = galeria.enlaces?.TOMA
  const pagado = Number(galeria.saldo || 0) <= 0
  const vista = pestana || (puede ? 'elegir' : driveEditadas ? 'descargar' : 'elegidas')
  // plazo medido desde la fecha de entrega del pedido (el servidor lo calcula)
  const hasta = galeria.limiteElegir ? `${ddmm(new Date(`${galeria.limiteElegir}T12:00:00`))} a las ${HORA_LIMITE_ELEGIR}`
    : !galeria.fechaEntrega && galeria.entregadaEn ? ddmm(new Date(new Date(galeria.entregadaEn).getTime() + 3 * 86400000)) : ''
  const subida = galeria.enlacesInfo?.EDICION?.fecha ? new Date(galeria.enlacesInfo.EDICION.fecha) : null
  const disponibleHasta = subida ? ddmm(new Date(subida.getTime() + 90 * 86400000)) : ''

  async function alternar(foto) {
    if (!puede || guardando.current.has(foto.id)) return
    const favorita = !foto.favorita
    if (favorita && limite && elegidas >= limite) {
      setAviso(`Ya elegiste tus ${limite} fotos. Quita una (toca su corazón) para cambiarla por otra.`)
      return
    }
    const poner = (v) => setFotos((fs) => fs.map((f) => (f.id === foto.id ? { ...f, favorita: v } : f)))
    guardando.current.add(foto.id)
    setAviso('')
    tocar()
    poner(favorita)
    try {
      await marcarFavorita(token, id, foto.id, favorita)
    } catch (e) {
      poner(!favorita)
      setAviso(e.message)
    } finally {
      guardando.current.delete(foto.id)
      tocar()
    }
  }

  async function comentar(foto, texto) {
    const limpio = texto.trim()
    if ((foto.comentario || '') === limpio) return
    tocar()
    setFotos((fs) => fs.map((f) => (f.id === foto.id ? { ...f, comentario: limpio || null } : f)))
    try { await comentarFoto(token, id, foto.id, limpio) } catch (e) { setAviso(e.message) } finally { tocar() }
  }

  async function enviar() {
    tocar()
    try {
      setGaleria(await avanzar(token, id, 'enviar'))
      setEnviada(true)
    } catch (e) {
      setAviso(e.message)
      cargar().catch(() => {})
    }
    setConfirmar(false)
  }

  const corazon = (f, grande) => (
    <button type="button" className={'pc-corazon' + (f.favorita ? ' si' : '') + (grande ? ' grande' : '')} disabled={!puede}
      aria-pressed={f.favorita} aria-label={`${f.favorita ? 'Quitar' : 'Elegir'} la ${numero(f.orden).toLowerCase()}`}
      onClick={(e) => { e.stopPropagation(); alternar(f) }}>
      <Icono nombre="corazon" tamano={grande ? 20 : 16} />
    </button>
  )

  const codigo = (f, i, nombreLista) => f.nombre || (nombreLista === 'editadas' ? numero(i + 1) : numero(f.orden))

  const rejilla = (lista, nombreLista, conPie) => (
    <div className="pc-galeria">
      {lista.map((f, i) => (
        <figure key={f.id} className={'pc-galeria-item' + (f.favorita && nombreLista !== 'editadas' ? ' elegida' : '')}>
          <button type="button" className="pc-galeria-img" onClick={() => setAbierta({ lista: nombreLista, i })} aria-label={`Ver ${codigo(f, i, nombreLista)} en grande`}>
            <Imagen token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={codigo(f, i, nombreLista)} />
          </button>
          <figcaption>
            <span className="pc-galeria-nombre" title={codigo(f, i, nombreLista)}>{codigo(f, i, nombreLista)}</span>
            {nombreLista !== 'editadas' && (puede ? corazon(f) : f.favorita && <span className="pc-corazon si fijo"><Icono nombre="corazon" tamano={16} /></span>)}
          </figcaption>
          {conPie && f.comentario && <small className="pc-galeria-nota">«{f.comentario}»</small>}
        </figure>
      ))}
    </div>
  )

  // el contenido de cada pestaña, con el nombre de la sesión sobre el borde
  const marco = (contenido, titulo = `${galeria.codigo} · ${nombreSesion(galeria)}`) => (
    <fieldset className="pc-marco">
      <legend>{titulo}</legend>
      {contenido}
    </fieldset>
  )

  return (
    <div className="pc">
      <AvancePedido d={portal} pedido={pedido} />
      <div className="pc-cabeza-fotos">
        <div className="pc-pestanas" role="tablist">
          <button type="button" role="tab" aria-selected={vista === 'elegir'} onClick={() => setPestana('elegir')}><Icono nombre="imagen" tamano={19} /> Por elegir</button>
          <button type="button" role="tab" aria-selected={vista === 'elegidas'} onClick={() => setPestana('elegidas')}><Icono nombre="corazon" tamano={19} /> Elegidas ({elegidas})</button>
          <button type="button" role="tab" aria-selected={vista === 'descargar'} onClick={() => setPestana('descargar')}><Icono nombre="descargar" tamano={19} /> Descargar alta calidad</button>
        </div>
      </div>

      {puede && vista !== 'descargar' && (
        <aside className="pc-aviso-seleccion" aria-label="Plazo para confirmar tus fotos">
          <Icono nombre="reloj" tamano={24} />
          <div>
            <strong>{hasta ? `Elige y confirma tus fotos hasta el ${hasta}` : 'Elige tus fotos y confirma tu selección'}</strong>
            <p>Pulsa <b>«Aceptar selección»</b> al terminar.</p>
            <p className="pc-aviso-reprograma">Si no eliges dentro del plazo, <b>se REPROGRAMARÁ tu fecha de ENTREGA</b>.</p>
          </div>
        </aside>
      )}

      {vista === 'elegir' && marco(puede ? (
        <>
          <div className={'pc-meta-elegir' + (completa ? ' lista' : '')}>
            <span className="pc-meta-icono"><Icono nombre="corazon" tamano={24} /></span>
            <div className="pc-meta-texto">
              <strong>{limite ? (completa ? `${limite} fotos elegidas · falta confirmar` : `Elige ${limite} fotos de esta sesión`) : 'Elige tus fotos favoritas'}</strong>
              <small>{limite && !completa ? `Te ${faltan === 1 ? 'falta 1 foto' : `faltan ${faltan} fotos`}. ` : completa ? 'Revisa tus fotos y pulsa «Aceptar selección». ' : ''}Toca una foto para verla en grande.</small>
              {limite > 0 && <span className="pc-progreso-fotos"><span style={{ width: `${Math.min(100, Math.round((elegidas / limite) * 100))}%` }} /></span>}
            </div>
            <span className="pc-meta-cuenta"><b>{elegidas}</b>/{limite || '—'}</span>
          </div>
          {rejilla(originales, 'originales', false)}
          <div className="pc-pie-elegir">
            <p className="pc-gris"><Icono nombre="candado" tamano={14} /> Vista previa en baja calidad con marca de agua. Al aceptar, tu selección queda bloqueada y ya no podrás cambiarla.</p>
            <button type="button" className="boton" disabled={!completa} onClick={() => setConfirmar(true)}>Aceptar selección</button>
          </div>
        </>
      ) : galeria.pagoParaElegir != null ? (
        <Bloqueo texto={`Tus fotos ya están listas. Para verlas y elegirlas, paga tu cuota 2 (S/ ${Number(galeria.pagoParaElegir).toFixed(2)}).`} boton="Ver mis pagos" destino="#panel/mis-pagos" />
      ) : galeria.estado === 'TOMA' ? (
        <Bloqueo texto="Después de tu sesión subiremos aquí tus fotos para que elijas las que más te gustan. Te avisaremos." />
      ) : (
        <section className="pc-seleccion-confirmada" aria-label="Selección confirmada">
          <span className="pc-seleccion-confirmada-icono"><Icono nombre="check" tamano={28} /></span>
          <h3>Ya confirmaste tus fotos</h3>
          <p>Tu selección de {cuantas(elegidas, 'foto', 'fotos')} quedó guardada. No tienes fotos pendientes por elegir.</p>
          <button type="button" className="boton" onClick={() => setPestana('elegidas')}>Ver mis fotos elegidas</button>
        </section>
      ))}

      {vista === 'elegidas' && marco(
        elegidas ? <>
          <p className="pc-contador"><strong>{limite ? `${elegidas} de ${limite}` : elegidas} elegidas</strong>
            <span className="pc-gris">{puede ? ' · toca una foto para dejarle una indicación (ej.: «en blanco y negro»)' : ' · selección aceptada'}</span></p>
          {rejilla(listaElegidas, 'elegidas', true)}
          {puede && <div className="pc-pie-elegir">
            <p className="pc-gris">{completa ? 'Revisa bien: al aceptar ya no podrás cambiarlas.' : `Te ${faltan === 1 ? 'falta 1 foto' : `faltan ${faltan} fotos`} para completar tu paquete.`}</p>
            <button type="button" className="boton" disabled={!completa} onClick={() => setConfirmar(true)}>Aceptar selección</button>
          </div>}
        </> : <Bloqueo texto={puede ? 'Todavía no elegiste ninguna. Ve a «Por elegir» y toca el corazón.' : 'Aquí verás las fotos que elijas.'}
          boton={puede ? 'Elegir fotos' : null} onBoton={() => setPestana('elegir')} />
      )}

      {vista === 'descargar' && <>
        {marco(<div className="pc-descargas">
          <div className="pc-caja pc-descarga">
            <span className={'pc-drive' + (driveEditadas ? '' : ' apagado')}><Icono nombre="drive" tamano={24} /></span>
            <div>
              <strong>{editadas.length || limite || ''} fotos editadas · alta calidad</strong>
              <p className="pc-gris">{driveEditadas
                ? `Enlace de Google Drive del editor${subida ? ` · Subido el ${ddmm(subida)} · Disponible hasta el ${disponibleHasta}` : ''}`
                : !pagado ? `Se habilita cuando completes tu pago (falta S/ ${Number(galeria.saldo).toFixed(2)}).`
                : galeria.estado === 'EDICION' || galeria.estado === 'ABIERTA' ? 'Se habilita cuando terminemos de editarlas.'
                : 'Se habilita al recoger tu pedido.'}</p>
            </div>
            {driveEditadas
              ? <a className="boton-borde" href={driveEditadas} target="_blank" rel="noopener noreferrer"><Icono nombre="externo" tamano={16} /> Abrir carpeta</a>
              : <span className="pc-bloqueado"><Icono nombre="candado" tamano={14} /> Bloqueado</span>}
          </div>
          <div className="pc-caja pc-descarga">
            <span className={'pc-drive' + (driveOriginales ? '' : ' apagado')}><Icono nombre="drive" tamano={24} /></span>
            <div>
              <strong>Todas las fotos de la sesión (sin editar)</strong>
              <p className="pc-gris">{driveOriginales
                ? `Fotos originales · Disponible hasta el ${disponibleHasta || '—'}`
                : 'Solo si tu paquete lo incluye · se habilita cuando completes todo tu pago.'}</p>
            </div>
            {driveOriginales
              ? <a className="boton-borde" href={driveOriginales} target="_blank" rel="noopener noreferrer"><Icono nombre="externo" tamano={16} /> Abrir carpeta</a>
              : <span className="pc-bloqueado"><Icono nombre="candado" tamano={14} /> Bloqueado</span>}
          </div>
        </div>)}
        {driveEditadas && editadas.length > 0 && marco(rejilla(editadas, 'editadas', false),
          <>Tus fotos editadas <span className="pc-gris">· vista previa</span></>)}
      </>}

      <footer className="pc-pie-sesion">
        {vista === 'descargar' && <p className="pc-nota"><Icono nombre="info" tamano={22} /> <span><strong>¿No sabes usar Drive?</strong><b>Trae tu USB</b> al estudio y te copiamos tus fotos ahí.</span></p>}
        <dl className="pc-datos-sesion">
          {[
            ['Sesión', ddmm(new Date(galeria.inicio))],
            ['Paquete', limite > 0 && `${limite} fotos`],
            ['Fotógrafo', galeria.fotografo?.split(' ')[0]],
            ['Editor', galeria.estado !== 'ABIERTA' && galeria.editor?.split(' ')[0]],
            ['Entrega', galeria.fechaEntrega && ddmm(new Date(`${galeria.fechaEntrega}T12:00:00`))],
          ].filter(([, valor]) => valor).map(([nombre, valor]) => <div key={nombre}><dt>{nombre}</dt><dd>{valor}</dd></div>)}
        </dl>
      </footer>

      {abierta && (
        <Visor {...{ token, id, puede, limite, elegidas, alternar, comentar }}
          fotos={abierta.lista === 'elegidas' ? listaElegidas : abierta.lista === 'editadas' ? editadas : originales}
          editada={abierta.lista === 'editadas'} indice={abierta.i}
          onIndice={(i) => setAbierta({ ...abierta, i })} onCerrar={() => setAbierta(null)} />
      )}

      <Aviso texto={aviso} onCerrar={() => setAviso('')} />

      {confirmar && (
        <Confirmar titulo="¿Aceptar tu selección?" boton="Sí, aceptar" onSi={enviar} onNo={() => setConfirmar(false)}
          acepta="Entiendo que después ya no podré cambiar mis fotos.">
          <p>Vas a enviar <strong>{cuantas(elegidas, 'foto', 'fotos')}</strong> al editor:</p>
          <div className="confirmar-fotos">
            {listaElegidas.map((f) => <Imagen key={f.id} token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={numero(f.orden)} />)}
          </div>
          <p className="confirmar-alerta"><strong>⚠️ Esta acción no se puede deshacer.</strong> Después de aceptar ya no podrás volver a seleccionar, quitar ni cambiar tus fotos.</p>
        </Confirmar>
      )}

      {enviada && (
        <div className="notificacion-fondo">
          <section className="notificacion-modal notificacion-ok" role="alertdialog" aria-modal="true" aria-label="Selección aceptada">
            <div className="notificacion-icono">✓</div>
            <h3>¡Selección enviada!</h3>
            <p>Enviaste {cuantas(elegidas, 'foto', 'fotos')} al editor. Te avisaremos cuando estén listas.</p>
            <button type="button" className="boton" autoFocus onClick={() => { setEnviada(false); setPestana('elegidas') }}>Entendido</button>
          </section>
        </div>
      )}
    </div>
  )
}

function Bloqueo({ texto, boton, destino, onBoton }) {
  return (
    <div className="pc-caja pc-bloqueo">
      <Icono nombre="candado" tamano={22} />
      <p>{texto}</p>
      {boton && <button type="button" className="boton" onClick={() => (onBoton ? onBoton() : ir(destino))}>{boton}</button>}
    </div>
  )
}

/** Visor tipo galería: la foto entera en fondo oscuro, flechas a los lados
 *  y abajo el código del archivo, el corazón y la indicación opcional. */
function Visor({ token, id, fotos, indice, onIndice, onCerrar, puede, limite, elegidas, alternar, comentar, editada }) {
  const f = fotos[Math.min(indice, fotos.length - 1)]
  const caja = useRef(null)
  const toque = useRef(null)
  const [nota, setNota] = useState(false)
  useEffect(() => { caja.current?.focus() }, [])
  useEffect(() => { setNota(false) }, [indice])
  if (!f) return null
  const mover = (n) => onIndice(Math.max(0, Math.min(fotos.length - 1, indice + n)))
  const nombre = f.nombre || (editada ? numero(indice + 1) : numero(f.orden))

  return createPortal(
    <div className="pc-visor-fondo" role="dialog" aria-modal="true" aria-label={nombre} tabIndex={-1} ref={caja}
      onKeyDown={(e) => {
        if (e.target.tagName === 'TEXTAREA') return
        if (e.key === 'Escape') onCerrar()
        if (e.key === 'ArrowLeft') mover(-1)
        if (e.key === 'ArrowRight') mover(1)
      }}
      onTouchStart={(e) => { toque.current = e.touches.length === 1 ? e.touches[0].clientX : null }}
      onTouchEnd={(e) => {
        if (toque.current === null) return
        const d = e.changedTouches[0].clientX - toque.current
        if (Math.abs(d) > 50) mover(d > 0 ? -1 : 1)
      }}>
      <header className="pc-visor-arriba">
        <span>{nombre}</span>
        <span className="pc-visor-pos">{indice + 1} / {fotos.length}</span>
        <button type="button" onClick={onCerrar} aria-label="Cerrar"><Icono nombre="cerrar" tamano={24} /></button>
      </header>

      <div className="pc-visor-escena" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
        <button type="button" className="pc-visor-flecha" onClick={() => mover(-1)} disabled={indice === 0} aria-label="Foto anterior">‹</button>
        <div className="pc-visor-foto">
          <Imagen key={f.id} token={token} ruta={`/${id}/fotos/${f.id}/vista`} alt={nombre} />
        </div>
        <button type="button" className="pc-visor-flecha" onClick={() => mover(1)} disabled={indice >= fotos.length - 1} aria-label="Foto siguiente">›</button>
      </div>

      <footer className="pc-visor-abajo">
        <strong className="pc-visor-nombre">{nombre}</strong>
        {!editada && (puede ? (
          <button type="button" className={'pc-visor-elegir' + (f.favorita ? ' si' : '')} onClick={() => alternar(f)}>
            <Icono nombre="corazon" tamano={22} /> {f.favorita ? 'Elegida' : 'Elegir esta foto'}
          </button>
        ) : f.favorita && <span className="pc-visor-elegir si fijo"><Icono nombre="corazon" tamano={22} /> Elegida</span>)}
        {!editada && limite > 0 && <span className="pc-visor-cuenta">{elegidas} de {limite} elegidas</span>}
        {!editada && puede && f.favorita && (
          <button type="button" className="pc-visor-nota-boton" onClick={() => setNota((v) => !v)}>{f.comentario ? '✎ Editar indicación' : '+ Agregar indicación'}</button>
        )}
        {!editada && !puede && f.comentario && <span className="pc-visor-cuenta">Tu indicación: «{f.comentario}»</span>}
        {nota && (
          <textarea key={f.id} className="pc-visor-nota" autoFocus defaultValue={f.comentario || ''} maxLength={300} rows={2}
            placeholder="Ej.: en blanco y negro" onBlur={(e) => { comentar(f, e.target.value); setNota(false) }} />
        )}
        <span className="pc-visor-aviso">{editada ? 'Vista previa de tu foto editada' : 'Vista previa con marca de agua'} · usa las flechas ‹ › para pasar</span>
      </footer>
    </div>,
    document.body,
  )
}
