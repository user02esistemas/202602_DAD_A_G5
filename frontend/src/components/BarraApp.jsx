import { useEffect, useState } from 'react'
import Icono from './Icono.jsx'
import SubMenu from './SubMenu.jsx'

const CORTOS = { perfil: 'Perfil', 'mis-fotos': 'Mis fotos' }

/** Menú inferior de la app de Android (en la web se usa el lateral). */
export default function BarraApp({ secciones, activa, sub, sesion, avatar, onSeccion, onSalir }) {
  const [abierto, setAbierto] = useState(false)
  useEffect(() => { setAbierto(false) }, [activa])

  // el MISMO orden del menú lateral: las cuatro primeras abajo, las demás en «Más»
  const fijas = secciones.slice(0, 4)
  const resto = secciones.slice(4)
  const enResto = !fijas.some((s) => s.id === activa)

  return (
    <>
      <nav className="barra-app" aria-label="Menú">
        {fijas.map((s) => (
          <button type="button" key={s.id} aria-current={activa === s.id ? 'page' : undefined} onClick={() => onSeccion(s.id)}>
            <span><Icono nombre={s.icono} tamano={23} /></span>{CORTOS[s.id] || s.titulo}
          </button>
        ))}
        <button type="button" aria-current={enResto ? 'page' : undefined} aria-expanded={abierto} onClick={() => setAbierto(true)}>
          <span><Icono nombre="menu" tamano={23} /></span>Más
        </button>
      </nav>
      {abierto && (
        <div className="notificacion-fondo hoja-fondo" onClick={() => setAbierto(false)}>
          <section className="hoja-app" role="dialog" aria-modal="true" aria-label="Más opciones" onClick={(e) => e.stopPropagation()}>
            <div className="hoja-cabecera">
              <span className="avatar">{avatar}</span>
              <div><strong>{sesion.nombre}</strong><small>{sesion.rol}</small></div>
              <button type="button" className="modal-cerrar" aria-label="Cerrar" onClick={() => setAbierto(false)}>×</button>
            </div>
            <div className="hoja-lista">
              {resto.map((s) => s.sub ? (
                <SubMenu key={s.id} seccion={s} activo={activa === s.id} sub={sub} tamano={22} onAbrir={() => setAbierto(false)} />
              ) : (
                <button type="button" key={s.id} aria-current={activa === s.id ? 'page' : undefined} onClick={() => { setAbierto(false); onSeccion(s.id) }}>
                  <Icono nombre={s.icono} tamano={22} />{s.titulo}
                </button>
              ))}
              <button type="button" className="hoja-salir" onClick={onSalir}><Icono nombre="salir" tamano={22} />Cerrar sesión</button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
