/* Consulta del registro de auditoría de la cuenta · RF-21. © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { Chip, Icono, type NombreIcono } from '@/components/ui'
import { cn } from '@/lib/cn'
import { Estado, Paginador, usePagina } from './controles'
import { hoyRD, ZONA_HORARIA } from './reportes-modelo'
import type { OperacionProps } from './visitas'

interface Evento {
  auditoria_id: string
  actor: string | null
  accion: 'alta' | 'actualizacion' | 'baja' | 'exportacion'
  entidad: string
  fecha: string
  resultado: 'confirmado'
}

const ACCIONES: Record<Evento['accion'], string> = { alta: 'Alta', actualizacion: 'Actualización', baja: 'Baja', exportacion: 'Exportación' }
const ENTIDADES: Record<string, string> = {
  envejeciente_necesidad: 'Necesidad',
  alerta_envejeciente: 'Alerta',
  cuenta: 'Cuenta', configuracion_cuenta: 'Configuración', membresia: 'Membresía',
  envejeciente: 'Expediente', contacto_emergencia: 'Contacto de emergencia', vinculo: 'Asignación o permiso familiar',
  indicacion_medica: 'Indicación médica', envejeciente_riesgo: 'Factor de riesgo', evaluacion_riesgo: 'Evaluación de riesgo',
  visita: 'Visita', detalle_visita: 'Detalle de visita', registro_visita: 'Participación en visita',
  tarea_agenda: 'Tarea', evidencia: 'Evidencia de tarea', evidencia_visita: 'Evidencia de visita',
  evidencia_indicacion: 'Adjunto de indicación', solicitud_visita: 'Solicitud de visita',
  exportacion_reporte: 'Reporte exportado', informe_medico: 'Informe médico',
}

/** Ícono y color de cada registro (Figma «Registro de auditoría»): por la acción, con la visita y la membresía propias. */
const POR_ACCION: Record<Evento['accion'], { icono: NombreIcono; clase: string }> = {
  alta: { icono: 'add', clase: 'bg-teal-100 text-success-700' },
  actualizacion: { icono: 'edit', clase: 'bg-blue-100 text-navy' },
  baja: { icono: 'close', clase: 'bg-danger-100 text-danger' },
  exportacion: { icono: 'receipt_long', clase: 'bg-bg text-ink-2' },
}
const POR_ENTIDAD: Record<string, { icono: NombreIcono; clase: string }> = {
  visita: { icono: 'calendar_month', clase: 'bg-teal-100 text-success-700' },
  membresia: { icono: 'swap_horiz', clase: 'bg-warning-100 text-warning-700' },
}
const aspecto = (evento: Evento) => (evento.accion !== 'baja' && POR_ENTIDAD[evento.entidad]) || POR_ACCION[evento.accion] || POR_ACCION.actualizacion

/* Día y hora siempre en el calendario de República Dominicana, no en el del dispositivo. */
const formatoHora = new Intl.DateTimeFormat('es-DO', { timeZone: ZONA_HORARIA, hour: 'numeric', minute: '2-digit', hour12: true })
const formatoDia = new Intl.DateTimeFormat('es-DO', { timeZone: ZONA_HORARIA, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
const diaDe = (iso: string) => hoyRD(new Date(iso))

function tituloDia(dia: string, hoy: string): string {
  if (dia === hoy) return 'Hoy'
  if (dia === hoyRD(new Date(new Date(`${hoy}T12:00:00-04:00`).getTime() - 86_400_000))) return 'Ayer'
  return mayuscula(formatoDia.format(new Date(`${dia}T12:00:00-04:00`)))
}

/** Agrupa registros consecutivos del mismo día (la lista ya viene ordenada por fecha). */
function porDia(eventos: Evento[]): Array<{ dia: string; eventos: Evento[] }> {
  const grupos: Array<{ dia: string; eventos: Evento[] }> = []
  for (const evento of eventos) {
    const dia = diaDe(evento.fecha)
    const ultimo = grupos.at(-1)
    if (ultimo?.dia === dia) ultimo.eventos.push(evento)
    else grupos.push({ dia, eventos: [evento] })
  }
  return grupos
}

export function AuditoriaCuenta({ base, token, cuenta }: OperacionProps) {
  const [orden, setOrden] = useState('-fecha')
  const consulta = usePagina<Evento>(`${base}/auditoria`, token, 0, { sort: [orden] })
  const hoy = hoyRD()
  return <section className="grid grid-cols-1 gap-4" aria-label="Actividad de la cuenta">
    <p className="text-cuerpo text-muted">Quién hizo qué y cuándo en {cuenta.tipo === 'organizacion' ? 'la organización' : 'la cuenta'}.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Orden de la actividad">
      <Chip active={orden === '-fecha'} onClick={() => setOrden('-fecha')}>Más reciente primero</Chip>
      <Chip active={orden === 'fecha'} onClick={() => setOrden('fecha')}>Más antigua primero</Chip>
    </div>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin actividad registrada.' : undefined} />
    {consulta.datos && porDia(consulta.datos.data).map((grupo) => <section key={grupo.dia} className="grid grid-cols-1 gap-2 md:max-w-2xl" aria-labelledby={`dia-${grupo.dia}`}>
      <h2 id={`dia-${grupo.dia}`} className="text-tarjeta text-ink">{tituloDia(grupo.dia, hoy)}</h2>
      <ul className="divide-y divide-surface-2 overflow-hidden rounded-2xl bg-surface shadow-1">
        {grupo.eventos.map((evento) => {
          const { icono, clase } = aspecto(evento)
          return <li key={evento.auditoria_id} className="flex min-h-[68px] items-center gap-3 px-4 py-3">
            <span className={cn('grid size-10 flex-none place-items-center rounded-md', clase)} aria-hidden><Icono nombre={icono} /></span>
            <div className="min-w-0 flex-1">
              <h3 className="text-cuerpo font-bold text-ink wrap-anywhere">{ACCIONES[evento.accion] ?? 'Registro'} · {ENTIDADES[evento.entidad] ?? 'Registro de la cuenta'}</h3>
              <p className="text-ayuda text-muted wrap-anywhere">{evento.actor ?? 'Sin actor registrado'} · {formatoHora.format(new Date(evento.fecha))}<span className="sr-only"> · Resultado confirmado</span></p>
            </div>
          </li>
        })}
      </ul>
    </section>)}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}
