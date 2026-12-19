/*
 * pantalla-secundaria.tsx — Contrato para que un módulo pida el marco de pantalla secundaria (Barra secundaria con
 * volver + título, sin barra inferior ni ayuda) cuando muestra una subvista de detalle o formulario dentro de su sección.
 *
 * Uso dentro del módulo:
 *   usePantallaSecundaria(perfil ? { titulo: 'Perfil', volver: () => setPerfil(undefined) } : null)
 *   usePantallaSecundaria({ titulo: 'Registrar adulto', volver: `${raiz}/envejecientes`, etiquetaVolver: 'Volver a Adultos' })
 *
 * `volver` string = ruta a la que se navega; función = se llama al pulsar Volver. Con `null` (o al desmontarse el
 * componente) vuelve el marco normal de la sección. Se puede pasar un objeto y una función nuevos en cada render:
 * solo `titulo`, la ruta, la etiqueta y si hay función cuentan para actualizar el marco, así que no hay bucles de render.
 * `etiquetaVolver` (opcional) es el nombre accesible de la flecha («Volver a Visitas»); sin ella es «Volver». La flecha es
 * siempre solo ícono (regla R1): un módulo nunca dibuja su propio enlace de texto «Volver a …» dentro del portal.
 *
 * Un solo título por pantalla (regla R2): cuando la barra del marco ya muestra el nombre de la pantalla (toda pantalla
 * secundaria, en móvil y en escritorio), el encabezado de la página no debe repetirlo a la vista. Usa `TituloPantalla`:
 * se ve solo en las pantallas principales (cuya barra muestra el nombre de la cuenta) y queda `sr-only` en las demás.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { createContext, createElement, useContext, useEffect, useRef, type ReactNode } from 'react'

export type PantallaSecundaria = { titulo: string; ruta?: string; accion?: () => void; etiquetaVolver?: string }
export type FijarPantallaSecundaria = (pantalla: PantallaSecundaria | null) => void

/** Lo provee `Portal`; fuera de él (pruebas de módulos aislados) no hace nada. */
export const ContextoPantallaSecundaria = createContext<FijarPantallaSecundaria>(() => {})

/** `true` cuando la barra del marco ya muestra el título de la pantalla (pantalla secundaria). Lo provee `Portal`. */
export const ContextoTituloEnBarra = createContext(false)
export const useTituloEnBarra = () => useContext(ContextoTituloEnBarra)

/**
 * Encabezado de una pantalla de módulo. Visible cuando la barra muestra el nombre de la cuenta (pantallas principales:
 * Inicio, Adultos, Miembros…); `sr-only` cuando la barra ya muestra el título de la pantalla, para no repetirlo.
 * `className` (por defecto `text-pantalla text-ink`) solo se aplica cuando es visible; así el encabezado conserva su
 * estructura para lectores y pruebas.
 */
export function TituloPantalla({ children, className, id, nivel = 2 }: { children: ReactNode; className?: string; id?: string; nivel?: 1 | 2 | 3 }) {
  const enBarra = useTituloEnBarra()
  return createElement(`h${nivel}`, { id, className: enBarra ? 'sr-only' : (className ?? 'text-pantalla text-ink wrap-anywhere') }, children)
}

export function usePantallaSecundaria(opciones: { titulo: string; volver: string | (() => void); etiquetaVolver?: string } | null): void {
  const fijar = useContext(ContextoPantallaSecundaria)
  const accion = useRef<(() => void) | undefined>(undefined)
  const titulo = opciones?.titulo ?? null
  const ruta = typeof opciones?.volver === 'string' ? opciones.volver : undefined
  const conFuncion = typeof opciones?.volver === 'function'
  const etiquetaVolver = opciones?.etiquetaVolver
  useEffect(() => {
    accion.current = typeof opciones?.volver === 'function' ? opciones.volver : undefined
  })
  useEffect(() => {
    if (titulo === null) return
    fijar({ titulo, ruta, accion: conFuncion ? () => accion.current?.() : undefined, etiquetaVolver })
    return () => fijar(null)
  }, [fijar, titulo, ruta, conFuncion, etiquetaVolver])
}
