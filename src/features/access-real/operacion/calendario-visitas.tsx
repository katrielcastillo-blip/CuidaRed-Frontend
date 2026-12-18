import { tr } from '@/i18n/traducir'
/* calendario-visitas.tsx — Agenda diaria y selector de ventana de visita. © 2026 Equipo CuidaRed – INTEC. */
import { Icono,TextField } from '@/components/ui'
import { fechaCorta } from '@/domain/dates'
import { useState } from 'react'
import { Estado,Paginador,usePagina } from './controles'
import { fechaDominicana,horaCorta } from './visitas-fechas'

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

  return <section aria-label={tr("Calendario de disponibilidad")} className="grid min-w-0 grid-cols-1 gap-2 rounded-2xl border border-surface-2 bg-surface p-4">
    <h4 className="flex items-center gap-2 text-cuerpo font-semibold text-ink wrap-anywhere"><Icono nombre="calendar_month" tamano={22} className="flex-none text-blue-principal" />{tr(" Visitas del ")}{fechaCorta(fecha)}</h4>
    <Estado consulta={consulta} />
    {consulta.datos && citas.length === 0 && <p className="text-ayuda text-muted wrap-anywhere">{tr("No hay citas activas en esta página del calendario.")}</p>}
    {citas.length > 0 && <ul className="divide-y divide-surface-2">
      {citas.map((cita) => {
        const horario = [cita.hora_programada, cita.hora_fin_programada].filter((hora): hora is string => !!hora).map(horaCorta).join(' – ')
        const responsables = cita.participantes.map(({ nombres, apellidos }) => [nombres, apellidos].filter(Boolean).join(' ')).filter(Boolean).join(', ')
        return <li key={cita.visita_id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 py-2 wrap-anywhere">
          <p className="min-w-0 text-ayuda text-ink-2">
            <strong className="text-cuerpo text-ink">{horario || 'Sin hora'}</strong>{responsables && ` · ${responsables}`}
            {cita.pendiente_autorizacion && <span className="ml-2 font-semibold text-warning-700">{tr("Por autorizar")}</span>}
          </p>
          {abrir && <button type="button" onClick={() => abrir(cita.visita_id)} className="inline-flex min-h-12 items-center gap-1 px-2 text-ayuda font-semibold text-navy underline underline-offset-4">
            {tr("Abrir visita ")}<Icono nombre="chevron_right" tamano={18} />
          </button>}
        </li>
      })}
    </ul>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

/** Fecha, hora de inicio y de fin de una visita (Figma «Fecha» + «Desde» / «Hasta») con el calendario de disponibilidad del día. */
export function VentanaVisita({ base, token, inicial, excluir, etiquetaFecha = 'Fecha' }: {
  base: string; token: string; inicial?: { fecha: string; inicio?: string | null; fin?: string | null }; excluir?: string; etiquetaFecha?: string
}) {
  const hoy = fechaDominicana()
  const [fecha, setFecha] = useState(inicial?.fecha && inicial.fecha >= hoy ? inicial.fecha : hoy)
  return <div className="grid grid-cols-1 gap-5">
    <TextField label={etiquetaFecha} name="fecha" type="date" required min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
    <div className="grid grid-cols-2 gap-3">
      <TextField label={tr("Desde")} name="hora" type="time" required defaultValue={inicial?.inicio?.slice(0, 5) ?? ''} />
      <TextField label={tr("Hasta")} name="hora_fin_programada" type="time" required defaultValue={inicial?.fin?.slice(0, 5) ?? ''} />
    </div>
    <CalendarioVisitas base={base} token={token} fecha={fecha} excluir={excluir} />
    <p className="text-ayuda text-muted wrap-anywhere">{tr("Horario de República Dominicana. Se comprueba la disponibilidad de las personas antes de guardar.")}</p>
  </div>
}
