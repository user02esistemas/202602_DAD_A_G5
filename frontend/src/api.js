/**
 * Cliente mínimo de la API.
 * En producción nginx redirige /api al backend.
 */

import { urlApi } from './movil.js'
import { sonar } from './sonidos.js'

export async function pedir(url, opciones = {}) {
  // Los headers por llamada se MEZCLAN, no sustituyen: si no, quien añade
  // el token se queda sin `Content-Type` y el backend contesta 415.
  const { headers, ...resto } = opciones
  const respuesta = await fetch(urlApi(url), {
    ...resto,
    headers: {
      // en la subida de fotos el navegador pone el tipo con su separador
      ...(resto.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(headers || {}),
    },
  })

  const datos = await respuesta.json().catch(() => ({}))

  if (!respuesta.ok) {
    const e = new Error(datos.error || `Error ${respuesta.status}`)
    // El código HTTP viaja en el error: la agenda lo usa para distinguir
    // un CHOQUE de horario (409 → avisar y permitir confirmar) de un
    // permiso denegado o de una validación normal.
    e.status = respuesta.status
    e.datos = datos
    throw e
  }
  if ((resto.method || 'GET') === 'POST' && /^\/api\/(ventas(\/\d+\/pagos)?|galerias\/reservas|galerias\/\d+\/cobrar)$/.test(url.split('?')[0])) sonar('caja')
  return datos
}

/**
 * POST /api/auth/login → { token, nombre, email, rol, ... }
 * `usuario` admite nombre de acceso o correo electrónico.
 */
export function iniciarSesion(usuario, password, recordar = true) {
  return pedir('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ usuario, password, recordar }),
  })
}

/** GET /api/salud → comprueba que la API responde */
export function salud() {
  return pedir('/api/salud')
}

/** GET /api/auth/permisos → { rol, permisos: [...] } del usuario del token */
export function obtenerPermisos(token) {
  return pedir('/api/auth/permisos', {
    headers: { Authorization: `Bearer ${token}` },
  })
}

/* ──────────────────────────────────────────────────────────
   CLIENTES
   ────────────────────────────────────────────────────────── */
export const conToken = (token) => ({ Authorization: `Bearer ${token}` })

/** GET /api/clientes?buscar=&tipo=  (clientes.ver) */
export function listarClientes(token, { buscar = '', tipo = '' } = {}) {
  const p = new URLSearchParams()
  if (buscar) p.set('buscar', buscar)
  if (tipo) p.set('tipo', tipo)
  const q = p.toString()
  return pedir(`/api/clientes${q ? `?${q}` : ''}`, { headers: conToken(token) })
}

/** Consulta DNI/RUC desde el proxy seguro del backend. */
export function identificarCliente(token, numero) {
  return pedir(`/api/clientes/identificar?numero=${encodeURIComponent(numero)}`, { headers: conToken(token) })
}

/** GET /api/clientes/{id} */
export function verCliente(token, id) {
  return pedir(`/api/clientes/${id}`, { headers: conToken(token) })
}

/** POST /api/clientes  (clientes.gestionar) */
export function crearCliente(token, datos) {
  return pedir('/api/clientes', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/clientes/{id}  (clientes.gestionar) */
export function editarCliente(token, id, datos) {
  return pedir(`/api/clientes/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/clientes/{id}  (clientes.gestionar) */
export function eliminarCliente(token, id) {
  return pedir(`/api/clientes/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/* ──────────────────────────────────────────────────────────
   USUARIOS Y ROLES
   ──────────────────────────────────────────────────────────
   Lectura: usuarios.ver · escritura: usuarios.gestionar ·
   matriz de permisos: roles.gestionar (sólo el administrador).
   La contraseña viaja únicamente al crearla o al cambiarla: el
   servidor sólo guarda su hash.
   ────────────────────────────────────────────────────────── */

/** GET /api/usuarios?buscar=&rol= → cuentas sin contraseña */
export function listarUsuarios(token, { buscar, rol } = {}) {
  const p = new URLSearchParams()
  if (buscar) p.set('buscar', buscar)
  if (rol) p.set('rol', rol)
  const q = p.toString()
  return pedir(`/api/usuarios${q ? `?${q}` : ''}`, { headers: conToken(token) })
}

/** POST /api/usuarios  (usuarios.gestionar) — password obligatoria */
export function crearUsuario(token, datos) {
  return pedir('/api/usuarios', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/usuarios/{id}  (usuarios.gestionar) — password en blanco = no cambiar */
export function editarUsuario(token, id, datos) {
  return pedir(`/api/usuarios/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/usuarios/{id} → baja lógica: la cuenta queda desactivada */
export function eliminarUsuario(token, id) {
  return pedir(`/api/usuarios/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** GET /api/roles → [{ id, nombre, descripcion, permisos: [códigos] }] */
export function listarRoles(token) {
  return pedir('/api/roles', { headers: conToken(token) })
}

/** POST /api/roles  (roles.gestionar) — { nombre, descripcion, permisos? } */
export function crearRol(token, datos) {
  return pedir('/api/roles', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/roles/{id}  (roles.gestionar) — { nombre, descripcion } */
export function editarRol(token, id, datos) {
  return pedir(`/api/roles/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/roles/{id}  (roles.gestionar) — 400 si alguna cuenta lo usa */
export function eliminarRol(token, id) {
  return pedir(`/api/roles/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** GET /api/roles/permisos → [{ codigo, descripcion }] (catálogo entero) */
export function listarPermisos(token) {
  return pedir('/api/roles/permisos', { headers: conToken(token) })
}

/** PUT /api/roles/{id}/permisos con { permisos: [códigos] } (roles.gestionar) */
export function guardarPermisosRol(token, id, permisos) {
  return pedir(`/api/roles/${id}/permisos`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify({ permisos }),
  })
}

/* ──────────────────────────────────────────────────────────
   CATÁLOGO Y CONFIGURACIÓN  (todo con precios)
   ──────────────────────────────────────────────────────────
   Lectura y edición: configuracion.gestionar (administrador).
   Los dos cálculos:   ventas.gestionar (vendedor y administrador).
   El camarógrafo no tiene ninguno → 403 en todos.
   ────────────────────────────────────────────────────────── */

/** GET /api/catalogo → { paquetes, promociones, piezas, tamanos, productos } */
export function obtenerCatalogo(token) {
  return pedir('/api/catalogo', { headers: conToken(token) })
}
export function obtenerProductos(token) {
  return pedir('/api/productos', { headers: conToken(token) })
}
export function obtenerModuloCatalogo(token, modulo) {
  return pedir(`/api/${modulo}`, { headers: conToken(token) })
}

/** POST /api/catalogo/{coleccion}  (paquetes | promociones | piezas | productos) */
export function crearCatalogo(token, coleccion, datos) {
  const base = ['productos','servicios','paquetes'].includes(coleccion) ? `/api/${coleccion}` : `/api/catalogo/${coleccion}`
  return pedir(base, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/catalogo/{coleccion}/{id} */
export function editarCatalogo(token, coleccion, id, datos) {
  const base = ['productos','servicios','paquetes'].includes(coleccion) ? `/api/${coleccion}/${id}` : `/api/catalogo/${coleccion}/${id}`
  return pedir(base, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/catalogo/{coleccion}/{id} → baja lógica */
export function eliminarCatalogo(token, coleccion, id) {
  const base = ['productos','servicios','paquetes'].includes(coleccion) ? `/api/${coleccion}/${id}` : `/api/catalogo/${coleccion}/${id}`
  return pedir(base, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** POST /api/catalogo/tamanos · PUT /api/catalogo/tamanos/{id} (id en null = alta) */
export function guardarTamano(token, id, datos) {
  return pedir(id ? `/api/catalogo/tamanos/${id}` : '/api/catalogo/tamanos', {
    method: id ? 'PUT' : 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/catalogo/tamanos/{id} → baja lógica */
export function eliminarTamano(token, id) {
  return pedir(`/api/catalogo/tamanos/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** GET /api/catalogo/configuracion → claves generales */
export function obtenerConfiguracion(token) {
  return pedir('/api/catalogo/configuracion', { headers: conToken(token) })
}

/** PUT /api/catalogo/configuracion/{clave} con { valor } */
export function guardarConfiguracion(token, clave, valor) {
  return pedir(`/api/catalogo/configuracion/${clave}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify({ valor }),
  })
}

/** GET /api/catalogo/feriados */
export function obtenerFeriados(token) {
  return pedir('/api/catalogo/feriados', { headers: conToken(token) })
}

/** POST (fecha en null) o PUT /api/catalogo/feriados/{fecha} */
export function guardarFeriado(token, fecha, datos) {
  return pedir(fecha ? `/api/catalogo/feriados/${fecha}` : '/api/catalogo/feriados', {
    method: fecha ? 'PUT' : 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/catalogo/feriados/{fecha} */
export function eliminarFeriado(token, fecha) {
  return pedir(`/api/catalogo/feriados/${fecha}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** POST /api/catalogo/calcular { tamanio, fotos } → { total, precio, detalle } */
export function calcularImpresion(token, tamanio, fotos) {
  return pedir('/api/catalogo/calcular', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify({ tamanio, fotos: Number(fotos) }),
  })
}

/** POST /api/catalogo/promocion { fechaFirma } → { precio, meses, modelo } */
export function precioPromocion(token, fechaFirma) {
  return pedir('/api/catalogo/promocion', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify({ fechaFirma }),
  })
}

/* ──────────────────────────────────────────────────────────
   VENTAS Y COBROS
   ──────────────────────────────────────────────────────────
   Todo el módulo exige `ventas.gestionar` (vendedor y
   administrador): maneja dinero, así que sin ese permiso la API
   ni siquiera devuelve un importe.

   · la venta se guarda con su PLAN DE PAGOS (1, 2 o 3 cuotas)
   · `abonoInicial` es lo que el cliente entrega al firmar
   · `pagos` registra cualquier cobro posterior: se descuenta de
     las cuotas pendientes y actualiza el saldo
   ────────────────────────────────────────────────────────── */

/** GET /api/ventas?buscar=&estado= → lista con total, cobrado y saldo */
export function listarVentas(token, { buscar = '', estado = '' } = {}) {
  const p = new URLSearchParams()
  if (buscar) p.set('buscar', buscar)
  if (estado) p.set('estado', estado)
  const q = p.toString()
  return pedir(`/api/ventas${q ? `?${q}` : ''}`, { headers: conToken(token) })
}

/** GET /api/ventas/{id} → una venta con su plan de cuotas */
export function verVenta(token, id) {
  return pedir(`/api/ventas/${id}`, { headers: conToken(token) })
}

/** POST /api/ventas → alta de la venta + sus cuotas */
export function crearVenta(token, datos) {
  return pedir('/api/ventas', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** POST /api/ventas/{id}/pagos → cobro libre (total o parcial) */
export function cobrarVenta(token, id, datos) {
  return pedir(`/api/ventas/${id}/pagos`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/ventas/{id} → sólo si todavía no se ha cobrado nada */
export function eliminarVenta(token, id) {
  return pedir(`/api/ventas/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** POST /api/ventas/{id}/anular → la venta queda en gris con su motivo */
export function anularVenta(token, id, motivo) {
  return pedir(`/api/ventas/${id}/anular`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify({ motivo }),
  })
}

/** POST /api/ventas/{id}/reprogramar → { motivo, detalle, sesiones } (aplica la penalidad si toca) */
export function reprogramarVenta(token, id, datos) {
  return pedir(`/api/ventas/${id}/reprogramar`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

export function reprogramacionesVenta(token, id) {
  return pedir(`/api/ventas/${id}/reprogramaciones`, { headers: conToken(token) })
}

/** GET /api/ventas/horas-adicionales → [{ horas, precio }] */
export function horasAdicionales(token) {
  return pedir('/api/ventas/horas-adicionales', { headers: conToken(token) })
}

/** GET /api/inicio/pendientes → lo que le falta hacer al usuario, con su botón */
export function pendientesInicio(token) {
  return pedir('/api/inicio/pendientes', { headers: conToken(token) })
}

/** GET /api/inicio/resumen → cifras de hoy y lo que ya se hizo (ventas y cobros) */
export function resumenInicio(token) {
  return pedir('/api/inicio/resumen', { headers: conToken(token) })
}

/** GET /api/agenda → sesiones por día con venta, cliente, fotógrafo, lugar y paquete */
export function agendaLista(token, desde, hasta) {
  return pedir(`/api/agenda?desde=${desde}&hasta=${hasta}`, { headers: conToken(token) })
}

/* Lugares de exterior frecuentes (al vender) */
export function listarLugares(token) {
  return pedir('/api/lugares', { headers: conToken(token) })
}

export function agregarLugar(token, lugar) {
  return pedir('/api/lugares', { method: 'POST', headers: conToken(token), body: JSON.stringify(lugar) })
}

/* Edición: agenda del editor y asignación (administrador) */
export function cronogramaEdicion(token, desde, hasta) {
  return pedir(`/api/edicion/cronograma?desde=${desde}&hasta=${hasta}`, { headers: conToken(token) })
}

export function agendaEdicion(token, desde, hasta) {
  return pedir(`/api/edicion?desde=${desde}&hasta=${hasta}`, { headers: conToken(token) })
}

export function editoresActivos(token) {
  return pedir('/api/edicion/editores', { headers: conToken(token) })
}

export function asignarEditor(token, sesionId, editorId) {
  return pedir(`/api/galerias/${sesionId}/editor`, { method: 'PUT', headers: conToken(token), body: JSON.stringify({ editorId }) })
}

/* Trabajos del editor y revisión del vendedor */
export const listarEncargos = (token) => pedir('/api/encargos', { headers: conToken(token) })
export const resumenEncargos = (token) => pedir('/api/encargos/resumen', { headers: conToken(token) })
export const verEncargo = (token, id) => pedir(`/api/encargos/${id}`, { headers: conToken(token) })
export const terminarEncargo = (token, id) => pedir(`/api/encargos/${id}/terminar`, { method: 'POST', headers: conToken(token) })
export const guardarProduccion = (token, id, datos) =>
  pedir(`/api/encargos/${id}/produccion`, { method: 'PUT', headers: conToken(token), body: JSON.stringify(datos) })
export const responderCorreccion = (token, cid, datos) =>
  pedir(`/api/encargos/correcciones/${cid}`, { method: 'PUT', headers: conToken(token), body: JSON.stringify(datos) })
export const pedirCorreccion = (token, id, datos) =>
  pedir(`/api/encargos/${id}/correccion`, { method: 'POST', headers: conToken(token), body: JSON.stringify(datos) })
export const aprobarEncargo = (token, id) => pedir(`/api/encargos/${id}/aprobar`, { method: 'POST', headers: conToken(token) })

/* Mi agenda del fotógrafo y asistencia */
export function miAgenda(token, desde, hasta) {
  return pedir(`/api/mi-agenda?desde=${desde}&hasta=${hasta}`, { headers: conToken(token) })
}

export function sesionAgenda(token, id) {
  return pedir(`/api/mi-agenda/${id}`, { headers: conToken(token) })
}

export function registrarAsistencia(token, id, asistencia, observacion) {
  return pedir(`/api/mi-agenda/${id}/asistencia`, {
    method: 'PUT', headers: conToken(token), body: JSON.stringify({ asistencia, observacion }),
  })
}

export function marcarRealizada(token, id) {
  return pedir(`/api/mi-agenda/${id}/realizada`, { method: 'POST', headers: conToken(token) })
}

/* ¿Olvidaste tu contraseña? (sin token) */
export function canalesRecuperar() {
  return pedir('/api/auth/recuperar/canales')
}

export function pedirCodigoRecuperar(usuario, canal) {
  return pedir('/api/auth/recuperar/codigo', { method: 'POST', body: JSON.stringify({ usuario, canal }) })
}

export function cambiarClaveRecuperar(usuario, codigo, nueva) {
  return pedir('/api/auth/recuperar/cambiar', { method: 'POST', body: JSON.stringify({ usuario, codigo, nueva }) })
}

/* ──────────────────────────────────────────────────────────
   TRABAJOS (contratos, líneas y cobro)
   ──────────────────────────────────────────────────────────
   Lectura:  fotos.ver               (también camarógrafo y cliente)
   Escritura: ventas.gestionar       (vendedor y administrador)
   Cobros:   pedidos.gestionar
   IMPORTANTE: sin `ventas.gestionar` la API devuelve TrabajoResumenDTO,
   o sea UN JSON SIN NINGÚN MONTO. La vista no oculta nada: el dinero
   simplemente no llega.
   ────────────────────────────────────────────────────────── */

/** GET /api/trabajos/catalogo → catálogo mínimo (ventas.gestionar) */
export function catalogoTrabajos(token) {
  return pedir('/api/trabajos/catalogo', { headers: conToken(token) })
}

/** GET /api/trabajos?buscar=&estado= */
export function listarTrabajos(token, { buscar = '', estado = '' } = {}) {
  const p = new URLSearchParams()
  if (buscar) p.set('buscar', buscar)
  if (estado) p.set('estado', estado)
  const q = p.toString()
  return pedir(`/api/trabajos${q ? `?${q}` : ''}`, { headers: conToken(token) })
}

/** GET /api/trabajos/{id} */
export function verTrabajo(token, id) {
  return pedir(`/api/trabajos/${id}`, { headers: conToken(token) })
}

/** POST /api/trabajos  (ventas.gestionar) */
export function crearTrabajo(token, datos) {
  return pedir('/api/trabajos', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/trabajos/{id}  (ventas.gestionar) */
export function editarTrabajo(token, id, datos) {
  return pedir(`/api/trabajos/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/trabajos/{id} → sólo si está en borrador */
export function eliminarTrabajo(token, id) {
  return pedir(`/api/trabajos/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** POST /api/trabajos/{id}/lineas  (ventas.gestionar) */
export function agregarLinea(token, id, datos) {
  return pedir(`/api/trabajos/${id}/lineas`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/trabajos/{id}/lineas/{lineaId} */
export function eliminarLinea(token, id, lineaId) {
  return pedir(`/api/trabajos/${id}/lineas/${lineaId}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** POST /api/trabajos/{id}/cobros  (pedidos.gestionar) */
export function agregarCobro(token, id, datos) {
  return pedir(`/api/trabajos/${id}/cobros`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/trabajos/{id}/cobros/{cobroId} */
export function eliminarCobro(token, id, cobroId) {
  return pedir(`/api/trabajos/${id}/cobros/${cobroId}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/* ──────────────────────────────────────────────────────────
   CRONOGRAMA — sesiones (la agenda del estudio)
   ──────────────────────────────────────────────────────────
   Lectura:  sesiones.ver         (todos los roles, incluido el camarógrafo)
   Escritura: sesiones.gestionar  (vendedor y administrador; el camarógrafo
             no tiene → 409/403 y la vista no le enseña el formulario)
   El rol cliente sólo recibe SUS sesiones: el corte lo hace el servidor.
   Las sesiones nacidas de una venta traen `venta_id`: el módulo de
   Ventas programa y reprograma fechas en esta MISMA agenda.
   ────────────────────────────────────────────────────────── */

/** GET /api/sesiones?desde=&hasta=&estado=&cliente= */
export function listarSesiones(token, { desde = '', hasta = '', estado = '', cliente = '' } = {}) {
  const p = new URLSearchParams()
  if (desde) p.set('desde', desde)
  if (hasta) p.set('hasta', hasta)
  if (estado) p.set('estado', estado)
  if (cliente) p.set('cliente', cliente)
  const q = p.toString()
  return pedir(`/api/sesiones${q ? `?${q}` : ''}`, { headers: conToken(token) })
}

/** GET /api/sesiones/{id} */
export function verSesion(token, id) {
  return pedir(`/api/sesiones/${id}`, { headers: conToken(token) })
}

/**
 * GET /api/sesiones/pendientes → «Ver sesiones»: lo pendiente con los
 * clientes. Las que no tienen fecha (vendidas y aún sin día) salen
 * PRIMERO; después las PENDIENTE/CONFIRMADA con su día.
 */
export function sesionesPendientes(token) {
  return pedir('/api/sesiones/pendientes', { headers: conToken(token) })
}

/**
 * PUT /api/sesiones/{id}/horario con { fecha, inicio, fin } → cambia sólo
 * la fecha y las horas (sesiones.gestionar). Programa también las que
 * llegaron sin fecha: en cuanto se guarda, salen en el calendario.
 */
export function cambiarHorarioSesion(token, id, datos) {
  return pedir(`/api/sesiones/${id}/horario`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** GET /api/sesiones/personal → quién puede atender una sesión (sesiones.gestionar) */
export function personalSesiones(token) {
  return pedir('/api/sesiones/personal', { headers: conToken(token) })
}

/**
 * GET /api/sesiones/feriados → [{ fecha, tipo, nombre, nota }] (sesiones.ver).
 * El calendario los pinta de ROJO en la celda del día: feriado > domingo
 * > sábado.
 */
export function feriadosSesiones(token) {
  return pedir('/api/sesiones/feriados', { headers: conToken(token) })
}

/**
 * GET /api/sesiones/duracion?clienteId=&personas=&destino=&inicio=
 * → { fin, minutos } — hora de fin SUGERIDA (sesiones.gestionar):
 *   base 60 min en estudio · 45 por videollamada
 *   + 15 min por cada persona adicional
 * Sólo una propuesta; el usuario puede cambiarla.
 */
export function sugerirFin(token, { clienteId = '', personas = '', destino = '', inicio = '' } = {}) {
  const p = new URLSearchParams()
  if (clienteId) p.set('clienteId', clienteId)
  if (personas) p.set('personas', personas)
  if (destino) p.set('destino', destino)
  if (inicio) p.set('inicio', inicio)
  return pedir(`/api/sesiones/duracion?${p}`, { headers: conToken(token) })
}

/** POST /api/sesiones  (sesiones.gestionar) */
export function crearSesion(token, datos) {
  return pedir('/api/sesiones', {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/sesiones/{id}  (sesiones.gestionar) */
export function editarSesion(token, id, datos) {
  return pedir(`/api/sesiones/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** DELETE /api/sesiones/{id} → sólo si aún no se ha realizado */
export function eliminarSesion(token, id) {
  return pedir(`/api/sesiones/${id}`, {
    method: 'DELETE',
    headers: conToken(token),
  })
}

/** PUT /api/sesiones/{id}/estado con { estado } */
export function cambiarEstadoSesion(token, id, estado) {
  return pedir(`/api/sesiones/${id}/estado`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify({ estado }),
  })
}

/** POST /api/sesiones/{id}/reprogramar → 201 con la sesión nueva (origen_id incluido) */
export function reprogramarSesion(token, id, datos) {
  return pedir(`/api/sesiones/${id}/reprogramar`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/* ──────────────────────────────────────────────────────────
   SESIONES DE VENTA — fechas programadas al vender
   ──────────────────────────────────────────────────────────
   GET  /api/ventas/{id}/sesiones   fechas de esa venta
   PUT  /api/ventas/sesiones/{id}   cambia fecha u hora
   Escriben en `sesiones`, la misma agenda que usa el Cronograma.
   ────────────────────────────────────────────────────────── */

/** GET /api/ventas/{id}/sesiones → [{ id, servicio, fecha, inicio, fin, estado }] */
export function sesionesDeVenta(token, id) {
  return pedir(`/api/ventas/${id}/sesiones`, { headers: conToken(token) })
}

/** POST /api/ventas/{id}/sesiones con { servicio?, fecha, inicio, fin } */
export function programarSesionVenta(token, id, datos) {
  return pedir(`/api/ventas/${id}/sesiones`, {
    method: 'POST',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}

/** PUT /api/ventas/sesiones/{id} con { servicio?, fecha, inicio, fin } */
export function reprogramarSesionVenta(token, id, datos) {
  return pedir(`/api/ventas/sesiones/${id}`, {
    method: 'PUT',
    headers: conToken(token),
    body: JSON.stringify(datos),
  })
}


/* ──────────────────────────────────────────────────────────
   REPORTES — ventas, sesiones atendidas y estadísticas
   ──────────────────────────────────────────────────────────
   Lectura: reportes.ver (administrador y vendedor).
   `desde` es inclusiva y `hasta` EXCLUSIVA, así que quien llama
   manda el día siguiente al último del periodo.
   ────────────────────────────────────────────────────────── */

/** GET /api/reportes/resumen?desde=&hasta= → cifras grandes del periodo */
export function reporteResumen(token, { desde, hasta } = {}) {
  return pedir(`/api/reportes/resumen?${consulta({ desde, hasta })}`, {
    headers: conToken(token),
  })
}

/** GET /api/reportes/ventas?desde=&hasta= → serie mensual y repartos */
export function reporteVentas(token, { desde, hasta } = {}) {
  return pedir(`/api/reportes/ventas?${consulta({ desde, hasta })}`, {
    headers: conToken(token),
  })
}

/** GET /api/reportes/sesiones?desde=&hasta= → estados, destinos y días */
export function reporteSesiones(token, { desde, hasta } = {}) {
  return pedir(`/api/reportes/sesiones?${consulta({ desde, hasta })}`, {
    headers: conToken(token),
  })
}

/** [{ desde, hasta }] → "desde=…&hasta=…" sólo con lo que viene informado. */
function consulta(valores) {
  const p = new URLSearchParams()
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor) p.set(clave, valor)
  }
  return p.toString()
}