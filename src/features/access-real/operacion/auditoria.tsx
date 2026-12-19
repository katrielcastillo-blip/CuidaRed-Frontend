import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/* Consulta del registro de auditoría de la cuenta · RF-21. © 2026 Equipo CuidaRed – INTEC. */
import { Aviso,Button,SelectField,TextField } from '@/components/ui'
import { fechaHora } from '@/domain/dates'
import { useState } from 'react'
import { Estado,Paginador,usePagina } from './controles'
import type { OperacionProps } from './visitas'

interface Evento {
  auditoria_id: string
  actor: string | null
  accion: 'alta' | 'actualizacion' | 'baja' | 'exportacion'
  entidad: string
  fecha: string
  referencia?: string | null
  resultado: 'confirmado'
}

const ACCIONES: Record<Evento['accion'], string> = { alta: 'Alta', actualizacion: 'Actualización', baja: 'Baja', exportacion: 'Exportación' }
const ENTIDADES: Record<string, string> = {
  envejeciente_necesidad: 'Necesidad', plan_cuidado: 'Plan de cuidado', cuidado_ocurrencia: 'Constancia de cuidado', adjunto_cuidado: 'Imagen de cuidado',
  alerta_envejeciente: 'Alerta',
  cuenta: 'Cuenta', configuracion_cuenta: 'Configuración', membresia: 'Membresía',
  envejeciente: 'Expediente', contacto_emergencia: 'Contacto de emergencia', vinculo: 'Asignación o permiso familiar',
  indicacion_medica: 'Indicación médica', envejeciente_riesgo: 'Factor de riesgo', evaluacion_riesgo: 'Evaluación de riesgo',
  visita: 'Visita', detalle_visita: 'Detalle de visita', registro_visita: 'Participación en visita',
  tarea_agenda: 'Tarea', evidencia: 'Evidencia de tarea', evidencia_visita: 'Evidencia de visita',
  evidencia_indicacion: 'Adjunto de indicación', solicitud_visita: 'Solicitud de visita',
  exportacion_reporte: 'Reporte exportado', informe_medico: 'Informe médico',
}

type Filtros = { desde: string; hasta: string; accion: string; entidad: string; actor: string }
const VACIOS: Filtros = { desde: '', hasta: '', accion: '', entidad: '', actor: '' }

export function AuditoriaCuenta({ base, token }: OperacionProps) {
  const [orden, setOrden] = useState('-fecha')
  const [borrador, setBorrador] = useState(VACIOS)
  const [filtros, setFiltros] = useState(VACIOS)
  const [error, setError] = useState('')
  const consulta = usePagina<Evento>(base + '/auditoria', token, 0, { sort: [orden], filters: Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor !== '')) })
  const cambiar = (campo: keyof Filtros, valor: string) => setBorrador(actual => ({ ...actual, [campo]: valor }))
  return <section className="grid min-w-0 gap-4" aria-label={tr('Actividad de la cuenta')}>
    <p className="text-ayuda text-muted"><Texto>Consulta quién realizó un cambio, cuándo y sobre qué registro. Los eventos confirmados conservan su referencia sin exponer datos clínicos.</Texto></p>
    <form className="grid gap-3 rounded-md border border-line-soft bg-surface p-4" onSubmit={e => {
      e.preventDefault()
      if (borrador.desde && borrador.hasta && borrador.desde > borrador.hasta) { setError('La fecha final debe ser igual o posterior a la inicial.'); return }
      if (borrador.actor.trim().length === 1) { setError('Escribe al menos dos caracteres del nombre.'); return }
      setError(''); setFiltros({ ...borrador, actor: borrador.actor.trim() })
    }}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <TextField type="date" label={tr('Desde')} value={borrador.desde} max={borrador.hasta || undefined} onChange={e => cambiar('desde', e.target.value)} />
        <TextField type="date" label={tr('Hasta')} value={borrador.hasta} min={borrador.desde || undefined} onChange={e => cambiar('hasta', e.target.value)} />
        <TextField label={tr('Persona que realizó el cambio')} maxLength={80} value={borrador.actor} onChange={e => cambiar('actor', e.target.value)} />
        <SelectField label={tr('Acción')} value={borrador.accion} onChange={e => cambiar('accion', e.target.value)} options={[{ value: '', label: 'Todas las acciones' }, ...Object.entries(ACCIONES).map(([value, label]) => ({ value, label }))]} />
        <SelectField label={tr('Registro')} value={borrador.entidad} onChange={e => cambiar('entidad', e.target.value)} options={[{ value: '', label: 'Todos los registros' }, ...Object.entries(ENTIDADES).map(([value, label]) => ({ value, label }))]} />
        <SelectField label={tr('Orden de la actividad')} value={orden} onChange={e => setOrden(e.target.value)} options={[{ value: '-fecha', label: 'Más reciente primero' }, { value: 'fecha', label: 'Más antigua primero' }]} />
      </div>
      {error && <Aviso tipo="error">{tr(error)}</Aviso>}
      <div className="flex flex-wrap gap-2"><Button type="submit" size="sm"><Texto>Aplicar filtros</Texto></Button><Button size="sm" variant="ghost" onClick={() => { setBorrador(VACIOS); setFiltros(VACIOS); setError('') }}><Texto>Limpiar filtros</Texto></Button></div>
    </form>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin actividad para estos filtros.' : undefined} />
    {!!consulta.datos?.data.length && <div className="max-w-full overflow-x-auto rounded-md border border-line-soft bg-surface" tabIndex={0} role="region" aria-label={tr('Tabla de auditoría')}>
      <table className="w-full min-w-[48rem] border-collapse text-left text-ayuda">
        <thead className="bg-bg text-ink-2"><tr>{['Fecha y hora', 'Persona', 'Acción', 'Registro', 'Referencia', 'Resultado'].map(label => <th key={label} scope="col" className="border-b border-line-soft px-4 py-3 font-semibold">{tr(label)}</th>)}</tr></thead>
        <tbody>{consulta.datos.data.map(evento => <tr key={evento.auditoria_id} className="border-b border-line-soft last:border-b-0">
          <td className="px-4 py-3"><time dateTime={evento.fecha}>{fechaHora(evento.fecha)}</time></td><td className="px-4 py-3" translate="no">{evento.actor ?? tr('Sin actor registrado')}</td>
          <td className="px-4 py-3">{tr(ACCIONES[evento.accion] ?? 'Registro')}</td><td className="px-4 py-3">{tr(ENTIDADES[evento.entidad] ?? 'Registro de la cuenta')}</td>
          <td className="max-w-56 break-all px-4 py-3 font-mono text-ayuda" translate="no">{evento.referencia ?? evento.auditoria_id}</td><td className="px-4 py-3"><Texto>Confirmado</Texto></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}
