/** Celular en todo el sistema: 9 dígitos, sólo números. */
export const CAMPO_CELULAR = {
  type: 'tel',
  inputMode: 'numeric',
  pattern: '\\d{9}',
  minLength: 9,
  maxLength: 9,
  placeholder: '9 dígitos',
  title: 'El celular debe tener 9 dígitos (solo números)',
  autoComplete: 'tel',
}

/** Deja sólo números y corta en 9. */
export const soloCelular = (v) => String(v || '').replace(/\D/g, '').slice(0, 9)

/** Para campos no controlados: limpia mientras se escribe. */
export const limpiarCelular = (e) => { e.target.value = soloCelular(e.target.value) }
