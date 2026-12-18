/** Cuotas que trae definidas un paquete (mismo reparto que PlanPagos.java). */
export const MOMENTOS = { RESERVA: 'Al reservar', SESION: 'El día de la sesión', ENTREGA: 'En la entrega', DIAS: 'Después de la venta' }

export function leerPlan(json) {
  try { return JSON.parse(json || '[]') || [] } catch { return [] }
}

export const cuandoPaga = (c) => (c.cuando === 'DIAS' ? `A los ${c.dias} ${Number(c.dias) === 1 ? 'día' : 'días'}` : MOMENTOS[c.cuando])

/** Montos en soles; la última cuota se queda con los céntimos del redondeo. */
export function repartir(total, plan) {
  const centavos = Math.round((Number(total) || 0) * 100)
  let resto = centavos
  return plan.map((c, i) => {
    const monto = i === plan.length - 1 ? resto : Math.round((centavos * Math.round(Number(c.porcentaje) * 100)) / 10000)
    resto -= monto
    return monto / 100
  })
}

const sumarDias = (fecha, n) => {
  const d = new Date(`${fecha}T12:00:00`)
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}

export const venceCuota = (c, { hoy, sesion, entrega }) => (
  { RESERVA: hoy, SESION: sesion, ENTREGA: entrega, DIAS: c.cuando === 'DIAS' ? sumarDias(hoy, Number(c.dias)) : '' }[c.cuando] || ''
)

/** Texto del problema, o vacío si está bien. */
export function revisarPlan(plan) {
  if (!plan.length) return ''
  if (plan.some((c) => !(Number(c.porcentaje) > 0))) return 'Cada cuota necesita un porcentaje mayor que cero.'
  if (plan.some((c) => c.cuando === 'DIAS' && !(Number(c.dias) >= 1))) return 'Indica a cuántos días se paga la cuota.'
  const suma = plan.reduce((n, c) => n + Math.round(Number(c.porcentaje) * 100), 0) / 100
  return suma === 100 ? '' : `Las cuotas deben sumar 100 %. Ahora suman ${suma} %.`
}

/**
 * Fechas de las cuotas cuando el paquete no trae su plan (igual que el backend):
 *   1 cuota  → hoy
 *   2 cuotas → hoy · día de la entrega
 *   3 cuotas → hoy · a mitad de camino entre la sesión y la entrega · día de la entrega
 */
export function vencimientosSugeridos(n, { hoy, sesion, entrega }) {
  const fin = entrega || sesion || ''
  const desde = sesion && sesion > hoy ? sesion : hoy
  const dias = fin ? Math.max(0, Math.round((new Date(`${fin}T12:00:00`) - new Date(`${desde}T12:00:00`)) / 86400000)) : 0
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return hoy
    if (!fin) return ''
    if (i === n - 1) return fin
    return sumarDias(desde, Math.floor((dias * i) / (n - 1)))
  })
}
