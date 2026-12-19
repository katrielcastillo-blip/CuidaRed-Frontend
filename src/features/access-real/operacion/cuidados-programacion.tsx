/* Horarios y fin explícito de la recurrencia; sin recomendaciones de medicación. © 2026 Equipo CuidaRed – INTEC. */
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { Button, CheckboxGroup, Icono, SelectField, TextField } from '@/components/ui'
import { fechaDominicana } from './visitas-fechas'
import type { ProgramacionCuidado } from './cuidados-modelo'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((label, i) => ({ value: String(i + 1), label }))
export function ProgramarCuidado({ valor, cambiar, recurrente }: { valor: ProgramacionCuidado; cambiar: (p: ProgramacionCuidado) => void; recurrente: boolean }) {
  const set = (p: Partial<ProgramacionCuidado>) => cambiar({ ...valor, ...p })
  const fin = (f: ProgramacionCuidado['fin']) => cambiar({ ...valor, fin: f, fecha_fin: undefined, ocurrencias: f === 'ocurrencias' ? 1 : undefined })
  return <section className="grid gap-4" aria-label={tr('Programación del cuidado')}>
    <p className="text-sm text-ink-2"><Texto>Registra el horario indicado por el profesional o acordado con el equipo. CuidaRed no calcula dosis ni recomienda tratamientos.</Texto></p>
    <TextField type="date" label={tr('Fecha de inicio')} required min={fechaDominicana(-30)} value={valor.fecha_inicio} onChange={e => set({ fecha_inicio: e.target.value })} />
    {recurrente && <SelectField label={tr('Repetición')} value={valor.frecuencia} onChange={e => cambiar({ ...valor,
      frecuencia: e.target.value as ProgramacionCuidado['frecuencia'], dias_semana: undefined,
      intervalo_horas: undefined, horas: e.target.value === 'por_horas' ? [valor.horas[0] ?? ''] : valor.horas,
    })} options={[{ value: 'diaria', label: 'Todos los días' }, { value: 'semanal', label: 'Días de la semana' }, { value: 'por_horas', label: 'Cada cierto número de horas' }]} />}
    {valor.frecuencia === 'por_horas' && <TextField label={tr('Intervalo en horas')} type="number" inputMode="numeric" min={1} max={168} required value={valor.intervalo_horas ?? ''} onChange={e => set({ intervalo_horas: Number(e.target.value) || undefined })} hint={tr('Escribe el intervalo de la indicación; no se calcula automáticamente.')} />}
    {valor.frecuencia === 'semanal' && <CheckboxGroup label={tr('Días de la semana')} options={DIAS} value={(valor.dias_semana ?? []).map(String)} onChange={dias => set({ dias_semana: dias.map(Number).sort((a, b) => a - b) })} />}
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-2 font-semibold text-ink"><Texto>Horarios</Texto></legend>
      {valor.horas.map((h, i) => <div key={i} className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><TextField label={tr(valor.frecuencia === 'por_horas' ? 'Primera administración' : `Horario ${i + 1}`)} type="time" required value={h} onChange={e => set({ horas: valor.horas.map((hora, j) => j === i ? e.target.value : hora) })} /></div>
        {valor.horas.length > 1 && <Button variant="outline" size="sm" aria-label={tr(`Quitar horario ${i + 1}`)} onClick={() => set({ horas: valor.horas.filter((_, j) => i !== j) })}><Icono nombre="close" /></Button>}
      </div>)}
      {recurrente && valor.frecuencia !== 'por_horas' && valor.horas.length < 8 && <Button variant="ghost" className="justify-self-start" onClick={() => set({ horas: [...valor.horas, ''] })} icon={<Icono nombre="add" />}><Texto>Agregar horario</Texto></Button>}
    </fieldset>
    {recurrente && <SelectField label={tr('Finaliza')} value={valor.fin} onChange={e => fin(e.target.value as ProgramacionCuidado['fin'])} options={[{ value: 'nunca', label: 'Sin fecha de fin' }, { value: 'fecha', label: 'En una fecha' }, { value: 'ocurrencias', label: 'Después de varias ocurrencias' }]} />}
    {recurrente && valor.fin === 'fecha' && <TextField type="date" label={tr('Fecha de fin')} required min={valor.fecha_inicio} value={valor.fecha_fin ?? ''} onChange={e => set({ fecha_fin: e.target.value })} />}
    {recurrente && valor.fin === 'ocurrencias' && <TextField type="number" inputMode="numeric" label={tr('Cantidad de ocurrencias')} required min={1} max={10000} value={valor.ocurrencias ?? ''} onChange={e => set({ ocurrencias: Number(e.target.value) || undefined })} hint={tr('Cada horario cuenta como una ocurrencia.')} />}
    <p className="text-sm text-muted"><Texto>Cada administración tiene su propia constancia. Completar una no cierra la necesidad completa.</Texto></p>
  </section>
}
