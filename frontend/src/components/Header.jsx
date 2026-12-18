import { useEffect, useRef, useState } from 'react'
import Icono from './Icono.jsx'
import { SECCIONES } from '../portalDatos.js'

/**
 * Barra superior del portal público.
 *
 *  · position: fixed: NO ocupa sitio en el flujo, así que el hero puede ser
 *    la primera pantalla entera. Sigue siendo «cabecera fija»: no se va con
 *    el scroll.
 *  · el mismo fondo oscuro y filete en todas las pantallas públicas; no cambia
 *    al navegar ni al desplazarse.
 *  · logo compacto a la izquierda en el portal: sólo FUERA de Inicio, es
 *    decir, en cuanto el logo grande del hero deja de verse. Nunca se ven
 *    los dos a la vez. En acceso se muestra siempre la misma .cabecera-marca.
 *  · a la derecha: el menú de secciones y «Acceder» (aro dorado animado)
 *  · el menú va en este orden: Inicio · Contáctanos · Ubicación · Sobre nosotros
 *  · el enlace de la sección visible queda en dorado (IntersectionObserver)
 *  · en móvil el menú se oculta y aparece la hamburguesa
 *
 * Los enlaces del menú son <button> SIN href: el router es por hash, así que
 * un href="#sección" rompería el guard de rutas. La navegación se hace con
 * scrollIntoView y lo decide App (onNavegar), que también se encarga de
 * volver al portal si se estaba en la pantalla de acceso.
 *
 * El portal SÓLO se muestra sin sesión: aquí no hay datos de usuario.
 */
export default function Header({ enPortal, onEntrar, onNavegar }) {
  const [activo, setActivo] = useState('inicio')
  const [abierto, setAbierto] = useState(false)

  /**
   * ¿Sigue el logo GRANDE del hero a la vista?
   * Arranca en `true` a propósito: así el logo pequeño de la cabecera
   * nace oculto y sólo aparece cuando el observador de abajo diga que el
   * del hero ya no se ve (o al entrar en otra sección).
   */
  const [heroVisible, setHeroVisible] = useState(true)

  /**
   * Alto REAL de la cabecera (65 px · 71 px con hamburguesa · 63 px en
   * móvil). Se lee del ResizeObserver de abajo, no de la variable: es lo
   * que se le resta al rootMargin del observador del logo.
   */
  const [altoCabecera, setAltoCabecera] = useState(65)

  const cabeceraRef = useRef(null)

  /**
   * ── Reserva de la cabecera al desplazarse ──────────────────────────
   * Mide la altura REAL —filete dorado incluido— y la escribe en
   * --cabecera-scroll, que es la única variable que usa el
   * scroll-padding-top de :root. Antes ese espacio venía de un
   * scroll-margin-top de 84 px escrito a mano en cada sección, y 84 − 65
   * era exactamente el hueco de 19 px que se veía entre la barra y el
   * inicio de la sección.
   *
   * ResizeObserver y no «resize» de ventana: la altura puede cambiar sin
   * que la ventana se mueva (aparece la hamburguesa, cambia la tipografía
   * de los enlaces…), y al revés también sirve, porque al cruzar el
   * breakpoint lo primero que cambia es la caja de la cabecera.
   *
   * Se manda además el valor de forma SÍNCRONA en el primer pintado, para
   * que una carga directa en /#sección ya reserve bien antes del primer
   * callback del observador.
   */
  useEffect(() => {
    const el = cabeceraRef.current
    if (!el) return undefined

    const aplicar = () => {
      const alto = el.getBoundingClientRect().height     // caja de borde = con filete
      const px = `${Math.round(alto * 100) / 100}px`
      const raiz = document.documentElement
      if (raiz.style.getPropertyValue('--cabecera-scroll') !== px) {
        raiz.style.setProperty('--cabecera-scroll', px)
      }
      const redondo = Math.round(alto)
      setAltoCabecera((antes) => (antes === redondo ? antes : redondo))
    }
    aplicar()

    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(aplicar)
    observador.observe(el)
    return () => {
      observador.disconnect()
      document.documentElement.style.removeProperty('--cabecera-scroll')
    }
  }, [])

  // La sección que cruza la franja media de la pantalla es la activa, y en
  // el MISMO efecto (con la misma limpieza) se vigila el logo del hero.
  useEffect(() => {
    if (!enPortal || typeof IntersectionObserver === 'undefined') return undefined

    const vistas = new Map()
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) vistas.set(e.target.id, e)
        const mejor = [...vistas.values()]
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (mejor) setActivo(mejor.target.id)
      },
      // franja estrecha por debajo de la cabecera fija
      { rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] },
    )

    /**
     * ── Logo de la cabecera ─────────────────────────────────────────
     * NO puede ser la MISMA instancia que la de arriba: esa mide una
     * franja en medio de la pantalla (-45%/-50%) y con ella el logo del
     * hero daría «no visible» ya en la primera pantalla. Se usa la misma
     * estructura pero con su propio rootMargin: se le resta la altura
     * REAL de la cabecera fija, de modo que «visible» significa
     * «visible por debajo de la cabecera». Así, el momento en que el
     * logo pequeño aparece es exactamente el en que el grande se mete
     * detrás de la barra: nunca se ven los dos.
     */
    const observadorLogo = new IntersectionObserver(
      (entradas) => setHeroVisible(entradas.some((e) => e.isIntersecting)),
      { rootMargin: `-${altoCabecera}px 0px 0px 0px`, threshold: 0 },
    )

    for (const s of SECCIONES) {
      const el = document.getElementById(s.id)
      if (el) observador.observe(el)
    }
    const marca = document.querySelector('.hero-marca')
    if (marca) observadorLogo.observe(marca)
    else setHeroVisible(false)   // sin hero (no debería pasar): el logo se ve

    return () => {
      observador.disconnect()
      observadorLogo.disconnect()
    }
  }, [enPortal, altoCabecera])

  /**
   * El logo pequeño se enseña cuando el del hero ya no se ve O cuando la
   * sección activa dejó de ser Inicio (Contáctanos, Ubicación, Sobre
   * nosotros). Con dos condiciones, entrar directo a esa sección lo
   * muestra sin esperar a que ocurra ningún scroll.
   */
  const logoVisible = !enPortal || !heroVisible || activo !== 'inicio'


  // fuera del portal no hay desplegable que enseñar
  useEffect(() => { if (!enPortal) setAbierto(false) }, [enPortal])

  const ir = (id) => {
    setAbierto(false)
    onNavegar(id)
  }

  return (
    <header
      ref={cabeceraRef}
      className={`cabecera${enPortal && heroVisible && activo === 'inicio' ? ' transparente' : ''}`}
    >
      {/* Un solo logo: siempre visible en Acceso; en el portal se oculta
          mientras el logo grande del hero siga visible. opacity/visibility
          conservan su caja y evitan cualquier salto del menú. */}
      <a
        className={`cabecera-marca${logoVisible ? ' visible' : ''}`}
        href="/"
        aria-label="FotoArte, ir al inicio"
        onClick={(e) => {
          e.preventDefault()
          ir('inicio')
        }}
      >
        <img src="/logo-con-letras.svg" alt="" />
      </a>

      <nav className="cabecera-nav" aria-label="Secciones del portal">
        {SECCIONES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`cabecera-enlace${enPortal && activo === s.id ? ' activo' : ''}`}
            aria-current={enPortal && activo === s.id ? 'location' : undefined}
            onClick={() => ir(s.id)}
          >
            {s.etiqueta}
          </button>
        ))}
      </nav>

      <div className="cabecera-acciones">
        <button
          type="button"
          className="boton cabecera-erp ring"
          aria-current={!enPortal ? 'page' : undefined}
          onClick={onEntrar}
        >
          Acceder
        </button>

        <button
          type="button"
          className="hamburguesa"
          aria-label={abierto ? 'Cerrar el menú' : 'Abrir el menú'}
          aria-expanded={abierto}
          aria-controls="menu-portal"
          onClick={() => setAbierto((v) => !v)}
        >
          <Icono nombre={abierto ? 'cerrar' : 'menu'} tamano={24} />
        </button>
      </div>

      {abierto && (
        <div className="cabecera-desplegable" id="menu-portal">
          {SECCIONES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`cabecera-movil-enlace${enPortal && activo === s.id ? ' activo' : ''}`}
              aria-current={enPortal && activo === s.id ? 'location' : undefined}
              onClick={() => ir(s.id)}
            >
              {s.etiqueta}
            </button>
          ))}
        </div>
      )}
    </header>
  )
}
