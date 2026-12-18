import { vigilarCampos } from './components/Aviso.jsx'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { aplicarGuardDeRutas, fijarHash } from './rutas.js'
import App from './App.jsx'
import PantallaCarga from './components/PantallaCarga.jsx'
import { enApp, etiquetarTablas } from './movil.js'
import { vigilarVersion } from './version.js'
import './styles.css'

// Guard de rutas: decide la pantalla ANTES del primer render, para que con
// sesión vigente no se llegue a pintar (ni parpadear) el portal público.
// la app abre en el acceso, no en el portal público
document.documentElement.classList.toggle('en-app', enApp())
if (enApp() && !window.location.hash) fijarHash('#acceso')
aplicarGuardDeRutas()

// El navegador puede restaurar el scroll anterior antes de que React pinte.
// El login es una pantalla completa, no un ancla: siempre comienza arriba.
if (window.location.hash === '#acceso') {
  history.scrollRestoration = 'manual'
  window.scrollTo(0, 0)
}

vigilarCampos()
vigilarVersion()
etiquetarTablas(document.getElementById('root'))

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PantallaCarga />
    <App />
  </React.StrictMode>,
)
