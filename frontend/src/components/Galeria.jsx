import { useCallback, useEffect, useRef, useState } from 'react'
import Icono from './Icono.jsx'
import { fotosDe, traerArchivo, verGaleria } from '../galerias.js'

/** Imagen protegida: se pide con el token y sólo al acercarse a la pantalla. */
export function Imagen({ token, ruta, alt }) {
  const caja = useRef(null)
  const [url, setUrl] = useState('')
  const [fallo, setFallo] = useState(false)

  useEffect(() => {
    const corte = new AbortController()
    let local = ''
    setUrl('')
    setFallo(false)
    const ojo = new IntersectionObserver((entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return
      ojo.disconnect()
      traerArchivo(token, ruta, corte.signal)
        .then((b) => {
          if (corte.signal.aborted) return
          local = URL.createObjectURL(b)
          setUrl(local)
        })
        .catch(() => { if (!corte.signal.aborted) setFallo(true) })
    }, { rootMargin: '400px' })
    ojo.observe(caja.current)
    return () => {
      ojo.disconnect()
      corte.abort()
      if (local) URL.revokeObjectURL(local)
    }
  }, [token, ruta])

  return (
    <span className="foto-imagen" ref={caja}>
      {url ? <img src={url} alt={alt} draggable="false" onContextMenu={(e) => e.preventDefault()} />
        : fallo ? <small>No se pudo cargar</small> : null}
    </span>
  )
}

/**
 * Galería y fotos de una sesión. Mientras está abierta se refresca sola,
 * para que el cliente vea las fotos nuevas y el estudio los ❤️ al momento.
 */
export function useGaleria(token, id) {
  const [galeria, setGaleria] = useState(null)
  const [fotos, setFotos] = useState(null)
  const [error, setError] = useState('')
  // una respuesta pedida antes de un cambio local ya no vale
  const version = useRef(0)

  const cargar = useCallback(async () => {
    const mia = version.current
    const [g, f] = await Promise.all([verGaleria(token, id), fotosDe(token, id)])
    if (mia !== version.current) return
    setGaleria(g)
    setFotos(f)
    setError('')
  }, [token, id])

  useEffect(() => {
    version.current += 1
    setGaleria(null)
    setFotos(null)
    cargar().catch((e) => setError(e.message))
    const reloj = setInterval(() => {
      if (!document.hidden) cargar().catch(() => {})
    }, 8000)
    return () => {
      version.current += 1
      clearInterval(reloj)
    }
  }, [cargar])

  const tocar = () => { version.current += 1 }
  return { galeria, setGaleria, fotos, setFotos, error, cargar, tocar }
}

/** Foto a pantalla completa, con flechas, teclado y deslizar. */
export function Ampliada({ token, galeriaId, fotos, indice, onIndice, onCerrar, pie }) {
  const foto = fotos[indice]
  const toque = useRef(null)
  const caja = useRef(null)
  const mover = (n) => onIndice(Math.max(0, Math.min(fotos.length - 1, indice + n)))

  useEffect(() => { caja.current?.focus() }, [])
  if (!foto) return null

  return (
    <div className="ampliada" role="dialog" aria-modal="true" aria-label={`Foto ${indice + 1} de ${fotos.length}`}
      tabIndex={-1} ref={caja}
      onKeyDown={(e) => {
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
      <div className="ampliada-barra">
        <span>{indice + 1} de {fotos.length}</span>
        <button type="button" onClick={onCerrar} aria-label="Cerrar"><Icono nombre="cerrar" tamano={24} /></button>
      </div>
      <Imagen token={token} ruta={`/${galeriaId}/fotos/${foto.id}/vista`} alt={`Foto ${foto.orden}`} />
      {indice > 0 && <button type="button" className="ampliada-flecha izquierda" onClick={() => mover(-1)} aria-label="Foto anterior">‹</button>}
      {indice < fotos.length - 1 && <button type="button" className="ampliada-flecha derecha" onClick={() => mover(1)} aria-label="Foto siguiente">›</button>}
      <div className="ampliada-pie">{pie(foto)}</div>
    </div>
  )
}

/** Ventana de confirmación. Con `acepta`, hay que marcar esa frase para seguir. */
export function Confirmar({ titulo, children, boton, acepta, onSi, onNo }) {
  const [ocupado, setOcupado] = useState(false)
  const [aceptado, setAceptado] = useState(false)
  // un paso sin vuelta atrás no se cierra ni se acepta por un toque al aire
  return (
    <div className="notificacion-fondo" onMouseDown={acepta ? undefined : onNo}>
      <section className="confirmacion-modal" role="alertdialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.stopPropagation()}>
        <div className="confirmacion-modal-cabecera">
          <h3>{titulo}</h3>
          <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onNo}>×</button>
        </div>
        <div className="modal-cuerpo">
        {children}
        {acepta && (
          <label className="confirmacion-acepta">
            <input type="checkbox" checked={aceptado} onChange={(e) => setAceptado(e.target.checked)} />
            <span>{acepta}</span>
          </label>
        )}
        </div>
        <div className="confirmacion-modal-acciones">
          <button type="button" className="boton boton-secundario" onClick={onNo}>Cancelar</button>
          <button type="button" className="boton" disabled={ocupado || (Boolean(acepta) && !aceptado)}
            onClick={async () => { setOcupado(true); try { await onSi() } finally { setOcupado(false) } }}>{boton}</button>
        </div>
      </section>
    </div>
  )
}
