/**
 * ══════════════════════════════════════════════════════════════
 *  DATOS PÚBLICOS DEL PORTAL · ÚNICO ARCHIVO DE CONFIGURACIÓN
 * ══════════════════════════════════════════════════════════════
 *
 * Todo lo que se lee en la web sin sesión vive AQUÍ y sólo aquí:
 * dirección, teléfono, horario, correo, redes, enlace del mapa y el
 * texto de «Sobre nosotros». Los componentes (Header, Home) sólo
 * importan de este archivo y pintan: no llevan datos dentro.
 *
 * ── CÓMO ACTUALIZAR ────────────────────────────────────────────
 * Busca «⚠️ PENDIENTE» en este archivo. Cada marca es un dato que
 * falta y sólo hay que sustituir su valor. NO hay que tocar ningún
 * otro fichero del proyecto.
 *
 * Los valores de abajo SON PLACEHOLDERS a propósito, están marcados
 * en pantalla con el prefijo [PENDIENTE] para que no se confundan
 * con datos reales.
 * ───────────────────────────────────────────────────────────────
 */

/** Las cuatro secciones del portal, en el orden en que se pintan. */
// Orden del menú de la cabecera — INICIO · CONTÁCTANOS · UBICACIÓN · SOBRE NOSOTROS · APP.
// Debe coincidir con el orden de las <section> de Home.jsx: el resaltado activo
// funciona con IntersectionObserver sobre lo que hay en pantalla, así que si el
// menú y la página van en órdenes distintos el dorado se sale de sitio.
export const SECCIONES = [
  { id: 'inicio', etiqueta: 'Inicio' },
  { id: 'contactanos', etiqueta: 'Contáctanos' },
  { id: 'ubicacion', etiqueta: 'Ubicación' },
  { id: 'sobre-nosotros', etiqueta: 'Sobre nosotros' },
  { id: 'app', etiqueta: 'App' },
]

/**
 * ── HERO · primera pantalla ─────────────────────────────────────
 * Diseño del diseñador del cliente: a la izquierda el titular y un
 * único botón; a la derecha una foto grande del estudio, con bordes
 * redondeados y un detalle dorado sutil.
 */
export const HERO = {
  cejo: 'Momentos que perduran',
  titulo: 'Momentos únicos, recuerdos para siempre',
  bajada: 'Fotografía escolar, quinceañeras, bodas y sesiones especiales.',
  cta: 'Contáctanos',

  // id de la sección a la que salta el botón (debe existir en SECCIONES).
  ctaSeccion: 'contactanos',

  /**
   * ── Carrusel de fondo ────────────────────────────────────────
   * Las cuatro fotografías del cliente. Todas son 1672 × 941 (16:9) con las
   * personas a la derecha y un gran hueco libre a la izquierda: ese hueco es
   * el que ocupa el texto del hero, que NO se mueve al cambiar de foto.
   *
   * Viven en frontend/public/fotos/ y se publican en WebP con srcset.
   * Para añadir una foto basta con subir `hero-<id>-{700,1100,1600}.webp`
   * y añadir una línea aquí.
   */
  carrusel: [
    fotoHero('boda', 'Pareja de novios fotografiada por Foto Arte al atardecer'),
    fotoHero('quinceanera', 'Quinceañera con tiara y vestido rosa, a contraluz'),
    fotoHero('escolar', 'Escolar con uniforme en su sesión fotográfica de aula'),
    fotoHero('sesion', 'Sesión elegante sobre un columpio dorado en el jardín'),
  ],
}

/**
 * Describe una foto del carrusel. `sizes: 100vw` porque la imagen tapa todo
 * el hero de lado a lado; `ancho`/`alto` van escritos para que el hueco esté
 * reservado antes de que cargue (sin salto de diseño).
 */
function fotoHero(id, alt) {
  return {
    id,
    alt,
    src: `/fotos/hero-${id}-1100.webp`,
    srcset:
      `/fotos/hero-${id}-700.webp 700w, ` +
      `/fotos/hero-${id}-1100.webp 1100w, ` +
      `/fotos/hero-${id}-1600.webp 1600w`,
    sizes: '100vw',
    ancho: 1100,
    alto: 619,
  }
}

export const ESTUDIO = {
  nombre: 'Estudio Foto Arte',

  // ── «Sobre nosotros» ────────────────────────────────────────
  // ⚠️ PENDIENTE — texto real del estudio. Cada elemento del array
  //    es un párrafo; con dos o tres basta.
  sobreNosotros: [
    {
      titulo: 'Historia',
      texto: 'Foto Arte comenzó en 2005 con una idea sencilla: que cada momento importante de una familia merezca recordarse con cuidado. Desde entonces hemos acompañado a estudiantes en su promoción, a quinceañeras en su gran día, a parejas en su boda y a familias en sus celebraciones. Después de 21 años seguimos con el mismo compromiso: cuidar cada detalle, desde la sesión hasta la foto impresa que se guarda en casa.',
    },
    {
      titulo: 'Misión',
      texto: 'Capturar y conservar los momentos más importantes de las familias, con un trato cercano, calidad profesional y fotografías que se puedan guardar y compartir por generaciones.',
    },
    {
      titulo: 'Visión',
      texto: 'Ser el estudio fotográfico de confianza de las familias y los colegios de nuestra región, reconocido por la calidad de nuestro trabajo y por convertir cada recuerdo en algo que perdure.',
    },
  ],

  // ── Servicios ───────────────────────────────────────────────
  // «icono» tiene que ser una clave de components/Icono.jsx.
  servicios: [
    { icono: 'graduacion', texto: 'Graduaciones' },
    { icono: 'estrella', texto: 'Quinceañeras' },
    { icono: 'anillos', texto: 'Bodas' },
    { icono: 'video', texto: 'Video' },
    { icono: 'marco', texto: 'Impresiones y cuadros' },
  ],

  // ── Cifras / valores ────────────────────────────────────────
  // ⚠️ PENDIENTE — 3 o 4 cifras o valores reales del estudio.
  cifras: [],
}

/** Hora límite del último día para elegir fotos (hasta la medianoche). */
export const HORA_LIMITE_ELEGIR = '11:59 p. m.'

export const UBICACION = {
  // ⚠️ PENDIENTE — dirección completa del estudio.
  direccion: 'Atahualpa 483, Chiclayo 14002',

  // ⚠️ PENDIENTE — horario de atención.
  horario: 'Lunes a domingo · 8:00 a. m. a 10:00 p. m.',

  nota: 'A pocos pasos del cruce de Atahualpa con Dorado. Casa de 3 pisos con puerta dorada.',

  mapa: {
    // ⚠️ PENDIENTE — cambiar «q=» por la dirección o las
    // coordenadas (lat,lng). El formato con &output=embed no
    // necesita clave de Google y se puede incrustar sin más.
    incrustado: 'https://www.google.com/maps?q=Atahualpa+483,+Chiclayo+14002&z=17&output=embed',

    // ⚠️ PENDIENTE — destino del botón «Cómo llegar».
    comoLlegar: 'https://maps.app.goo.gl/kGXcUi4eBLpw2mvj8',
  },
}

export const CONTACTO = {
  /**
   * ── Prefijo de país ──────────────────────────────────────
   * El ÚNICO sitio donde se escribe el prefijo. Ni el teléfono ni el
   * WhatsApp lo llevan escritos: se lo añaden las funciones de abajo,
   * así «+51 …» no se puede escribir dos veces y descuadrar.
   */
  pais: '51',

  /** ── Teléfono: sólo dígitos, SIN el prefijo ─────────────── */
  telefono: '917886076',

  /**
   * ── WhatsApp ─────────────────────────────────────────────
   * `numero` sólo dígitos SIN el prefijo: es lo que se le une a wa.me.
   * `texto`  mensaje con el que se abre la conversación.
   */
  whatsapp: {
    numero: '921994598',
    texto: 'Hola FotoArte, quisiera información',
  },

  /** ── Correo ────────────────────────────────────────────── */
  correo: 'fotoarteenredes@gmail.com',

  /**
   * ── Redes sociales ───────────────────────────────────────
   * URLs limpias, sin los parámetros de seguimiento (?_r=1&_t=…, ?stkn=…):
   * las tres abren igual. Comprobado en Chrome, no con curl (Facebook da
   * 400 a los bots): TikTok 200 con el perfil «FotoArte Piñin», Instagram
   * 200 con @fotoartepinin y Facebook 200 redirigiendo a su canónica
   * people/FotoArte-Piñin/…
   * Facebook conserva profile.php?id= porque lo necesita.
   *
   * «icono»    clave de components/Icono.jsx
   * «tamano»   px del svg. NO es el mismo para los tres: cada glifo ocupa
   *            una altura distinta dentro de su viewBox de 24 (Instagram
   *            17,2 · Facebook 16,3 · TikTok 13), así que con el mismo
   *            número TikTok salía 3 px más bajo. Estos valores igualan la
   *            altura dibujada a ~14,3 px, que es lo que mide la comprobación
   *            de verificacion/contacto.mjs.
   * «etiqueta» aria-label del enlace
   */
  redes: [
    {
      nombre: 'Instagram',
      icono: 'instagram',
      tamano: 20,
      url: 'https://www.instagram.com/fotoartepinin',
      etiqueta: 'Abrir Instagram de FotoArte',
    },
    {
      nombre: 'Facebook',
      icono: 'facebook',
      tamano: 21,
      url: 'https://www.facebook.com/profile.php?id=61564249645467',
      etiqueta: 'Abrir Facebook de FotoArte',
    },
    {
      nombre: 'TikTok',
      icono: 'tiktok',
      tamano: 21,
      url: 'https://www.tiktok.com/@fotoarte.piin',
      etiqueta: 'Abrir TikTok de FotoArte',
    },
  ],
}

/**
 * Quita el prefijo de país si el número lo trae escrito.
 * `917886076` sale igual; `51917886076` sale `917886076`.
 */
function sinPais(digitos) {
  const d = String(digitos).replace(/\D/g, '')
  const p = String(CONTACTO.pais).replace(/\D/g, '')
  return d.startsWith(p) && d.length > p.length + 5 ? d.slice(p.length) : d
}

/** Agrupa de tres en tres: `917886076` → `917 886 076`. */
function agrupar(local) {
  return local.replace(/(\d{3})(?=\d)/g, '$1 ').trim()
}

/**
 * ══ LA ÚNICA FUNCIÓN QUE FORMATEA UN NÚMERO ══
 * Se usa igual para el teléfono y para el WhatsApp, así los dos se
 * escriben con el mismo patrón «+51 917 886 076» / «+51 921 994 598» y
 * no hay manera de que uno lleve prefijo y el otro no.
 */
export function formatearTelefono(digitos) {
  return `+${CONTACTO.pais} ${agrupar(sinPais(digitos))}`
}

/** Lo que se ve en pantalla bajo el botón de WhatsApp. */
export const mostrarWhatsApp = () => formatearTelefono(CONTACTO.whatsapp.numero)

/** Lo que se ve en la fila «Teléfono». */
export const mostrarTelefono = () => formatearTelefono(CONTACTO.telefono)

/**
 * Enlace de llamada. Del `917886076` con `pais: '51'` sale
 * exactamente tel:+51917886076.
 */
export function enlaceTelefono() {
  return `tel:+${CONTACTO.pais}${sinPais(CONTACTO.telefono)}`
}

/**
 * Enlace de WhatsApp con el mensaje ya escrito.
 * Se calcula aquí para que el componente no tenga que montar la URL.
 * `encodeURIComponent` da el href exacto que pidió el cliente:
 * `…?text=Hola%20FotoArte%2C%20quisiera%20informaci%C3%B3n`.
 */
export function enlaceWhatsApp() {
  const local = sinPais(CONTACTO.whatsapp.numero)
  const texto = encodeURIComponent(CONTACTO.whatsapp.texto)
  return `https://wa.me/${CONTACTO.pais}${local}?text=${texto}`
}
