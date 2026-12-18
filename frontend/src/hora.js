/**
 * Hora de 12 h mientras se escribe: de 1 a 12 y minutos hasta 59. Pone los
 * dos puntos sola y, si lo escrito no puede ser una hora, deja lo anterior.
 */
export function escribirHora(nuevo, anterior = '') {
  const limpio = nuevo.replace(/[^\d:]/g, '')
  let [h, m] = limpio.split(':')
  if (m === undefined) {
    // sin dos puntos: "1030" es 10:30 y "430" es 4:30
    const corte = Number(h.slice(0, 2)) > 12 ? 1 : 2
    m = h.length > corte ? h.slice(corte) : undefined
    h = h.slice(0, corte)
  }
  if (!/^(0?|0?[1-9]|1[0-2])$/.test(h) || !/^([0-5]\d?)?$/.test(m || '')) return anterior
  return m === undefined ? h : `${h}:${m}`
}

/** Atributos comunes: una hora a medias («4:3») no deja guardar. */
export const CAMPO_HORA = {
  type: 'text', inputMode: 'numeric', maxLength: 5,
  pattern: '(0?[1-9]|1[0-2]):[0-5][0-9]', title: 'escribe la hora completa, por ejemplo 04:30',
}
