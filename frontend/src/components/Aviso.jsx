import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { useEffect } from 'react'
import { sonar } from '../sonidos.js'

/**
 * REGLA: todo aviso, error o advertencia sale aquí, en un emergente por
 * encima de lo que haya abierto (también de otro emergente). Nunca como
 * texto dentro de la página.
 *
 * Sin `texto` no pinta nada. `onCerrar` debe vaciar ese texto, para que el
 * mismo aviso pueda volver a salir.
 */
export default function Aviso({ texto, tipo = 'error', titulo, boton = 'Aceptar', onCerrar }) {
  const error = tipo === 'error'
  useEffect(() => { if (texto) sonar(error ? 'error' : 'exito') }, [texto, error])
  if (!texto) return null
  // los eventos de React suben hasta la ventana de abajo y podrían cerrarla
  const parar = (e) => e.stopPropagation()
  return createPortal(
    <div className="notificacion-fondo aviso-encima" onMouseDown={(e) => { parar(e); onCerrar() }} onClick={parar}
      onKeyDown={(e) => { parar(e); if (e.key === 'Escape') onCerrar() }}>
      <section className={`notificacion-modal ${error ? 'notificacion-error' : 'notificacion-ok'}`}
        role="alertdialog" aria-modal="true" aria-label={titulo || texto} onMouseDown={parar}>
        <div className="notificacion-icono">{error ? '!' : '✓'}</div>
        <h3>{titulo || (error ? 'Revisa esto' : 'Listo')}</h3>
        <p>{texto}</p>
        <button type="button" className="boton" autoFocus onClick={onCerrar}>{boton}</button>
      </section>
    </div>,
    document.body,
  )
}

/** Sustituye a window.confirm: `if (!await preguntar('¿Eliminar…?')) return` */
export function preguntar(texto, { titulo = 'Confirma', si = 'Sí, continuar' } = {}) {
  return new Promise((resolver) => {
    const caja = document.body.appendChild(document.createElement('div'))
    const raiz = createRoot(caja)
    const cerrar = (valor) => { raiz.unmount(); caja.remove(); resolver(valor) }
    raiz.render(
      <div className="notificacion-fondo aviso-encima" onKeyDown={(e) => e.key === 'Escape' && cerrar(false)}>
        <section className="notificacion-modal notificacion-error" role="alertdialog" aria-modal="true" aria-label={titulo}>
          <div className="notificacion-icono">?</div>
          <h3>{titulo}</h3>
          <p>{texto}</p>
          <div className="confirmacion-modal-acciones">
            <button type="button" className="boton boton-secundario" autoFocus onClick={() => cerrar(false)}>Cancelar</button>
            <button type="button" className="boton" onClick={() => cerrar(true)}>{si}</button>
          </div>
        </section>
      </div>,
    )
  })
}

/** Los campos que el navegador rechaza también avisan aquí, no con su globito. */
export function vigilarCampos() {
  let caja = null
  document.addEventListener('invalid', (e) => {
    e.preventDefault()
    if (caja) return   // un aviso a la vez: el primer campo con problema
    const campo = e.target
    const nombre = (campo.closest('label')?.querySelector('span')?.textContent || campo.getAttribute('aria-label') || 'Un campo')
      .split('*')[0].trim()
    const texto = campo.validity.valueMissing ? `Falta completar: ${nombre}.` : `${nombre}: ${campo.title || campo.validationMessage}`
    caja = document.body.appendChild(document.createElement('div'))
    const raiz = createRoot(caja)
    raiz.render(<Aviso texto={texto} onCerrar={() => {
      raiz.unmount()
      caja.remove()
      caja = null
      campo.focus()
    }} />)
  }, true)
}
