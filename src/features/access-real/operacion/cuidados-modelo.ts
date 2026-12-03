/* Modelo de programación de cuidados y constancias por administración. © 2026 Equipo CuidaRed – INTEC. */
export interface ProgramacionCuidado {
  fecha_inicio: string
  frecuencia: 'unica' | 'diaria' | 'semanal' | 'por_horas'
  horas: string[]
  intervalo_horas?: number
  dias_semana?: number[]
  fin: 'nunca' | 'fecha' | 'ocurrencias'
  fecha_fin?: string
  ocurrencias?: number
}
export interface PlanCuidado {
  plan_cuidado_id: string
  medicamento: { nombre: string; frecuencia_uso: string } | null
  programacion: ProgramacionCuidado
}
export interface OcurrenciaCuidado {
  cuidado_ocurrencia_id: string
  envejeciente_necesidad_id: string
  envejeciente_id: string
  adulto: string
  titulo: string
  necesidad_nombre: string
  descripcion: string | null
  cantidad: number | null
  unidad_medida: string | null
  frecuencia_uso: string | null
  fecha_programada: string
  ordinal: number
  estado: 'pendiente' | 'realizada' | 'omitida' | 'cancelada'
  observacion: string | null
  registrado_en: string | null
  registrado_por_nombre: string | null
  revisado_por_nombre: string | null
  revision: 'sin_revision' | 'validada' | 'observada'
  observacion_revision: string | null
  responsable: string
  puede_registrar: boolean
  puede_revisar: boolean
}
export interface PendientesCuidados {
  alertas_activas: number
  alertas_sin_leer: number
  necesidades_pendientes: number
  tareas_pendientes: number
  administraciones_pendientes: number
  total: number
}
export function validarProgramacion(programacion: ProgramacionCuidado) {
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!programacion.fecha_inicio || !programacion.horas.length || programacion.horas.some(h => !hora.test(h))) throw new Error('Indica la fecha de inicio y todos los horarios.')
  if (new Set(programacion.horas).size !== programacion.horas.length) throw new Error('Cada horario debe ser diferente.')
  if (programacion.frecuencia === 'semanal' && !programacion.dias_semana?.length) throw new Error('Selecciona al menos un día de la semana.')
  if (programacion.frecuencia === 'por_horas' && (!programacion.intervalo_horas || programacion.intervalo_horas < 1 || programacion.intervalo_horas > 168 || programacion.horas.length !== 1)) throw new Error('Indica un intervalo de 1 a 168 horas y una hora de inicio.')
  if (programacion.fin === 'fecha' && (!programacion.fecha_fin || programacion.fecha_fin < programacion.fecha_inicio)) throw new Error('La fecha de fin debe ser igual o posterior al inicio.')
  if (programacion.fin === 'ocurrencias' && (!Number.isInteger(programacion.ocurrencias) || programacion.ocurrencias! < 1 || programacion.ocurrencias! > 10000)) throw new Error('Indica entre 1 y 10 000 ocurrencias.')
}
