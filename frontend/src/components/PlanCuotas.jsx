import Icono from './Icono.jsx'
import { MOMENTOS, repartir } from '../planPagos.js'

const cuota = (porcentaje, cuando, dias = 30) => ({ porcentaje, cuando, dias })
const MODELOS = [
  ['Se elige al vender', () => []],
  ['Pago único', () => [cuota(100, 'RESERVA')]],
  ['2 mitades', () => [cuota(50, 'RESERVA'), cuota(50, 'ENTREGA')]],
  ['3 cuotas', () => [cuota(40, 'RESERVA'), cuota(30, 'SESION'), cuota(30, 'ENTREGA')]],
]

/** Cuotas del paquete: se parte de un modelo y se cambia lo que haga falta. */
export default function PlanCuotas({ plan, precio, onChange }) {
  const montos = repartir(precio, plan)
  const suma = plan.reduce((n, c) => n + Math.round((Number(c.porcentaje) || 0) * 100), 0) / 100
  const cambiar = (i, campo, valor) => onChange(plan.map((c, j) => (j === i ? { ...c, [campo]: valor } : c)))
  return (
    <div className="plan-cuotas">
      <div className="filtro-fotos" role="group" aria-label="Modelo de cuotas">
        {MODELOS.map(([nombre, crear]) => (
          <button type="button" key={nombre} aria-pressed={plan.length === crear().length && plan.length < 4} onClick={() => onChange(crear())}>{nombre}</button>
        ))}
      </div>
      {!plan.length && <p className="campo-ayuda">El vendedor elige las cuotas en cada venta.</p>}
      {plan.map((c, i) => (
        <div className="plan-cuota" key={i}>
          <strong>Cuota {i + 1}</strong>
          <label><input type="number" min="0.01" max="100" step="0.01" value={c.porcentaje} aria-label={`Porcentaje de la cuota ${i + 1}`}
            onChange={(e) => cambiar(i, 'porcentaje', e.target.value)} /> %</label>
          <span className="plan-monto">S/ {montos[i].toFixed(2)}</span>
          {i === 0 ? <span>{MOMENTOS.RESERVA}</span> : (
            <select className="selector" value={c.cuando} aria-label={`Cuándo se paga la cuota ${i + 1}`} onChange={(e) => cambiar(i, 'cuando', e.target.value)}>
              {Object.entries(MOMENTOS).filter(([k]) => k !== 'RESERVA').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          )}
          {c.cuando === 'DIAS' && (
            <label><input type="number" min="1" max="730" step="1" value={c.dias} aria-label={`Días de la cuota ${i + 1}`}
              onChange={(e) => cambiar(i, 'dias', e.target.value)} /> días</label>
          )}
          {i > 0 && (
            <button type="button" className="enlace peligro" aria-label={`Quitar la cuota ${i + 1}`} title="Quitar" onClick={() => onChange(plan.filter((_, j) => j !== i))}>
              <Icono nombre="eliminar" tamano={17} />
            </button>
          )}
        </div>
      ))}
      {plan.length > 0 && (
        <div className="plan-pie">
          <button type="button" className="boton boton-secundario" disabled={plan.length >= 12}
            onClick={() => onChange([...plan, cuota(Math.max(0, Math.round((100 - suma) * 100) / 100) || '', 'DIAS')])}>Añadir cuota</button>
          <strong className={suma === 100 ? 'pagado' : 'deuda'}>Suma {suma} %</strong>
        </div>
      )}
    </div>
  )
}
