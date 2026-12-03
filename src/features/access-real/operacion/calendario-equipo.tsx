/* Calendario de visitas: comparte períodos y conserva los detalles y permisos existentes. © 2026 Equipo CuidaRed – INTEC. */
import { SelectField, type Tone } from '@/components/ui'
import { tr } from '@/i18n/traducir'
import { CalendarioOperativo } from './calendario-operativo'
import type { PeriodoCalendario } from './calendario-periodo'
import { Estado, Paginador, usePagina } from './controles'

interface Cita {
  visita_id: string; fecha: string; hora_programada: string | null; hora_fin_programada?: string | null
  estado: string; razon: string; pendiente_autorizacion?: boolean; entidad_visitante?: string | null
}
const ESTADOS: Record<string, { texto: string; tono: Tone }> = {
  programada: { texto: 'Programada', tono: 'info' }, en_curso: { texto: 'En curso', tono: 'warning' },
  completada: { texto: 'Completada', tono: 'success' }, cancelada: { texto: 'Cancelada', tono: 'danger' },
}
export function CalendarioEquipo({ base, token, periodo, estado, cambiarEstado, abrir, revision = 0 }: {
  base: string; token: string; periodo: PeriodoCalendario; estado: string; cambiarEstado: (estado: string) => void; abrir: (id: string) => void; revision?: number
}) {
  const consulta = usePagina<Cita>(`${base}/visitas`, token, revision, { limit: 100,
    filters: { desde: periodo.desde, hasta: periodo.hasta, ...(estado && { estado }) }, sort: ['fecha', 'hora_programada'],
  })
  return <>
    <div className="max-w-sm"><SelectField label={tr('Estado de la visita')} value={estado} onChange={e => cambiarEstado(e.target.value)} options={[{ value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, e]) => ({ value, label: e.texto }))]} /></div>
    <Estado consulta={consulta} />
      <CalendarioOperativo periodo={periodo} titulo="Calendario de visitas" etiqueta="Horario de visitas" nombreEvento="Abrir visita" abrir={abrir} total={consulta.datos?.meta.total}
        eventos={(consulta.datos?.data ?? []).map(c => ({ id: c.visita_id, fecha: c.fecha, hora: c.hora_programada, fin: c.hora_fin_programada,
          titulo: c.entidad_visitante || c.razon || 'Visita', estado: c.pendiente_autorizacion ? 'Por autorizar' : ESTADOS[c.estado]?.texto || c.estado,
          tono: c.pendiente_autorizacion ? 'warning' : ESTADOS[c.estado]?.tono,
        }))} />
      {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </>
}
