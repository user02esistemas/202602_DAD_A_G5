import { CAMPO_CELULAR, soloCelular } from '../celular.js'
import { useEffect, useState } from 'react'
import { identificarCliente, listarClientes } from '../api.js'
import Aviso from './Aviso.jsx'
import Icono from './Icono.jsx'

export const CLIENTE_VACIO = { elegido: null, nombre: '', telefono: '', email: '', documentoNumero: '' }

/** Lo que espera la API: el cliente que ya existe o los datos del nuevo. */
export const datosCliente = (v) => (v.elegido ? { clienteId: v.elegido.id } : {
  cliente: {
    nombre: v.nombre.trim(),
    telefono: v.telefono.trim(),
    email: v.email.trim(),
    documentoNumero: v.documentoNumero.trim() || null,
  },
})

/** Busca por DNI o RUC (primero en los clientes, luego en RENIEC o SUNAT) o escribe el nombre: si ya es cliente se elige; si no, se completan sus datos. */
export default function ElegirCliente({ token, valor, onChange }) {
  const [parecidos, setParecidos] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [fallo, setFallo] = useState('')
  const { elegido, nombre } = valor
  const set = (campo) => (e) => onChange({ ...valor, [campo]: e.target.value })

  useEffect(() => {
    const texto = nombre.trim()
    if (elegido || texto.length < 2) { setParecidos([]); return undefined }
    let vivo = true
    const t = setTimeout(() => {
      listarClientes(token, { buscar: texto }).then((d) => vivo && setParecidos(d.slice(0, 5))).catch(() => {})
    }, 250)
    return () => { vivo = false; clearTimeout(t) }
  }, [token, nombre, elegido])

  const buscar = async () => {
    const numero = valor.documentoNumero.replace(/\D/g, '')
    if (numero.length !== 8 && numero.length !== 11) {
      setFallo('Escribe un DNI de 8 dígitos o un RUC de 11 dígitos')
      return
    }
    setBuscando(true)
    try {
      const d = await identificarCliente(token, numero)
      onChange(d.origen === 'LOCAL'
        ? { ...CLIENTE_VACIO, elegido: d }
        : { ...valor, documentoNumero: d.documentoNumero, nombre: d.nombre })
    } catch (e) {
      setFallo(e.message)
    } finally {
      setBuscando(false)
    }
  }

  if (elegido) {
    return (
      <p className="cliente-elegido">
        <strong>{elegido.nombre}</strong>{elegido.telefono}
        <button type="button" className="enlace" onClick={() => onChange(CLIENTE_VACIO)}>Cambiar</button>
      </p>
    )
  }
  return (
    <>
      <label className="campo">
        <span>DNI o RUC</span>
        <div className="campo-busqueda-documento">
          <input inputMode="numeric" pattern="\d{8}|\d{11}" title="8 dígitos si es DNI, 11 si es RUC" placeholder="Escribe el número"
            value={valor.documentoNumero} onChange={set('documentoNumero')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar() } }} />
          <button type="button" className="boton boton-buscar-documento" aria-label="Buscar documento" title="Buscar documento"
            disabled={buscando} onClick={buscar}><Icono nombre="buscar" tamano={18} /></button>
        </div>
      </label>
      <Aviso texto={fallo} onCerrar={() => setFallo('')} />
      <label className="campo">
        <span>Nombre del cliente *</span>
        <input required maxLength={150} autoComplete="off" value={nombre} onChange={set('nombre')} />
      </label>
      {parecidos.length > 0 && (
        <div className="parecidos">
          <small>¿Ya es cliente?</small>
          {parecidos.map((c) => (
            <button type="button" key={c.id} onClick={() => onChange({ ...CLIENTE_VACIO, elegido: c })}>
              {c.nombre}<small>{c.documentoNumero || c.telefono || ''}</small>
            </button>
          ))}
        </div>
      )}
      <div className="formulario-rejilla">
        <label className="campo">
          <span>WhatsApp *</span>
          <input {...CAMPO_CELULAR} required value={valor.telefono}
            onChange={(e) => onChange({ ...valor, telefono: soloCelular(e.target.value) })} />
        </label>
        <label className="campo">
          <span>Correo *</span>
          <input type="email" required maxLength={150} value={valor.email} onChange={set('email')} />
        </label>
      </div>
    </>
  )
}
