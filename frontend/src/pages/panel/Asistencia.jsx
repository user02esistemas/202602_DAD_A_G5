import { useEffect, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { marcarRealizada, miAgenda, registrarAsistencia, sesionAgenda } from '../../api.js'
import { Asistio, estadoSesion } from './MiAgenda.jsx'
import { UBICACION } from '../../portalDatos.js'

/**
 * ASISTENCIA: el fotógrafo registra si el cliente vino a su sesión y,
 * aparte, la marca como realizada. Sin una sesión elegida muestra las de hoy
 * y las que quedaron sin registrar.
 */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const LUGARES = { ESTUDIO: 'Estudio', CIUDAD: 'En la ciudad', FUERA: 'Fuera de la ciudad' }
const dos = (n) => String(n).padStart(2, '0')
const aFecha = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const hora = (iso) => String(iso || '').slice(11, 16)
const fechaLarga = (iso) => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`); return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` }
const soloDigitos = (t) => String(t || '').replace(/\D/g, '')
const whatsapp = (t) => { const n = soloDigitos(t); return `https://wa.me/${n.length === 9 ? `51${n}` : n}` }

export default function Asistencia({ token, detalle }) {
  return detalle ? <Detalle token={token} id={detalle} /> : <Lista token={token} />
}

/** Las sesiones de hoy y las de los últimos 7 días que siguen sin asistencia registrada. */
function Lista({ token }) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const hoy = aFecha(new Date())
  useEffect(() => {
    const desde = new Date(); desde.setDate(desde.getDate() - 7)
    miAgenda(token, aFecha(desde), hoy)
      .then((d) => setFilas((Array.isArray(d) ? d : []).filter((s) => s.inicio.slice(0, 10) === hoy
        || (!s.asistencia && s.estado !== 'CANCELADA' && s.estado !== 'REPROGRAMADA' && s.estado !== 'COMPLETADA'))))
      .catch((e) => { setFilas([]); setError(e.message) })
  }, [token, hoy])
  return (
    <div className="pagina asistencia">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <p className="campo-ayuda">Sesiones de hoy y las que quedaron sin registrar. Elige una para marcar si el cliente asistió.</p>
      <div className="tabla-envoltura">
        <table className="tabla mi-agenda-tabla">
          <thead><tr><th>SESIÓN</th><th>CLIENTE</th><th>FECHA</th><th>HORARIO</th><th>ASISTENCIA</th><th>ESTADO</th><th>ACCIÓN</th></tr></thead>
          <tbody>
            {filas === null && <tr><td colSpan="7" className="tabla-vacia">Cargando…</td></tr>}
            {filas?.length === 0 && <tr><td colSpan="7" className="tabla-vacia">No tienes asistencias por registrar.</td></tr>}
            {filas?.map((s) => {
              const e = estadoSesion(s)
              return (
                <tr key={s.id}>
                  <td><strong>{s.codigo}</strong></td>
                  <td><strong>{s.cliente}</strong><span className="tabla-nota">{s.paquete}</span></td>
                  <td>{s.inicio.slice(0, 10) === hoy ? 'Hoy' : fechaLarga(s.inicio)}</td>
                  <td>{hora(s.inicio)} – {hora(s.fin)}</td>
                  <td><Asistio valor={s.asistencia} /></td>
                  <td><span className={'pastilla-estado ' + e.clase}>{e.texto}</span></td>
                  <td><a className="boton boton-chico" href={`#panel/asistencia/${s.id}`}>Registrar</a></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Detalle({ token, id }) {
  const [s, setS] = useState(null)
  const [asistencia, setAsistencia] = useState('')
  const [obs, setObs] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const poner = (d) => { setS(d); setAsistencia(d.asistencia || ''); setObs(d.asistenciaObs || '') }
  useEffect(() => { sesionAgenda(token, id).then(poner).catch((e) => setError(e.message)) }, [token, id])

  const guardar = async () => {
    if (!asistencia) { setError('Marca si el cliente asistió o no.'); return }
    setOcupado(true)
    try {
      poner(await registrarAsistencia(token, id, asistencia, obs))
      setOk(asistencia === 'NO_ASISTIO' ? 'Asistencia guardada. Se avisó a ventas para coordinar la reprogramación.' : 'Asistencia guardada.')
    } catch (e) { setError(e.message) }
    setOcupado(false)
  }
  const realizada = async () => {
    setOcupado(true)
    try { poner(await marcarRealizada(token, id)); setOk('Sesión marcada como realizada.') } catch (e) { setError(e.message) }
    setOcupado(false)
  }

  if (!s) return <div className="pagina"><Aviso texto={error} onCerrar={() => setError('')} />{!error && <p className="modulo-estado">Cargando la sesión…</p>}</div>
  const e = estadoSesion(s)
  const cerrada = s.estado === 'CANCELADA' || s.estado === 'REPROGRAMADA'
  // la asistencia se registra desde 30 minutos antes de la hora de la sesión
  const abreEn = new Date(new Date(`${s.inicio}:00`).getTime() - 30 * 60000)
  const temprano = abreEn > new Date()
  const bloqueada = cerrada || temprano
  // en el estudio, la dirección del estudio; fuera, la que se anotó al vender
  const destino = s.direccion || UBICACION.direccion
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`
  const ruta = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`

  return (
    <div className="pagina detalle-sesion">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={ok} tipo="ok" onCerrar={() => setOk('')} />
      <nav className="miga"><a href="#panel/asistencia"><Icono nombre="cronograma" tamano={15} /> Asistencia</a> / <span>{s.codigo}</span></nav>

      <header className="detalle-sesion-cabecera">
        <span className="detalle-sesion-icono"><Icono nombre="cronograma" tamano={22} /></span>
        <div><h2>Detalle de sesión</h2><small>Sesión: {s.codigo}{s.venta ? ` · Venta ${s.venta}` : ''}</small></div>
        <span className={'pastilla-estado grande ' + e.clase}>{e.texto}</span>
      </header>

      <div className="detalle-sesion-rejilla">
        <section className="tarjeta-detalle">
          <h4><Icono nombre="sesiones" tamano={17} /> Sesión</h4>
          <dl className="detalle-datos">
            <div><dt><Icono nombre="cronograma" tamano={15} /> Fecha:</dt><dd>{fechaLarga(s.inicio)}</dd></div>
            <div><dt><Icono nombre="reloj" tamano={15} /> Horario:</dt><dd>{hora(s.inicio)} – {hora(s.fin)}</dd></div>
            <div><dt><Icono nombre="ubicacion" tamano={15} /> Lugar:</dt><dd>{LUGARES[s.lugar] || 'Estudio'}{s.direccion ? ` · ${s.direccion}` : ` · ${UBICACION.direccion}`} <a href={mapa} target="_blank" rel="noopener noreferrer">Ver en el mapa</a></dd></div>
            <div><dt><Icono nombre="ventas" tamano={15} /> Paquete:</dt><dd>{s.paquete}{s.cantidadFotos ? ` (${s.cantidadFotos} fotos)` : ''}{Number(s.horasExtra) > 0 ? ` + ${s.horasExtra} h adicional${s.horasExtra > 1 ? 'es' : ''}` : ''}</dd></div>
            <div><dt><Icono nombre="estrella" tamano={15} /> Temática:</dt><dd>{s.tematica || 'Sin temática indicada'}</dd></div>
            <div><dt><Icono nombre="sesiones" tamano={15} /> Fotos a tomar:</dt><dd>{s.fotosTomar ? `Aprox. ${s.fotosTomar}` : 'Las necesarias'}{s.cantidadFotos ? ` · el cliente elige ${s.cantidadFotos}` : ''}</dd></div>
            <div><dt><Icono nombre="clientes" tamano={15} /> Personas:</dt><dd>{s.personas || 1}</dd></div>
            <div><dt><Icono nombre="archivo" tamano={15} /> Notas:</dt><dd>{s.notas || 'Sin notas'}</dd></div>
          </dl>
        </section>

        <section className="tarjeta-detalle">
          <h4><Icono nombre="perfil" tamano={17} /> Contacto</h4>
          <p className="detalle-cliente">{s.cliente}</p>
          <p className="detalle-telefono"><Icono nombre="telefono" tamano={15} /> Teléfono: <strong>{s.telefono || 'Sin teléfono'}</strong></p>
          {s.telefono && (
            <div className="detalle-contacto-botones">
              <a className="boton" href={`tel:${soloDigitos(s.telefono)}`}><Icono nombre="telefono" tamano={16} /> Llamar</a>
              <a className="boton boton-secundario" href={whatsapp(s.telefono)} target="_blank" rel="noopener noreferrer"><Icono nombre="whatsapp" tamano={16} /> WhatsApp</a>
            </div>
          )}
        </section>
      </div>

      <section className="tarjeta-detalle">
        <h4><Icono nombre="ubicacion" tamano={17} /> Cómo llegar</h4>
        <div className="como-llegar">
          <iframe className="como-llegar-mapa" title={`Mapa de ${destino}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            src={`https://maps.google.com/maps?q=${encodeURIComponent(destino)}&z=16&output=embed`} />
          <div className="como-llegar-datos">
            <p><strong>{destino}</strong></p>
            <a className="boton" href={ruta} target="_blank" rel="noopener noreferrer"><Icono nombre="ubicacion" tamano={16} /> Cómo llegar desde mi ubicación</a>
            <p className="campo-ayuda">Se abre Google Maps con el punto marcado. Activa tu ubicación y te dice cuántos minutos y kilómetros te faltan.</p>
          </div>
        </div>
      </section>

      <section className="tarjeta-detalle">
        <h4><Icono nombre="editar" tamano={17} /> Asistencia</h4>
        <div className="asistencia-rejilla">
          <div>
            <div className="asistencia-opciones">
              <label><input type="radio" name="asistencia" checked={asistencia === 'ASISTIO'} disabled={bloqueada} onChange={() => setAsistencia('ASISTIO')} /> Asistió</label>
              <label><input type="radio" name="asistencia" checked={asistencia === 'NO_ASISTIO'} disabled={bloqueada || s.estado === 'COMPLETADA'} onChange={() => setAsistencia('NO_ASISTIO')} /> No asistió</label>
            </div>
            <label className="campo"><span>Observación</span>
              <textarea rows={2} maxLength={300} value={obs} disabled={bloqueada} onChange={(ev) => setObs(ev.target.value)} placeholder="Ingresa una observación (opcional)" /></label>
            {temprano && !cerrada && <p className="aviso-suave asistencia-cuando">Podrás registrarla el {abreEn.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })} desde las {abreEn.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })} (30 minutos antes de la sesión).</p>}
            <button type="button" className="boton" disabled={ocupado || bloqueada} onClick={guardar}><Icono nombre="guardar" tamano={16} /> Guardar asistencia</button>
            {s.asistenciaEn && <p className="campo-ayuda">Registrada el {s.asistenciaEn}.</p>}
          </div>
          <div className="asistencia-realizada">
            <button type="button" className={'boton boton-secundario' + (s.estado === 'COMPLETADA' ? ' ya-realizada' : '')} disabled={ocupado || cerrada || s.estado === 'COMPLETADA' || s.asistencia !== 'ASISTIO'} onClick={realizada}>
              <Icono nombre="estrella" tamano={16} /> {s.estado === 'COMPLETADA' ? 'Sesión realizada' : 'Marcar sesión realizada'}</button>
            {s.estado !== 'COMPLETADA' && <p className="campo-ayuda">Al finalizar la sesión. Primero guarda que el cliente asistió.</p>}
          </div>
        </div>
        <p className="campo-ayuda asistencia-nota">La asistencia y la realización se registran por separado. Si el cliente no asistió, ventas recibe el aviso para reprogramar.</p>
      </section>

      <section className={'siguiente-paso' + (s.estado === 'COMPLETADA' ? ' listo' : '')}>
        <div><strong>Siguiente paso: subir las fotos</strong>
          <small>{s.estado === 'COMPLETADA' ? 'La sesión está realizada. Sube las fotos y el material para el editor.' : 'Cuando la sesión esté realizada, sube las fotos para que el cliente elija.'}</small></div>
        <a className={'boton' + (s.estado === 'COMPLETADA' ? '' : ' boton-secundario')} href={`#panel/fotos/${s.id}`}>Ir a Subir fotos ›</a>
      </section>
    </div>
  )
}
