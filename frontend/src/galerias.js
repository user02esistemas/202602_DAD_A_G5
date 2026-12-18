/**
 * GALERÍAS — las fotos de cada sesión del cliente.
 *
 *   TOMA     el fotógrafo sube las fotos
 *   ABIERTA  el cliente marca con ❤️ las que quiere
 *   EDICION  el editor edita sólo las elegidas
 *   ENVIADA  ya editadas; el cliente las verá cuando pague
 *   PAGADA   el cliente ya las ve; si hay fotos físicas, el editor las imprime
 *   IMPRESA  listas para recoger
 *   ENTREGADA  el cliente ya las recogió
 */
import { conToken, pedir } from './api.js'
import { bajarEnApp, enApp, urlApi } from './movil.js'

const RUTA = '/api/galerias'

export const ESTADOS = {
  TOMA: { estudio: 'Faltan las fotos', cliente: 'En preparación', clase: 'neutro' },
  ABIERTA: { estudio: 'Cliente eligiendo', cliente: 'Elige tus fotos', clase: 'plata' },
  EDICION: { estudio: 'Por editar', cliente: 'Editando tus fotos', clase: 'dorado' },
  ENVIADA: { estudio: 'Por cobrar', cliente: 'Editadas · falta el pago', clase: 'dorado' },
  PAGADA: { estudio: 'Por imprimir', cliente: 'Imprimiendo', clase: 'plata' },
  IMPRESA: { estudio: 'Listas para recoger', cliente: 'Listas para recoger', clase: 'plata' },
  ENTREGADA: { estudio: 'Entregada', cliente: 'Entregada', clase: 'neutro' },
}

const enviar = (token, ruta, method, datos) =>
  pedir(RUTA + ruta, { method, headers: conToken(token), body: datos === undefined ? undefined : JSON.stringify(datos) })

export const misGalerias = (token) => pedir(`${RUTA}/mias`, { headers: conToken(token) })
export const verGaleria = (token, id) => pedir(`${RUTA}/${id}`, { headers: conToken(token) })
export const fotosDe = (token, id) => pedir(`${RUTA}/${id}/fotos`, { headers: conToken(token) })

export function listarGalerias(token, { buscar = '', estado = '' } = {}) {
  const p = new URLSearchParams()
  if (buscar) p.set('buscar', buscar)
  if (estado) p.set('estado', estado)
  return pedir(`${RUTA}?${p}`, { headers: conToken(token) })
}

export const crearGaleria = (token, datos) => enviar(token, '', 'POST', datos)
export const opcionesReserva = (token) => pedir(`${RUTA}/reservas/opciones`, { headers: conToken(token) })
export const reservar = (token, datos) => enviar(token, '/reservas', 'POST', datos)
export const nuevaClave = (token, id) => enviar(token, `/${id}/credenciales`, 'POST')
export const marcarFavorita = (token, id, foto, favorita) =>
  enviar(token, `/${id}/fotos/${foto}/favorita`, 'PUT', { favorita })
export const comentarFoto = (token, id, foto, comentario) =>
  enviar(token, `/${id}/fotos/${foto}/comentario`, 'PUT', { comentario })
export const borrarFoto = (token, id, foto) => enviar(token, `/${id}/fotos/${foto}`, 'DELETE')
/** accion: entregar · publicar · enviar · reabrir · cobrar · impresa · entrega-final */
export const avanzar = (token, id, accion, datos) => enviar(token, `/${id}/${accion}`, 'POST', datos)

export function subirFoto(token, id, archivo) {
  const body = new FormData()
  body.append('fotos', archivo)
  return pedir(`${RUTA}/${id}/fotos`, { method: 'POST', headers: conToken(token), body })
}

export function subirArchivo(token, id, archivo) {
  const body = new FormData()
  body.append('archivo', archivo)
  return pedir(`${RUTA}/${id}/archivos`, { method: 'POST', headers: conToken(token), body })
}
export const borrarArchivo = (token, id, archivo) => enviar(token, `/${id}/archivos/${archivo}`, 'DELETE')
export const guardarEnlace = (token, id, enlace) => enviar(token, `/${id}/enlace`, 'PUT', { enlace })

/** Las imágenes exigen el token, así que no valen como src directo. */
export async function traerArchivo(token, ruta, signal) {
  const r = await fetch(urlApi(RUTA + ruta), { headers: conToken(token), signal })
  if (!r.ok) {
    const datos = await r.json().catch(() => ({}))
    throw new Error(datos.error || `Error ${r.status}`)
  }
  return r.blob()
}

export async function descargar(token, ruta, nombre) {
  if (enApp()) { await bajarEnApp(RUTA + ruta, token, nombre); return }
  const url = URL.createObjectURL(await traerArchivo(token, ruta))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

/** Estado para mostrar: una cita que aún no llega no está «eligiendo». */
export const estadoDe = (g) => (
  g.estado === 'TOMA' && !g.totalFotos && new Date(g.inicio) > new Date()
    ? { estudio: 'Programada', cliente: 'Programada', clase: 'plata' }
    : g.estado === 'PAGADA' && !g.conFisicas
      ? { estudio: 'Pagada · solo digital', cliente: 'Tus fotos están listas', clase: 'neutro' }
      : ESTADOS[g.estado])

/** Dónde es la sesión, para el estudio. */
export const lugarDe = (g) => (
  g.lugar === 'FUERA' ? `Fuera de la ciudad${g.direccion ? `: ${g.direccion}` : ''}`
    : g.lugar === 'CIUDAD' ? `En Chiclayo${g.direccion ? `: ${g.direccion}` : ''}` : 'En el estudio')

/**
 * Plazo del fotógrafo: lo ideal es entregar hasta una hora después de la
 * sesión; el límite es la medianoche de ese día. Si la sesión fue fuera de
 * la ciudad, las dos cuentas empiezan cuando ya regresó.
 */
export function plazoDe(g, ahora = new Date()) {
  if (!g.inicio) return null
  const llega = new Date(new Date(g.fin || g.inicio).getTime() + (g.regresoMinutos || 0) * 60000)
  const limite = new Date(llega.getFullYear(), llega.getMonth(), llega.getDate() + 1)
  const ideal = new Date(Math.min(llega.getTime() + 3600000, limite))
  if (g.estado !== 'TOMA') {
    return g.entregadaEn && new Date(g.entregadaEn) >= limite
      ? { clase: 'rojo', corto: 'Entregada fuera de plazo', largo: 'El fotógrafo la entregó después de la medianoche límite.' } : null
  }
  if (ahora < new Date(g.inicio)) return null
  const dia = llega.toLocaleDateString('es-PE', { day: 'numeric', month: 'long' })
  const hora = ideal.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })
  const viaje = g.regresoMinutos ? ` Ya cuenta ${g.regresoMinutos / 60} h de regreso.` : ''
  if (ahora <= ideal) {
    const otroDia = ideal.toDateString() !== ahora.toDateString() ? ` del ${dia}` : ''
    return { clase: 'plata', corto: `Subir hasta ${hora}${otroDia}`, largo: `Sube y entrega las fotos antes de esa hora. El límite es la medianoche del ${dia}.${viaje}` }
  }
  if (ahora < limite) return { clase: 'dorado', corto: 'Atrasada · vence a medianoche', largo: `Debían estar a las ${hora}. Entrégalas antes de la medianoche de hoy.${viaje}` }
  return { clase: 'rojo', corto: 'Plazo vencido', largo: `Debían entregarse antes de la medianoche del ${dia}. Súbelas cuanto antes: quedará marcada fuera de plazo.${viaje}` }
}

/** La sesión se llama como su fecha y hora: «Miércoles 16 de diciembre, 10:30 a. m.» */
export function nombreSesion(inicio) {
  if (!inicio) return 'Sesión sin fecha'
  const d = new Date(inicio)
  const otroAnio = d.getFullYear() !== new Date().getFullYear()
  const dia = d.toLocaleDateString('es-PE', {
    weekday: 'long', day: 'numeric', month: 'long', ...(otroAnio ? { year: 'numeric' } : {}),
  }).replace(',', '')
  const hora = d.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true })
  return `${dia[0].toUpperCase()}${dia.slice(1)}, ${hora}`
}

export const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`

/** AAAA-MM-DD de hoy en el equipo (toISOString adelanta un día por la noche). */
export const hoyLocal = () => new Date().toLocaleDateString('sv-SE')

/** GET /api/caja?fecha= → lo pendiente y lo cobrado ese día */
export const verCaja = (token, fecha) => pedir(`/api/caja?fecha=${fecha}`, { headers: conToken(token) })

/** POST /api/caja/{abrir|movimientos|cerrar} */
export const cajaAccion = (token, accion, datos) => pedir(`/api/caja/${accion}`, {
  method: 'POST', headers: conToken(token), body: JSON.stringify(datos),
})
