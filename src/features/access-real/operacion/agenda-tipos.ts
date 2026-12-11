/*
 * Tipos y constantes de la agenda conectada (RF-16): la tarea que devuelve `GET /tareas` y sus estados.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import type { Tone } from '@/components/ui'
import type { AdultoNombre, Candidato } from './visitas'

export interface Tarea {
  tarea_id: string
  visita_id?: string | null
  envejeciente_id: string
  envejeciente_nombre: string
  cuidador_id: string
  cuidador_nombre: string
  indicacion_medica_id?: string | null
  indicacion_titulo?: string | null
  prioridad_id?: number
  prioridad?: string
  titulo: string
  fecha_programada: string
  hora_programada: string | null
  estado: 'pendiente' | 'en_progreso' | 'completada' | 'cancelada'
  requiere_evidencia: boolean
  es_repetitiva: boolean
  es_historica?: boolean
  motivo_cancelacion?: string | null
  ultimo_motivo_rechazo?: string | null
  evidencias: { validadas: number; pendientes?: number; rechazadas?: number }
}

export type Opcion = { value: string; label: string }
export type Alcance = 'esta' | 'siguientes'

export const ESTADOS: Record<Tarea['estado'], { texto: string; tono: Tone; punto: string; baldosa: string }> = {
  pendiente: { texto: 'Pendiente', tono: 'warning', punto: 'bg-warning', baldosa: 'bg-warning-100 text-warning-700' },
  en_progreso: { texto: 'En progreso', tono: 'info', punto: 'bg-blue-principal', baldosa: 'bg-blue-100 text-blue-principal' },
  completada: { texto: 'Completada', tono: 'success', punto: 'bg-teal', baldosa: 'bg-teal-100 text-success-700' },
  cancelada: { texto: 'Cancelada', tono: 'neutral', punto: 'bg-muted', baldosa: 'bg-surface-2 text-ink-2' },
}
export const PRIORIDADES: Record<string, { punto: string }> = {
  alta: { punto: 'bg-danger' },
  media: { punto: 'bg-warning' },
  baja: { punto: 'bg-teal' },
}

export const abierta = (tarea: Pick<Tarea, 'estado'>) => tarea.estado === 'pendiente' || tarea.estado === 'en_progreso'

export const ALCANCES: Array<{ value: Alcance; label: string }> = [
  { value: 'esta', label: 'Solo esta tarea' }, { value: 'siguientes', label: 'Esta y las siguientes' },
]
export const opcionAdulto = (adulto: AdultoNombre): Opcion => ({ value: adulto.envejeciente_id, label: `${adulto.nombres} ${adulto.apellidos}` })
export const opcionCuidador = (cuidador: Candidato): Opcion => ({ value: cuidador.cuidador_id ?? '', label: cuidador.nombre })
