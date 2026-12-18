import { Component, useEffect, useState } from 'react'
import { mostrarCarga } from './components/PantallaCarga.jsx'
import Header from './components/Header.jsx'
import Home from './pages/Home.jsx'
import Login from './pages/Login.jsx'
import Panel from './pages/Panel.jsx'
import Pie from './components/Pie.jsx'
import {
  aplicarGuardDeRutas,
  borrarSesion,
  leerRuta,
  leerSesion,
} from './rutas.js'
import { enApp } from './movil.js'

/**
 * Pantallas (hash): (vacío) portal · #acceso login · #panel/<id> ERP.
 *
 * El guard de rutas (rutas.js) ya corrigió la URL antes del primer render,
 * así que la pantalla pública sólo se pinta cuando NO hay sesión.
 */
class ErrorBoundary extends Component {
  state = { error: null, info: '' }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { this.setState({ error, info: info?.componentStack || error?.stack || '' }); console.error(error, info) }
  render() { return this.state.error ? <div style={{ padding: 32, color: '#b42318', fontFamily: 'system-ui' }}><h2>Error al cargar el panel</h2><pre>{this.state.error.stack || this.state.error.message}</pre><pre>{this.state.info}</pre></div> : this.props.children }
}

export default function App() {
  const [ruta, setRuta] = useState(leerRuta)
  const [sesion, setSesion] = useState(leerSesion)

  const ir = (pagina, seccion = 'inicio') => setRuta({ pagina, seccion })

  /**
   * Scroll suave a una sección del portal.
   *
   * NO se toca location.hash: el router es por hash y un «#sección»
   * entraría en conflicto con el guard de rutas. Si se está en la
   * pantalla de acceso, antes se vuelve al portal y sólo después se
   * hace el salto (hay que esperar a que React pinte las secciones).
   */
  const navegarA = (id) => {
    const saltar = () => {
      const destino = document.getElementById(id)
      if (destino) destino.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    if (efectiva === 'inicio') {
      saltar()
    } else {
      setRuta({ pagina: 'inicio', seccion: 'inicio' })
      window.setTimeout(saltar, 90)
    }
  }

  // navegación con el hash (atrás / adelante)
  useEffect(() => {
    const alCambiar = () => {
      aplicarGuardDeRutas()          // sin sesión no hay panel, con sesión no hay portal
      setRuta(leerRuta())
      setSesion(leerSesion())
    }
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  // «atrás» desde la caché del navegador: se revalida sesión y ruta
  useEffect(() => {
    const alVolver = (e) => {
      if (!e.persisted) return
      aplicarGuardDeRutas()
      setSesion(leerSesion())
      setRuta(leerRuta())
    }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  // sesión en localStorage
  useEffect(() => {
    if (sesion) localStorage.setItem('fotoarte_sesion', JSON.stringify(sesion))
    else borrarSesion()
  }, [sesion])

  // con sesión sólo existe el panel; sin sesión sólo el portal y el acceso
  let efectiva = ruta.pagina
  if (sesion && ruta.pagina !== 'panel') efectiva = 'panel'
  if (!sesion && ruta.pagina === 'panel') efectiva = 'login'

  // mantener la URL en sincronía con la pantalla visible
  useEffect(() => {
    const hash =
      efectiva === 'login' ? '#acceso'
      : efectiva === 'panel' ? `#panel/${ruta.seccion}${ruta.detalle ? `/${ruta.detalle}` : ''}`
      : ''
    if (window.location.hash !== hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search + hash)
    }
  }, [efectiva, ruta.seccion, ruta.detalle])

  // el panel fija la página: sólo ruedan el menú y el visor, nunca el body
  useEffect(() => {
    const bloqueado = efectiva === 'panel'
    document.body.classList.toggle('sin-scroll', bloqueado)
    return () => document.body.classList.remove('sin-scroll')
  }, [efectiva])

  // El acceso no es un ancla. Evita que una recarga o una navegación desde
  // otra sección restaure el scroll antiguo y produzca un salto visual.
  useEffect(() => {
    if (efectiva !== 'login') return undefined
    const anterior = history.scrollRestoration
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    return () => { history.scrollRestoration = anterior }
  }, [efectiva])

  const entrar = (datos) => {
    mostrarCarga()
    setSesion(datos)
    setRuta({ pagina: 'panel', seccion: 'inicio' })
  }

  // destruye la sesión y vuelve al portal público
  const salir = () => {
    borrarSesion()
    setSesion(null)
    setRuta({ pagina: enApp() ? 'login' : 'inicio', seccion: 'inicio' })
  }

  return (
    <ErrorBoundary>
    <div className={efectiva === 'panel' ? 'app app-panel' : 'app'}>
      {efectiva !== 'panel' && !enApp() && (
        <Header
          enPortal={efectiva === 'inicio'}
          onEntrar={() => ir('login')}
          onNavegar={navegarA}
        />
      )}

      <main className="contenido">
        {efectiva === 'login' ? (
          <Login onEntrado={entrar} onVolver={() => ir('inicio')} />
        ) : efectiva === 'panel' ? (
          <Panel
            sesion={sesion}
            seccion={ruta.seccion}
            detalle={ruta.detalle}
            onSeccion={(id) => ir('panel', id)}
            onSalir={salir}
            onSesion={setSesion}
          />
        ) : (
          <Home onNavegar={navegarA} />
        )}
      </main>

      {/* El pie del portal lo pinta Home, DENTRO de #sobre-nosotros, para
          que entre en el cálculo de pantalla completa (sección + pie ≥ lo
          que queda bajo la cabecera). Aquí sólo queda el de la pantalla de
          acceso, que no tiene secciones. El ERP (.app-panel) sigue sin pie. */}
      {efectiva === 'login' && !enApp() && <Pie />}
    </div>
    </ErrorBoundary>
  )
}
