import { useEffect, useState } from 'react'
import { conToken, pedir } from '../api.js'

/** Yape y Plin piden la captura siempre: no se puede quitar en Configuración. */
export const CAPTURA_FIJA = ['YAPE', 'PLIN']

const EFECTIVO = { codigo: 'EFECTIVO', nombre: 'Efectivo', pideComprobante: false, activo: true }

export const listarMetodos = (token) => pedir('/api/metodos-pago', { headers: conToken(token) })

/** Los tipos de pago que el administrador definió en Configuración. */
export function useMetodos(token) {
  const [lista, setLista] = useState([EFECTIVO])
  useEffect(() => {
    let vivo = true
    listarMetodos(token).then((d) => vivo && setLista(d)).catch(() => {})
    return () => { vivo = false }
  }, [token])
  const buscar = (codigo) => lista.find((m) => m.codigo === codigo)
  return {
    activos: lista.filter((m) => m.activo),
    nombre: (codigo) => buscar(codigo)?.nombre || codigo,
    pide: (codigo) => CAPTURA_FIJA.includes(codigo) || Boolean(buscar(codigo)?.pideComprobante),
  }
}

export function SelectorMetodo({ metodos, ...resto }) {
  return (
    <select className="selector" {...resto}>
      {metodos.activos.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
    </select>
  )
}

/** Qué foto se pide según el tipo de pago: la boleta en efectivo, la captura en Yape o transferencia. */
export function textosComprobante(codigo) {
  return codigo === 'EFECTIVO'
    ? { titulo: 'Foto de la boleta *', ayuda: 'Foto de la boleta que se entregó al cliente.' }
    : CAPTURA_FIJA.includes(codigo)
      ? { titulo: `Captura del ${codigo === 'YAPE' ? 'Yape' : 'Plin'} *`, ayuda: 'Obligatoria: la captura donde se vea el monto, la fecha y el número de operación.' }
      : { titulo: 'Foto de la evidencia del pago *', ayuda: 'Captura de la transferencia, donde se vea el monto y la fecha.' }
}
