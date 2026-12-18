import { useEffect, useState } from 'react'
import Icono from './Icono.jsx'

const peso = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(b >= 104857600 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const dia = (f) => new Date(f).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' })
const subido = (usuario, fecha) => [usuario && `por ${usuario}`, fecha && `el ${dia(fecha)}`].filter(Boolean).join(' ')

/** Una tarjeta con icono, título, detalle y sus botones a la derecha. */
export function Tarjeta({ icono, titulo, detalle, children }) {
  return (
    <div className="material-tarjeta">
      <Icono nombre={icono} tamano={34} />
      <div className="material-datos"><strong>{titulo}</strong><small>{detalle}</small></div>
      <div className="material-botones">{children}</div>
    </div>
  )
}

/** Carpeta de Drive con el botón para abrirla. */
export const Abrir = ({ enlace }) => (
  <a className="boton boton-secundario" href={enlace} target="_blank" rel="noopener noreferrer"><Icono nombre="externo" tamano={18} /> Abrir carpeta</a>
)

/**
 * Las fotos en buena calidad de una etapa: la carpeta de Drive y los archivos
 * RAR o ZIP. Sólo lo ven el fotógrafo, el editor y el administrador.
 */
export default function MaterialSesion({ titulo, nota, archivos, enlace, info, puede, subiendo, ocupado, onSubir, onBajar, onQuitar, onEnlace }) {
  const [texto, setTexto] = useState(enlace || '')
  const [editando, setEditando] = useState(false)
  useEffect(() => { if (!editando) setTexto(enlace || '') }, [enlace, editando])
  if (!puede && !archivos.length && !enlace) return null

  async function guardar(e) {
    e.preventDefault()
    if (await onEnlace(texto.trim())) setEditando(false)
  }

  return (
    <section className="material-sesion">
      <h3>{titulo}</h3>

      {(puede || enlace) && (
        <Tarjeta icono="drive" titulo="Carpeta de Google Drive"
          detalle={enlace ? `Enlace guardado ${subido(info?.usuario, info?.fecha)}` : 'Pega aquí el enlace de la carpeta con las fotos en alta calidad'}>
          {enlace && !editando && <Abrir enlace={enlace} />}
          {enlace && puede && !editando && <button type="button" className="boton boton-secundario" onClick={() => setEditando(true)}>Cambiar</button>}
          {puede && (!enlace || editando) && (
            <form className="material-enlace" onSubmit={guardar}>
              <input type="url" className="buscar" aria-label="Enlace de Google Drive" placeholder="https://drive.google.com/…"
                title="pega un enlace que empiece con https://drive.google.com/" pattern="https://drive\.google\.com/.+"
                required={!enlace} maxLength={500} value={texto}
                onChange={(e) => { setEditando(true); setTexto(e.target.value) }} />
              <button className="boton">{enlace && !texto.trim() ? 'Quitar' : 'Guardar enlace'}</button>
              {enlace && <button type="button" className="boton boton-secundario" onClick={() => setEditando(false)}>Cancelar</button>}
            </form>
          )}
        </Tarjeta>
      )}

      {/* primero se sube; debajo, lo que ya se subió */}
      {puede && (
        <Tarjeta icono="archivo" titulo="Archivo RAR o ZIP" detalle="Todas las fotos juntas en un solo archivo, hasta 500 MB">
          <label aria-busy={Boolean(subiendo)} className={'boton material-subir' + (subiendo ? ' ocupado' : '')}>
            <Icono nombre="mas" tamano={18} /> {subiendo ? 'Subiendo…' : archivos.length ? 'Subir otro' : 'Subir RAR o ZIP'}
            <input type="file" accept=".rar,.zip" disabled={Boolean(subiendo)}
              onChange={(e) => { const a = [...e.target.files]; e.target.value = ''; onSubir(a) }} />
          </label>
        </Tarjeta>
      )}

      {archivos.length > 0 && <p className="material-subtitulo">Archivos subidos ({archivos.length})</p>}
      {archivos.map((a) => (
        <Tarjeta key={a.id} icono="archivo" titulo={a.nombre} detalle={`${peso(a.bytes)} · Subido ${subido(a.usuario, a.creadoEn)}`}>
          <button type="button" className="boton boton-secundario" disabled={ocupado} onClick={() => onBajar(a)}><Icono nombre="descargar" tamano={18} /> Descargar</button>
          {puede && <button type="button" className="material-quitar" aria-label={`Eliminar ${a.nombre}`} title="Eliminar" onClick={() => onQuitar(a)}><Icono nombre="eliminar" tamano={17} /></button>}
        </Tarjeta>
      ))}
      {nota && <p className="campo-ayuda">{nota}</p>}
    </section>
  )
}
