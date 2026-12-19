/*
 * RestauracionScroll.tsx — Posición de la página al cambiar de ruta en las pantallas públicas.
 * Módulo: auth. © 2026 Equipo CuidaRed – INTEC.
 *
 *  - Ruta nueva: arriba del todo (una SPA conserva el scroll de la pantalla anterior si no se hace nada).
 *  - Ruta nueva con `#ancla`: se muestra esa sección.
 *  - Volver atrás o adelante: se recupera la posición que tenía esa pantalla.
 *  - Mismo camino con otro `#ancla` o con la consulta cambiada: no se toca (la pantalla se desplaza sola).
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

interface Props {
  /** Rutas que gestionan su propio scroll (por ejemplo, el portal de operación). */
  omitir?: (pathname: string) => boolean
}

function anclaDe(hash: string) {
  if (hash.length < 2) return null
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)))
  } catch {
    return null
  }
}

export function RestauracionScroll({ omitir }: Props) {
  const { key, pathname, hash } = useLocation()
  const tipo = useNavigationType()
  const posiciones = useRef(new Map<string, number>())
  const claveActual = useRef(key)
  const caminoAnterior = useRef<string | undefined>(undefined)

  // Con "manual" el navegador no compite con esta restauración al volver atrás.
  useEffect(() => {
    const anterior = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    const guardar = () => posiciones.current.set(claveActual.current, window.scrollY)
    window.addEventListener('scroll', guardar, { passive: true })
    return () => {
      window.removeEventListener('scroll', guardar)
      window.history.scrollRestoration = anterior
    }
  }, [])

  useLayoutEffect(() => {
    claveActual.current = key
    const primera = caminoAnterior.current === undefined
    const mismoCamino = caminoAnterior.current === pathname
    caminoAnterior.current = pathname
    if (mismoCamino || omitir?.(pathname)) return
    if (tipo === 'POP' && posiciones.current.has(key)) {
      window.scrollTo(0, posiciones.current.get(key)!)
      return
    }
    const ancla = anclaDe(hash)
    if (ancla) {
      ancla.scrollIntoView()
      return
    }
    // Al cargar la página por primera vez el navegador ya está arriba (o conserva la posición al recargar).
    if (!primera) window.scrollTo(0, 0)
  }, [key, pathname, hash, tipo, omitir])

  return null
}
