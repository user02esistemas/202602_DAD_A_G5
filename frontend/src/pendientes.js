/**
 * Lleva a resolver un pendiente («Cobrar», «Programar», «Entregar»…).
 * Si es de una venta, deja la acción guardada para que Ventas abra esa venta.
 */
export function irAPendiente(p) {
  if (p.seccion === 'fotos' && p.id) { window.location.hash = `#panel/fotos/${p.id}`; return }
  try {
    if (p.accion && p.id) sessionStorage.setItem('fotoarte_accion', JSON.stringify({ seccion: p.seccion, accion: p.accion, id: p.id }))
  } catch { /* sin almacenamiento: solo se abre la sección */ }
  window.location.hash = `#panel/${p.seccion}`
}
