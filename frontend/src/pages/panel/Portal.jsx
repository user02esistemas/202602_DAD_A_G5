import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'qrcode'
import Aviso from '../../components/Aviso.jsx'
import { Imagen } from '../../components/Galeria.jsx'
import Icono from '../../components/Icono.jsx'
import { conToken, pedir } from '../../api.js'
import Boleta from '../../components/Boleta.jsx'
import { useMetodos } from '../../components/MetodoPago.jsx'
import { CONTACTO, HORA_LIMITE_ELEGIR, UBICACION, enlaceWhatsApp } from '../../portalDatos.js'

/**
 * PORTAL DEL CLIENTE — compacto y claro: arriba siempre el aviso de qué
 * hacer ahora, el avance del pedido paso a paso y tres datos clave.
 *
 * Regla: las fotos en Drive (editadas y originales) solo se abren con
 * todo pagado; antes el cliente solo ve vistas previas con marca de agua.
 */
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const soles = (n) => `S/ ${Number(n || 0).toFixed(2).replace(/\.00$/, '')}`
const dia = (iso) => new Date(String(iso).length <= 10 ? `${iso}T12:00:00` : iso)
const dosDig = (n) => String(n).padStart(2, '0')
export const ddmm = (iso) => { if (!iso) return '—'; const d = dia(iso); return `${dosDig(d.getDate())}/${dosDig(d.getMonth() + 1)}` }
const diaSemana = (iso) => { const d = dia(iso); return DIAS[d.getDay()][0].toUpperCase() + DIAS[d.getDay()].slice(1) }
const hora = (iso) => {
  const m = /T(\d{2}):(\d{2})/.exec(iso || '')
  if (!m) return ''
  const h = Number(m[1])
  return `${(h % 12) || 12}:${m[2]} ${h < 12 ? 'a. m.' : 'p. m.'}`
}
const mapa = (destino) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`
const ir = (hash) => { window.location.hash = hash }
const nombreSesion = (t) => {
  const x = (t || 'Sesión').split(' - ')[0].trim()
  return /^sesi[oó]n/i.test(x) ? x : `Sesión ${x.toLowerCase()}`
}
const incluye = (p) => {
  if (!p) return ''
  const partes = [p.fotos ? `${p.fotos} fotos editadas` : null, ...(p.productos || []).map((x) => `${x.cantidad} ${x.nombre.toLowerCase()}`)].filter(Boolean)
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] || ''
}

/** Con `cambio` se vuelve a pedir cada vez que ese valor cambia (p. ej. el estado de la galería). */
export function usePortal(token, cambio) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { pedir('/api/portal', { headers: conToken(token) }).then(setD).catch((e) => setError(e.message)) }, [token, cambio])
  return { d, error, setError }
}

// ─────────────────── qué hacer ahora ───────────────────

/** El aviso de arriba: qué toca hacer ahora (sobre el pedido más reciente). */
export function siguientePaso(d, elegido) {
  if (!d) return null
  const ahora = new Date()
  const pedido = elegido || d.pedidos[0]
  const sesionesPedido = pedido ? d.sesiones.filter((s) => s.ventaId === pedido.id) : d.sesiones
  const proxima = d.sesiones.find((s) => new Date(s.inicio) > ahora && s.galeria === 'TOMA')
  const g = pedido?.estadoFotos
  const sesion = sesionesPedido.find((s) => s.id === pedido?.sesionId) || sesionesPedido.at(-1)
  const cuota2 = pedido && pedido.cuotas.length === 3 ? pedido.cuotas[1] : null
  const debeCuota2 = cuota2 && Number(cuota2.pagado) < Number(cuota2.monto)

  if (!pedido && !proxima) return { titulo: 'Aún no tienes sesiones', texto: 'Cuando reserves, aquí verás todo lo que sigue.' }
  if (g === 'ENTREGADA') return { hecho: true, titulo: '¡Listo! Ya tienes tu pedido', texto: 'Gracias por elegir FotoArte.', boton: pedido.drive ? 'Descargar fotos' : null, destino: `#panel/mis-fotos/${pedido.sesionId}` }
  if (g === 'IMPRESA') return { titulo: 'Tu pedido está listo para recoger', texto: `Muestra tu código ${pedido.codigo} en el estudio.`, boton: 'Ver QR de recojo', qr: true }
  if (g === 'ENVIADA' && pedido.pagarAlRecoger) return { titulo: 'Tu pedido está listo para recoger', texto: `Paga lo que falta (${soles(pedido.saldo)}) al recoger.`, boton: 'Ver QR de recojo', qr: true }
  if (g === 'PAGADA') {
    return pedido.conFisicos
      ? { titulo: 'Estamos preparando tus productos', texto: 'Te avisaremos cuando estén listos para recoger.' }
      : { titulo: 'Tus fotos están listas', texto: 'Descárgalas en alta calidad desde Drive.', boton: 'Descargar fotos', destino: `#panel/mis-fotos/${pedido.sesionId}` }
  }
  if (g === 'ENVIADA') return { titulo: `Completa tu pago: falta ${soles(pedido.saldo)}`, texto: 'Tus fotos ya están editadas. Paga en el estudio, por Yape o transferencia.', boton: 'Ver mis pagos', destino: '#panel/mis-pagos' }
  if (g === 'EDICION') return { titulo: 'Estamos editando tus fotos', texto: pedido.fechaEntrega ? `Estarán listas el ${ddmm(pedido.fechaEntrega)}. No tienes que hacer nada.` : 'No tienes que hacer nada.' }
  if (g === 'ABIERTA') {
    if (debeCuota2) return { titulo: 'Paga tu cuota 2 para elegir tus fotos', texto: `Falta ${soles(Number(cuota2.monto) - Number(cuota2.pagado))}.`, boton: 'Ver mis pagos', destino: '#panel/mis-pagos' }
    return { titulo: 'Ya puedes elegir tus fotos', texto: sesion?.limiteElegir ? `Tienes hasta el ${diaSemana(sesion.limiteElegir)} ${ddmm(sesion.limiteElegir)} a las ${HORA_LIMITE_ELEGIR}` : `Elige tus ${sesion?.limite || ''} fotos.`, boton: 'Elegir fotos', destino: `#panel/mis-fotos/${sesion?.id}` }
  }
  if (proxima) return { titulo: `Tu sesión es el ${diaSemana(proxima.inicio)} ${ddmm(proxima.inicio)} a las ${hora(proxima.inicio)}`, texto: 'Llega 10 minutos antes.', boton: 'Ver mi sesión', destino: '#panel/mis-sesiones' }
  return { titulo: 'Estamos preparando tus fotos', texto: 'Te avisaremos cuando estén listas para elegir.' }
}

/** Avance del pedido: Venta → … → Completado. */
function pasosDe(p, sesion) {
  const g = p.estadoFotos
  const orden = ['TOMA', 'ABIERTA', 'EDICION', 'ENVIADA', 'PAGADA', 'IMPRESA', 'ENTREGADA']
  const n = orden.indexOf(g)
  const sesionHecha = n > 0 || (sesion && new Date(sesion.fin || sesion.inicio) < new Date())
  const pasos = [
    ['Venta', 'hecho'],
    ['Sesión', sesionHecha ? 'hecho' : 'actual'],
    ['Elegir fotos', n > 1 ? 'hecho' : n === 1 ? 'actual' : ''],
    ['Edición', n > 2 ? 'hecho' : n === 2 ? 'actual' : ''],
  ]
  // con impresos: se imprimen y arman antes de la entrega
  if (p.conFisicos) pasos.push(['Producción', p.listoParaRecoger || p.entregado || n >= 5 ? 'hecho' : n >= 3 ? 'actual' : ''])
  // al final, todo junto: se paga lo que falta y se entregan las fotos (Drive) y los productos
  const final = p.entregado || (!p.conFisicos && p.drive)
  pasos.push(['Entrega final', final ? 'hecho' : p.listoParaRecoger || (!p.conFisicos && n >= 3) ? 'actual' : ''])
  // solo un paso «actual»: el primero que no está hecho
  let visto = false
  return pasos.map(([t, e]) => {
    if (e === 'actual' && !visto) { visto = true; return [t, 'actual'] }
    return [t, e === 'actual' ? '' : e]
  })
}

const ICONO_PASO = { Venta: 'ventas', Sesión: 'sesiones', 'Elegir fotos': 'corazon', Edición: 'editar', Producción: 'catalogo', 'Entrega final': 'pedidos' }

/** La fecha de cada paso, medida desde la entrega (ver database/24_plazos.sql). */
function fechasDe(p, sesion) {
  const f = {}
  const pon = (paso, iso, prefijo) => { if (iso) f[paso] = { iso, prefijo, texto: `${prefijo}${ddmm(iso)}` } }
  pon('Venta', p.contratado, '')
  pon('Sesión', sesion?.inicio?.slice(0, 10), '')
  pon('Elegir fotos', sesion?.limiteElegir || sesion?.planElegir, 'Hasta el ')
  if (f['Elegir fotos']) f['Elegir fotos'].texto += ` · ${HORA_LIMITE_ELEGIR}`
  pon('Edición', sesion?.limiteEdicion, 'Hasta el ')
  if (p.conFisicos) pon('Producción', sesion?.limiteEdicion, 'Envío hasta el ')
  pon('Entrega final', p.fechaEntrega, '')
  return f
}

// cada etapa con su color; al completarse pasa a verde
const TONO_PASO = { Venta: 'venta', 'Sesión': 'sesion', 'Elegir fotos': 'elegir', 'Edición': 'edicion', 'Producción': 'produccion', 'Entrega final': 'entrega' }

function Avance({ p, sesion }) {
  const pasos = pasosDe(p, sesion)
  const fechas = fechasDe(p, sesion)
  const hoyIso = new Date().toLocaleDateString('sv-SE')
  const hechos = pasos.filter(([, e]) => e === 'hecho').length
  const actual = pasos.findIndex(([, e]) => e === 'actual')
  const hasta = actual >= 0 ? actual : hechos - 1
  const pct = pasos.length > 1 ? Math.max(0, hasta) / (pasos.length - 1) * 100 : 0
  return (
    <div className="pc-avance">
      <div className={'pc-avance-linea' + (actual >= 0 ? ` tono-${TONO_PASO[pasos[actual][0]] || 'sesion'}` : '')} aria-hidden="true" style={{ left: `calc(100% / ${pasos.length} / 2)`, right: `calc(100% / ${pasos.length} / 2)` }}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ol className="pc-pasos" style={{ '--pasos': pasos.length }}>
        {pasos.map(([t, e]) => (
          <li key={t} className={(e || 'espera') + ` tono-${TONO_PASO[t] || 'sesion'}` + (fechas[t] ? ' con-fecha' : '')}>
            <span className="pc-paso-icono">
              {e === 'hecho' ? <Icono nombre="check" tamano={20} /> : <Icono nombre={ICONO_PASO[t] || 'reloj'} tamano={18} />}
            </span>
            <strong>{t}</strong>
            <small>{e === 'hecho' ? 'Listo' : e === 'actual' ? 'Estás aquí' : 'Pendiente'}</small>
            {t === 'Entrega final' && e !== 'hecho' && <em className="pc-paso-nota">{p.conFisicos ? 'Pagas lo que falta, recoges y te damos el Drive' : 'Pagas lo que falta y te damos el Drive'}</em>}
            {t === 'Edición' && e !== 'hecho' && <em className="pc-paso-nota">{p.conFisicos ? 'Fotos y videos editados y subidos; envío a impresión o armado según tu paquete' : 'Fotos y videos editados y subidos antes de la entrega'}</em>}
            {fechas[t] && <em className={'pc-paso-fecha' + (e !== 'hecho' && fechas[t].iso && fechas[t].iso < hoyIso ? ' tarde' : '')}>{e === 'hecho' ? ddmm(fechas[t].iso) : fechas[t].texto}</em>}
          </li>
        ))}
      </ol>
      {sesion && p.fechaEntrega && !sesion.limiteEdicion && <p className="pc-paso-nota" role="status">El plazo necesita revisión: debe quedar al menos un día completo para editar antes de la entrega. Coordina las fechas con el estudio.</p>}
    </div>
  )
}

/** «Así va tu pedido»: el avance en su caja, para cualquier módulo. */
export function AvancePedido({ d, pedido, titulo = 'Así va tu pedido', sinAhora = false }) {
  if (!d || !pedido) return null
  const sesion = d.sesiones.find((x) => x.id === pedido.sesionId)
  const s = siguientePaso(d, pedido)
  return (
    <fieldset className="pc-marco">
      <legend>{titulo}</legend>
      <Avance p={pedido} sesion={sesion} />
      {s && !sinAhora && <p className="pc-ahora"><span>Ahora:</span> {s.titulo}. <span className="pc-gris">{s.texto}</span></p>}
    </fieldset>
  )
}

// ─────────────────── QR de recojo ───────────────────

const textoQR = (codigo) => `FotoArte · Pedido ${codigo}`

async function descargarQR(codigo, nombre) {
  const qr = new Image()
  qr.src = await QRCode.toDataURL(textoQR(codigo), { width: 520, margin: 1 })
  await qr.decode()
  const c = document.createElement('canvas')
  c.width = 640; c.height = 860
  const x = c.getContext('2d')
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height)
  x.fillStyle = '#0a0a0c'; x.fillRect(0, 0, c.width, 96)
  x.fillStyle = '#d9b032'; x.font = 'italic bold 44px Georgia, serif'; x.textAlign = 'center'
  x.fillText('FotoArte', c.width / 2, 64)
  x.drawImage(qr, 60, 124, 520, 520)
  x.fillStyle = '#111111'; x.font = 'bold 56px Arial, sans-serif'
  x.fillText(codigo, c.width / 2, 718)
  x.fillStyle = '#555555'; x.font = '26px Arial, sans-serif'
  x.fillText('Muestra este código al llegar al estudio.', c.width / 2, 766)
  if (nombre) x.fillText(nombre, c.width / 2, 808)
  const a = document.createElement('a')
  a.href = c.toDataURL('image/png')
  a.download = `codigo-recojo-${codigo}.png`
  document.body.appendChild(a); a.click(); a.remove()
}

function VentanaQR({ p, nombre, onCerrar }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(textoQR(p.codigo), { width: 240, margin: 1 }).then(setSrc).catch(() => {}) }, [p.codigo])
  return createPortal(
    <div className="notificacion-fondo" onMouseDown={onCerrar}>
      <section className="pc-ventana-qr" role="dialog" aria-modal="true" aria-label="QR de recojo" onMouseDown={(e) => e.stopPropagation()}>
        <header><strong>QR de recojo</strong><button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button></header>
        {src && <img src={src} alt={`Código QR del pedido ${p.codigo}`} />}
        <strong className="pc-codigo">{p.codigo}</strong>
        <p>Muestra este código al llegar al estudio.</p>
        <p className="pc-gris">{UBICACION.direccion} · {UBICACION.horario}</p>
        {Number(p.saldo) > 0 && <p className="pc-alerta-mini">Paga lo que falta al recoger: <strong>{soles(p.saldo)}</strong></p>}
        <div className="pc-fila-botones">
          <a className="boton-borde" href={mapa(UBICACION.direccion)} target="_blank" rel="noopener noreferrer"><Icono nombre="ubicacion" tamano={16} /> Cómo llegar</a>
          <button type="button" className="boton" onClick={() => descargarQR(p.codigo, nombre)}><Icono nombre="descargar" tamano={16} /> Descargar QR</button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

// ─────────────────── INICIO ───────────────────

const MESES_MAY = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const DIAS_LARGOS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const TONO_HERO = { ABIERTA: 'elegir', EDICION: 'edicion', ENVIADA: 'pago', PAGADA: 'listo', IMPRESA: 'listo', ENTREGADA: 'listo' }
const fechaLarga = (iso) => dia(iso).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })

export function InicioCliente({ sesion }) {
  const { d, error, setError } = usePortal(sesion.token)
  const [qr, setQr] = useState(false)
  const [avisos, setAvisos] = useState([])
  const [elegido, setElegido] = useState(null)
  useEffect(() => { pedir('/api/notificaciones', { headers: conToken(sesion.token) }).then((x) => setAvisos(x.lista || [])).catch(() => {}) }, [sesion.token])
  // primero lo que espera algo del cliente; los entregados quedan en sus módulos
  const URGE = ['ABIERTA', 'ENVIADA', 'IMPRESA', 'EDICION']
  const peso = (p) => { const i = URGE.indexOf(p.estadoFotos); return p.listoParaRecoger ? 0 : i < 0 ? 9 : i + 1 }
  const activos = [...(d?.pedidos || [])].filter((p) => !p.entregado).sort((x, y) => peso(x) - peso(y))
  const pedido = d?.pedidos.find((p) => p.id === elegido) || activos[0] || d?.pedidos[0]
  const paso = siguientePaso(d, pedido)
  const ses = d?.sesiones.find((x) => x.id === pedido?.sesionId)
  const proxima = d?.sesiones.find((x) => new Date(x.inicio) > new Date() && x.galeria === 'TOMA') || ses
  const estado = pedido?.entregado ? 'Entregado' : pedido?.listoParaRecoger ? 'Listo para recoger' : ses && new Date(ses.inicio) > new Date() && ses.galeria === 'TOMA' ? 'Sesión programada' : estadoFotos(pedido?.estadoFotos)
  const pagado = pedido ? Math.min(100, Math.round(Number(pedido.pagado) / (Number(pedido.total) || 1) * 100)) : 0
  const h = new Date().getHours()
  return (
    <div className="pc pc-casa">
      <Aviso texto={error} onCerrar={() => setError('')} />
      {!d && !error && <p className="modulo-estado">Cargando…</p>}
      {d && <>
        <header className="pc-casa-saludo">
          <div><h2>{h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, {sesion.nombre.split(' ')[0]}</h2><p>{fechaLarga(new Date().toISOString())}</p></div>
          {activos.length > 1 && <div className="pc-casa-pedidos" role="tablist" aria-label="Tus pedidos">
            {activos.map((p) => <button key={p.id} type="button" role="tab" aria-selected={p.id === pedido.id} onClick={() => setElegido(p.id)}>{nombreSesion(p.paquete)}<small>{ddmm(p.contratado)} · {p.listoParaRecoger ? 'Listo para recoger' : ({ TOMA: 'En preparación' }[p.estadoFotos] || estadoFotos(p.estadoFotos))}</small></button>)}
          </div>}
        </header>

        <section className={'pc-casa-hero tono-' + (TONO_HERO[pedido?.estadoFotos] || 'espera')}>
          {pedido?.portada && <div className="pc-casa-foto" key={pedido.portada}><Imagen token={sesion.token} ruta={`/${pedido.sesionId}/fotos/${pedido.portada}/miniatura`} alt="Una foto de tu sesión" /></div>}
          <div className="pc-casa-mensaje">
            {pedido && <span className="pc-casa-estado">{estado}</span>}
            <h3>{paso.titulo}</h3>
            <p>{paso.texto}</p>
            <div className="pc-casa-botones">
              {(paso.boton || pedido?.portada) && <button type="button" className="pc-casa-principal" onClick={() => paso.qr ? setQr(true) : ir(paso.destino || `#panel/mis-fotos/${pedido.sesionId}`)}><Icono nombre={pedido?.estadoFotos === 'ABIERTA' ? 'corazon' : paso.qr ? 'pedidos' : /sesion/.test(paso.destino || '') ? 'cronograma' : /pagos/.test(paso.destino || '') ? 'dolar' : 'imagen'} tamano={18} /> {paso.boton || 'Ver mis fotos'}</button>}
              {!pedido && <a className="pc-casa-principal" href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer"><Icono nombre="whatsapp" tamano={18} /> Escríbenos</a>}
            </div>
          </div>
          {pedido && <dl className="pc-casa-datos">
            <div><dt>Tu pedido</dt><dd>{nombreSesion(pedido.paquete)}</dd></div>
            <div><dt>Incluye</dt><dd>{incluye(pedido) || '—'}</dd></div>
            <div><dt>Entrega</dt><dd>{pedido.fechaEntrega ? fechaLarga(pedido.fechaEntrega) : 'Por confirmar'}</dd></div>
          </dl>}
        </section>

        {pedido && <AvancePedido d={d} pedido={pedido} sinAhora />}

        {pedido && <div className="pc-casa-tarjetas">
          <fieldset className="pc-marco">
            <legend>{proxima && new Date(proxima.inicio) > new Date() ? 'Tu próxima sesión' : 'Tu sesión'}</legend>
            {proxima ? <>
              <div className="pc-casa-sesion"><span className="pc-fecha-grande"><strong>{dia(proxima.inicio).getDate()} {MESES_MAY[dia(proxima.inicio).getMonth()]}</strong><small>{DIAS_LARGOS[dia(proxima.inicio).getDay()]}</small></span>
                <ul>
                  <li><Icono nombre="reloj" tamano={16} /> {hora(proxima.inicio)}</li>
                  <li><Icono nombre="ubicacion" tamano={16} /> {proxima.lugar === 'ESTUDIO' ? 'En el estudio' : 'En exterior'}</li>
                  {proxima.fotografo && <li><Icono nombre="sesiones" tamano={16} /> {proxima.fotografo}</li>}
                </ul></div>
            </> : <p className="pc-gris">Aún no tiene fecha.</p>}
            <a className="pc-casa-enlace" href="#panel/mis-sesiones"><Icono nombre="cronograma" tamano={17} /> Ver mis sesiones</a>
          </fieldset>
          <fieldset className="pc-marco">
            <legend>Tus pagos</legend>
            <p className="pc-casa-total"><strong>{soles(pedido.pagado)}</strong> de {soles(pedido.total)}</p>
            <div className="pc-casa-barra" role="img" aria-label={`Pagado ${pagado} %`}><span style={{ width: `${pagado}%` }} /></div>
            <p className={Number(pedido.saldo) > 0 ? 'pc-casa-debe' : 'pc-casa-ok'}>{Number(pedido.saldo) > 0 ? `Te falta pagar ${soles(pedido.saldo)}` : <><Icono nombre="check" tamano={17} /> Todo pagado</>}</p>
            <a className="pc-casa-enlace verde" href={`#panel/mis-pagos/${pedido.codigo}`}><Icono nombre="dolar" tamano={17} /> Ver pagos</a>
          </fieldset>
          <fieldset className="pc-marco">
            <legend>Novedades</legend>
            <ul className="pc-casa-novedades">
              {avisos.slice(0, 3).map((a) => <li key={a.id}><time dateTime={a.creadoEn}>{ddmm(a.creadoEn)}</time><span>{a.texto}</span></li>)}
              {!avisos.length && <li><span className="pc-gris">Aquí verás lo nuevo de tu pedido.</span></li>}
            </ul>
          </fieldset>
        </div>}
      </>}
      {qr && pedido && <VentanaQR p={pedido} nombre={d.nombre} onCerrar={() => setQr(false)} />}
    </div>
  )
}
const estadoFotos = (g) => ({
  TOMA: 'Pronto subimos tus fotos', ABIERTA: 'Por elegir', EDICION: 'En edición', ENVIADA: 'Editadas, falta pago',
  PAGADA: 'Pagadas', IMPRESA: 'Listas para recoger', ENTREGADA: 'Entregadas',
}[g] || '—')

// ─────────────────── MIS SESIONES ───────────────────

/** Qué pasa ahora con esa sesión, en palabras simples. */
function estadoSesion(s, p, prox) {
  const saldo = p ? Number(p.saldo) : 0
  if (prox) return { titulo: 'Tu sesión está programada.', texto: 'Llega 10 minutos antes y trae tus cambios de ropa.' }
  switch (s.galeria) {
    case 'TOMA': return { titulo: 'Estamos preparando tus fotos.', texto: 'Te avisaremos cuando puedas elegirlas.' }
    case 'ABIERTA': return { titulo: 'Tus fotos están listas para elegir.', texto: s.limiteElegir ? `Tienes hasta el ${diaSemana(s.limiteElegir)} ${ddmm(s.limiteElegir)} a las ${HORA_LIMITE_ELEGIR} para elegir tus ${s.limite} fotos.` : 'Entra a «Mis fotos» y elige tus favoritas.', enlace: ['Elegir fotos', `#panel/mis-fotos/${s.id}`] }
    case 'EDICION': return { titulo: 'Estamos editando tus fotos.', texto: p?.fechaEntrega ? `Entrega estimada: ${diaSemana(p.fechaEntrega)} ${ddmm(p.fechaEntrega)}.` : 'Te avisaremos cuando estén listas.' }
    case 'ENVIADA': return p?.pagarAlRecoger
      ? { titulo: 'Tu pedido está listo para recoger.', pendiente: saldo, texto: 'Paga lo que falta al recoger en el estudio.', enlace: ['Ver mis pagos', '#panel/mis-pagos'] }
      : { titulo: 'Tus fotos editadas están listas.', pendiente: saldo, texto: 'La descarga se habilitará cuando el vendedor registre el pago completo.', enlace: ['Ver mis pagos', '#panel/mis-pagos'] }
    case 'PAGADA': return p?.conFisicos
      ? { titulo: 'Pago completo. Estamos preparando tus productos.', texto: 'Te avisaremos cuando estén listos para recoger.', ok: true }
      : { titulo: 'Pago completo. Tus fotos están listas.', texto: 'Descárgalas en alta calidad desde «Mis fotos».', enlace: ['Descargar fotos', `#panel/mis-fotos/${s.id}`], ok: true }
    case 'IMPRESA': return { titulo: 'Tu pedido está listo para recoger.', texto: 'Muestra tu QR de recojo en el estudio.', enlace: ['Ver QR', '#panel/inicio'], ok: true }
    case 'ENTREGADA': return { titulo: 'Pedido entregado. ¡Gracias por elegir FotoArte!', texto: 'Tus fotos siguen disponibles en «Mis fotos».', ok: true }
    default: return { titulo: 'En proceso.', texto: '' }
  }
}

export function MisSesionesCliente({ token }) {
  const { d, error, setError } = usePortal(token)
  const [pidiendo, setPidiendo] = useState(null)
  const [mensaje, setMensaje] = useState('')
  const [ok, setOk] = useState('')
  const pedirCambio = async () => {
    try {
      const r = await pedir(`/api/portal/sesiones/${pidiendo.id}/cambio-fecha`, { method: 'POST', headers: conToken(token), body: JSON.stringify({ mensaje }) })
      setOk(r.ok); setPidiendo(null); setMensaje('')
    } catch (e) { setError(e.message) }
  }
  const ahora = new Date()
  const esProxima = (s) => new Date(s.inicio) > ahora && s.galeria === 'TOMA'
  // primero las próximas; luego las del pedido más reciente
  const ordenPedido = (s) => { const i = (d?.pedidos || []).findIndex((p) => p.id === s.ventaId); return i < 0 ? 99 : i }
  const lista = [...(d?.sesiones || []).filter(esProxima),
    ...(d?.sesiones || []).filter((s) => !esProxima(s)).sort((a, b) => ordenPedido(a) - ordenPedido(b) || new Date(b.inicio) - new Date(a.inicio))]
  const pedidoDe = (s) => d?.pedidos.find((p) => p.id === s.ventaId)

  return (
    <div className="pc pc-modulo-sesiones">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />
      {pidiendo && createPortal(
        <div className="notificacion-fondo" onMouseDown={() => setPidiendo(null)} onKeyDown={(e) => e.key === 'Escape' && setPidiendo(null)}>
          <form className="pc-ventana-cambio" role="dialog" aria-modal="true" aria-label="Pedir cambio de fecha" onMouseDown={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); pedirCambio() }}>
            <header><strong>Pedir cambio de fecha</strong><button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setPidiendo(null)}>×</button></header>
            <p className="pc-cambio-actual"><Icono nombre="cronograma" tamano={20} /><span><small>Tu fecha actual</small><strong>{diaSemana(pidiendo.inicio)} {ddmm(pidiendo.inicio)} · {hora(pidiendo.inicio)}</strong></span></p>
            <label><span>¿Qué día te queda mejor? <em>(opcional)</em></span>
              <textarea autoFocus rows={3} value={mensaje} maxLength={200} onChange={(e) => setMensaje(e.target.value)} placeholder="Ej.: el sábado por la tarde" /></label>
            <p className="pc-gris">El estudio confirma la nueva fecha. Hasta entonces, tu sesión sigue igual.</p>
            <div className="pc-cambio-botones">
              <button type="button" className="boton-borde" onClick={() => setPidiendo(null)}>Cancelar</button>
              <button type="submit" className="boton">Enviar pedido</button>
            </div>
          </form>
        </div>,
        document.body,
      )}
      {!d && !error && <p className="modulo-estado">Cargando…</p>}
      {d && !lista.length && <p className="pc-vacio">Cuando tengas una sesión programada aparecerá aquí con su fecha y lugar.</p>}

      {d && lista.length > 0 && (
        <div className="pc-sesiones-grid">
          <fieldset className="pc-marco pc-sesiones-col">
            <legend>Tus sesiones <span className="pc-marco-cuenta">· {lista.length}</span></legend>
            <div className="pc-sesiones-lista">
              {lista.map((s) => {
                const prox = esProxima(s)
                const p = pedidoDe(s)
                const f = dia(s.inicio)
                const est = estadoSesion(s, p, prox)
                const confirmada = !prox && !['TOMA', 'ABIERTA'].includes(s.galeria)
                return (
                  <div key={s.id} className="pc-sesion-bloque">
                    <section className="pc-caja pc-sesion-card">
                      <div className="pc-sesion-top">
                        <span className={'pc-fecha-grande' + (prox ? ' proxima' : '')}><strong>{f.getDate()} {MESES_MAY[f.getMonth()]}</strong><small>{DIAS_LARGOS[f.getDay()]}</small></span>
                        <div className="pc-sesion-info">
                          <p className="pc-linea"><strong className="pc-sesion-titulo">{s.lugar === 'ESTUDIO' ? 'En el estudio' : 'En exterior'}</strong>
                            <span className={'pc-pastilla ' + (prox ? 'dorada' : 'verde')}>{prox ? 'Programada' : 'Realizada'}</span></p>
                          <p className="pc-sesion-fecha">{f.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                          <p className="pc-sesion-hora"><Icono nombre="reloj" tamano={16} /> {hora(s.inicio)} – {hora(s.fin)}</p>
                          <p className="pc-datos-fila">
                            <span><Icono nombre="ubicacion" tamano={16} /> {s.lugar === 'ESTUDIO' ? 'Estudio' : (s.direccion || 'Exterior')}</span>
                            <span><Icono nombre="etiqueta" tamano={16} /> {s.codigo}</span>
                            {s.fotografo && <span><Icono nombre="sesiones" tamano={16} /> Fotógrafo: {s.fotografo.split(' ')[0]}</span>}
                          </p>
                        </div>
                      </div>
                      <div className="pc-sesion-bottom">
                        {!prox && s.galeria !== 'TOMA' && <span><Icono nombre="check" tamano={18} /> {confirmada ? `Selección confirmada: ${s.elegidas} de ${s.limite || s.elegidas}` : `Elegidas: ${s.elegidas} de ${s.limite || '—'}`}</span>}
                        <div className="pc-sesion-botones">
                          {s.venta && <button type="button" className="boton pc-ver-pagos" onClick={() => ir(`#panel/mis-pagos/${s.venta}`)}><Icono nombre="dolar" tamano={16} /> Ver pagos</button>}
                          {prox ? (<>
                            <a className="boton-borde" href={UBICACION.mapa.comoLlegar || mapa(UBICACION.direccion)} target="_blank" rel="noopener noreferrer"><Icono nombre="ubicacion" tamano={16} /> Cómo llegar</a>
                            <button type="button" className="boton" onClick={() => { setPidiendo(s); setMensaje('') }}><Icono nombre="cronograma" tamano={16} /> Pedir cambio</button>
                          </>) : s.galeria !== 'TOMA' && (
                            <button type="button" className={`boton pc-ver-fotos ${s.galeria === 'ABIERTA' ? 'pc-por-elegir' : ''}`} onClick={() => ir(`#panel/mis-fotos/${s.id}`)}><Icono nombre={s.galeria === 'ABIERTA' ? 'corazon' : 'imagen'} tamano={16} /> {s.galeria === 'ABIERTA' ? 'Elegir mis fotos' : 'Ver mis fotos'}</button>
                          )}
                        </div>
                      </div>
                      {(est.pendiente > 0 || s.galeria === 'TOMA') && <p className="pc-sesion-aviso"><Icono nombre="info" tamano={16} /><span>{est.titulo} {est.texto}{est.enlace && <> <a href={est.enlace[1]}>{est.enlace[0]}</a></>}</span></p>}
                    </section>

                  </div>
                )
              })}
            </div>
          </fieldset>

          <fieldset className="pc-marco pc-estudio-col">
            <legend>Ubicación del estudio</legend>
            <iframe title="Mapa del estudio" src={UBICACION.mapa.incrustado} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            <p className="pc-estudio-aclaracion">Este mapa corresponde al local, no a la sesión exterior.</p>
            <ul className="pc-estudio-datos">
              <li><Icono nombre="ubicacion" tamano={18} /> {UBICACION.direccion}</li>
              <li><Icono nombre="reloj" tamano={18} /> {UBICACION.horario}</li>
              {UBICACION.nota && <li><Icono nombre="info" tamano={18} /> {UBICACION.nota}</li>}
            </ul>
            <div className="pc-estudio-acciones">
              <a className="pc-boton-dorado" href={UBICACION.mapa.comoLlegar || mapa(UBICACION.direccion)} target="_blank" rel="noopener noreferrer"><Icono nombre="ubicacion" tamano={18} /> Cómo llegar</a>
              <a className="pc-enlace-icono" href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer"><Icono nombre="whatsapp" tamano={18} /> WhatsApp</a>
              <a className="pc-enlace-icono" href={`tel:+${CONTACTO.pais}${CONTACTO.telefono}`}><Icono nombre="telefono" tamano={18} /> Llamar</a>
            </div>
          </fieldset>
        </div>
      )}
    </div>
  )
}

// ─────────────────── MIS PAGOS ───────────────────

const nombreMetodo = (m) => ({ EFECTIVO: 'Efectivo', YAPE: 'Yape', TRANSFERENCIA: 'Transferencia', PLIN: 'Plin', TARJETA: 'Tarjeta' }[m] || m || '—')

export function MisPagos({ token, detalle }) {
  const { d, error, setError } = usePortal(token)
  const [boleta, setBoleta] = useState(null)
  const metodos = useMetodos(token)
  // #panel/mis-pagos/8 → la foto de ese pago · #panel/mis-pagos/V-1005 → los pagos de ese pedido
  if (/^\d+$/.test(detalle || '')) return <DetallePago token={token} d={d} id={Number(detalle)} />
  const varios = d?.pedidos.length > 1
  const p = varios ? d.pedidos.find((x) => x.codigo === detalle) : d?.pedidos[0]
  const debe = p && Number(p.saldo) > 0
  const pendientes = p ? p.cuotas.filter((q) => Number(q.pagado) < Number(q.monto)) : []
  const proximo = pendientes[0]
  return (
    <div className="pc pc-modulo-pagos">
      <Aviso texto={error} onCerrar={() => setError('')} />
      {p && varios && <nav className="pc-miga"><button type="button" onClick={() => ir('#panel/mis-pagos')}>‹ Todos mis pagos</button></nav>}
      <h2 className="pc-pagos-titulo">{p && varios ? `Pagos de tu ${nombreSesion(p.paquete).toLowerCase()}` : 'Tus pagos, claros y al día'}</h2>
      {!d && !error && <p className="modulo-estado">Cargando…</p>}
      {d && !d.pedidos.length && <p className="pc-vacio">Todavía no tienes pagos.</p>}
      {varios && !p && (
        <div className="pc-pagos-lista">
          <p className="pc-gris">Toca una sesión para ver sus pagos y comprobantes.</p>
          {d.pedidos.map((x) => {
            const falta = Number(x.saldo) > 0
            const s = d.sesiones.find((y) => y.ventaId === x.id)
            return (
              <a key={x.id} className="pc-caja pc-pago-sesion" href={`#panel/mis-pagos/${x.codigo}`}>
                <span className="pc-pago-icono"><Icono nombre="sesiones" tamano={22} /></span>
                <span className="pc-pago-datos">
                  <strong>{nombreSesion(x.paquete)}</strong>
                  <small>{s?.inicio ? `${diaSemana(s.inicio)} ${ddmm(s.inicio)} · ${hora(s.inicio)} · ` : ''}{x.codigo}</small>
                </span>
                <span className="pc-pago-monto">
                  <span className={'pc-pastilla ' + (falta ? 'dorada' : 'verde')}>{falta ? `Falta ${soles(x.saldo)}` : 'Todo pagado'}</span>
                  <small>Pagaste {soles(x.pagado)} de {soles(x.total)}</small>
                </span>
                <span className="pc-pago-flecha" aria-hidden="true">›</span>
              </a>
            )
          })}
        </div>
      )}
      {p && <>
        <section className="pc-caja pc-resumen-pedido">
          <div><small>Pedido</small><strong>{p.codigo} · {nombreSesion(p.paquete)}</strong><span className="pc-gris">{incluye(p)}</span></div>
          <div><small>Contratado</small><strong>{ddmm(p.contratado)}</strong></div>
          <div><small>Cuotas</small><strong>{p.cuotas.length} {p.cuotas.length === 1 ? 'cuota' : 'cuotas'}</strong></div>
        </section>
        <div className="pc-tres pc-pagos-totales">
          <div className="pc-caja pc-dato pc-total-pedido"><small>Total del pedido</small><strong>{soles(p.total)}</strong></div>
          <div className="pc-caja pc-dato pc-total-pagado"><small>Ya pagaste</small><strong>{soles(p.pagado)}</strong></div>
          <div className={'pc-caja pc-dato ' + (debe ? 'pc-total-falta' : 'pc-total-pagado')}><small>Falta pagar</small><strong>{soles(p.saldo)}</strong></div>
        </div>
        <div className="pc-tabla-caja">
          <table className="pc-tabla">
            <thead><tr><th>Pago</th><th>Fecha acordada</th><th>Importe</th><th>Método</th><th>Estado</th><th>Documento</th></tr></thead>
            <tbody>
              {p.cuotas.map((q, i) => {
                const pago = p.pagos[i]
                const pagada = Number(q.pagado) >= Number(q.monto)
                const parcial = !pagada && Number(q.pagado) > 0
                return (
                  <tr key={q.numero}>
                    <td><strong>Cuota {q.numero}</strong></td>
                    <td>{!pagada && p.pagarAlRecoger && q === pendientes.at(-1) ? 'Al recoger' : q.vencimiento ? ddmm(q.vencimiento) : pago ? ddmm(pago.fecha) : '—'}</td>
                    <td>{soles(q.monto)}</td>
                    <td>{pagada || parcial ? (pago ? metodos.nombre(pago.metodo) : 'Registrado en el estudio') : 'Por definir'}</td>
                    <td><span className={'pc-pastilla ' + (pagada ? 'verde' : 'dorada')}>{pagada ? 'Pagada' : parcial ? `Pagaste ${soles(q.pagado)}` : 'Pendiente'}</span></td>
                    <td>{pago && (pagada || parcial)
                      ? <button type="button" className="pc-enlace" onClick={() => setBoleta({ pago, i })}><Icono nombre="archivo" tamano={15} /> Ver comprobante</button>
                      : <span className="pc-documento-pendiente">Disponible al pagar</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="pc-desliza" aria-hidden="true">← Desliza la tabla para ver todo →</p>
        {debe && proximo && <section className="pc-pagos-recordatorio"><Icono nombre="sesiones" tamano={30} /><div><strong>{pendientes.length === 1 && p.conFisicos ? 'Tu última cuota se paga al recoger' : `Tu próximo pago: cuota ${proximo.numero}`}</strong><p>{soles(Number(proximo.monto) - Number(proximo.pagado))}{proximo.vencimiento ? ` · ${dia(proximo.vencimiento).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' })}` : ' · Fecha por confirmar'}</p></div></section>}
        <div className="pc-pagos-ayuda">
          <section className="pc-caja"><h3>Formas de pago</h3><ul><li>Efectivo en el estudio.</li><li>Yape o transferencia.</li></ul><details className="pc-pagos-metodos"><summary>Ver métodos de pago</summary><ul>{metodos.activos.map((m) => <li key={m.codigo}>{m.nombre}</li>)}</ul><p>Solicita al estudio el QR o la cuenta antes de transferir.</p></details><p className="pc-pagos-constancia">Para Yape o transferencia, conserva tu constancia de operación.</p></section>
          <section className="pc-caja"><h3>Confirmación de pago</h3><p>El vendedor registra tu pago y recibirás un aviso con tu comprobante.</p><a className="pc-pagos-contacto" href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer"><Icono nombre="whatsapp" tamano={18} /> Ayuda por WhatsApp</a></section>
        </div>
        {boleta && <Boleta token={token} pagoId={boleta.pago.id} onCerrar={() => setBoleta(null)} onVerFoto={() => ir(`#panel/mis-pagos/${boleta.pago.id}`)} />}
      </>}
    </div>
  )
}

function DetallePago({ token, d, id }) {
  const [img, setImg] = useState(null)
  const [error, setError] = useState('')
  const [grande, setGrande] = useState(false)
  useEffect(() => {
    if (!grande) return undefined
    const tecla = (e) => e.key === 'Escape' && setGrande(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [grande])
  useEffect(() => {
    pedir(`/api/portal/pagos/${id}/comprobante`, { headers: conToken(token) }).then((r) => setImg(r.comprobante || '')).catch((e) => setError(e.message))
  }, [token, id])
  const pago = d?.pedidos.flatMap((p) => p.pagos).find((x) => x.id === id)
  return (
    <div className="pc">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <nav className="pc-miga"><button type="button" onClick={() => ir(`#panel/mis-pagos/${d?.pedidos.find((p) => p.pagos.some((x) => x.id === id))?.codigo || ''}`)}>‹ Volver</button></nav>
      <section className="pc-caja pc-comprobante">
        {img === null ? <p className="modulo-estado">Cargando…</p> : img
          ? <button type="button" className="pc-comprobante-foto" onClick={() => setGrande(true)} aria-label="Ver la foto más grande"><img src={img} alt="Comprobante" /><span><Icono nombre="ojo" tamano={15} /> Toca para agrandar</span></button>
          : <p className="pc-gris">Este pago no tiene foto adjunta.</p>}
        <div>
          <strong>{pago?.metodo === 'EFECTIVO' ? 'Boleta' : 'Comprobante'} de pago</strong>
          {pago && <p className="pc-gris">{nombreMetodo(pago.metodo)} · {ddmm(pago.fecha)} · {soles(pago.monto)}</p>}
          <span className="pc-pastilla verde">Registrado</span>
          {img && <div className="pc-fila-botones">
            <a className="boton" href={img} download={`comprobante-${pago?.fecha || id}.jpg`}><Icono nombre="descargar" tamano={16} /> Descargar</a>
          </div>}
        </div>
      </section>
      {grande && <div className="pc-foto-grande" role="dialog" aria-label="Foto del pago" onClick={() => setGrande(false)}>
        <img src={img} alt="Comprobante" />
        <button type="button" className="modal-cerrar" aria-label="Cerrar">×</button>
      </div>}
    </div>
  )
}

// ─────────────────── AYUDA ───────────────────

export function AyudaCliente() {
  const pasos = [
    ['Tu sesión', 'Ven al estudio (o al lugar acordado) el día de tu sesión.'],
    ['Elige tus fotos', 'En «Mis fotos» toca el corazón en las que más te gusten y acepta tu selección.'],
    ['Editamos', 'Nuestro editor trabaja tus fotos. No tienes que hacer nada.'],
    ['Completa tu pago', 'Paga lo que falta en el estudio, por Yape o transferencia.'],
    ['Recibe tu pedido', 'Descarga tus fotos de Drive y recoge tus productos con tu QR.'],
  ]
  return (
    <div className="pc">
      <section className="pc-caja">
        <ol className="pc-ayuda">{pasos.map(([t, x], i) => <li key={t}><span>{i + 1}</span><div><strong>{t}</strong><p className="pc-gris">{x}</p></div></li>)}</ol>
      </section>
      <section className="pc-caja pc-caja-fila">
        <div><strong>¿Tienes dudas?</strong><p className="pc-gris">{UBICACION.direccion} · {UBICACION.horario}</p></div>
        <a className="boton" href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer"><Icono nombre="whatsapp" tamano={16} /> Escribir por WhatsApp</a>
      </section>
    </div>
  )
}

export const numeroWhatsApp = CONTACTO.whatsapp.numero
