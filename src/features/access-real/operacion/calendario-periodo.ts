/* Períodos de calendario en fechas civiles, independientes de la zona del navegador. © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { sumarDias } from '@/features/agenda/lib/fechas'
import { fechaDominicana } from './visitas-fechas'

type VistaCalendario = 'dia' | 'semana' | 'mes'
export function moverMes(fecha: string, n: number) {
  const d = new Date(fecha + 'T12:00:00Z'), dia = d.getUTCDate()
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n)
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, fin))
  return d.toISOString().slice(0, 10)
}
export function usePeriodoCalendario(fechaExterna?: string, cambiarExterna?: (fecha: string) => void) {
  const [fechaLocal, cambiarLocal] = useState(fechaDominicana)
  const [vista, cambiarVista] = useState<VistaCalendario>(() => window.matchMedia('(min-width: 768px)').matches ? 'semana' : 'dia')
  const fecha = fechaExterna ?? fechaLocal, cambiarFecha = cambiarExterna ?? cambiarLocal
  const lunes = (dia: string) => sumarDias(dia, -((new Date(dia + 'T12:00:00Z').getUTCDay() + 6) % 7))
  const desde = vista === 'mes' ? lunes(fecha.slice(0, 8) + '01') : vista === 'semana' ? lunes(fecha) : fecha
  const dias = Array.from({ length: vista === 'mes' ? 42 : vista === 'semana' ? 7 : 1 }, (_, i) => sumarDias(desde, i))
  return { fecha, cambiarFecha, vista, cambiarVista, desde, hasta: dias.at(-1)!, dias }
}
export type PeriodoCalendario = ReturnType<typeof usePeriodoCalendario>
