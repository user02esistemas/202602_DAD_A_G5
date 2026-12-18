import { CONTACTO, SECCIONES, UBICACION } from '../portalDatos.js'

export default function Pie({ compacto = false }) {
  const año = new Date().getFullYear()
  if (compacto) return <footer className="pie pie-compacto"><p>© {año} Foto Arte Piñin. Todos los derechos reservados.</p></footer>
  return <footer className="pie pie-completo">
    <div className="pie-principal">
      <div className="pie-marca"><img src="/logo-con-letras.svg" alt="Foto Arte Piñin" width="180" height="55" /><p>Momentos que perduran</p><ul className="pie-redes">{CONTACTO.redes.map((red) => <li key={red.nombre}><a href={red.url} aria-label={red.etiqueta}>{red.nombre}</a></li>)}</ul></div>
      <nav className="pie-explora" aria-label="Explora"><h3>Explora</h3>{SECCIONES.map((s) => <a key={s.id} href={`#${s.id}`}>{s.etiqueta}</a>)}</nav>
      <div className="pie-contacto"><h3>Contacto</h3><a href={`tel:+${CONTACTO.pais}${CONTACTO.telefono}`}>+51 917 886 076</a><a href={`https://wa.me/${CONTACTO.pais}${CONTACTO.whatsapp.numero}`}>+51 921 994 598</a><a href={`mailto:${CONTACTO.correo}`}>{CONTACTO.correo}</a><span>{UBICACION.direccion}</span><span>{UBICACION.horario}</span></div>
    </div>
    <div className="pie-legal"><span>© {año} Foto Arte Piñin. Todos los derechos reservados.</span></div>
  </footer>
}
