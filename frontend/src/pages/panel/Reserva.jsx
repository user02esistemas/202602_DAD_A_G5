import { useEffect, useMemo, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Acceso from '../../components/Acceso.jsx'
import ComprobanteCampo from '../../components/ComprobanteCampo.jsx'
import { useMetodos, textosComprobante } from '../../components/MetodoPago.jsx'
import ElegirCliente, { CLIENTE_VACIO, datosCliente } from '../../components/ElegirCliente.jsx'
import { feriadosSesiones, listarSesiones, sugerirFin } from '../../api.js'
import { cuantas, hoyLocal, nombreSesion, opcionesReserva, reservar } from '../../galerias.js'

const GRUPOS = { paquetes: 'Paquetes', servicios: 'Servicios', productos: 'Productos' }
const DIAS = 14
const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`
const iso = (d) => d.toLocaleDateString('sv-SE')
const sumarDias = (fecha, n) => { const d = new Date(`${fecha}T12:00:00`); d.setDate(d.getDate() + n); return iso(d) }
/** De 8:00 a 19:30, cada media hora. */
const HORAS = Array.from({ length: 24 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const hora12 = (h) => new Date(`2000-01-01T${h}`).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })

const INICIAL = {
  item: '', personas: 1, fecha: '', hora: '', destino: 'ESTUDIO', direccion: '', total: '', limite: '',
  abono: '', metodo: 'EFECTIVO', comprobante: '', fotografo: '',
}

/** NUEVA RESERVA — en el orden en que se atiende al cliente en el mostrador. */
export default function Reserva({ token }) {
  const metodos = useMetodos(token)
  const [opciones, setOpciones] = useState(null)
  const [f, setF] = useState(INICIAL)
  const [cliente, setCliente] = useState(CLIENTE_VACIO)
  const [desde, setDesde] = useState(hoyLocal)
  const [agenda, setAgenda] = useState([])
  const [feriados, setFeriados] = useState([])
  const [minutos, setMinutos] = useState(60)
  const [recarga, setRecarga] = useState(0)
  const [fallo, setFallo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [lista, setLista] = useState(null)
  const poner = (cambios) => { setFallo(''); setF((v) => ({ ...v, ...cambios })) }

  useEffect(() => {
    opcionesReserva(token).then(setOpciones).catch((e) => setFallo(e.message))
    feriadosSesiones(token).then(setFeriados).catch(() => {})
  }, [token])

  useEffect(() => {
    let vivo = true
    listarSesiones(token, { desde, hasta: sumarDias(desde, DIAS) })
      .then((d) => vivo && setAgenda(d.filter((s) => s.estado !== 'CANCELADA' && s.estado !== 'REPROGRAMADA')))
      .catch((e) => vivo && setFallo(e.message))
    return () => { vivo = false }
  }, [token, desde, recarga])

  // más personas, más tiempo: la misma regla que usa el Cronograma
  useEffect(() => {
    let vivo = true
    sugerirFin(token, { personas: f.personas || 1, destino: f.destino, inicio: '2030-01-01T10:00:00' })
      .then((d) => vivo && setMinutos(d.minutos)).catch(() => {})
    return () => { vivo = false }
  }, [token, f.personas, f.destino])

  const fotografos = useMemo(() => {
    const todos = opciones?.fotografos || []
    const propios = todos.filter((p) => p.rol === 'fotógrafo')
    return propios.length ? propios : todos
  }, [opciones])

  const libre = (id, hora) => {
    const a = new Date(`${f.fecha}T${hora}`)
    const b = new Date(a.getTime() + minutos * 60000)
    return !agenda.some((s) => s.fotografoId === id && s.inicio && new Date(s.inicio) < b && new Date(s.fin) > a)
  }
  const horaLibre = (h) => new Date(`${f.fecha}T${h}`) > new Date() && fotografos.some((p) => libre(p.id, h))

  if (!opciones) return fallo ? <Aviso texto={fallo} titulo="No se pudo cargar" boton="Reintentar" onCerrar={() => window.location.reload()} /> : <p className="modulo-estado">Cargando…</p>

  const item = opciones.items.find((i) => `${i.tipo}-${i.id}` === f.item)
  const total = Number(f.total) || 0
  const minimo = Math.ceil(total * opciones.adelanto - 1e-6) / 100
  const abono = f.abono === '' ? minimo : Number(f.abono)
  const exterior = f.destino === 'DOMICILIO'
  const elegidoLibre = f.fotografo && f.fecha && f.hora && libre(f.fotografo, f.hora)

  async function guardar(e) {
    e.preventDefault()
    const falta = !item ? 'Elige qué quiere el cliente.'
      : !f.fecha ? 'Elige el día.'
        : !f.hora || !horaLibre(f.hora) ? 'Elige una hora libre.'
          : abono < minimo ? `El adelanto mínimo es ${soles(minimo)}.`
            : abono > total ? 'El adelanto no puede pasar del costo.'
              : metodos.pide(f.metodo) && !f.comprobante ? 'Adjunta la foto del comprobante de pago.'
                : !elegidoLibre ? 'Elige un fotógrafo libre a esa hora.' : ''
    if (falta) { setFallo(falta); return }
    setOcupado(true)
    setFallo('')
    try {
      const r = await reservar(token, {
        ...datosCliente(cliente), tipo: item.tipo, itemId: item.id, fecha: f.fecha, hora: f.hora, minutos,
        personas: Number(f.personas), destino: f.destino, direccion: exterior ? f.direccion.trim() : null,
        limite: f.limite ? Number(f.limite) : null, total, abono, metodo: f.metodo,
        comprobante: metodos.pide(f.metodo) ? f.comprobante : null, fotografoId: f.fotografo,
      })
      const g = r.galeria
      setLista({
        cliente: g.cliente, telefono: g.telefono, usuario: g.usuario, clave: r.credenciales?.clave,
        detalle: [
          `${g.asunto}: ${nombreSesion(g.inicio)}`,
          exterior ? `Lugar: ${f.direccion.trim()}` : 'Lugar: en el estudio',
          `Te atiende: ${g.fotografo}`,
          r.saldo > 0 ? `Pagaste ${soles(r.abono)}, deuda ${soles(r.saldo)}` : `Pagado: ${soles(r.total)}`,
        ],
      })
      setF(INICIAL)
      setCliente(CLIENTE_VACIO)
    } catch (err) {
      setFallo(err.message)
    }
    setRecarga((n) => n + 1)
    setOcupado(false)
  }

  return (
    <form className="pagina pagina-reserva" onSubmit={guardar}>
      <section className="paso">
        <h3>1. ¿Qué quiere?</h3>
        {!opciones.items.length && <p className="modulo-estado">Primero crea un paquete, servicio o producto en el menú.</p>}
        <div className="formulario-rejilla">
          <label className="campo"><span>Paquete, servicio o producto *</span>
            <select className="selector" required value={f.item} onChange={(e) => {
              const n = opciones.items.find((i) => `${i.tipo}-${i.id}` === e.target.value)
              poner({ item: e.target.value, total: n && Number(n.precio) > 0 ? String(n.precio) : '', limite: n?.fotos || '', abono: '' })
            }}>
              <option value="">Elegir…</option>
              {Object.entries(GRUPOS).map(([tipo, nombre]) => {
                const suyos = opciones.items.filter((i) => i.tipo === tipo)
                return suyos.length > 0 && (
                  <optgroup key={tipo} label={nombre}>
                    {suyos.map((i) => <option key={i.id} value={`${tipo}-${i.id}`}>{i.nombre} · {soles(i.precio)}</option>)}
                  </optgroup>
                )
              })}
            </select></label>
          <label className="campo"><span>¿Cuántas personas? *</span>
            <input type="number" min="1" max="1000" required value={f.personas} onChange={(e) => poner({ personas: e.target.value })} /></label>
        </div>
      </section>

      <section className="paso">
        <h3>2. ¿Qué día?</h3>
        <div className="opciones opciones-dias">
          {Array.from({ length: DIAS }, (_, i) => sumarDias(desde, i)).map((d) => {
            const feriado = feriados.find((x) => x.fecha === d)
            const citas = agenda.filter((s) => s.inicio?.startsWith(d)).length
            return (
              <button type="button" key={d} aria-pressed={f.fecha === d} disabled={feriado?.tipo === 'BLOQUEO'}
                title={feriado?.nombre} onClick={() => poner({ fecha: d, hora: '' })}>
                {new Date(`${d}T12:00`).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' })}
                <small>{feriado ? 'Feriado' : citas ? cuantas(citas, 'cita', 'citas') : 'Libre'}</small>
              </button>
            )
          })}
        </div>
        <label className="campo"><span>Ver desde otra fecha</span>
          <input type="date" min={hoyLocal()} value={desde}
            onChange={(e) => { if (e.target.value >= hoyLocal()) { setDesde(e.target.value); poner({ fecha: e.target.value, hora: '' }) } }} /></label>
        {f.fecha && (
          <>
            <p className="campo-ayuda">Horas libres para una sesión de {minutos} minutos:</p>
            <div className="opciones" role="group" aria-label="Hora">
              {HORAS.map((h) => (
                <button type="button" key={h} aria-pressed={f.hora === h} disabled={!horaLibre(h)} onClick={() => poner({ hora: h })}>{hora12(h)}</button>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="paso">
        <h3>3. Lugar y costo</h3>
        <div className="opciones" role="group" aria-label="Lugar">
          <button type="button" aria-pressed={!exterior} onClick={() => poner({ destino: 'ESTUDIO' })}>En el estudio</button>
          <button type="button" aria-pressed={exterior} onClick={() => poner({ destino: 'DOMICILIO' })}>En exterior</button>
        </div>
        {exterior && (
          <label className="campo"><span>Dirección *</span>
            <input required maxLength={300} value={f.direccion} onChange={(e) => poner({ direccion: e.target.value })} /></label>
        )}
        <div className="formulario-rejilla">
          <label className="campo"><span>Costo total (S/) *</span>
            <input type="number" min="0.01" step="0.01" required value={f.total} onChange={(e) => poner({ total: e.target.value, abono: '' })} /></label>
          <label className="campo"><span>Fotos que puede elegir</span>
            <input type="number" min="1" placeholder="Vacío: las que quiera" value={f.limite} onChange={(e) => poner({ limite: e.target.value })} /></label>
        </div>
      </section>

      <section className="paso">
        <h3>4. Cliente</h3>
        <ElegirCliente token={token} valor={cliente} onChange={(v) => { setFallo(''); setCliente(v) }} />
      </section>

      <section className="paso">
        <h3>5. Pago</h3>
        <div className="opciones" role="group" aria-label="Método de pago">
          {metodos.activos.map(({ codigo: k, nombre: v }) => (
            <button type="button" key={k} aria-pressed={f.metodo === k} onClick={() => poner({ metodo: k })}>{v}</button>
          ))}
        </div>
        <label className="campo"><span>Paga ahora (S/) * · mínimo {soles(minimo)}</span>
          <input type="number" min={minimo || 0.01} max={total || undefined} step="0.01" required value={f.abono === '' ? minimo || '' : f.abono}
            onChange={(e) => poner({ abono: e.target.value })} /></label>
        {metodos.pide(f.metodo) && (
          <ComprobanteCampo {...textosComprobante(f.metodo)} comprobante={f.comprobante} onChange={(c) => poner({ comprobante: c })} onFallo={setFallo} />
        )}
      </section>

      <section className="paso">
        <h3>6. Fotógrafo</h3>
        {!f.hora && <p className="campo-ayuda">Elige antes el día y la hora para ver quién está libre.</p>}
        {f.hora && (
          <div className="opciones" role="group" aria-label="Fotógrafo">
            {fotografos.map((p) => (
              <button type="button" key={p.id} aria-pressed={f.fotografo === p.id} disabled={!libre(p.id, f.hora)}
                onClick={() => poner({ fotografo: p.id })}>{p.nombre}</button>
            ))}
          </div>
        )}
      </section>

      <div className="reserva-resumen">
        <div>
          <strong>{f.fecha && f.hora ? nombreSesion(`${f.fecha}T${f.hora}`) : 'Falta elegir día y hora'}</strong>
          <small>Paga {soles(abono)} de {soles(total)} · queda {soles(Math.max(0, total - abono))}</small>
        </div>
        <button className="boton" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Confirmar reserva'}</button>
      </div>

      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      {lista && <Acceso titulo="Reserva confirmada" {...lista} onCerrar={() => setLista(null)} />}
    </form>
  )
}
