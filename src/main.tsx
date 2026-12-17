/*
 * main.tsx — Punto de entrada: monta la aplicación React y carga los estilos globales (Tailwind).
 * Módulo: app.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { aplicarTamanoTextoGuardado } from './features/access-real/operacion/marco/accesibilidad'
import { escucharFallosDeLaPwa } from './features/access-real/telemetria'
import { aplicarPreferencias } from './i18n/preferencias'
import './styles/app.css'

/** Momento de la última recarga por un archivo de la app que ya no existe (evita un ciclo de recargas). */
const RECARGA_POR_VERSION = 'cuidared.recarga-por-version'
const ESPERA_ENTRE_RECARGAS = 60_000

/**
 * Tras publicar una versión, el Service Worker nuevo toma el control y borra los archivos de la anterior: si esta pestaña
 * pide después uno de ellos (una pantalla o el generador de PDF y Excel, que se cargan al usarse), Vite emite
 * `vite:preloadError`. Se recarga una vez para abrir la versión nueva; si vuelve a fallar enseguida, no se recarga otra vez
 * y la pantalla muestra su propio error. No se llama a `preventDefault()`: el error sigue llegando a quien pidió el archivo.
 */
function recargarAlCambiarDeVersion() {
  window.addEventListener('vite:preloadError', () => {
    try {
      const anterior = Number(sessionStorage.getItem(RECARGA_POR_VERSION) ?? 0)
      if (Date.now() - anterior < ESPERA_ENTRE_RECARGAS) return
      sessionStorage.setItem(RECARGA_POR_VERSION, String(Date.now()))
    } catch {
      return // Sin sessionStorage no hay forma de evitar el ciclo: mejor no recargar.
    }
    window.location.reload()
  })
}

recargarAlCambiarDeVersion()
escucharFallosDeLaPwa()
// «Tamaño del texto» (Accesibilidad) se recuerda en este dispositivo y se aplica antes de pintar la primera pantalla.
aplicarTamanoTextoGuardado()
aplicarPreferencias()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
