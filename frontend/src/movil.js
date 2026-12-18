import { useEffect, useState } from 'react'

/**
 * Adaptación a pantallas pequeñas (web en el celular y app Android).
 *
 * · API: en la web las rutas son relativas (/api → nginx). Dentro de la app
 *   Android la interfaz vive en el teléfono, así que necesita la dirección
 *   completa del servidor: se fija al compilar con VITE_API_URL.
 * · Tablas: en el celular cada fila se muestra como una tarjeta y cada dato
 *   lleva el nombre de su columna, que aquí se copia de la cabecera.
 */
const BASE_API = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

/** '/api/x' → '/api/x' en la web · 'https://servidor/api/x' en la app. */
export const urlApi = (ruta) => BASE_API + ruta

/** ¿Estamos dentro de la app de Android? */
export const enApp = () => Boolean(window.Capacitor?.isNativePlatform?.())

/** El navegador de la app no descarga solo: lo hace Android, a la carpeta Descargas. */
export const bajarEnApp = (ruta, token, nombre) => window.Capacitor.nativePromise('Descargas', 'bajar', {
  url: new URL(urlApi(ruta), window.location.origin).href, token, nombre,
})

/** Imprimir dentro de la app: abre la impresión de Android (también «Guardar como PDF»). */
export const imprimirEnApp = (nombre) => window.Capacitor.nativePromise('Imprimir', 'imprimir', { nombre })

/**
 * Botón atrás de Android: cierra lo que esté abierto, luego sale de la ficha y
 * luego vuelve al inicio. Con `false` ya no queda nada y la app se minimiza.
 */
window.fotoarteAtras = () => {
  const visibles = (selector) => [...document.querySelectorAll(selector)].filter((e) => e.getClientRects().length)
  const escape = (e) => e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

  const ventana = visibles('.aviso-encima, [role="dialog"], [role="alertdialog"], .campana-lista').pop()
  if (ventana) {
    const cerrar = ventana.querySelector('.modal-cerrar')
    if (cerrar) cerrar.click()
    else escape(ventana)
    return true
  }
  const formulario = visibles('.modal-cerrar').pop()
  if (formulario) { formulario.click(); return true }

  const [, seccion, ficha] = /^#panel\/([a-z-]+)(\/\d+)?(?:\/[a-z]+)?$/.exec(window.location.hash) || []
  if (ficha) { window.location.hash = `#panel/${seccion}`; return true }
  if (seccion && !document.querySelector('.menu .menu-item')?.classList.contains('activo')) {
    window.location.hash = '#panel/inicio'
    return true
  }
  return false
}

function etiquetarTabla(tabla) {
  const titulos = [...tabla.querySelectorAll('thead th')].map((th) => th.textContent.trim())
  tabla.querySelectorAll('tbody tr').forEach((fila) => {
    [...fila.children].forEach((celda, i) => {
      const titulo = celda.colSpan > 1 ? '' : titulos[i] || ''
      if (celda.dataset.columna !== titulo) celda.dataset.columna = titulo
    })
  })
}

/** Mantiene etiquetadas las tablas que React va pintando. */
export function etiquetarTablas(raiz) {
  let pendiente = 0
  const etiquetar = () => {
    pendiente = 0
    raiz.querySelectorAll('table.tabla').forEach(etiquetarTabla)
  }
  // sólo se observan nodos (no atributos): etiquetar no se llama a sí mismo
  new MutationObserver(() => {
    if (!pendiente) pendiente = requestAnimationFrame(etiquetar)
  }).observe(raiz, { childList: true, subtree: true })
}

/**
 * ¿Está abierto el teclado del celular? Android (adjustResize) achica la
 * ventana al sacarlo: se compara el alto actual con el mayor visto en esa
 * orientación. Así, si se cierra con «atrás» sin soltar el campo, también
 * se entera y el formulario vuelve a bajar.
 */
export function useTecladoAbierto() {
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    const altos = {}
    const alto = () => window.visualViewport?.height ?? window.innerHeight
    const medir = () => {
      const o = window.innerWidth > window.innerHeight + 100 ? 'h' : 'v'
      const h = alto()
      altos[o] = Math.max(altos[o] || 0, h)
      const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')
      setAbierto(enCampo && altos[o] - h > 120)
    }
    medir()
    const tarde = () => setTimeout(medir, 350)   // el teclado tarda en salir o irse
    window.visualViewport?.addEventListener('resize', medir)
    window.addEventListener('resize', medir)
    document.addEventListener('focusin', tarde)
    document.addEventListener('focusout', tarde)
    return () => {
      window.visualViewport?.removeEventListener('resize', medir)
      window.removeEventListener('resize', medir)
      document.removeEventListener('focusin', tarde)
      document.removeEventListener('focusout', tarde)
    }
  }, [])
  return abierto
}
