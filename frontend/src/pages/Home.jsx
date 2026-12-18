import { useEffect, useRef, useState } from 'react'
import Icono from '../components/Icono.jsx'
import Pie from '../components/Pie.jsx'
import {
  CONTACTO,
  ESTUDIO,
  HERO,
  UBICACION,
  enlaceTelefono,
  enlaceWhatsApp,
  mostrarTelefono,
} from '../portalDatos.js'

/**
 * Portal público — una sola página con cuatro secciones.
 * Sólo se pinta sin sesión activa (App ya se encarga de eso).
 *
 * Todo el contenido viene de portalDatos.js: aquí no hay ni una
 * dirección, ni un teléfono, ni un texto pegado en el componente.
 *
 * IMPORTANTE: el menú de la cabecera NO usa href="#sección" (el router
 * es por hash y saltaría el guard); la navegación es scrollIntoView.
 */
export default function Home({ onNavegar }) {
  /** Índice de la foto del carrusel que está a la vista. */
  const [activa, setActiva] = useState(0)

  /**
   * Sólo la primera foto se monta en el primer render: es la que el
   * navegador prioriza (LCP). Las otras tres se montan al poco para que
   * no le roben ancho de banda justo cuando se está pintando la página.
   */
  const [montadas, setMontadas] = useState(1)
  useEffect(() => {
    const t = setTimeout(() => setMontadas(HERO.carrusel.length), 600)
    return () => clearTimeout(t)
  }, [])

  /**
   * Avance automático del carrusel.
   *
   * Se detiene al pasar el ratón por encima o al entrar con el teclado, y
   * no arranca si el sistema pide movimiento reducido (WCAG 2.2.2: el
   * usuario tiene que poder parar el contenido que se mueve solo).
   */
  const pausa = useRef(false)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => {
      if (!pausa.current) setActiva((i) => (i + 1) % HERO.carrusel.length)
    }, 6500)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="portal">
      {/* ── INICIO ─────────────────────────────────────────── */}
      <section id="inicio" className="portal-inicio">
        <div
          className="hero"
          onMouseEnter={() => {
            pausa.current = true
          }}
          onMouseLeave={() => {
            pausa.current = false
          }}
          onFocus={() => {
            pausa.current = true
          }}
          onBlur={() => {
            pausa.current = false
          }}
        >
          {/* fondo: las cuatro fotos apiladas, sólo la activa se ve */}
          <div className="hero-fondo" aria-hidden="true">
            {HERO.carrusel.map((f, i) =>
              i < montadas ? (
                <img
                  key={f.id}
                  className={i === activa ? 'activa' : undefined}
                  src={f.src}
                  srcSet={f.srcset}
                  sizes={f.sizes}
                  width={f.ancho}
                  height={f.alto}
                  alt=""
                  decoding="async"
                />
              ) : null,
            )}
          </div>

          {/* velo: negro a la izquierda → transparente a la derecha */}
          <div className="hero-velo" aria-hidden="true" />

          {/* el texto va SOBRE la foto, en el hueco libre del lado izquierdo */}
          <div className="hero-texto">
            {/*
              Logo grande dentro del hero (04/10/2026): el de la cabecera se
              mudó para acá. Es un <img>, no un botón, para no tocar el recuento
              de `.hero .boton` — ese tiene que seguir en 1, que es el CTA.
            */}
            <img className="hero-marca" src="/logo-con-letras.svg" alt="Foto Arte" />

            <p className="hero-cejo">{HERO.cejo}</p>
            <h1>{HERO.titulo}</h1>
            <p className="hero-bajada">{HERO.bajada}</p>

            {/*
              CTA envuelto en .cta para la estrella y con .sheen para el velo
              de luz. Sigue siendo <button> + onClick: NUNCA href="#contactanos",
              el router es por hash y eso rompería el guard de rutas.
            */}
            <span className="cta">
              <button
                className="boton boton-grande sheen"
                type="button"
                onClick={() => onNavegar(HERO.ctaSeccion)}
              >
                {HERO.cta}
              </button>
              <span className="star" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" />
                </svg>
              </span>
            </span>
          </div>

          {/* indicadores del carrusel (el único botón del hero sigue siendo
              el CTA: la comprobación cuenta `.hero .boton`, no todo button) */}
          <div className="hero-puntos" role="group" aria-label="Fotografías del carrusel">
            {HERO.carrusel.map((f, i) => (
              <button
                key={f.id}
                type="button"
                className="hero-punto"
                aria-current={i === activa}
                aria-label={`Foto ${i + 1} de ${HERO.carrusel.length}: ${f.alt}`}
                onClick={() => setActiva(i)}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ── CONTÁCTANOS ────────────────────────────────────── */}
      {/*
        Contáctanos va en CLARO: fondo blanco #ffffff a sangre, igual que
        Sobre nosotros. Se cambia SÓLO la clase de la sección: los colores
        siguen saliendo de las mismas reglas que allí, sin duplicar estilos.
        En dos columnas: a la izquierda la acción principal —WhatsApp— y a la
        derecha las dos filas de contacto y las redes.
        En móvil se apila y el bloque del botón va el PRIMERO.
      */}
      <section
        id="contactanos"
        className="portal-seccion portal-seccion-claro portal-seccion-contacto"
      >
        <div className="portal-contenedor">
          <div className="portal-contacto-grid">

            {/* ── izquierda: WhatsApp como acción principal ── */}
            <div className="portal-contacto-accion">
              <p className="portal-cejo">Contáctanos</p>
              <h2 className="portal-titulo">
                Cuéntanos qué momento quieres guardar
              </h2>
              <p className="portal-contacto-apoyo">
                Escríbenos por WhatsApp y coordinamos tu sesión.
              </p>

              <a
                className="boton boton-grande sheen portal-contacto-wa"
                href={enlaceWhatsApp()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icono nombre="whatsapp" tamano={20} />
                Escribir por WhatsApp
              </a>
            </div>

            {/* ── derecha: filas de contacto + redes ── */}
            <div className="portal-contacto-acciones">
              <div className="portal-fila-lista">
                <a className="portal-fila" href={enlaceTelefono()}>
                  <span className="portal-fila-icono">
                    <Icono nombre="telefono" tamano={20} />
                  </span>
                  <span className="portal-fila-texto">
                    <span className="portal-fila-etiqueta">Teléfono</span>
                    <span className="portal-fila-valor">{mostrarTelefono()}</span>
                  </span>
                  <span className="portal-fila-flecha" aria-hidden="true">
                    <Icono nombre="flecha" tamano={18} />
                  </span>
                </a>

                <a className="portal-fila" href={`mailto:${CONTACTO.correo}`}>
                  <span className="portal-fila-icono">
                    <Icono nombre="correo" tamano={20} />
                  </span>
                  <span className="portal-fila-texto">
                    <span className="portal-fila-etiqueta">Correo</span>
                    <span className="portal-fila-valor">{CONTACTO.correo}</span>
                  </span>
                  <span className="portal-fila-flecha" aria-hidden="true">
                    <Icono nombre="flecha" tamano={18} />
                  </span>
                </a>
              </div>

              <p className="portal-contacto-siguenos">Síguenos</p>
              <ul className="portal-redes">
                {CONTACTO.redes.map((r) => (
                  <li key={r.nombre}>
                    <a
                      className="portal-redes-caja"
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={r.etiqueta}
                    >
                      <Icono nombre={r.icono} tamano={r.tamano} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="portal-contacto-galeria">
            <figure className="portal-contacto-imagen portal-contacto-imagen-secundaria">
              <img
                src="/fotos/contacto-graduacion-promo-2026.webp"
                alt="Retrato de graduación de la promoción 2026"
                loading="lazy"
                width="800"
                height="1200"
              />
            </figure>
            <figure className="portal-contacto-imagen portal-contacto-imagen-secundaria">
              <img
                src="/fotos/contacto-retrato-floral-columpio.webp"
                alt="Retrato floral en columpio junto al mar"
                loading="lazy"
                width="800"
                height="1200"
              />
            </figure>
            </div>
          </div>
        </div>
      </section>

      {/* ── UBICACIÓN ──────────────────────────────────────── */}
      <section id="ubicacion" className="portal-seccion portal-seccion-oscuro portal-seccion-ubicacion">
        <div className="portal-contenedor">
          <div className="portal-ubicacion">
            <div className="portal-ubicacion-columna">
              <p className="portal-cejo">Ubicación</p>
              <h2 className="portal-titulo">Dónde estamos</h2>
              <div className="portal-ubicacion-datos">
              <div className="portal-dato">
                <span className="portal-dato-icono"><Icono nombre="ubicacion" tamano={20} /></span>
                <div>
                  <span className="portal-dato-etiqueta">Dirección</span>
                  <p>{UBICACION.direccion}</p>
                </div>
              </div>

              <div className="portal-dato">
                <span className="portal-dato-icono"><Icono nombre="reloj" tamano={20} /></span>
                <div>
                  <span className="portal-dato-etiqueta">Horario</span>
                  <p>{UBICACION.horario}</p>
                </div>
              </div>

              <div className="portal-dato-referencia">
                <div className="portal-dato">
                  <span className="portal-dato-icono"><Icono nombre="ayuda" tamano={20} /></span>
                  <div>
                    <span className="portal-dato-etiqueta">Referencia</span>
                    <p>{UBICACION.nota}</p>
                  </div>
                </div>

                <a
                  className="boton portal-como-llegar"
                  href={UBICACION.mapa.comoLlegar}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icono nombre="flecha" tamano={18} />
                  Cómo llegar
                </a>
              </div>
            </div>

            </div>

            <div className="portal-mapa-marco">
              <iframe
                className="portal-mapa"
                src={UBICACION.mapa.incrustado}
                title={`Mapa · ${ESTUDIO.nombre}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── SOBRE NOSOTROS ─────────────────────────────────── */}
      <section id="sobre-nosotros" className="portal-seccion portal-seccion-claro">
        <div className="portal-contenedor">
          <div className="portal-sobre">
            <div className="portal-sobre-collage" aria-label="Galería de Foto Arte">
              <img className="portal-sobre-foto portal-sobre-foto-grande" src="/fotos/sobre-familia.webp" alt="Familia en una sesión fotográfica de Foto Arte" loading="lazy" width="900" height="1200" />
              <img className="portal-sobre-foto" src="/fotos/sobre-graduacion.webp" alt="Retrato de graduación de Foto Arte" loading="lazy" width="700" height="1050" />
              <img className="portal-sobre-foto" src="/fotos/sobre-quinceanera.webp" alt="Quinceañera en una sesión de Foto Arte" loading="lazy" width="700" height="560" />
            </div>
            <div className="portal-sobre-texto">
              <p className="portal-cejo">Sobre nosotros</p>
              <h2 className="portal-titulo">{ESTUDIO.nombre}</h2>
              {ESTUDIO.sobreNosotros.map((parrafo, i) => (
                <p key={i}>
                  <strong>{parrafo.titulo}</strong>
                  {parrafo.texto}
                </p>
              ))}
            </div>

          </div>

          <div className="portal-cifras">
            {ESTUDIO.cifras.map((c) => (
              <div className="portal-cifra" key={c.etiqueta}>
                <strong>{c.valor}</strong>
                <span>{c.etiqueta}</span>
              </div>
            ))}
          </div>
        </div>

        {/* El pie va DENTRO de la última sección para que sección + pie
            ocupen al menos lo que queda de pantalla bajo la cabecera: sin
            estar aquí, en 1920×1080 al documento le sobraba scroll y
            «Sobre nosotros» se quedaba a 137 px en vez de al ras. */}
      </section>
      {/* ── APP PARA EL CELULAR ───────────────────────────── */}
      <section id="app" className="portal-seccion portal-seccion-oscuro portal-seccion-app portal-seccion-final">
        <div className="portal-contenedor portal-app">
          <div className="portal-app-texto">
            <p className="portal-cejo">App Foto Arte</p>
            <h2 className="portal-titulo">Tus fotos, en tu celular</h2>
            <p className="portal-app-bajada">Descarga la app y sigue tu pedido desde cualquier lugar, sin esperar a que te escribamos.</p>
            <ul className="portal-app-lista">
              <li><Icono nombre="cronograma" tamano={20} /> Revisa el día y la hora de tus sesiones</li>
              <li><Icono nombre="corazon" tamano={20} /> Elige tus fotos favoritas</li>
              <li><Icono nombre="dolar" tamano={20} /> Mira tus pagos y lo que te falta</li>
              <li><Icono nombre="descargar" tamano={20} /> Descarga tus fotos editadas</li>
            </ul>
            <div className="portal-app-descarga">
              <div className="portal-app-qr">
                <img src="/fotos/qr-app.svg" alt="Código QR para descargar la app" width="132" height="132" />
              </div>
              <div className="portal-app-acciones">
                <strong className="portal-app-escanea solo-pc">Escanéalo con la cámara de tu celular</strong>
                <span className="portal-app-escanea-sub solo-pc">y la descarga empieza sola.</span>
                <strong className="portal-app-escanea solo-cel">Pásasela a un amigo</strong>
                <span className="portal-app-escanea-sub solo-cel">que escanee este código con su cámara y la descarga empieza sola.</span>
                <a className="boton boton-grande portal-app-boton" href="/descargas/FotoArte.apk" download="FotoArte.apk">
                  <Icono nombre="descargar" tamano={20} /> Descargar para Android
                </a>
              </div>
            </div>
            <small className="portal-app-nota">Gratis · 3 MB · Android 6 o superior. Si tu celular lo pregunta, permite instalar apps desde tu navegador. Entras con el usuario que te da el estudio.</small>
          </div>
          <div className="portal-app-celular" aria-hidden="true">
            <img src="/fotos/app-celular.webp" alt="" loading="lazy" width="540" height="1140" />
          </div>
        </div>
      </section>
      <Pie />
    </div>
  )
}
