/**
 * Siempre la última versión: si se instaló otra mientras la página estaba
 * abierta, se recarga sola. Con algo a medias (formulario tocado, ventana
 * abierta, fotos subiendo) espera y deja un botón para actualizar ya.
 */
const CADA = 5000
const archivo = (html) => html.match(/assets\/index-[^"']+\.js/)?.[0]

export function vigilarVersion() {
  const actual = archivo(document.documentElement.innerHTML)
  if (!actual) return   // en desarrollo no hay archivos con versión

  let tocado = null
  let nueva = false
  const tocar = (e) => { tocado = e.target.closest?.('form') || tocado }
  document.addEventListener('input', tocar, true)
  document.addEventListener('click', tocar, true)

  const ocupado = () => tocado?.isConnected
    || document.querySelector('.notificacion-fondo, [aria-busy="true"]')

  const avisar = () => {
    if (document.querySelector('.version-nueva')) return
    const boton = document.createElement('button')
    boton.type = 'button'
    boton.className = 'version-nueva'
    boton.textContent = 'Hay una versión nueva · Actualizar'
    boton.onclick = () => window.location.reload()
    document.body.appendChild(boton)
  }

  const revisar = async () => {
    if (document.hidden) return
    if (!nueva) {
      try {
        const r = await fetch('/index.html', { cache: 'no-store' })
        const servido = r.ok && archivo(await r.text())
        nueva = Boolean(servido) && servido !== actual
      } catch { return }   // sin red o reiniciando: se mira en la próxima
    }
    if (!nueva) return
    if (ocupado()) avisar()
    else window.location.reload()
  }
  setInterval(revisar, CADA)
  document.addEventListener('visibilitychange', revisar)
  window.addEventListener('focus', revisar)
  window.addEventListener('hashchange', revisar)
}
