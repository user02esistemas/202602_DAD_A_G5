import { useState } from 'react'
import Icono from './Icono.jsx'

const CLAVE = 'fotoarte_submenu_'

/**
 * Módulo con submódulos: se abre y se cierra al tocarlo, y el navegador
 * recuerda cómo lo dejó cada quien. Sirve en el lateral y en «Más» de la app.
 */
export default function SubMenu({ seccion, activo, sub, clase = '', tamano = 19, onAbrir }) {
  const [abierto, setAbierto] = useState(() => { try { return localStorage.getItem(CLAVE + seccion.id) === '1' } catch { return false } })
  const alternar = () => {
    const v = !abierto
    setAbierto(v)
    try { localStorage.setItem(CLAVE + seccion.id, v ? '1' : '0') } catch { /* sin almacenamiento */ }
  }
  const marcado = (si) => clase + (si ? ' activo' : '')

  return (
    <div className={'submenu' + (abierto ? ' abierto' : '')}>
      <button type="button" className={marcado(activo && !abierto)} aria-expanded={abierto}
        aria-label={seccion.titulo} title={seccion.titulo} onClick={alternar}>
        <Icono nombre={seccion.icono} tamano={tamano} />
        <span>{seccion.titulo}</span>
        <Icono nombre="chevron" tamano={16} className="submenu-flecha" />
      </button>
      {abierto && (
        <div className="submenu-lista">
          {seccion.sub.map((s) => (
            <button type="button" key={s.id} className={marcado(activo && sub === s.id)} title={s.titulo} aria-label={s.titulo}
              aria-current={activo && sub === s.id ? 'page' : undefined}
              onClick={() => { window.location.hash = `#panel/${seccion.id}/${s.id}`; onAbrir?.() }}>
              <Icono nombre={s.icono} tamano={tamano - 2} />
              <span>{s.titulo}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
