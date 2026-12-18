import Aviso, { preguntar } from '../../components/Aviso.jsx'
import { useEffect, useState } from 'react'
import Icono from '../../components/Icono.jsx'
import TiposPago from '../../components/TiposPago.jsx'
import {
  obtenerConfiguracion, guardarConfiguracion,
  obtenerFeriados, guardarFeriado, eliminarFeriado,
} from '../../api.js'

/**
 * Módulo CONFIGURACIÓN — preferencias generales y feriados.
 *
 *   · Minutos de sesión por defecto: base en nuestro local y por
 *     videollamada, más lo que se suma por persona adicional (los
 *     clientes pueden sobrescribir la base en su ficha)
 *   · Adelanto al firmar y mínimo de alumnos
 *   · Feriados del año: NACIONAL (feriados de ley) y BLOQUEO (los
 *     marcados por el cliente); ambos en rojo en la agenda
 *
 * Preferencias generales: SIN botón de edición, los campos se ven siempre
 * dentro de un cuadro debajo del título (Guardar cambios / Cancelar).
 * El alta/edición de feriados sigue en formulario modal, con la tabla y la
 * confirmación de borrado de siempre.
 *
 * Todo exige `configuracion.gestionar`: el camarógrafo ni lo ve ni
 * puede llamarlo (403 en la API).
 */

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
               'jul', 'ago', 'set', 'oct', 'nov', 'dic']

/** «jueves 8 de oct. de 2026» a partir de «2026-10-08». */
function fechaLarga(iso) {
  if (!iso) return '—'
  const [a, m, d] = String(iso).split('-').map(Number)
  const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay()
  return `${DIAS[dia]} ${d} de ${MESES[m - 1]} de ${a}`
}

/** Rótulos de las claves de `configuracion`. */
const ROTULOS = {
  minutos_toma: 'Minutos de sesión en nuestro local (base)',
  minutos_meet: 'Minutos de sesión por videollamada (base)',
  minutos_extra: 'Minutos por persona adicional',
  adelanto_porcentaje: 'Adelanto al firmar (%)',
  minimo_alumnos: 'Mínimo de alumnos por grupo',
}

const AYUDAS = {
  minutos_toma: 'Propone la hora de fin de una sesión de una persona en el local: base + 15 min por cada persona que se sume.',
  minutos_meet: 'Lo mismo para las sesiones por videollamada (Meet).',
  minutos_extra: 'Se suma a la base por cada persona adicional de la sesión.',
  adelanto_porcentaje: 'Porcentaje que se cobra el día de la firma.',
  minimo_alumnos: 'Por debajo de este número se cobra por alumno suelto.',
}

const CERO = { fecha: '', tipo: 'NACIONAL', nombre: '', nota: '', existente: false }

export default function Configuracion({ sesion, permisos }) {
  const token = sesion?.token
  const puedeEditar = (permisos || []).includes('configuracion.gestionar')

  const [claves, setClaves] = useState(null)   // null = cargando
  const [valores, setValores] = useState({})
  const [feriados, setFeriados] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let vivo = true
    Promise.all([obtenerConfiguracion(token), obtenerFeriados(token)])
      .then(([c, f]) => {
        if (!vivo) return
        setClaves(c)
        setValores(Object.fromEntries(c.map((x) => [x.clave, x.valor])))
        setFeriados(f)
        setError('')
      })
      .catch((e) => { if (vivo) { setClaves([]); setFeriados([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, recarga])

  const recargar = () => setRecarga((n) => n + 1)

  // ── preferencias generales ──────────────────────────────
  async function guardarPreferencias(e) {
    e.preventDefault()
    setError(''); setAviso('')
    try {
      for (const c of claves) {
        if (String(valores[c.clave] ?? '') !== c.valor) {
          await guardarConfiguracion(token, c.clave, String(valores[c.clave]))
        }
      }
      setAviso('Configuración guardada')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  function cancelarPreferencias() {
    setError('')
    setValores(Object.fromEntries((claves || []).map((x) => [x.clave, x.valor])))
  }

  // ── feriados ────────────────────────────────────────────
  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function guardarFeriadoForm(e) {
    e.preventDefault()
    setError(''); setAviso('')
    try {
      await guardarFeriado(token, form.existente ? form.fecha : null, {
        fecha: form.fecha,
        tipo: form.tipo,
        nombre: form.nombre,
        nota: form.nota || null,
      })
      setForm(null)
      setAviso('Feriado guardado')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  async function pedirBorrado(f) {
    if (!await preguntar(`¿Eliminar el feriado «${f.nombre}»?`)) return
    setError(''); setAviso('')
    try {
      await eliminarFeriado(token, f.fecha)
      setAviso('Feriado eliminado')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="pagina pagina-configuracion">
      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso texto={aviso} tipo="ok" onCerrar={() => setAviso('')} />

      {/* ── preferencias generales ── */}
      <div className="pagina-barra">
        <h3 className="bloque-titulo">Preferencias generales</h3>
      </div>

      <div className="preferencias-caja">
        <form className="formulario preferencias-formulario" onSubmit={guardarPreferencias}>
          <div className="formulario-rejilla">
            {(claves || []).map((c) => (
              <label className="campo" key={c.clave}>
                <span>{ROTULOS[c.clave] || c.clave}</span>
                <input
                  data-campo={c.clave}
                  type={c.tipo === 'ENTERO' || c.tipo === 'DECIMAL' ? 'number' : 'text'}
                  step={c.tipo === 'DECIMAL' ? '0.5' : undefined}
                  min={c.tipo === 'ENTERO' || c.tipo === 'DECIMAL' ? '0' : undefined}
                  maxLength={c.tipo === 'TEXTO' || c.tipo === 'FECHA' ? 50 : undefined}
                  value={valores[c.clave] ?? ''}
                  disabled={!puedeEditar}
                  onChange={(e) => setValores({ ...valores, [c.clave]: e.target.value })}
                />
                <small className="campo-ayuda">{AYUDAS[c.clave] || c.descripcion}</small>
              </label>
            ))}
            {claves === null && <p className="modulo-estado">Cargando preferencias…</p>}
            {claves && claves.length === 0 && (
              <p className="modulo-estado">No hay claves de configuración.</p>
            )}
          </div>

          {puedeEditar && (
            <div className="formulario-pie">
              <button type="submit" className="boton">Guardar cambios</button>
              <button type="button" className="boton boton-secundario" onClick={cancelarPreferencias}>
                Cancelar
              </button>
            </div>
          )}
        </form>
      </div>

      {puedeEditar && <TiposPago token={token} />}

      {/* ── feriados ── */}
      <div className="pagina-barra">
        <h3 className="bloque-titulo">Feriados y bloqueos</h3>
        {puedeEditar && !form && (
          <button
            type="button"
            className="boton"
            onClick={() => { setError(''); setAviso(''); setForm({ ...CERO }) }}
          >
            Nuevo feriado
          </button>
        )}
      </div>

      {form && (
        <form className="formulario" onSubmit={guardarFeriadoForm}>
          <div className="formulario-titulo">
            <h3>{form.existente ? 'Editar feriado' : 'Nuevo feriado'}</h3>
            <button
              type="button"
              className="modal-cerrar"
              aria-label="Cerrar formulario de feriado"
              onClick={() => { setForm(null); setError('') }}
            >
              ×
            </button>
          </div>

          <div className="modal-cuerpo">
          <div className="formulario-rejilla">
            <label className="campo">
              <span>Fecha *</span>
              <input
                data-campo="fecha"
                type="date"
                required
                disabled={form.existente}
                value={form.fecha}
                onChange={set('fecha')}
              />
            </label>

            <label className="campo">
              <span>Tipo</span>
              <select className="selector" data-campo="tipo" value={form.tipo} onChange={set('tipo')}>
                <option value="NACIONAL">Nacional (feriado de ley)</option>
                <option value="BLOQUEO">Bloqueo (marcado por el cliente)</option>
              </select>
            </label>

            <label className="campo">
              <span>Nombre *</span>
              <input
                data-campo="nombre"
                required
                maxLength={120}
                placeholder="Combate de Angamos"
                value={form.nombre}
                onChange={set('nombre')}
              />
            </label>
          </div>

          <label className="campo">
            <span>Nota</span>
            <input
              data-campo="nota"
              maxLength={220}
              placeholder="marcado por el cliente en su calendario"
              value={form.nota}
              onChange={set('nota')}
            />
          </label>
          </div>


          <div className="formulario-pie">
            <button type="submit" className="boton">Guardar</button>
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

      {feriados === null && <p className="modulo-estado">Cargando feriados…</p>}

      {feriados && feriados.length === 0 && (
        <p className="modulo-estado">No hay feriados registrados.</p>
      )}

      {feriados && feriados.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Nombre</th>
                <th>Nota</th>
                {puedeEditar && <th>Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {feriados.map((f) => (
                <tr key={f.fecha}>
                  <td>
                    <strong>{fechaLarga(f.fecha)}</strong>
                    <small className="tabla-nota">{f.fecha}</small>
                  </td>
                  <td>
                    <span className={'pastilla ' + (f.tipo === 'BLOQUEO' ? 'bloqueo' : 'rojo')}>
                      {f.tipo === 'BLOQUEO' ? 'bloqueo' : 'nacional'}
                    </span>
                  </td>
                  <td>{f.nombre}</td>
                  <td className="tabla-nota">{f.nota || '—'}</td>
                  {puedeEditar && (
                    <td className="tabla-acciones">
                      <button
                        type="button"
                        className="enlace accion-icono"
                        aria-label={`Editar ${f.nombre}`}
                        title="Editar"
                        onClick={() => {
                          setError(''); setAviso('')
                          setForm({
                            fecha: f.fecha, tipo: f.tipo, nombre: f.nombre,
                            nota: f.nota || '', existente: true,
                          })
                        }}
                      >
                        <Icono nombre="editar" tamano={17} />
                      </button>
                      <button
                        type="button"
                        className="enlace peligro accion-icono"
                        aria-label={`Eliminar ${f.nombre}`}
                        title="Eliminar"
                        onClick={() => pedirBorrado(f)}
                      >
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


    </div>
  )
}
