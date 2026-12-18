import { useCallback, useEffect, useRef, useState } from 'react'
import { sonar } from '../sonidos.js'
import Aviso from './Aviso.jsx'
import Icono from './Icono.jsx'
import { conToken, pedir } from '../api.js'

const cuando = (f) => new Date(f).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

/** «hace 5 min», «hace 3 h» o la fecha corta. */
const hace = (f) => {
  const min = Math.round((Date.now() - new Date(f).getTime()) / 60000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`
  return cuando(f)
}

/** Grupo del aviso por su fecha: Hoy, Ayer, Esta semana o Anteriores. */
const grupo = (f) => {
  const d = new Date(f); const hoy = new Date()
  const dias = Math.floor((new Date(hoy.toDateString()) - new Date(d.toDateString())) / 86400000)
  return dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : dias < 7 ? 'Esta semana' : 'Anteriores'
}

/** De qué trata el aviso (por su texto): ícono, etiqueta, color y a dónde lleva. */
const tipoAviso = (n, rol) => {
  const t = (n.texto || '').toLowerCase()
  const cliente = rol === 'cliente'
  const fotos = cliente ? `#panel/mis-fotos/${n.sesionId || ''}` : `#panel/fotos/${n.sesionId || ''}`
  // recordatorio de un día antes de la sesión
  if (/recordatorio|mañana es tu sesi|mañana tienes la sesi/.test(t)) {
    return { icono: 'cronograma', etiqueta: 'Mañana', clase: 'sesion', destino: cliente ? '#panel/mis-sesiones' : rol === 'fotógrafo' ? '#panel/mi-agenda' : fotos, accion: cliente ? 'Ver mi sesión' : 'Ver mi agenda' }
  }
  if (/pag|cuota|abono|deuda|cobr/.test(t)) return { icono: 'dolar', etiqueta: 'Pago', clase: 'pago', destino: cliente ? '#panel/mis-pagos' : fotos, accion: cliente ? 'Ver mis pagos' : 'Ver' }
  if (/recoger|recojo|impres|entreg/.test(t)) return { icono: 'pedidos', etiqueta: 'Entrega', clase: 'entrega', destino: cliente ? '#panel/inicio' : fotos, accion: cliente ? 'Ver mi recojo' : 'Ver' }
  if (/correcci|corregir/.test(t)) return { icono: 'editar', etiqueta: 'Corrección', clase: 'alerta', destino: fotos, accion: 'Corregir' }
  if (/aprob|buen trabajo/.test(t)) return { icono: 'check', etiqueta: 'Aprobado', clase: 'ok', destino: fotos, accion: 'Ver' }
  if (/elig|favorit|selecci/.test(t)) return { icono: 'sesiones', etiqueta: 'Fotos', clase: 'fotos', destino: fotos, accion: cliente ? 'Elegir fotos' : 'Ver' }
  if (/edit/.test(t)) return { icono: 'editar', etiqueta: 'Edición', clase: 'edicion', destino: fotos, accion: cliente ? 'Ver mis fotos' : 'Editar' }
  if (/foto/.test(t)) return { icono: 'sesiones', etiqueta: 'Fotos', clase: 'fotos', destino: fotos, accion: cliente ? 'Ver mis fotos' : 'Ver' }
  if (/sesi[oó]n|fecha|reprogram|cambio/.test(t)) return { icono: 'cronograma', etiqueta: 'Sesión', clase: 'sesion', destino: cliente ? '#panel/mis-sesiones' : fotos, accion: cliente ? 'Ver mi sesión' : 'Ver' }
  return { icono: 'campana', etiqueta: 'Aviso', clase: '', destino: fotos, accion: 'Ver' }
}

/**
 * Campana del encabezado: sólo avisos. Lo pendiente (cobrar, programar…)
 * está en Inicio y no cuenta aquí. Al cliente, al fotógrafo y al editor lo nuevo les
 * sale además en un emergente; al vendedor no, para no cortarle una venta.
 */
export default function Notificaciones({ token, rol }) {
  const [datos, setDatos] = useState({ sinLeer: 0, lista: [] })
  const [abierta, setAbierta] = useState(false)
  const [nueva, setNueva] = useState('')
  const mostrada = useRef(0)
  const vista = useRef(null)
  const caja = useRef(null)
  // al cliente no le sale el emergente: «Tu siguiente paso» ya le dice qué hacer
  const emergente = rol !== 'vendedor' && rol !== 'administrador' && rol !== 'cliente'

  const cargar = useCallback(() => pedir('/api/notificaciones', { headers: conToken(token) }).then((d) => {
    setDatos(d)
    const ultima = d.lista.find((n) => !n.leida)
    // suena solo con las que llegan mientras la pantalla está abierta
    if (ultima && vista.current !== null && ultima.id > vista.current) sonar('notificacion')
    vista.current = Math.max(vista.current || 0, ultima?.id || 0)
    if (emergente && ultima && ultima.id > mostrada.current) {
      mostrada.current = ultima.id
      setNueva(ultima.texto)
    }
  }).catch(() => {}), [token, emergente])

  useEffect(() => {
    cargar()
    const reloj = setInterval(() => { if (!document.hidden) cargar() }, 15000)
    return () => clearInterval(reloj)
  }, [cargar])

  useEffect(() => {
    if (!abierta) return undefined
    const fuera = (e) => { if (!caja.current?.contains(e.target)) setAbierta(false) }
    const tecla = (e) => { if (e.key === 'Escape') setAbierta(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla) }
  }, [abierta])

  const leer = () => pedir('/api/notificaciones/leer', { method: 'POST', headers: conToken(token) })
    .then(() => setDatos((d) => ({ ...d, sinLeer: 0 }))).catch(() => {})
  const alternar = () => {
    if (!abierta && datos.sinLeer) leer()
    if (abierta) cargar()
    setAbierta(!abierta)
  }

  return (
    <div className="campana" ref={caja}>
      <button type="button" className="campana-boton" onClick={alternar} aria-expanded={abierta} title="Notificaciones"
        aria-label={datos.sinLeer ? `Notificaciones: ${datos.sinLeer} sin leer` : 'Notificaciones'}>
        <Icono nombre="campana" tamano={21} />
        {datos.sinLeer > 0 && <span className="campana-numero">{datos.sinLeer > 9 ? '9+' : datos.sinLeer}</span>}
      </button>
      {abierta && (
        <div className="campana-lista" role="dialog" aria-label="Notificaciones">
          <header className="campana-cabecera">
            <div className="campana-titulo">
              <h3>Notificaciones</h3>
              {rol === 'cliente' && datos.lista.some((n) => !n.leida) && <span className="campana-nuevas">{datos.lista.filter((n) => !n.leida).length} nuevas</span>}
            </div>
            {rol === 'cliente' && datos.lista.length > 0 && <p className="campana-ayuda">Toca un aviso para ir directo a lo que tienes que hacer.</p>}
          </header>
          <div className="campana-cuerpo">
            {datos.lista.length === 0
                ? <p className="campana-vacio"><Icono nombre="campana" tamano={26} /><br />No tienes avisos por ahora.<br /><small>{rol === 'cliente' ? 'Aquí te contaremos cada novedad de tu pedido.' : 'Aquí verás cada novedad de las sesiones y los pedidos.'}</small></p>
                : datos.lista.map((n, i, lista) => {
                  const t = tipoAviso(n, rol)
                  const g = grupo(n.creadoEn)
                  return (
                    <div key={n.id} className="campana-bloque">
                      {(i === 0 || grupo(lista[i - 1].creadoEn) !== g) && <p className="campana-grupo">{g}</p>}
                      <a className={'campana-item' + (n.leida ? '' : ' nueva')} onClick={() => setAbierta(false)} href={t.destino}>
                        <span className={'campana-icono ' + t.clase}><Icono nombre={t.icono} tamano={16} /></span>
                        <span className="campana-texto">
                          <span className="campana-meta"><em>{t.etiqueta}</em><small>{hace(n.creadoEn)}</small></span>
                          <strong>{n.texto}</strong>
                          {t.accion && <span className="campana-ir">{t.accion} ›</span>}
                        </span>
                        {!n.leida ? <span className="campana-punto" aria-label="Nuevo" /> : <span className="campana-flecha" aria-hidden="true">›</span>}
                      </a>
                    </div>
                  )
                })}
          </div>
        </div>
      )}
      <Aviso tipo="ok" titulo="Tienes una notificación" texto={nueva} onCerrar={() => { setNueva(''); leer() }} />
    </div>
  )
}
