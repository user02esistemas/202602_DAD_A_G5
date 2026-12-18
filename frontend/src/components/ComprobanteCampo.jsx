import Icono from './Icono.jsx'

/**
 * El comprobante se manda en base64 dentro del JSON (mismo camino que
 * las imágenes del catálogo). Antes de enviarlo lo reducimos en el
 * navegador — ancho máximo 1200 px y JPEG — para que una foto de
 * celular (5 MB) quede en ~150 KB y no sature la base de datos.
 */
const comprimirFoto = (archivo, anchoMax = 1200, calidad = 0.72) =>
  new Promise((resolve, reject) => {
    const lector = new FileReader()
    lector.onerror = () => reject(new Error('No se pudo leer la imagen'))
    lector.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('El archivo no es una imagen válida'))
      img.onload = () => {
        const escala = Math.min(1, anchoMax / (img.width || anchoMax))
        const lienzo = document.createElement('canvas')
        lienzo.width = Math.max(1, Math.round(img.width * escala))
        lienzo.height = Math.max(1, Math.round(img.height * escala))
        lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height)
        resolve(lienzo.toDataURL('image/jpeg', calidad))
      }
      img.src = String(lector.result)
    }
    lector.readAsDataURL(archivo)
  })

/**
 * Campo «subir comprobante» compartido por el alta de venta y por el
 * modal Cobrar: un recuadro para elegir la foto y, ya elegida, su vista
 * previa con «Cambiar» y «Quitar».
 */
export default function ComprobanteCampo({
  comprobante, onChange, onFallo, titulo = 'Foto del comprobante *',
  ayuda = 'Captura o foto del comprobante de pago.',
}) {
  const subir = async (e) => {
    const archivo = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!archivo) return
    if (!/^image\//.test(archivo.type)) { onFallo('El archivo debe ser una imagen (JPG, PNG o HEIC).'); return }
    try {
      onFallo('')
      onChange(await comprimirFoto(archivo))
    } catch (err) {
      onFallo(err.message)
    }
  }
  return (
    <div className="campo comprobante-campo">
      <span>{titulo}</span>
      {comprobante ? (
        <div className="foto-caja con-foto">
          <img src={comprobante} alt="Foto subida" />
          <div className="foto-caja-texto">
            <strong><Icono nombre="check" tamano={18} /> Foto lista</strong>
            <div className="foto-caja-botones">
              <label className="boton boton-secundario boton-chico">Cambiar
                <input className="foto-caja-archivo" type="file" accept="image/*" onChange={subir} /></label>
              <button type="button" className="boton boton-secundario boton-chico" onClick={() => onChange('')}>Quitar</button>
            </div>
          </div>
        </div>
      ) : (
        <label className="foto-caja">
          <input className="foto-caja-archivo" type="file" accept="image/*" aria-label={titulo} onChange={subir} />
          <span className="foto-caja-icono"><Icono nombre="sesiones" tamano={22} /></span>
          <span className="foto-caja-texto"><strong>Subir foto</strong><small>{ayuda}</small></span>
        </label>
      )}
    </div>
  )
}
