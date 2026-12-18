import { useState } from 'react'

/** Usuario y clave del cliente, listos para dictar o mandar por WhatsApp. */
export default function Acceso({ titulo = 'Acceso del cliente', cliente, telefono, usuario, clave, detalle = [], onCerrar }) {
  const [copiado, setCopiado] = useState(false)
  const texto = [
    `Hola ${cliente}, gracias por elegir FotoArte.`,
    ...detalle,
    `Mira y elige tus fotos en ${window.location.origin}/#acceso`,
    `Usuario: ${usuario}`,
    clave ? `Clave: ${clave}` : 'Clave: la misma que ya tienes',
  ].join('\n')
  const numero = (telefono || '').replace(/\D/g, '')
  const whatsapp = `https://wa.me/${numero.length === 9 ? `51${numero}` : numero}?text=${encodeURIComponent(texto)}`
  return (
    <div className="notificacion-fondo">
      <section className="confirmacion-modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="confirmacion-modal-cabecera">
          <h3>{titulo}</h3>
          <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
        </div>
        <div className="modal-cuerpo">
        <p><strong>{cliente}</strong></p>
        {detalle.map((d) => <p key={d} className="confirmacion-modal-ayuda">{d}</p>)}
        <dl className="acceso-datos">
          <dt>Usuario</dt><dd>{usuario}</dd>
          {clave && <><dt>Clave</dt><dd>{clave}</dd></>}
        </dl>
        <p className="confirmacion-modal-ayuda">
          {clave ? 'La clave no se vuelve a mostrar. Si la pierde, puedes darle otra desde Sesiones.'
            : 'Ya tenía cuenta y entra con su clave de siempre. Si la olvidó, dale otra desde Sesiones.'}
        </p>
        </div>
        <div className="confirmacion-modal-acciones">
          {navigator.clipboard && (
            <button type="button" className="boton boton-secundario"
              onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true))}>
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
          )}
          <a className="boton" href={whatsapp} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
        </div>
      </section>
    </div>
  )
}
