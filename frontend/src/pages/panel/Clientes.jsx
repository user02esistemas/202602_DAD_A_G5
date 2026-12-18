import { CAMPO_CELULAR, soloCelular } from '../../celular.js'
import { useEffect, useState } from 'react'
import Aviso from '../../components/Aviso.jsx'
import Icono from '../../components/Icono.jsx'
import { crearCliente, editarCliente, eliminarCliente, listarClientes, identificarCliente, verCliente } from '../../api.js'

/**
 * Módulo CLIENTES (colegios y particulares).
 *
 * · alta, edición y baja lógica → sólo con `clientes.gestionar`
 * · búsqueda por nombre y filtro por tipo
 * · gestión de docentes y grados/secciones para los colegios
 * · no maneja NINGÚN importe → el camarógrafo (clientes.ver) puede verlo
 */

const VACIO = {
  documentoTipo: 'DNI',
  documentoNumero: '',
  documentoBusqueda: '',
  tipo: 'PARTICULAR',
  nombre: '',
  telefono: '',
  email: '',
  notas: '',
}

const aNumero = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

function aPayload(f) {
  return {
    documentoTipo: f.documentoTipo,
    documentoNumero: f.documentoNumero.trim(),
    tipo: f.tipo,
    nombre: f.nombre.trim(),
    telefono: f.telefono?.trim() || null,
    email: f.email?.trim() || null,
    notas: f.notas?.trim() || null,
    // "" (vacío) → null → el servidor no toca el enlace de la cuenta
    usuarioId: aNumero(f.usuarioId),
    docentes: f.tipo === 'INSTITUCION'
      ? (f.docentes || []).filter((d) => d.nombre.trim()).map((d) => ({
          nombre: d.nombre.trim(),
          contacto: d.contacto.trim() || null,
        }))
      : [],
    grados: f.tipo === 'INSTITUCION'
      ? (f.grados || []).filter((g) => g.grado.trim()).map((g) => ({
          grado: g.grado.trim(),
          seccion: g.seccion.trim() || 'A',
        }))
      : [],
  }
}

export default function Clientes({ sesion, permisos }) {
  const token = sesion?.token
  const puedeEditar = (permisos || []).includes('clientes.gestionar')

  const [lista, setLista] = useState(null)     // null = cargando
  const [recarga, setRecarga] = useState(0)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [busquedaAplicada, setBusquedaAplicada] = useState('')
  const [texto, setTexto] = useState('')
  const [tipoFiltro, setTipoFiltro] = useState('')
  const [documentoFiltro, setDocumentoFiltro] = useState('')
  const [tipoDocumentoFiltro, setTipoDocumentoFiltro] = useState('')
  const [form, setForm] = useState(null)
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [clienteAEliminar, setClienteAEliminar] = useState(null)

  // la búsqueda se aplica con 300 ms de espera para no martillear la API
  useEffect(() => {
    const t = setTimeout(() => setTexto(busqueda.trim()), 300)
    return () => clearTimeout(t)
  }, [busqueda])

  useEffect(() => {
    let vivo = true
    listarClientes(token, { tipo: tipoFiltro })
      .then((d) => { if (vivo) { setLista(d); setError('') } })
      .catch((e) => { if (vivo) { setLista([]); setError(e.message) } })
    return () => { vivo = false }
  }, [token, texto, tipoFiltro, recarga])

  const recargar = () => setRecarga((n) => n + 1)

  function abrirNuevo() {
    setError(''); setAviso('')
    setForm({ ...VACIO })
  }

  function abrirEdicion(c) {
    setError(''); setAviso('')
    setForm({
      id: c.id,
      documentoTipo: c.documentoTipo || 'DNI',
      documentoNumero: c.documentoNumero || '',
      documentoBusqueda: c.documentoNumero || '',
      tipo: c.tipo,
      nombre: c.nombre,
      telefono: c.telefono || '',
      email: c.email || '',
      notas: c.notas || '',
      minutosTomaAlumno: c.minutosTomaAlumno ?? '',
      minutosMeetAlumno: c.minutosMeetAlumno ?? '',
      usuarioId: c.usuarioId ?? '',
      docentes: c.docentes.map((d) => ({ nombre: d.nombre, contacto: d.contacto || '' })),
      grados: c.grados.map((g) => ({ grado: g.grado, seccion: g.seccion })),
    })
  }

  async function guardar(e) {
    e.preventDefault()
    setError('')
    if (!aPayload(form).documentoNumero) { setError('El número de documento es obligatorio'); return }
    if (!aPayload(form).telefono) { setError('El teléfono es obligatorio'); return }
    if (!aPayload(form).email) { setError('El correo es obligatorio'); return }
    if (!aPayload(form).nombre) { setError('El nombre es obligatorio'); return }
    try {
      const datos = aPayload(form)
      if (form.id) await editarCliente(token, form.id, datos)
      else await crearCliente(token, datos)
      setForm(null)
      setAviso('Cliente guardado correctamente')
      recargar()
    } catch (err) {
      setError(err.message)   // el formulario sigue abierto con lo escrito
    }
  }

  function eliminar(c) {
    setClienteAEliminar(c)
  }

  async function confirmarEliminacion() {
    const c = clienteAEliminar
    if (!c) return
    setClienteAEliminar(null)
    setError(''); setAviso('')
    try {
      await eliminarCliente(token, c.id)
      setAviso('Cliente dado de baja')
      recargar()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── formulario ───────────────────────────────────────────
  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function buscarDocumento() {
    const numero = (form.documentoBusqueda || '').replace(/\D/g, '')
    if (!numero) { setError('Escribe un DNI o RUC para buscar'); return }
    if (numero.length !== 8 && numero.length !== 11) { setError('Escribe un DNI de 8 dígitos o un RUC de 11 dígitos'); return }
    setError('')
    try {
      const d = await identificarCliente(token, numero)
      // ya es cliente: se abre su ficha en vez de crear otra
      if (d.origen === 'LOCAL') {
        if (d.id === form.id) return
        abrirEdicion(await verCliente(token, d.id))
        setAviso(`${d.nombre} ya es tu cliente. Abrimos su ficha.`)
        return
      }
      setForm((f) => ({
        ...f, documentoTipo: d.documentoTipo, documentoNumero: d.documentoNumero,
        documentoBusqueda: d.documentoNumero, nombre: d.nombre,
      }))
    } catch (e) { setError(e.message) }
  }

  const setHija = (lista2, i, campo, valor) => {
    const copia = form[lista2].map((f, j) => (j === i ? { ...f, [campo]: valor } : f))
    setForm({ ...form, [lista2]: copia })
  }
  const quitarHija = (lista2, i) =>
    setForm({ ...form, [lista2]: form[lista2].filter((_, j) => j !== i) })
  const sumarHija = (lista2, base) =>
    setForm({ ...form, [lista2]: [...form[lista2], base] })

  const esColegio = form && form.tipo === 'INSTITUCION'
  const termino = busquedaAplicada.toLowerCase()
  const listaVisible = (lista || []).filter((c) => (!termino || [c.nombre, c.documentoNumero].some((v) => (v || '').toLowerCase().includes(termino))) && (!tipoDocumentoFiltro || c.documentoTipo === tipoDocumentoFiltro))

  return (
    <div className="pagina pagina-clientes">
      {/* ── barra de herramientas ── */}
      <div className="pagina-barra">
        <div className="clientes-busqueda-principal">
        <input
          className="buscar"
          type="search"
          placeholder="Buscar cliente por nombre…"
          aria-label="Buscar cliente"
          data-campo="buscar"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <button type="button" className="boton boton-buscar-documento" aria-label="Buscar cliente" title="Buscar cliente" onClick={() => setBusquedaAplicada(busqueda.trim())}><Icono nombre="buscar" tamano={18} /></button>
        </div>

        <button type="button" className="boton boton-filtros-clientes" aria-label="Mostrar filtros" title="Mostrar filtros" aria-expanded={filtrosAbiertos} onClick={() => setFiltrosAbiertos((v) => !v)}>
          <Icono nombre="filtros" tamano={18} />
        </button>

        {puedeEditar && !form && (
          <button type="button" className="boton boton-nuevo-cliente" onClick={abrirNuevo}>
            Nuevo cliente
          </button>
        )}
      </div>

      {filtrosAbiertos && (
        <div className="clientes-filtros-desplegable">
          <label className="campo">
            <span>Filtrar por documento</span>
            <div className="campo-busqueda-documento">
              <select className="selector" aria-label="Tipo de documento" value={tipoDocumentoFiltro} onChange={(e) => setTipoDocumentoFiltro(e.target.value)}>
                <option value="">DNI o RUC</option><option value="DNI">DNI</option><option value="RUC">RUC</option>
              </select>
            </div>
          </label>
        </div>
      )}


      {/* ── alta / edición ── */}
      {form && (
        <form className="formulario" onSubmit={guardar}>
          <div className="formulario-titulo">
            <h3>{form.id ? 'Editar cliente' : 'Nuevo cliente'}</h3>
            <button
              type="button"
              className="modal-cerrar"
              aria-label="Cerrar formulario de cliente"
              onClick={() => { setForm(null); setError('') }}
            >
              ×
            </button>
          </div>

          <div className="modal-cuerpo">
          <div className="formulario-rejilla">
            <label className="campo">
              <span>DNI o RUC *</span>
              <div className="campo-busqueda-documento">
                <input data-campo="documentoBusqueda" inputMode="numeric" placeholder="Escribe el número" value={form.documentoBusqueda} onChange={(e) => setForm({ ...form, documentoBusqueda: e.target.value, documentoNumero: e.target.value.replace(/\D/g, '') })} required />
                <button type="button" className="boton boton-buscar-documento" aria-label="Buscar documento" title="Buscar documento" onClick={buscarDocumento}><Icono nombre="buscar" tamano={18} /></button>
              </div>
            </label>

            <label className="campo">
              <span>Tipo</span>
              <select className="selector" data-campo="tipo" value={form.tipo} onChange={set('tipo')}>
                <option value="INSTITUCION">Colegio (institución educativa)</option>
                <option value="PARTICULAR">Particular</option>
              </select>
            </label>

            <label className="campo">
              <span>Nombre *</span>
              <input data-campo="nombre" value={form.nombre} onChange={set('nombre')} maxLength={150} required />
            </label>

            <label className="campo">
              <span>Celular *</span>
              <input data-campo="telefono" {...CAMPO_CELULAR} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: soloCelular(e.target.value) })} required />
            </label>

            <label className="campo">
              <span>Correo *</span>
              <input data-campo="email" type="email" value={form.email} onChange={set('email')} maxLength={150} required />
            </label>

          </div>

          <label className="campo">
            <span>Notas (opcional)</span>
            <textarea data-campo="notas" rows={2} value={form.notas} onChange={set('notas')} />
          </label>

          <p className="campo-ayuda">
            Deja los minutos en blanco para usar la configuración global
            (hoy: 60 min de sesión en nuestro local y 45 por videollamada, más
            15 por cada persona adicional).
            El ID de cuenta enlaza la ficha con el usuario del cliente para que,
            al entrar, sólo vea sus propias sesiones: 0 quita el enlace.
          </p>

          {/* ── docentes y grados: sólo los colegios ── */}
          {false && esColegio && (
            <>
              <h4 className="subtitulo">Docentes</h4>
              {form.docentes.length === 0 && (
                <p className="campo-ayuda">Sin docentes registrados.</p>
              )}
              {form.docentes.map((d, i) => (
                <div className="fila-hija" data-hija="docentes" data-fila={i} key={`d${i}`}>
                  <input
                    placeholder="Nombre del docente"
                    value={d.nombre}
                    onChange={(e) => setHija('docentes', i, 'nombre', e.target.value)}
                  />
                  <input
                    placeholder="Contacto (teléfono o correo)"
                    value={d.contacto}
                    onChange={(e) => setHija('docentes', i, 'contacto', e.target.value)}
                  />
                  <button
                    type="button"
                    className="enlace"
                    onClick={() => quitarHija('docentes', i)}
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="boton boton-secundario"
                onClick={() => sumarHija('docentes', { nombre: '', contacto: '' })}
              >
                Añadir docente
              </button>

              <h4 className="subtitulo">Grados y secciones</h4>
              {form.grados.length === 0 && (
                <p className="campo-ayuda">Sin grados registrados.</p>
              )}
              {form.grados.map((g, i) => (
                <div className="fila-hija" data-hija="grados" data-fila={i} key={`g${i}`}>
                  <input
                    placeholder="Grado (ej. 5.° primaria)"
                    value={g.grado}
                    onChange={(e) => setHija('grados', i, 'grado', e.target.value)}
                  />
                  <input
                    placeholder="Sección (ej. A)"
                    value={g.seccion}
                    onChange={(e) => setHija('grados', i, 'seccion', e.target.value)}
                  />
                  <button
                    type="button"
                    className="enlace"
                    onClick={() => quitarHija('grados', i)}
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="boton boton-secundario"
                onClick={() => sumarHija('grados', { grado: '', seccion: '' })}
              >
                Añadir grado
              </button>
            </>
          )}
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

      {/* ── listado ── */}
      {lista === null && <p className="modulo-estado">Cargando clientes…</p>}

      {lista && listaVisible.length === 0 && (
        <p className="modulo-estado">
          {texto || tipoFiltro || documentoFiltro
            ? 'Ningún cliente coincide con la búsqueda.'
            : 'Todavía no hay clientes dados de alta.'}
        </p>
      )}

      {lista && listaVisible.length > 0 && (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Documento</th>
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Correo</th>
                <th>Notas</th>
                {puedeEditar && <th>Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {listaVisible.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.documentoTipo || '—'}</strong><small className="tabla-nota">{c.documentoNumero || '—'}</small></td>
                  <td><strong>{c.nombre}</strong></td>
                  <td>{c.telefono || '—'}</td>
                  <td>{c.email || '—'}</td>
                  <td>{c.notas || '—'}</td>
                  <td>{c.docentes.length || '—'}</td>
                  <td>
                    {c.grados.length
                      ? c.grados.map((g) => `${g.grado} ${g.seccion}`).join(', ')
                      : '—'}
                  </td>
                  {puedeEditar && (
                    <td className="tabla-acciones">
                      <button type="button" className="enlace" onClick={() => abrirEdicion(c)}>
                        <Icono nombre="editar" tamano={17} />
                      </button>
                      <button type="button" className="enlace peligro" onClick={() => eliminar(c)}>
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

      <Aviso texto={error} onCerrar={() => setError('')} />
      <Aviso tipo="ok" texto={aviso} onCerrar={() => setAviso('')} />

      {clienteAEliminar && (
        <div className="notificacion-fondo" role="presentation" onMouseDown={() => setClienteAEliminar(null)}>
          <section className="confirmacion-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirmar-eliminacion-titulo" onMouseDown={(e) => e.stopPropagation()}>
            <div className="confirmacion-modal-cabecera">
              <h3 id="confirmar-eliminacion-titulo">Eliminar cliente</h3>
              <button type="button" className="modal-cerrar" aria-label="Cerrar confirmación" onClick={() => setClienteAEliminar(null)}>×</button>
            </div>
            <div className="modal-cuerpo">
            <div className="confirmacion-modal-icono"><Icono nombre="eliminar" tamano={22} /></div>
            <p>¿Deseas eliminar a <strong>{clienteAEliminar.nombre}</strong>?</p>
            <p className="confirmacion-modal-ayuda">El cliente dejará de aparecer en la lista, pero sus datos se conservarán.</p>
            </div>
            <div className="confirmacion-modal-acciones">
              <button type="button" className="boton boton-peligro" onClick={confirmarEliminacion}>Eliminar</button>
              <button type="button" className="boton boton-secundario" onClick={() => setClienteAEliminar(null)}>Cancelar</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
