import { useEffect, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import ComprobanteCampo from '../../components/ComprobanteCampo.jsx'
import { SelectorMetodo, useMetodos, textosComprobante } from '../../components/MetodoPago.jsx'
import Icono from '../../components/Icono.jsx'
import { Ampliada, Confirmar, Imagen, useGaleria } from '../../components/Galeria.jsx'
import Acceso from '../../components/Acceso.jsx'
import MaterialSesion from '../../components/MaterialSesion.jsx'
import { aprobarEncargo, asignarEditor, editoresActivos, pedirCorreccion, sesionAgenda, verEncargo } from '../../api.js'
import AgendaEditor from './AgendaEditor.jsx'
import {
  avanzar, borrarArchivo, borrarFoto, cuantas, descargar, ESTADOS, estadoDe, guardarEnlace, listarGalerias, nombreSesion,
  lugarDe, plazoDe,   nuevaClave, subirArchivo, subirFoto,
} from '../../galerias.js'

/** FOTOS — el estudio atiende al cliente, sube sus fotos, cobra e imprime. */
export default function Fotos({ token, permisos, detalle }) {
  const puede = (p) => (permisos || []).includes(p)
  // las claves sólo se conocen al crearlas: se muestran una vez
  const [acceso, setAcceso] = useState(null)
  // el fotógrafo tiene su propia vista, por pasos
  const fotografo = puede('fotos.subir') && !puede('fotos.publicar') && !puede('pedidos.gestionar')
  const editor = puede('fotos.publicar') && !puede('pedidos.gestionar')
  return (
    <>
      {detalle
        ? fotografo
          ? <PasosFotografo key={detalle} token={token} id={detalle} />
          : editor
          ? <PasosEditor key={detalle} token={token} id={detalle} />
          : <Sesion key={detalle} token={token} id={detalle} puede={puede} onAcceso={setAcceso} />
        : editor ? <AgendaEditor token={token} /> : <Listado token={token} fotografo={fotografo} />}
      {acceso && <Acceso {...acceso} onCerrar={() => setAcceso(null)} />}
    </>
  )
}

function Listado({ token, fotografo }) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  const [buscar, setBuscar] = useState('')
  const [estado, setEstado] = useState('')
  const [filtros, setFiltros] = useState(false)

  useEffect(() => {
    let vivo = true
    const t = setTimeout(() => {
      listarGalerias(token, { buscar: buscar.trim(), estado })
        .then((d) => { if (vivo) { setLista(d); setError('') } })
        .catch((e) => { if (vivo) { setLista([]); setError(e.message) } })
    }, buscar ? 300 : 0)
    return () => { vivo = false; clearTimeout(t) }
  }, [token, buscar, estado])

  const abrir = (g) => { window.location.hash = `#panel/fotos/${g.id}` }

  return (
    <div className="pagina pagina-clientes pagina-ventas">
      <div className="pagina-barra">
        <div className="clientes-busqueda-principal">
          <input className="buscar" type="search" placeholder="Buscar por código, cliente, DNI o RUC…" aria-label="Buscar por código, cliente, DNI o RUC"
            value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          <button type="button" className="boton boton-buscar-documento" aria-label="Buscar sesión" title="Buscar sesión"><Icono nombre="buscar" tamano={18} /></button>
        </div>
        <button type="button" className="boton boton-filtros-clientes" aria-label="Mostrar filtros" title="Mostrar filtros"
          aria-expanded={filtros} onClick={() => setFiltros((v) => !v)}><Icono nombre="filtros" tamano={18} /></button>
      </div>
      {filtros && (
        <div className="clientes-filtros-desplegable">
          <label className="campo"><span>Estado</span>
            <select className="selector" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.estudio}</option>)}
            </select>
          </label>
        </div>
      )}

      <Aviso texto={error} onCerrar={() => setError('')} />
      {!lista && <p className="modulo-estado">Cargando sesiones…</p>}
      {lista && !lista.length && !error && (
        <p className="modulo-estado">{buscar || estado ? 'Ninguna sesión coincide.' : 'Todavía no hay sesiones.'}</p>
      )}

      {fotografo && <p className="campo-ayuda">Después de cada sesión: sube las fotos para que el cliente elija, deja el material en alta calidad para el editor y avisa al cliente.</p>}
      {lista?.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla tabla-codigo">
            <thead><tr><th>CÓDIGO</th><th>CLIENTE</th><th>SESIÓN</th><th>FOTOS</th><th>ELEGIDAS</th><th>ESTADO</th><th>ACCIONES</th></tr></thead>
            <tbody>
              {lista.map((g) => (
                <tr key={g.id} className="fila-clicable" onClick={() => abrir(g)}>
                  <td><strong>{g.codigo}</strong>{g.ventaCodigo && <span className="tabla-nota">Venta {g.ventaCodigo}</span>}</td>
                  <td>{g.cliente}<span className="tabla-nota">{g.documento || ''}</span></td>
                  <td>{nombreSesion(g.inicio)}<span className="tabla-nota">{g.fotografo || 'Sin fotógrafo'}{g.lugar && g.lugar !== 'ESTUDIO' && ` · ${g.lugar === 'FUERA' ? 'Fuera de la ciudad' : 'Exterior'}`}</span></td>
                  <td>{g.totalFotos}</td>
                  <td>{g.limite ? `${g.favoritas} de ${g.limite}` : g.favoritas}</td>
                  <td>{fotografo ? <span className={`pastilla ${g.estado === 'TOMA' ? 'neutro' : 'dorado'}`}>{pasoFotografo(g)}</span>
                    : <span className={`pastilla ${estadoDe(g).clase}`}>{estadoDe(g).estudio}</span>}{plazoDe(g) && <> <span className={`pastilla ${plazoDe(g).clase}`}>{plazoDe(g).corto}</span></>}</td>
                  <td className="tabla-acciones">
                    <a className="enlace" href={`#panel/fotos/${g.id}`} aria-label={`Abrir la sesión de ${g.cliente}`} title="Abrir la sesión"
                      onClick={(e) => e.stopPropagation()}><Icono nombre="ojo" tamano={17} /></a>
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

function Sesion({ token, id, puede, onAcceso }) {
  const { galeria, setGaleria, fotos, error, cargar, tocar } = useGaleria(token, id)
  const [abierta, setAbierta] = useState(null)
  const [filtro, setFiltro] = useState('')
  const [subida, setSubida] = useState(null)
  const [fallo, setFallo] = useState('')
  const [avisoCuentaVisto, setAvisoCuentaVisto] = useState(false)
  const [modal, setModal] = useState('')
  const [quitar, setQuitar] = useState(null)
  const [nota, setNota] = useState('')
  const [bajando, setBajando] = useState(false)

  if (error && !galeria) return <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} />
  if (!galeria || !fotos) return <p className="modulo-estado">Cargando fotos…</p>

  const { estado } = galeria
  const plazo = plazoDe(galeria)
  const gestiona = puede('pedidos.gestionar')
  // El fotógrafo sube, el cliente elige y el editor edita e imprime
  const edita = puede('fotos.publicar')
  const interno = puede('fotos.subir')
  const etapa = estado === 'TOMA' ? 'TOMA' : 'EDICION'
  const sube = estado === 'TOMA' ? interno : edita && (estado === 'EDICION' || estado === 'ENVIADA')
  const elegidas = fotos.filter((f) => f.favorita)
  const originales = fotos.filter((f) => f.etapa === 'TOMA')
  const editadas = fotos.filter((f) => f.etapa === 'EDICION')
  const seleccionEnviada = ['EDICION', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA'].includes(estado)
  const muestraEditadas = seleccionEnviada && (interno || editadas.length > 0)
  const sinCuenta = galeria.tieneCuenta === false
  const archivos = galeria.archivos || []
  const enlaces = galeria.enlaces || {}
  const pestanas = [
    ['TOMA', `Del fotógrafo (${originales.length})`, originales],
    ...(estado !== 'TOMA' ? [['ELEGIDAS', `Elegidas (${galeria.limite ? `${elegidas.length} de ${galeria.limite}` : elegidas.length})`, elegidas]] : []),
    ...(muestraEditadas ? [['EDICION', `Editadas (${editadas.length})`, editadas]] : []),
  ]
  // el editor empieza viendo lo que tiene que editar
  const inicial = muestraEditadas && editadas.length ? 'EDICION' : estado === 'EDICION' ? 'ELEGIDAS' : 'TOMA'
  const ver = pestanas.some(([k]) => k === filtro) ? filtro : inicial
  const visibles = pestanas.find(([k]) => k === ver)?.[2] || []
  const vacio = ver === 'ELEGIDAS' ? 'El cliente todavía no eligió ninguna.'
    : sube && ver === etapa ? (estado === 'TOMA' ? 'Sube las fotos sueltas para que el cliente elija. El RAR y el Drive son para el editor.' : 'Sube las fotos ya editadas. El cliente no las verá hasta que le avises.')
      : estado === 'TOMA' ? 'El fotógrafo todavía no subió las fotos.'
        : estado === 'EDICION' ? 'El editor está preparando las fotos.' : 'No hay fotos.'

  async function subir(archivos) {
    const lista = [...archivos]
    if (!lista.length) return
    setFallo('')
    const malas = []
    for (let i = 0; i < lista.length; i += 1) {
      setSubida(`Subiendo ${i + 1} de ${lista.length}…`)
      const comprimido = /\.(rar|zip)$/i.test(lista[i].name)
      try {
        await (comprimido ? subirArchivo : subirFoto)(token, id, lista[i])
      } catch (e) {
        malas.push(`${lista[i].name}: ${e.status === 413 ? 'pesa demasiado' : e.message}`)
      }
      if (i % 5 === 4) cargar().catch(() => {})
    }
    setSubida(null)
    setFiltro('')
    if (malas.length) setFallo(`No se subieron ${malas.length}: ${malas.slice(0, 3).join(' · ')}`)
    cargar().catch((e) => setFallo(e.message))
  }

  async function hacer(accion, datos) {
    setFallo('')
    tocar()
    try {
      setGaleria(await avanzar(token, id, accion, datos))
      setFiltro('')
      cargar().catch(() => {})
    } catch (e) {
      setFallo(e.message)
    }
    setModal('')
  }

  async function bajar(ruta, nombre) {
    setBajando(true)
    setFallo('')
    try { await descargar(token, ruta, nombre) } catch (e) { setFallo(e.message) }
    setBajando(false)
  }

  return (
    <div className="pagina pagina-galeria"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (sube && !subida) subir(e.dataTransfer.files) }}>
      <div className="galeria-cabecera">
        <a className="enlace" href="#panel/fotos">‹ Volver</a>
        <h2>{galeria.cliente}</h2>
        <p>
          {galeria.codigo} · {nombreSesion(galeria.inicio)} · {galeria.fotografo || 'Sin fotógrafo'} · {lugarDe(galeria)}
          <span className={`pastilla ${estadoDe(galeria).clase}`}>{estadoDe(galeria).estudio}</span>
          {gestiona && <button type="button" className="enlace" onClick={() => setModal('clave')}>
            {sinCuenta ? 'Crear acceso del cliente' : 'Dar nueva clave'}
          </button>}
        </p>
      </div>

      {plazo && <p className={`plazo-fotos ${plazo.clase}`} role="status"><strong>{plazo.corto}.</strong> {plazo.largo}</p>}
      {puede('configuracion.gestionar') && <ElegirEditor token={token} galeria={galeria} onCambio={(g) => { tocar(); setGaleria(g) }} onFallo={setFallo} />}
      {gestiona && <RevisionVendedor token={token} id={id} onCambio={() => { tocar(); cargar().catch(() => {}) }} />}

      <div className="galeria-acciones">
        {sube && (
          <label aria-busy={Boolean(subida)} className={'boton' + (subida ? ' ocupado' : '')}>
            {subida || 'Subir fotos'}
            <input type="file" accept="image/jpeg,image/png,.rar,.zip" multiple disabled={Boolean(subida)}
              onChange={(e) => { const a = [...e.target.files]; e.target.value = ''; subir(a) }} />
          </label>
        )}
        {estado === 'TOMA' && interno && (
          <button type="button" className="boton" disabled={Boolean(subida)} onClick={() => setModal('entregar')}>Avisar al cliente que elija</button>
        )}
        {estado === 'EDICION' && edita && elegidas.length > 0 && (
          <button type="button" className="boton boton-secundario" disabled={bajando}
            onClick={() => bajar(`/${id}/favoritas.zip?etapa=TOMA`, `${galeria.codigo} elegidas.zip`)}>{bajando ? 'Preparando…' : 'Descargar las elegidas'}</button>
        )}
        {estado === 'EDICION' && edita && (
          <button type="button" className="boton" disabled={Boolean(subida)} onClick={() => setModal('publicar')}>Avisar al cliente: editadas listas</button>
        )}
        {estado === 'ENVIADA' && puede('ventas.gestionar') && (
          <button type="button" className="boton" onClick={() => setModal('cobrar')}>Cobrar {cuantas(elegidas.length, 'foto', 'fotos')}</button>
        )}
        {estado === 'EDICION' && (gestiona || edita) && (
          <button type="button" className="boton boton-secundario" onClick={() => { setNota(''); setModal('reabrir') }}>Dejar que cambie</button>
        )}
        {['PAGADA', 'IMPRESA', 'ENTREGADA'].includes(estado) && edita && (
          <button type="button" className={'boton' + (estado !== 'PAGADA' ? ' boton-secundario' : '')} disabled={bajando}
            onClick={() => bajar(`/${id}/favoritas.zip`, `${galeria.cliente} ${new Date(galeria.inicio).toLocaleDateString('es-PE').replaceAll('/', '-')}.zip`)}>
            {bajando ? 'Preparando…' : galeria.conFisicas ? 'Descargar para imprimir' : 'Descargar editadas'}
          </button>
        )}
        {estado === 'PAGADA' && edita && galeria.conFisicas && (
          <button type="button" className="boton" onClick={() => setModal('impresa')}>Impresas: listas para recoger</button>
        )}
        {estado === 'IMPRESA' && gestiona && (
          <button type="button" className="boton" onClick={() => setModal('entrega')}>Confirmar entrega</button>
        )}
      </div>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      {galeria.entrega && (
        <section className="entrega-final">
          <img src={galeria.entrega.foto} alt="Foto de la entrega" />
          <div>
            <strong>{galeria.entrega.observaciones ? 'Entregada con observaciones' : 'Entregada · todo conforme'}</strong>
            {galeria.entrega.observaciones && <p>{galeria.entrega.observaciones}</p>}
            <small>{galeria.entrega.usuario} · {new Date(galeria.entrega.fecha).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short', hour12: true })}</small>
          </div>
        </section>
      )}
      {interno && !edita && estado !== 'TOMA' && (
        <p className="galeria-ayuda">Ya entregaste esta sesión: aquí no puedes subir más fotos, RAR ni enlaces.</p>
      )}
      {interno && estado === 'ABIERTA' && <p className="galeria-ayuda">El cliente está eligiendo. Cuando envíe su selección pasa al editor.</p>}
      {!fallo && sinCuenta && estado !== 'TOMA' && !avisoCuentaVisto && (
        <Aviso titulo="Falta el acceso del cliente"
          texto={gestiona
            ? `${galeria.cliente} aún no tiene cuenta. Usa «Crear acceso del cliente» para generar sus credenciales.`
            : `${galeria.cliente} aún no tiene cuenta. El vendedor puede crearle el acceso.`}
          onCerrar={() => setAvisoCuentaVisto(true)} />
      )}

      {interno && [
        ['TOMA', 'Fotos del fotógrafo · alta calidad', 'Son para el editor. El cliente solo ve las fotos sueltas, con marca de agua.'],
        ...(seleccionEnviada ? [
          ['EDICION', 'Fotos editadas · alta calidad', 'El cliente recibe la carpeta de Drive cuando termina de pagar. El RAR es solo para el estudio.'],
        ] : []),
      ].map(([k, titulo, nota]) => (
        <MaterialSesion key={k} titulo={titulo} nota={nota} puede={sube && etapa === k} ocupado={bajando}
          archivos={archivos.filter((a) => a.etapa === k)} enlace={enlaces[k]}
          info={galeria.enlacesInfo?.[k]} subiendo={subida} onSubir={subir}
          onBajar={(a) => bajar(`/${id}/archivos/${a.id}`, a.nombre)}
          onQuitar={(a) => setQuitar({ ...a, comprimido: true })}
          onEnlace={async (enlace) => {
            tocar()
            try { setGaleria(await guardarEnlace(token, id, enlace)); return true } catch (e) { setFallo(e.message); return false }
          }} />
      ))}

      {fotos.length > 0 && (
        <div className="filtro-fotos" role="group" aria-label="Fotos a mostrar">
          {pestanas.map(([k, texto]) => (
            <button key={k} type="button" aria-pressed={ver === k} onClick={() => setFiltro(k)}>{texto}</button>
          ))}
        </div>
      )}
      {!visibles.length && (
        <p className="modulo-estado">{vacio}</p>
      )}

      <div className="fotos-rejilla">
        {visibles.map((f, i) => (
          <div key={f.id} className={'foto' + (f.favorita ? ' foto-elegida' : '')}>
            <button type="button" className="foto-abrir" onClick={() => setAbierta(i)} aria-label={`Ampliar ${f.nombre || `la foto ${f.orden}`}`}>
              <Imagen token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
            </button>
            {f.favorita && <span className="foto-corazon elegida" title="Elegida por el cliente"><Icono nombre="corazon" tamano={22} /></span>}
          </div>
        ))}
      </div>

      {abierta !== null && visibles.length > 0 && (
        <Ampliada token={token} galeriaId={id} fotos={visibles} indice={Math.min(abierta, visibles.length - 1)}
          onIndice={setAbierta} onCerrar={() => setAbierta(null)}
          pie={(f) => (
            <>
              <span>{f.nombre}</span>
              <button type="button" className="boton" disabled={bajando}
                onClick={() => bajar(`/${id}/fotos/${f.id}/original`, f.nombre || `foto-${f.orden}.jpg`)}>Descargar</button>
              {sube && f.etapa === etapa && (
                <button type="button" className="boton boton-secundario" onClick={() => { setAbierta(null); setQuitar(f) }}>Eliminar</button>
              )}
            </>
          )} />
      )}

      {quitar && (
        <Confirmar titulo={quitar.comprimido ? 'Eliminar archivo' : 'Eliminar foto'} boton="Eliminar" onNo={() => setQuitar(null)}
          onSi={async () => {
            tocar()
            try { await (quitar.comprimido ? borrarArchivo : borrarFoto)(token, id, quitar.id) } catch (e) { setFallo(e.message) }
            setQuitar(null)
            cargar().catch(() => {})
          }}>
          <p>¿Eliminar <strong>{quitar.nombre}</strong>?</p>
          <p className="confirmacion-modal-ayuda">{quitar.favorita ? 'El cliente ya la eligió. ' : ''}No se puede recuperar.</p>
        </Confirmar>
      )}
      {modal === 'entregar' && (
        <Confirmar titulo="Avisar al cliente que elija" boton="Avisar" onNo={() => setModal('')} onSi={() => hacer('entregar')}>
          <p><strong>{galeria.cliente}</strong> recibirá una notificación y verá {cuantas(originales.length, 'foto', 'fotos')} para elegir{galeria.limite ? ` ${galeria.limite}` : ''}.</p>
          <p className="confirmacion-modal-ayuda">Después ya no podrás cambiar ni agregar nada.</p>
        </Confirmar>
      )}
      {modal === 'publicar' && (
        <Confirmar titulo="Avisar al cliente: editadas listas" boton="Avisar" onNo={() => setModal('')} onSi={() => hacer('publicar')}>
          <p><strong>{galeria.cliente}</strong> recibirá una notificación. Subiste {cuantas(editadas.length, 'foto editada', 'fotos editadas')} y eligió {elegidas.length}.</p>
          <p className="confirmacion-modal-ayuda">Si todavía debe, podrá verlas recién cuando termine de pagar{galeria.conFisicas ? ' en el local' : ''}. La carpeta de Drive, igual.</p>
        </Confirmar>
      )}
      {modal === 'reabrir' && (
        <Confirmar titulo="Dejar que cambie" boton="Devolver" onNo={() => setModal('')} onSi={() => hacer('reabrir', { nota: nota.trim() || null })}>
          <p>La sesión vuelve al cliente para que cambie sus fotos elegidas.</p>
          <label className="campo"><span>Mensaje (opcional)</span>
            <textarea rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
        </Confirmar>
      )}
      {modal === 'impresa' && (
        <Confirmar titulo="Listas para recoger" boton="Confirmar" onNo={() => setModal('')} onSi={() => hacer('impresa')}>
          <p><strong>{galeria.cliente}</strong> recibirá una notificación de que ya puede recogerlas.</p>
        </Confirmar>
      )}
      {modal === 'clave' && (
        <Confirmar titulo={sinCuenta ? 'Crear acceso del cliente' : 'Nueva clave'}
          boton={sinCuenta ? 'Crear acceso' : 'Crear clave'} onNo={() => setModal('')}
          onSi={async () => {
            setFallo('')
            tocar()
            try {
              const c = await nuevaClave(token, id)
              tocar()
              setGaleria(g => ({ ...g, tieneCuenta: true }))
              onAcceso({ ...c, cliente: galeria.cliente, telefono: galeria.telefono })
              cargar().catch(() => {})
            } catch (e) { setFallo(e.message) }
            setModal('')
          }}>
          {sinCuenta
            ? <p>Se creará una cuenta para <strong>{galeria.cliente}</strong> con el correo y teléfono de su ficha.</p>
            : <p>La clave anterior de <strong>{galeria.cliente}</strong> dejará de funcionar.</p>}
        </Confirmar>
      )}
      {modal === 'entrega' && (
        <Entregar galeria={galeria} onCerrar={() => setModal('')}
          onEntregar={async (datos) => {
            tocar()
            setGaleria(await avanzar(token, id, 'entrega-final', datos))
            setModal('')
          }} />
      )}
      {modal === 'cobrar' && (
        <Cobrar token={token} galeria={galeria} elegidas={elegidas.length} onCerrar={() => setModal('')}
          onCobrar={async (datos) => {
            tocar()
            setGaleria(await avanzar(token, id, 'cobrar', datos))
            setModal('')
          }} />
      )}
    </div>
  )
}

/** Qué le toca al fotógrafo con esa sesión. */
function pasoFotografo(g) {
  if (g.estado === 'TOMA') return g.totalFotos ? 'Falta avisar al cliente' : 'Falta subir las fotos'
  if (g.estado === 'ABIERTA') return 'Cliente eligiendo'
  if (g.estado === 'EDICION' || g.estado === 'ENVIADA') return 'En edición'
  return 'Terminada'
}

/** Un paso numerado: hecho, actual o bloqueado. */
function Paso({ n, titulo, ayuda, hecho, activo, children }) {
  return (
    <section className={'paso-foto' + (hecho ? ' hecho' : activo ? ' activo' : ' bloqueado')}>
      <header>
        <span className="paso-numero">{hecho ? '✓' : n}</span>
        <div><h3>{titulo}</h3>{ayuda && <small>{ayuda}</small>}</div>
      </header>
      <div className="paso-cuerpo">{children}</div>
    </section>
  )
}

const SIGUE = {
  ABIERTA: 'El cliente está eligiendo sus fotos con ❤️.',
  EDICION: 'El cliente ya eligió: el editor está editando.',
  ENVIADA: 'Las fotos editadas están listas; falta que el cliente termine de pagar.',
  PAGADA: 'Pagada: el editor prepara la entrega.',
  IMPRESA: 'Impresas: listas para recoger.',
  ENTREGADA: 'Entregada al cliente.',
}

/**
 * La sesión vista por el FOTÓGRAFO, en el orden en que trabaja:
 *   1 asistencia · 2 fotos para que el cliente elija · 3 material en alta
 *   para el editor (Drive y RAR) · 4 avisar al cliente.
 */
function PasosFotografo({ token, id }) {
  const { galeria, setGaleria, fotos, error, cargar, tocar } = useGaleria(token, id)
  const [agenda, setAgenda] = useState(null)
  const [subida, setSubida] = useState(null)
  const [fallo, setFallo] = useState('')
  const [abierta, setAbierta] = useState(null)
  const [quitar, setQuitar] = useState(null)
  const [avisar, setAvisar] = useState(false)
  const [bajando, setBajando] = useState(false)
  // borrar varias: el fotógrafo marca las que subió por error y las quita juntas
  const [marcando, setMarcando] = useState(false)
  const [marcadas, setMarcadas] = useState(() => new Set())
  const [quitarVarias, setQuitarVarias] = useState(false)
  const [borrando, setBorrando] = useState('')
  useEffect(() => { sesionAgenda(token, id).then(setAgenda).catch(() => setAgenda({})) }, [token, id])

  if (error && !galeria) return <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} />
  if (!galeria || !fotos) return <p className="modulo-estado">Cargando la sesión…</p>

  const toma = galeria.estado === 'TOMA'
  const originales = fotos.filter((f) => f.etapa === 'TOMA')
  const archivos = (galeria.archivos || []).filter((a) => a.etapa === 'TOMA')
  const enlace = (galeria.enlaces || {}).TOMA
  const asistio = agenda?.asistencia === 'ASISTIO'
  const material = Boolean(enlace || archivos.length)

  async function subir(lista) {
    if (!lista.length) return
    setFallo('')
    const malas = []
    for (let i = 0; i < lista.length; i += 1) {
      setSubida(`Subiendo ${i + 1} de ${lista.length}…`)
      try {
        await (/\.(rar|zip)$/i.test(lista[i].name) ? subirArchivo : subirFoto)(token, id, lista[i])
      } catch (e) { malas.push(`${lista[i].name}: ${e.status === 413 ? 'pesa demasiado' : e.message}`) }
      if (i % 5 === 4) cargar().catch(() => {})
    }
    setSubida(null)
    if (malas.length) setFallo(`No se subieron ${malas.length}: ${malas.slice(0, 3).join(' · ')}`)
    cargar().catch((e) => setFallo(e.message))
  }
  const alternarMarca = (fid) => setMarcadas((m) => { const n = new Set(m); if (n.has(fid)) n.delete(fid); else n.add(fid); return n })
  const salirDeMarcar = () => { setMarcando(false); setMarcadas(new Set()) }
  async function borrarMarcadas() {
    const lista = originales.filter((f) => marcadas.has(f.id))
    const malas = []
    tocar()
    for (let i = 0; i < lista.length; i += 1) {
      setBorrando(`Eliminando ${i + 1} de ${lista.length}…`)
      try { await borrarFoto(token, id, lista[i].id) } catch (e) { malas.push(`${lista[i].nombre || lista[i].orden}: ${e.message}`) }
    }
    setBorrando('')
    setQuitarVarias(false)
    salirDeMarcar()
    if (malas.length) setFallo(`No se eliminaron ${malas.length}: ${malas.slice(0, 3).join(' · ')}`)
    cargar().catch(() => {})
  }
  async function bajar(ruta, nombre) {
    setBajando(true)
    try { await descargar(token, ruta, nombre) } catch (e) { setFallo(e.message) }
    setBajando(false)
  }

  return (
    <div className="pagina pasos-fotografo">
      <nav className="miga"><a href="#panel/fotos">‹ Subir fotos</a> / <span>{galeria.codigo}</span></nav>
      <header className="detalle-sesion-cabecera">
        <span className="detalle-sesion-icono"><Icono nombre="sesiones" tamano={22} /></span>
        <div><h2>{galeria.cliente}</h2><small>{galeria.codigo} · {nombreSesion(galeria.inicio)} · {lugarDe(galeria)}</small></div>
        <span className={'pastilla-estado grande ' + (toma ? 'programada' : 'realizada')}>{pasoFotografo({ ...galeria, totalFotos: originales.length })}</span>
      </header>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />

      <Paso n={1} titulo="Asistencia del cliente" hecho={asistio} activo={!asistio}
        ayuda="Se registra en el módulo Asistencia, el día de la sesión.">
        {agenda === null ? <p className="campo-ayuda">Revisando…</p>
          : asistio ? <p>El cliente asistió{agenda.estado === 'COMPLETADA' ? ' y la sesión está marcada como realizada' : ''}.</p>
            : <p>{agenda.asistencia === 'NO_ASISTIO' ? 'Marcaste que el cliente no asistió.' : 'Todavía no registras si el cliente asistió.'}{' '}
              <a className="boton boton-secundario boton-chico" href={`#panel/asistencia/${id}`}>Ir a Asistencia</a></p>}
      </Paso>

      <Paso n={2} titulo="Fotos para que el cliente elija" hecho={!toma || originales.length > 0} activo={toma}
        ayuda="JPG o PNG. El cliente las ve en baja calidad y con marca de agua, y marca con ❤️ las que quiere.">
        {/* una sola barra: cuántas hay y qué se puede hacer */}
        {!marcando ? (
          <div className="fotos-barra">
            <div className="fotos-barra-cuenta">
              <Icono nombre="imagen" tamano={18} />
              <span><strong>{cuantas(originales.length, 'foto subida', 'fotos subidas')}</strong>
                {galeria.limite ? <small>El paquete permite elegir {galeria.limite}</small> : null}</span>
            </div>
            {toma && (
              <div className="fotos-barra-botones">
                {originales.length > 0 && (
                  <button type="button" className="boton boton-secundario" onClick={() => setMarcando(true)}>
                    <Icono nombre="eliminar" tamano={16} /> Eliminar fotos
                  </button>
                )}
                <label aria-busy={Boolean(subida)} className={'boton' + (subida ? ' ocupado' : '')}>
                  <Icono nombre="mas" tamano={16} /> {subida || (originales.length ? 'Subir más fotos' : 'Subir fotos')}
                  <input type="file" accept="image/jpeg,image/png" multiple disabled={Boolean(subida)}
                    onChange={(e) => { const a = [...e.target.files]; e.target.value = ''; subir(a) }} />
                </label>
              </div>
            )}
          </div>
        ) : (
          <div className="fotos-barra activa">
            <div className="fotos-barra-cuenta">
              <Icono nombre="check" tamano={18} />
              <span><strong>{marcadas.size ? cuantas(marcadas.size, 'foto seleccionada', 'fotos seleccionadas') : 'Toca las fotos que quieres eliminar'}</strong>
                <button type="button" className="fotos-barra-enlace" onClick={() => setMarcadas(marcadas.size === originales.length ? new Set() : new Set(originales.map((f) => f.id)))}>
                  {marcadas.size === originales.length ? 'Quitar selección' : `Seleccionar las ${originales.length}`}
                </button></span>
            </div>
            <div className="fotos-barra-botones">
              <button type="button" className="boton boton-secundario" onClick={salirDeMarcar}>Cancelar</button>
              <button type="button" className="boton boton-peligro" disabled={!marcadas.size || Boolean(borrando)} onClick={() => setQuitarVarias(true)}>
                <Icono nombre="eliminar" tamano={16} /> {borrando || `Eliminar${marcadas.size ? ` (${marcadas.size})` : ''}`}
              </button>
            </div>
          </div>
        )}
        {originales.length > 0 && (
          <div className={'fotos-rejilla fotos-rejilla-chica' + (marcando ? ' marcando' : '')}>
            {originales.map((f, i) => (
              <div key={f.id} className={'foto' + (f.favorita ? ' foto-elegida' : '') + (marcadas.has(f.id) ? ' foto-marcada' : '')}>
                <button type="button" className="foto-abrir" onClick={() => (marcando ? alternarMarca(f.id) : setAbierta(i))}
                  aria-pressed={marcando ? marcadas.has(f.id) : undefined}
                  aria-label={marcando ? `${marcadas.has(f.id) ? 'Quitar' : 'Seleccionar'} ${f.nombre || `la foto ${f.orden}`}` : `Ampliar ${f.nombre || `la foto ${f.orden}`}`}>
                  <Imagen token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
                </button>
                {marcando && <span className="foto-marca" aria-hidden="true">{marcadas.has(f.id) ? <Icono nombre="check" tamano={18} /> : null}</span>}
                {f.favorita && !marcando && <span className="foto-corazon elegida" title="Elegida por el cliente"><Icono nombre="corazon" tamano={22} /></span>}
              </div>
            ))}
          </div>
        )}
      </Paso>

      <Paso n={3} titulo="Material en alta calidad para el editor" hecho={material} activo={toma && !material}
        ayuda="Pega el enlace de la carpeta de Google Drive o sube un RAR/ZIP con todas las fotos originales. El cliente no lo ve.">
        <MaterialSesion titulo="" puede={toma} ocupado={bajando} archivos={archivos} enlace={enlace}
          info={galeria.enlacesInfo?.TOMA} subiendo={subida} onSubir={subir}
          onBajar={(a) => bajar(`/${id}/archivos/${a.id}`, a.nombre)}
          onQuitar={(a) => setQuitar({ ...a, comprimido: true })}
          onEnlace={async (e) => { tocar(); try { setGaleria(await guardarEnlace(token, id, e)); return true } catch (err) { setFallo(err.message); return false } }} />
        {!toma && !material && <p className="campo-ayuda">No se dejó material en alta calidad.</p>}
      </Paso>

      <Paso n={4} titulo="Avisar al cliente que elija" hecho={!toma} activo={toma && originales.length > 0}
        ayuda="Al avisar, el cliente recibe una notificación y ya no podrás cambiar las fotos.">
        {toma ? (
          <>
            <button type="button" className="boton" disabled={!originales.length || Boolean(subida)} onClick={() => setAvisar(true)}>Avisar al cliente</button>
            {!originales.length && <p className="campo-ayuda">Primero sube las fotos del paso 2.</p>}
            {originales.length > 0 && !material && <p className="campo-ayuda aviso-suave">Aún no dejaste el material del paso 3 para el editor.</p>}
          </>
        ) : <p>Ya avisaste. {SIGUE[galeria.estado] || ''}</p>}
      </Paso>

      {abierta !== null && originales.length > 0 && (
        <Ampliada token={token} galeriaId={id} fotos={originales} indice={Math.min(abierta, originales.length - 1)}
          onIndice={setAbierta} onCerrar={() => setAbierta(null)}
          pie={(f) => (
            <>
              <span>{f.nombre}</span>
              {toma && <button type="button" className="boton boton-secundario" onClick={() => { setAbierta(null); setQuitar(f) }}>Eliminar</button>}
            </>
          )} />
      )}
      {quitar && (
        <Confirmar titulo={quitar.comprimido ? 'Eliminar archivo' : 'Eliminar foto'} boton="Eliminar" onNo={() => setQuitar(null)}
          onSi={async () => {
            tocar()
            try { await (quitar.comprimido ? borrarArchivo : borrarFoto)(token, id, quitar.id) } catch (e) { setFallo(e.message) }
            setQuitar(null)
            cargar().catch(() => {})
          }}>
          <p>¿Eliminar <strong>{quitar.nombre}</strong>? No se puede recuperar.</p>
        </Confirmar>
      )}
      {quitarVarias && (
        <Confirmar titulo={`Eliminar ${cuantas(marcadas.size, 'foto', 'fotos')}`} boton="Sí, eliminar" onNo={() => setQuitarVarias(false)} onSi={borrarMarcadas}>
          <p>¿Eliminar las <strong>{cuantas(marcadas.size, 'foto seleccionada', 'fotos seleccionadas')}</strong>? No se pueden recuperar.</p>
          <div className="confirmar-fotos">
            {originales.filter((f) => marcadas.has(f.id)).slice(0, 12).map((f) => (
              <Imagen key={f.id} token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
            ))}
          </div>
          {marcadas.size > 12 && <p className="confirmacion-modal-ayuda">y {marcadas.size - 12} más.</p>}
        </Confirmar>
      )}
      {avisar && (
        <Confirmar titulo="Avisar al cliente que elija" boton="Avisar" onNo={() => setAvisar(false)}
          onSi={async () => {
            tocar()
            try { setGaleria(await avanzar(token, id, 'entregar')); cargar().catch(() => {}) } catch (e) { setFallo(e.message) }
            setAvisar(false)
          }}>
          <p><strong>{galeria.cliente}</strong> verá {cuantas(originales.length, 'foto', 'fotos')} para elegir{galeria.limite ? ` ${galeria.limite}` : ''}.</p>
          <p className="confirmacion-modal-ayuda">Después ya no podrás cambiar ni agregar fotos.</p>
        </Confirmar>
      )}
    </div>
  )
}

/**
 * El VENDEDOR revisa lo que entregó el editor (la edición o la producción):
 * aprueba y avisa al cliente, o pide una corrección con observación y foto.
 */
function RevisionVendedor({ token, id, onCambio }) {
  const [t, setT] = useState(null)
  const [pidiendo, setPidiendo] = useState(false)
  const [obs, setObs] = useState('')
  const [evidencia, setEvidencia] = useState('')
  const [fallo, setFallo] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const cargar = () => verEncargo(token, id).then(setT).catch(() => setT(null))
  useEffect(() => { cargar() }, [token, id])
  if (!t) return null
  const enRevision = t.revision === 'EN_REVISION' || t.produccion === 'LISTO_REVISION'
  const corrigiendo = t.revision === 'CORRECCION' || t.produccion === 'CORRECCION'
  if (!enRevision && !corrigiendo) return null
  const produccion = t.produccion === 'LISTO_REVISION'
  const aprobar = async () => {
    setOcupado(true); setFallo('')
    try { setT(await aprobarEncargo(token, id)); setOk('Aprobado: se avisó al cliente.'); onCambio() } catch (e) { setFallo(e.message) }
    setOcupado(false)
  }
  const corregir = async () => {
    if (obs.trim().length < 5) { setFallo('Escribe qué hay que corregir.'); return }
    setOcupado(true); setFallo('')
    try { setT(await pedirCorreccion(token, id, { observacion: obs.trim(), evidencia: evidencia || null })); setPidiendo(false); setObs(''); setEvidencia(''); setOk('Se pidió la corrección al editor.') } catch (e) { setFallo(e.message) }
    setOcupado(false)
  }
  return (
    <section className={'revision-vendedor' + (corrigiendo ? ' esperando' : '')}>
      <header>
        <Icono nombre={corrigiendo ? 'reloj' : 'ojo'} tamano={22} />
        <div>
          <h3>{corrigiendo ? 'Esperando la corrección del editor' : produccion ? 'Revisa la producción' : 'Revisa la edición'}</h3>
          <small>{t.editor || 'Editor'} · entrega {String(t.fechaEntrega || '').split('-').reverse().join('/') || 'sin fecha'}</small>
        </div>
      </header>
      {enRevision && (
        <>
          <ul className="revision-detalle">
            {!produccion && <li>{t.editadas} fotos editadas{t.enlaces?.EDICION && <> · <a href={t.enlaces.EDICION} target="_blank" rel="noopener noreferrer">Abrir carpeta de Drive</a></>}</li>}
            {produccion && (t.productos || []).map((p, i) => <li key={i}>{p.cantidad} {p.nombre}</li>)}
            {produccion && t.produccionObs && <li>Nota del editor: {t.produccionObs}</li>}
          </ul>
          {!pidiendo ? (
            <div className="paso-botones">
              <button type="button" className="boton" disabled={ocupado} onClick={aprobar}>Aprobar y avisar al cliente</button>
              <button type="button" className="boton boton-secundario" onClick={() => setPidiendo(true)}>Pedir corrección</button>
            </div>
          ) : (
            <div className="revision-correccion">
              <label className="campo"><span>¿Qué hay que corregir? *</span>
                <textarea rows={3} maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ej.: el nombre impreso no coincide con el aprobado" /></label>
              <ComprobanteCampo titulo="Foto de evidencia (opcional)" ayuda="Una foto donde se vea el problema." comprobante={evidencia} onChange={setEvidencia} onFallo={setFallo} />
              <div className="paso-botones">
                <button type="button" className="boton" disabled={ocupado} onClick={corregir}>Enviar al editor</button>
                <button type="button" className="boton boton-secundario" onClick={() => setPidiendo(false)}>Cancelar</button>
              </div>
            </div>
          )}
        </>
      )}
      {fallo && <p className="perfil-resultado mal">{fallo}</p>}
      {ok && <p className="perfil-resultado">{ok}</p>}
    </section>
  )
}

/** El administrador elige (o cambia) quién edita esta sesión. */
function ElegirEditor({ token, galeria, onCambio, onFallo }) {
  const [editores, setEditores] = useState([])
  useEffect(() => { editoresActivos(token).then((d) => setEditores(Array.isArray(d) ? d : [])).catch(() => {}) }, [token])
  const cambiar = async (valor) => {
    try { onCambio(await asignarEditor(token, galeria.id, valor ? Number(valor) : null)) } catch (e) { onFallo(e.message) }
  }
  return (
    <div className="elegir-editor">
      <Icono nombre="editar" tamano={16} />
      <label className="campo"><span>Editor asignado</span>
        <select className="selector" value={galeria.editorId || ''} onChange={(e) => cambiar(e.target.value)}>
          <option value="">{['TOMA', 'ABIERTA'].includes(galeria.estado) ? 'Se asigna solo al enviar la selección' : 'Sin editor'}</option>
          {editores.map((e) => <option key={e.id} value={e.id}>{e.nombre} · {e.pendientes} pendiente{Number(e.pendientes) === 1 ? '' : 's'}</option>)}
        </select>
      </label>
    </div>
  )
}

const corta = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '')

/**
 * La sesión vista por el EDITOR, en el orden en que trabaja:
 *   1 lo que eligió el cliente · 2 subir las editadas · 3 carpeta de Drive en alta
 *   · 4 avisar al cliente · 5 imprimir (si el paquete trae fotos físicas).
 */
function PasosEditor({ token, id }) {
  const { galeria, setGaleria, fotos, error, cargar, tocar } = useGaleria(token, id)
  const [subida, setSubida] = useState(null)
  const [fallo, setFallo] = useState('')
  const [abierta, setAbierta] = useState(null)
  const [quitar, setQuitar] = useState(null)
  const [modal, setModal] = useState('')
  const [nota, setNota] = useState('')
  const [bajando, setBajando] = useState(false)

  if (error && !galeria) return <Aviso texto={error} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} />
  if (!galeria || !fotos) return <p className="modulo-estado">Cargando el trabajo…</p>

  const { estado } = galeria
  const editando = estado === 'EDICION'
  const elegidas = fotos.filter((f) => f.favorita)
  const editadas = fotos.filter((f) => f.etapa === 'EDICION')
  const archivosToma = (galeria.archivos || []).filter((a) => a.etapa === 'TOMA')
  const archivosEdicion = (galeria.archivos || []).filter((a) => a.etapa === 'EDICION')
  const enlaces = galeria.enlaces || {}
  const completas = editadas.length >= Math.max(1, elegidas.length)
  const publicada = ['ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA'].includes(estado)
  const hoy = new Date().toLocaleDateString('sv-SE')
  const atrasado = galeria.fechaEntrega && String(galeria.fechaEntrega).slice(0, 10) < hoy && (editando || (estado === 'PAGADA' && galeria.conFisicas))

  async function subir(lista) {
    if (!lista.length) return
    setFallo('')
    const malas = []
    for (let i = 0; i < lista.length; i += 1) {
      setSubida(`Subiendo ${i + 1} de ${lista.length}…`)
      try {
        await (/\.(rar|zip)$/i.test(lista[i].name) ? subirArchivo : subirFoto)(token, id, lista[i])
      } catch (e) { malas.push(`${lista[i].name}: ${e.status === 413 ? 'pesa demasiado' : e.message}`) }
      if (i % 5 === 4) cargar().catch(() => {})
    }
    setSubida(null)
    if (malas.length) setFallo(`No se subieron ${malas.length}: ${malas.slice(0, 3).join(' · ')}`)
    cargar().catch((e) => setFallo(e.message))
  }
  async function bajar(ruta, nombre) {
    setBajando(true)
    try { await descargar(token, ruta, nombre) } catch (e) { setFallo(e.message) }
    setBajando(false)
  }
  async function hacer(accion, datos) {
    setFallo('')
    tocar()
    try { setGaleria(await avanzar(token, id, accion, datos)); cargar().catch(() => {}) } catch (e) { setFallo(e.message) }
    setModal('')
  }

  return (
    <div className="pagina pasos-fotografo">
      <nav className="miga"><a href="#panel/fotos">‹ Mis trabajos</a> / <span>{galeria.codigo}</span></nav>
      <header className="detalle-sesion-cabecera">
        <span className="detalle-sesion-icono"><Icono nombre="editar" tamano={22} /></span>
        <div><h2>{galeria.cliente}</h2>
          <small>{galeria.codigo}{galeria.ventaCodigo ? ` · ${galeria.ventaCodigo}` : ''} · se te envió el {corta(galeria.enviadaEdicion) || '—'} · entrega {corta(galeria.fechaEntrega) || 'sin fecha'}</small></div>
        <span className={'pastilla-estado grande ' + (atrasado ? 'falta' : publicada ? 'realizada' : 'programada')}>{atrasado ? 'Atrasado' : estadoDe(galeria).estudio}</span>
      </header>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />

      <Paso n={1} titulo="Lo que eligió el cliente" hecho={!editando || editadas.length > 0} activo={editando && !editadas.length}
        ayuda={`Eligió ${cuantas(elegidas.length, 'foto', 'fotos')}. Descárgalas en buena calidad para editarlas.`}>
        <div className="paso-botones">
          <button type="button" className="boton" disabled={bajando || !elegidas.length}
            onClick={() => bajar(`/${id}/favoritas.zip?etapa=TOMA`, `${galeria.codigo} elegidas.zip`)}>
            <Icono nombre="descargar" tamano={16} /> {bajando ? 'Preparando…' : 'Descargar las elegidas'}</button>
          {editando && <button type="button" className="boton boton-secundario" onClick={() => { setNota(''); setModal('reabrir') }}>Dejar que el cliente cambie</button>}
        </div>
        {(enlaces.TOMA || archivosToma.length > 0) && (
          <MaterialSesion titulo="" puede={false} ocupado={bajando} archivos={archivosToma} enlace={enlaces.TOMA}
            info={galeria.enlacesInfo?.TOMA} onBajar={(a) => bajar(`/${id}/archivos/${a.id}`, a.nombre)} />
        )}
        {elegidas.length > 0 && (
          <div className="fotos-rejilla fotos-rejilla-chica">
            {elegidas.map((f) => (
              <div key={f.id} className="foto foto-elegida">
                <Imagen token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
              </div>
            ))}
          </div>
        )}
      </Paso>

      <Paso n={2} titulo="Subir las fotos editadas" hecho={publicada || (editando && completas)} activo={editando && !completas}
        ayuda={`Sube una por cada foto elegida: llevas ${editadas.length} de ${elegidas.length}.`}>
        {editando && (
          <label aria-busy={Boolean(subida)} className={'boton' + (subida ? ' ocupado' : '')}>
            {subida || (editadas.length ? 'Subir más editadas' : 'Subir editadas')}
            <input type="file" accept="image/jpeg,image/png" multiple disabled={Boolean(subida)}
              onChange={(e) => { const a = [...e.target.files]; e.target.value = ''; subir(a) }} />
          </label>
        )}
        {editadas.length > 0 && (
          <div className="fotos-rejilla fotos-rejilla-chica">
            {editadas.map((f, i) => (
              <div key={f.id} className="foto">
                <button type="button" className="foto-abrir" onClick={() => setAbierta(i)} aria-label={`Ampliar ${f.nombre || `la foto ${f.orden}`}`}>
                  <Imagen token={token} ruta={`/${id}/fotos/${f.id}/miniatura`} alt={f.nombre || `Foto ${f.orden}`} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Paso>

      <Paso n={3} titulo="Carpeta de Drive en alta calidad" hecho={Boolean(enlaces.EDICION)} activo={editando && completas && !enlaces.EDICION}
        ayuda="Pega el enlace de la carpeta con las editadas en alta calidad. El cliente la ve recién cuando termina de pagar.">
        <MaterialSesion titulo="" puede={editando || estado === 'ENVIADA'} ocupado={bajando} archivos={archivosEdicion} enlace={enlaces.EDICION}
          info={galeria.enlacesInfo?.EDICION} subiendo={subida} onSubir={subir}
          onBajar={(a) => bajar(`/${id}/archivos/${a.id}`, a.nombre)}
          onQuitar={(a) => setQuitar({ ...a, comprimido: true })}
          onEnlace={async (e) => { tocar(); try { setGaleria(await guardarEnlace(token, id, e)); return true } catch (err) { setFallo(err.message); return false } }} />
      </Paso>

      <Paso n={4} titulo="Avisar al cliente: editadas listas" hecho={publicada} activo={editando && completas}
        ayuda="El cliente recibe una notificación. Si todavía debe, verá sus fotos al terminar de pagar.">
        {editando ? (
          <>
            <button type="button" className="boton" disabled={!completas || Boolean(subida)} onClick={() => setModal('publicar')}>Avisar al cliente</button>
            {!completas && <p className="campo-ayuda">Primero sube todas las editadas del paso 2.</p>}
          </>
        ) : <p>{estado === 'ENVIADA' ? 'Avisado. Falta que el cliente termine de pagar.' : 'Avisado y pagado.'}</p>}
      </Paso>

      {galeria.conFisicas && (
        <Paso n={5} titulo="Imprimir las fotos" hecho={['IMPRESA', 'ENTREGADA'].includes(estado)} activo={estado === 'PAGADA'}
          ayuda="Se imprime cuando el cliente ya pagó todo. Al terminar, avisa que están listas para recoger.">
          {estado === 'PAGADA' ? (
            <div className="paso-botones">
              <button type="button" className="boton boton-secundario" disabled={bajando}
                onClick={() => bajar(`/${id}/favoritas.zip`, `${galeria.cliente} para imprimir.zip`)}>
                <Icono nombre="descargar" tamano={16} /> {bajando ? 'Preparando…' : 'Descargar para imprimir'}</button>
              <button type="button" className="boton" onClick={() => setModal('impresa')}>Impresas: listas para recoger</button>
            </div>
          ) : ['IMPRESA', 'ENTREGADA'].includes(estado)
            ? <p>{estado === 'ENTREGADA' ? 'El cliente ya recogió sus fotos.' : 'Listas para recoger en el estudio.'}</p>
            : <p className="campo-ayuda">Se habilita cuando el cliente termine de pagar.</p>}
        </Paso>
      )}

      {abierta !== null && editadas.length > 0 && (
        <Ampliada token={token} galeriaId={id} fotos={editadas} indice={Math.min(abierta, editadas.length - 1)}
          onIndice={setAbierta} onCerrar={() => setAbierta(null)}
          pie={(f) => (
            <>
              <span>{f.nombre}</span>
              {editando && <button type="button" className="boton boton-secundario" onClick={() => { setAbierta(null); setQuitar(f) }}>Eliminar</button>}
            </>
          )} />
      )}
      {quitar && (
        <Confirmar titulo={quitar.comprimido ? 'Eliminar archivo' : 'Eliminar foto'} boton="Eliminar" onNo={() => setQuitar(null)}
          onSi={async () => {
            tocar()
            try { await (quitar.comprimido ? borrarArchivo : borrarFoto)(token, id, quitar.id) } catch (e) { setFallo(e.message) }
            setQuitar(null)
            cargar().catch(() => {})
          }}>
          <p>¿Eliminar <strong>{quitar.nombre}</strong>? No se puede recuperar.</p>
        </Confirmar>
      )}
      {modal === 'publicar' && (
        <Confirmar titulo="Avisar al cliente: editadas listas" boton="Avisar" onNo={() => setModal('')} onSi={() => hacer('publicar')}>
          <p><strong>{galeria.cliente}</strong> recibirá una notificación: {cuantas(editadas.length, 'foto editada', 'fotos editadas')}.</p>
        </Confirmar>
      )}
      {modal === 'impresa' && (
        <Confirmar titulo="Listas para recoger" boton="Confirmar" onNo={() => setModal('')} onSi={() => hacer('impresa')}>
          <p><strong>{galeria.cliente}</strong> recibirá una notificación de que ya puede recogerlas.</p>
        </Confirmar>
      )}
      {modal === 'reabrir' && (
        <Confirmar titulo="Dejar que el cliente cambie" boton="Devolver" onNo={() => setModal('')} onSi={() => hacer('reabrir', { nota: nota.trim() || null })}>
          <p>La selección vuelve al cliente para que cambie sus fotos.</p>
          <label className="campo"><span>Mensaje (opcional)</span>
            <textarea rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
        </Confirmar>
      )}
    </div>
  )
}

/** El vendedor deja constancia de que el cliente recogió sus fotos. */
function Entregar({ galeria, onCerrar, onEntregar }) {
  const [foto, setFoto] = useState('')
  const [conforme, setConforme] = useState(true)
  const [observaciones, setObservaciones] = useState('')
  const [fallo, setFallo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    if (!foto) { setFallo('Sube la foto de la entrega.'); return }
    if (!conforme && !observaciones.trim()) { setFallo('Escribe las observaciones o marca «Todo conforme».'); return }
    setOcupado(true)
    setFallo('')
    try {
      await onEntregar({ foto, observaciones: conforme ? null : observaciones.trim() })
    } catch (err) {
      setFallo(err.message)
      setOcupado(false)
    }
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <div className="formulario-titulo">
        <h3>Confirmar entrega a {galeria.cliente}</h3>
        <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
      </div>
      <div className="modal-cuerpo">
      <ComprobanteCampo titulo="Foto de la entrega *" ayuda="El cliente con sus fotos, o las fotos que se lleva."
        comprobante={foto} onChange={setFoto} onFallo={setFallo} />
      <div className="filtro-fotos" role="group" aria-label="¿Cómo fue la entrega?">
        <button type="button" aria-pressed={conforme} onClick={() => setConforme(true)}>Todo conforme</button>
        <button type="button" aria-pressed={!conforme} onClick={() => setConforme(false)}>Con observaciones</button>
      </div>
      {!conforme && (
        <label className="campo"><span>Observaciones *</span>
          <textarea autoFocus rows={3} maxLength={500} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} /></label>
      )}
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      </div>
      <div className="formulario-pie">
        <button className="boton" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Confirmar entrega'}</button>
        <button type="button" className="boton boton-secundario" onClick={onCerrar}>Cancelar</button>
      </div>
    </form>
  )
}

/** Cobro de las fotos elegidas; también se usa desde Caja. */
export function Cobrar({ token, galeria, elegidas, onCerrar, onCobrar }) {
  const metodos = useMetodos(token)
  // con reserva se cobra el saldo exacto; sin ella, el vendedor pone el precio
  const [total, setTotal] = useState(galeria.conVenta ? String(galeria.saldo) : '')
  const [metodo, setMetodo] = useState('EFECTIVO')
  const [comprobante, setComprobante] = useState('')
  const [fallo, setFallo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    if (metodos.pide(metodo) && !comprobante) { setFallo('Adjunta la foto del comprobante.'); return }
    setOcupado(true)
    setFallo('')
    try {
      await onCobrar({ total: Number(total), metodo, comprobante: metodos.pide(metodo) ? comprobante : null })
    } catch (err) {
      setFallo(err.message)
      setOcupado(false)
    }
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <div className="formulario-titulo">
        <h3>Cobrar a {galeria.cliente}</h3>
        <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
      </div>
      <div className="modal-cuerpo">
      <p className="campo-ayuda">{cuantas(elegidas, 'foto elegida', 'fotos elegidas')}</p>
      <div className="formulario-rejilla">
        <label className="campo"><span>{galeria.conVenta ? 'Deuda (S/)' : 'Total (S/) *'}</span>
          <input autoFocus type="number" min="0.01" step="0.01" required readOnly={galeria.conVenta} value={total} onChange={(e) => setTotal(e.target.value)} /></label>
        <label className="campo"><span>Método de pago *</span>
          <SelectorMetodo metodos={metodos} value={metodo} onChange={(e) => { setMetodo(e.target.value); setFallo('') }} /></label>
      </div>
      {metodos.pide(metodo) && <ComprobanteCampo {...textosComprobante(metodo)} comprobante={comprobante} onChange={setComprobante} onFallo={setFallo} />}
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      </div>
      <div className="formulario-pie">
        <button className="boton" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar pago'}</button>
        <button type="button" className="boton boton-secundario" onClick={onCerrar}>Cancelar</button>
      </div>
    </form>
  )
}
