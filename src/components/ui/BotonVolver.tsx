import { tr } from '@/i18n/traducir'
/*
 * BotonVolver.tsx — Control de regreso único de la app (regla R1): solo la flecha (`arrow_back`), de 48 px (mínimo 44 px) y
 * con un nombre accesible, p. ej. «Volver a Visitas». Se usa igual en la barra del marco, en el encabezado público y en
 * cualquier pantalla sin barra del marco. No se escribe nunca un enlace de texto «Volver a …» junto a él.
 *   · `to`: enlace a una ruta (puede llevar además `onClick`, p. ej. para volver en el historial).
 *   · solo `onClick`: botón (paso anterior de un formulario).
 *   · `tono="sobre-oscuro"` (por defecto): flecha blanca sobre barras azul noche o con degradado.
 *   · `tono="sobre-claro"`: flecha azul noche sobre fondo claro (páginas públicas sin encabezado).
 * Módulo: kit de componentes UI.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import type { MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icono } from './Icono'

const BASE = 'grid size-12 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2'
const TONOS = {
  'sobre-oscuro': 'text-white hover:bg-white/15 focus-visible:outline-white',
  'sobre-claro': 'text-navy hover:bg-blue-100 focus-visible:outline-navy',
} as const

export function BotonVolver({ to, onClick, etiqueta = 'Volver', tono = 'sobre-oscuro', className }: {
  /** Ruta de destino (enlace). */
  to?: string
  onClick?: (event: MouseEvent<HTMLElement>) => void
  /** Nombre accesible; conviene indicar el destino: «Volver a Visitas». */
  etiqueta?: string
  tono?: keyof typeof TONOS
  className?: string
}) {
  const clase = cn(BASE, TONOS[tono], className)
  const flecha = <Icono nombre="arrow_back" />
  if (to) return <Link to={to} onClick={onClick} aria-label={tr(etiqueta)} className={clase}>{tr(flecha)}</Link>
  return <button type="button" onClick={onClick} aria-label={tr(etiqueta)} className={clase}>{tr(flecha)}</button>
}
