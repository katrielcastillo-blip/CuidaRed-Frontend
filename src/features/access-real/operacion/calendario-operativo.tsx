/* Calendario compartido: datos autorizados de la página actual; nunca modifica horarios. © 2026 Equipo CuidaRed – INTEC. */
import { Button, Icono, Segmented, TextField, type Tone } from '@/components/ui'
import { formatoFecha } from '@/i18n/formatos'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { hhmmA12 } from '@/domain/dates'
import { sumarDias } from '@/features/agenda/lib/fechas'
import { fechaDominicana } from './visitas-fechas'
import { moverMes, type PeriodoCalendario } from './calendario-periodo'
import { TituloPantalla } from './marco/pantalla-secundaria'

export interface EventoCalendario {
  id: string; fecha: string; hora?: string | null; fin?: string | null
  titulo: string; subtitulo?: string; estado: string; tono?: Tone
}
const COLORES: Record<string, string> = {
  info: 'border-l-primary bg-blue-100 text-navy', warning: 'border-l-warning-700 bg-warning-100 text-warning-700',
  success: 'border-l-success-700 bg-teal-100 text-success-700', danger: 'border-l-danger bg-danger-100 text-danger',
  neutral: 'border-l-line bg-bg text-ink-2',
}
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
const textoDia = (f: string) => formatoFecha({ weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(f + 'T12:00:00Z'))
/** Carriles basados en el espacio mínimo táctil. La duración visual no se guarda como duración real. */
function distribuir(eventos: EventoCalendario[]) {
  const bloques = eventos.filter(e => e.hora).map(evento => {
    const inicio = minutos(evento.hora!)
    return { evento, inicio, fin: Math.min(1440, Math.max(inicio + 40, evento.fin ? minutos(evento.fin) : inicio + 40)), carril: 0, columnas: 1 }
  }).sort((a, b) => a.inicio - b.inicio || a.fin - b.fin)
  let grupo: typeof bloques = [], finales: number[] = [], hasta = -1
  const cerrar = () => { for (const b of grupo) b.columnas = finales.length; grupo = []; finales = [] }
  for (const b of bloques) {
    if (b.inicio >= hasta) cerrar()
    let carril = finales.findIndex(fin => fin <= b.inicio)
    if (carril < 0) carril = finales.length
    b.carril = carril; finales[carril] = b.fin; grupo.push(b); hasta = Math.max(...finales)
  }
  cerrar()
  return bloques
}

export function CalendarioOperativo({ periodo: p, eventos, abrir, titulo, etiqueta, nombreEvento, total }: {
  periodo: PeriodoCalendario; eventos: EventoCalendario[]; abrir: (id: string) => void
  titulo: string; etiqueta: string; nombreEvento: string; total?: number
}) {
  const hoy = fechaDominicana()
  const distribuciones = p.dias.map(d => distribuir(eventos.filter(e => e.fecha === d)))
  const bloques = distribuciones.flat()
  const desde = Math.min(7, ...bloques.map(b => Math.floor(b.inicio / 60)))
  const hasta = Math.max(20, ...bloques.map(b => Math.ceil(b.fin / 60)))
  const altura = (hasta - desde) * 72
  const descripcion = (e: EventoCalendario) => `${e.titulo} · ${textoDia(e.fecha)} · ${e.hora ? hhmmA12(e.hora) : tr('Sin hora fija')}${e.fin ? ' – ' + hhmmA12(e.fin) : ''} · ${tr(e.estado)}${e.subtitulo ? ' · ' + e.subtitulo : ''}`
  const contenido = (e: EventoCalendario, compacto = false) => <><strong className="block truncate text-sm leading-tight" translate="no">{e.titulo}</strong>
    <span className="block truncate text-sm leading-tight">{e.hora ? hhmmA12(e.hora) : tr('Sin hora fija')}{e.fin && ` – ${hhmmA12(e.fin)}`}</span>
    {!compacto && <span className="block truncate text-sm">{tr(e.estado)}{e.subtitulo && <span translate="no"> · {e.subtitulo}</span>}</span>}</>
  const clase = (e: EventoCalendario) => `min-w-0 rounded-sm border border-line-soft border-l-4 p-1 text-left shadow-1 hover:brightness-95 focus-visible:z-30 ${COLORES[e.tono ?? 'info'] ?? COLORES.info}`
  const cambiarPeriodo = (n: number) => p.cambiarFecha(p.vista === 'mes' ? moverMes(p.fecha, n) : sumarDias(p.fecha, n * (p.vista === 'semana' ? 7 : 1)))
  return <section aria-label={tr(titulo)} className="grid min-w-0 gap-3">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><TituloPantalla nivel={3} className="font-semibold text-ink">{tr(titulo)}</TituloPantalla>
      <p className="mt-1 text-sm text-muted"><Texto>Horario de República Dominicana. Selecciona un evento para abrir su detalle.</Texto></p></div>
      <div className="max-w-full [&_[role=tablist]]:flex-wrap"><Segmented label={tr('Vista del calendario')} options={[{ value: 'dia', label: 'Día' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mes' }]} value={p.vista} onChange={p.cambiarVista} /></div>
    </header>
    <div className="flex flex-wrap items-end gap-3 rounded-card border border-line-soft bg-surface p-3">
      <div className="flex items-center gap-1"><Button variant="outline" size="sm" aria-label={tr('Período anterior')} onClick={() => cambiarPeriodo(-1)}><Icono nombre="chevron_left" /></Button>
        <Button variant="outline" size="sm" onClick={() => p.cambiarFecha(hoy)}><Texto>Hoy</Texto></Button>
        <Button variant="outline" size="sm" aria-label={tr('Período siguiente')} onClick={() => cambiarPeriodo(1)}><Icono nombre="chevron_right" /></Button></div>
      <div className="min-w-0 flex-1 basis-44"><TextField label={tr('Fecha del calendario')} type="date" value={p.fecha} onChange={e => { if (e.target.value) p.cambiarFecha(e.target.value) }} /></div>
    </div>
    {total !== undefined && <p role="status" className="text-sm text-muted">{tr(`Mostrando ${eventos.length} de ${total} eventos del período.`)}{total > eventos.length && <Texto> Cambia de página para ver los demás eventos.</Texto>}</p>}
    {eventos.length > 0 && <ul aria-label={tr('Estados del calendario')} className="flex flex-wrap gap-2 text-sm">{[...new Map(eventos.map(e => [e.estado, e])).values()].map(e => <li key={e.estado} className={`rounded-sm border-l-4 px-3 py-1 ${COLORES[e.tono ?? 'info'] ?? COLORES.info}`}>{tr(e.estado)}</li>)}</ul>}
    <div role="region" aria-label={tr(etiqueta)} tabIndex={0} className="max-h-[68dvh] min-w-0 overflow-auto rounded-card border border-line-soft bg-surface focus-visible:outline-primary">
      {p.vista === 'mes' ? <div className="grid min-w-[700px] grid-cols-7">
        {p.dias.slice(0, 7).map(d => <div key={d} className="sticky top-0 z-20 border-b border-line-soft bg-surface p-3 text-center text-sm font-semibold">{formatoFecha({ weekday: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'))}</div>)}
        {p.dias.map(d => { const items = eventos.filter(e => e.fecha === d); return <section key={d} aria-label={textoDia(d)} className={`grid min-h-36 content-start gap-1 border-r border-b border-line-soft p-2 ${d === hoy ? 'bg-blue-100/30' : d.slice(0,7) !== p.fecha.slice(0,7) ? 'bg-bg' : ''}`}>
          <button type="button" className={`min-h-12 rounded-sm px-2 text-left text-sm font-semibold ${d === hoy ? 'text-primary' : 'text-ink'}`} onClick={() => { p.cambiarFecha(d); p.cambiarVista('dia') }}>{Number(d.slice(-2))}</button>
          {items.slice(0,3).map(e => <button key={e.id} type="button" onClick={() => abrir(e.id)} title={descripcion(e)} aria-label={tr(`${nombreEvento}: ${descripcion(e)}`)} className={`min-h-12 ${clase(e)}`}>{contenido(e)}</button>)}
          {items.length > 3 && <Button size="sm" variant="ghost" onClick={() => { p.cambiarFecha(d); p.cambiarVista('dia') }}>{tr(`Ver ${items.length - 3} más`)}</Button>}
        </section> })}
      </div> : <div style={{ minWidth: p.vista === 'semana' ? 840 : undefined }}>
        <div className="sticky top-0 z-20 grid border-b border-line-soft bg-surface" style={{ gridTemplateColumns: `64px repeat(${p.dias.length}, minmax(0,1fr))` }}>
          <span className="p-3 text-sm text-muted"><Texto>Hora</Texto></span>{p.dias.map(d => <h4 key={d} className={`border-l border-line-soft p-3 text-center text-sm font-semibold ${d === hoy ? 'bg-blue-100 text-primary' : ''}`}>{textoDia(d)}</h4>)}
        </div>
        {eventos.some(e => !e.hora) && <div className="grid border-b border-line-soft bg-bg" style={{ gridTemplateColumns: `64px repeat(${p.dias.length}, minmax(0,1fr))` }}><span className="p-2 text-xs text-muted"><Texto>Sin hora fija</Texto></span>
          {p.dias.map(d => <div key={d} className="grid content-start gap-1 border-l border-line-soft p-1">{eventos.filter(e => e.fecha === d && !e.hora).map(e => <button key={e.id} type="button" className={`min-h-12 ${clase(e)}`} onClick={() => abrir(e.id)} aria-label={tr(`${nombreEvento}: ${descripcion(e)}`)}>{contenido(e)}</button>)}</div>)}
        </div>}
        <div className="grid" style={{ gridTemplateColumns: `64px repeat(${p.dias.length}, minmax(0,1fr))` }}>
          <div className="relative text-xs text-muted" style={{ height: altura }}>{Array.from({ length: hasta - desde }, (_,i) => <time key={i} className="absolute inset-x-0 px-2 pt-1" style={{ top:i*72 }}>{hhmmA12(`${String(desde+i).padStart(2,'0')}:00`)}</time>)}</div>
          {p.dias.map((d,i) => <div key={d} className={`relative border-l border-line-soft ${d === hoy ? 'bg-blue-100/10' : ''}`} style={{ height:altura }}>
            {Array.from({ length:hasta-desde }, (_,h) => <div key={h} aria-hidden className="absolute inset-x-0 border-t border-line-soft" style={{ top:h*72 }} />)}
            {distribuciones[i].map(b => <button key={b.evento.id} type="button" title={descripcion(b.evento)} aria-label={tr(`${nombreEvento}: ${descripcion(b.evento)}`)} onClick={() => abrir(b.evento.id)} className={`absolute z-10 overflow-hidden ${clase(b.evento)}`}
              style={{ top:Math.min((b.inicio-desde*60)*1.2,altura-48), height:Math.max(48,(b.fin-b.inicio)*1.2-2), left:`calc(${b.carril/b.columnas*100}% + 2px)`, width:`calc(${100/b.columnas}% - 4px)` }}>{contenido(b.evento, b.fin-b.inicio < 65)}</button>)}
          </div>)}
        </div>
      </div>}
    </div>
    {total !== undefined && eventos.length === 0 && <p className="text-sm text-muted"><Texto>No hay eventos para estos filtros y fechas.</Texto></p>}
  </section>
}
