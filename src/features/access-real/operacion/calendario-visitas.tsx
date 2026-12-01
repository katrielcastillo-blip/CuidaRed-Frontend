import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/* calendario-visitas.tsx — Agenda diaria y selector de ventana de visita. © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { CalendarDays } from '@/components/icons'
import { TextField } from '@/components/ui'
import { fechaCorta, hhmmA12 } from '@/domain/dates'
import { Estado, Paginador, usePagina } from './controles'
import { fechaDominicana } from './visitas-fechas'

type Cita = {
  visita_id: string
  hora_programada: string | null
  hora_fin_programada?: string | null
  estado: string
  pendiente_autorizacion?: boolean
  participantes: { nombres?: string; apellidos?: string }[]
}

export function CalendarioVisitas({ base, token, fecha, excluir, abrir }: {
  base: string; token: string; fecha: string; excluir?: string; abrir?: (id: string) => void
}) {
  const consulta = usePagina<Cita>(fecha ? `${base}/visitas` : null, token, 0, {
    filters: { desde: fecha, hasta: fecha }, sort: ['hora_programada'],
  })
  if (!fecha) return null
  const citas = consulta.datos?.data.filter((cita) => cita.visita_id !== excluir && ['programada', 'en_curso'].includes(cita.estado)) ?? []

  return <section aria-label={tr("Calendario de disponibilidad")} className="grid grid-cols-1 gap-2 rounded-sm border border-line-soft bg-bg p-4">
    <h4 className="flex items-center gap-2 font-semibold text-navy wrap-anywhere"><CalendarDays size={18} aria-hidden /><Texto>{" Visitas del "}</Texto>{tr(fechaCorta(fecha))}</h4>
    <Estado consulta={consulta} />
    {consulta.datos && citas.length === 0 && <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"No hay citas activas en esta página del calendario."}</Texto></p>}
    {citas.length > 0 && <ul className="divide-y divide-line-soft text-sm text-ink-2">
      {citas.map((cita) => {
        const horario = [cita.hora_programada, cita.hora_fin_programada].filter((hora): hora is string => !!hora).map(hhmmA12).join(' – ')
        const responsables = cita.participantes.map(({ nombres, apellidos }) => [nombres, apellidos].filter(Boolean).join(' ')).filter(Boolean).join(', ')
        return <li key={cita.visita_id} className="py-2 wrap-anywhere">
          <strong className="text-navy">{tr(horario || 'Sin hora')}</strong>{tr(responsables && ` · ${responsables}`)}
          {cita.pendiente_autorizacion && <span className="ml-2 text-warning-700"><Texto>{"Por autorizar"}</Texto></span>}
          {abrir && <button type="button" onClick={() => abrir(cita.visita_id)} className="ml-2 min-h-12 px-2 font-semibold text-navy underline underline-offset-4"><Texto>{"Abrir visita"}</Texto></button>}
        </li>
      })}
    </ul>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

export function VentanaVisita({ base, token, inicial, excluir }: {
  base: string; token: string; inicial?: { fecha: string; inicio?: string | null; fin?: string | null }; excluir?: string
}) {
  const hoy = fechaDominicana()
  const [fecha, setFecha] = useState(inicial?.fecha && inicial.fecha >= hoy ? inicial.fecha : hoy)
  return <div className="grid grid-cols-1 gap-3">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <TextField label={tr("Fecha de la visita")} name="fecha" type="date" required min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
      <TextField label={tr("Hora de inicio")} name="hora" type="time" required defaultValue={inicial?.inicio ?? ''} />
      <TextField label={tr("Hora de fin")} name="hora_fin_programada" type="time" required defaultValue={inicial?.fin ?? ''} />
    </div>
    <CalendarioVisitas base={base} token={token} fecha={fecha} excluir={excluir} />
    <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Horario de República Dominicana. Se comprueba la disponibilidad de las personas antes de guardar."}</Texto></p>
  </div>
}
