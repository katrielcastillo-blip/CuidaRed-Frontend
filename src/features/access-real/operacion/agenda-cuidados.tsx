/* Agenda unificada por adulto: cuidados programados, tareas, necesidades y alertas. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { avisar } from '@/domain/avisos'
import { fechaHora } from '@/domain/dates'
import { Aviso, Badge, Button, Chip, Icono, Segmented, SelectField, TextField, TextareaField } from '@/components/ui'
import { api } from '../client'
import { EVENTO_CAMBIO_CUENTA } from '../eventos-cuenta'
import { AgendaTareas } from './agenda'
import { TituloPantalla } from './marco/pantalla-secundaria'
import { Alertas } from './alertas'
import { Necesidades } from './necesidades'
import { AdjuntosCuidado } from './cuidados-adjuntos'
import type { OcurrenciaCuidado, PendientesCuidados } from './cuidados-modelo'
import type { ColaOperaciones } from './cola-operaciones'
import { Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import type { AdultoNombre, OperacionProps } from './visitas'
import { fechaDominicana } from './visitas-fechas'
import { CalendarioOperativo } from './calendario-operativo'
import { usePeriodoCalendario } from './calendario-periodo'
import { TableroSeguimiento } from './tablero-seguimiento'
import { PanelSeguimiento } from './panel-seguimiento'

type Vista = 'administraciones' | 'tareas' | 'necesidades' | 'alertas'
const ESTADOS = { pendiente: 'Pendiente', realizada: 'Realizada', omitida: 'No realizada', cancelada: 'Cancelada' }
const REVISIONES = { sin_revision: 'Sin revisión', validada: 'Revisada', observada: 'Con observaciones' }
const puntoCuidado = (estado: string) => estado === 'pendiente' ? 'bg-warning' : estado === 'realizada' ? 'bg-teal' : 'bg-muted'
const tonoCuidado = (estado: string) => estado === 'pendiente' ? 'warning' as const : estado === 'realizada' ? 'success' as const : 'neutral' as const
// El API guarda UTC; el calendario representa el día y la hora reales de República Dominicana.
function horarioCuidado(utc: string) {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(utc))
  const valor = (tipo: string) => partes.find(p => p.type === tipo)?.value
  return { fecha: `${valor('year')}-${valor('month')}-${valor('day')}`, hora: `${valor('hour')}:${valor('minute')}` }
}

function Constancia({ item, revisar, props, cerrar, guardado }: { item: OcurrenciaCuidado; revisar: boolean; props: OperacionProps; cerrar: () => void; guardado: () => void }) {
  const [resultado, setResultado] = useState('')
  const [observacion, setObservacion] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const nonce = useRef(crypto.randomUUID())
  const enLinea = useConexionReal()
  return <Formulario titulo={tr(revisar ? 'Revisar constancia' : 'Registrar constancia')} campos={[]} accion={tr(revisar ? 'Guardar revisión' : 'Confirmar constancia')}
    disabled={!enLinea} submitDisabled={subiendo || !resultado} cancelar={cerrar} exito="" enviar={async () => {
      const datos = revisar ? { resultado, observacion } : { resultado, observacion, idempotencia: nonce.current }
      await api(`${props.base}/cuidados/ocurrencias/${idRuta(item.cuidado_ocurrencia_id)}/${revisar ? 'revisar' : 'registrar'}`, props.token, 'POST', datos)
      avisar(revisar ? 'Revisión guardada.' : 'Constancia registrada.'); guardado()
    }}>
    <p className="text-sm text-ink-2"><span translate="no">{item.adulto} · {item.titulo}</span></p>
    <SelectField label={tr(revisar ? 'Resultado de la revisión' : '¿Se realizó este cuidado?')} required placeholder={tr('Selecciona una opción')} value={resultado} onChange={e => setResultado(e.target.value)}
      options={revisar ? [{ value: 'validada', label: 'Constancia revisada' }, { value: 'observada', label: 'Dejar observaciones' }] : [{ value: 'realizada', label: 'Sí, se realizó' }, { value: 'omitida', label: 'No se realizó' }]} />
    <TextareaField label={tr(revisar ? 'Comentario de revisión' : resultado === 'omitida' ? 'Motivo por el que no se realizó' : 'Observaciones del cuidado')} required minLength={3} maxLength={500} rows={3} value={observacion} onChange={e => setObservacion(e.target.value)} />
    <AdjuntosCuidado base={props.base} token={props.token} tipo="administracion" referencia={item.cuidado_ocurrencia_id} permiteSubir={!revisar} alOcuparse={setSubiendo} />
    {!revisar && <p className="text-sm text-muted"><Texto>Confirma solo lo que realizaste. Esta constancia corresponde al horario seleccionado y conserva las demás atenciones pendientes.</Texto></p>}
  </Formulario>
}

function Administraciones({ props, adultoId, revision, cambio }: { props: OperacionProps; adultoId: string; revision: number; cambio: () => void }) {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => { const timer = window.setInterval(() => setAhora(Date.now()), 30_000); return () => window.clearInterval(timer) }, [])
  const [fecha, setFecha] = useState(fechaDominicana())
  const [estado, setEstado] = useState('pendiente')
  const [vista, setVista] = useState<'lista' | 'tablero' | 'calendario'>('lista')
  const periodo = usePeriodoCalendario(fecha || fechaDominicana(), setFecha)
  const [seleccion, setSeleccion] = useState<{ item: OcurrenciaCuidado; revisar?: boolean; ver?: boolean }>()
  const [adultoAnterior, setAdultoAnterior] = useState(adultoId)
  if (adultoAnterior !== adultoId) { setAdultoAnterior(adultoId); setSeleccion(undefined) }
  const enLinea = useConexionReal()
  const consulta = usePagina<OcurrenciaCuidado>(`${props.base}/cuidados/agenda`, props.token, revision, { filters: {
    ...(adultoId && { envejeciente_id: adultoId }), ...(vista === 'calendario' ? { desde: periodo.desde, hasta: periodo.hasta } : fecha ? { desde: fecha, hasta: fecha } : {}), ...(estado && { estado }),
  } })
  /**
   * Fila de cuidado (R4): el título abre el detalle y su enlace cubre toda la tarjeta (chevrón a la derecha, estado como punto + texto).
   * Los botones de acción (registrar, revisar) quedan por encima de ese enlace.
   */
  const tarjeta = (item: OcurrenciaCuidado) => {
    const debido = new Date(item.fecha_programada).getTime() <= ahora
    const revisado = item.estado !== 'pendiente' && item.estado !== 'cancelada'
    return <article className="relative grid min-w-0 gap-4 rounded-card border border-line-soft bg-surface p-4 hover:bg-blue-100/40 has-[h3>button:focus-visible]:outline-3 has-[h3>button:focus-visible]:outline-blue">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <p className="text-ayuda text-muted wrap-anywhere" translate="no">{item.adulto}</p>
          <h3 className="text-tarjeta font-bold text-ink wrap-anywhere" translate="no">
            <button type="button" onClick={() => setSeleccion({ item, ver: true })} className="text-left outline-none after:absolute after:inset-0 after:content-['']">{item.titulo}</button>
          </h3>
          <p className="text-ayuda text-ink-2">{tr(item.necesidad_nombre)}</p>
          <time dateTime={item.fecha_programada} className="text-ayuda font-semibold text-navy">{fechaHora(item.fecha_programada)}</time>
          {item.cantidad !== null && <p className="text-ayuda text-ink-2"><Texto>Cantidad indicada: </Texto><span translate="no">{item.cantidad} {item.unidad_medida}</span></p>}
          {item.frecuencia_uso && <p className="text-ayuda text-ink-2 wrap-anywhere" translate="no">{item.frecuencia_uso}</p>}
          <p className="text-ayuda text-muted"><Texto>Responsable: </Texto><span translate="no">{item.responsable}</span></p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ayuda text-ink-2">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-2 flex-none rounded-full ${puntoCuidado(item.estado)}`} />{tr(ESTADOS[item.estado])}</span>
            {revisado && <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-2 flex-none rounded-full ${item.revision === 'observada' ? 'bg-warning' : 'bg-muted'}`} />{tr(REVISIONES[item.revision])}</span>}
          </p>
        </div>
        <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
      </div>
      {(item.puede_registrar || item.puede_revisar) && <div className="relative flex flex-wrap gap-3">
        {item.puede_registrar && <Button size="sm" fullWidth={false} disabled={!enLinea || !debido} onClick={() => setSeleccion({ item })}><Texto>Registrar constancia</Texto></Button>}
        {item.puede_revisar && <Button size="sm" variant="outline" fullWidth={false} disabled={!enLinea} onClick={() => setSeleccion({ item, revisar: true })}><Texto>Revisar constancia</Texto></Button>}
      </div>}
      {item.puede_registrar && !debido && <p className="text-ayuda text-muted"><Texto>El registro se habilita al llegar la hora programada.</Texto></p>}
    </article>
  }
  return <section className="grid min-w-0 gap-4" aria-label={tr('Medicamentos y cuidados programados')}>
    <div className="[&_[role=tablist]]:flex-wrap"><Segmented label={tr('Vista de cuidados')} options={[{ value: 'lista', label: 'Listado' }, { value: 'tablero', label: 'Tablero' }, { value: 'calendario', label: 'Calendario' }]} value={vista} onChange={setVista} /></div>
    <div className="grid gap-3 rounded-md border border-line-soft bg-surface p-4 sm:grid-cols-2">
      {vista !== 'calendario' && <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><TextField type="date" label={tr('Fecha del cuidado')} value={fecha} onChange={e => { setFecha(e.target.value); setSeleccion(undefined) }} /></div>
        <Chip active={fecha === fechaDominicana()} onClick={() => setFecha(fechaDominicana())}>{tr('Hoy')}</Chip>
      </div>}
      <SelectField label={tr('Estado del cuidado')} value={estado} onChange={e => { setEstado(e.target.value); setSeleccion(undefined) }} options={[{ value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, label]) => ({ value, label }))]} />
      {vista !== 'calendario' && fecha && <div className="sm:col-span-2"><Button variant="ghost" size="sm" onClick={() => setFecha('')}><Texto>Ver todas las fechas</Texto></Button></div>}
    </div>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'No hay cuidados para estos filtros.' : undefined} />
    {vista === 'calendario' ? <CalendarioOperativo periodo={periodo} titulo="Calendario de cuidados" etiqueta="Horario de cuidados" nombreEvento="Abrir cuidado" total={consulta.datos?.meta.total}
      abrir={id => { const item = consulta.datos?.data.find(i => i.cuidado_ocurrencia_id === id); if (item) setSeleccion({ item, ver: true }) }}
      eventos={(consulta.datos?.data ?? []).map(i => ({ id: i.cuidado_ocurrencia_id, ...horarioCuidado(i.fecha_programada), titulo: i.titulo, subtitulo: i.adulto, estado: ESTADOS[i.estado], tono: tonoCuidado(i.estado) }))} />
    : vista === 'tablero' && consulta.datos ? <TableroSeguimiento titulo="Tablero de cuidados" items={consulta.datos.data}
      columnas={Object.entries(ESTADOS).map(([codigo, nombre]) => ({ codigo, nombre, tono: tonoCuidado(codigo) }))}
      estado={i => i.estado} id={i => i.cuidado_ocurrencia_id} render={tarjeta} />
    : !!consulta.datos?.data.length && <ol className="grid gap-4">{consulta.datos.data.map(i => <li key={i.cuidado_ocurrencia_id} className="min-w-0">{tarjeta(i)}</li>)}</ol>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
    {seleccion && <PanelSeguimiento titulo={seleccion.ver ? 'Detalle del cuidado' : seleccion.revisar ? 'Revisar constancia' : 'Registrar constancia'} cerrar={() => setSeleccion(undefined)}>
      {seleccion.ver ? <>
        <p translate="no">{seleccion.item.adulto} · {seleccion.item.titulo}</p>
        <time dateTime={seleccion.item.fecha_programada} className="text-sm font-semibold">{fechaHora(seleccion.item.fecha_programada)}</time>
        <Badge tone={tonoCuidado(seleccion.item.estado)}>{tr(ESTADOS[seleccion.item.estado])}</Badge>
        {seleccion.item.descripcion && <p className="whitespace-pre-line text-sm wrap-anywhere" translate="no">{seleccion.item.descripcion}</p>}
        {seleccion.item.cantidad !== null && <p className="text-sm"><Texto>Cantidad indicada: </Texto><span translate="no">{seleccion.item.cantidad} {seleccion.item.unidad_medida}</span></p>}
        {seleccion.item.frecuencia_uso && <p className="text-sm wrap-anywhere" translate="no">{seleccion.item.frecuencia_uso}</p>}
        <p className="text-sm"><Texto>Responsable: </Texto><span translate="no">{seleccion.item.responsable}</span></p>
        {seleccion.item.observacion && <p className="whitespace-pre-line text-sm text-ink-2 wrap-anywhere" translate="no">{seleccion.item.observacion}</p>}
        {seleccion.item.registrado_en && <p className="text-sm text-muted"><Texto>Registrada: </Texto>{fechaHora(seleccion.item.registrado_en)}</p>}
        {seleccion.item.registrado_por_nombre && <p className="text-sm text-muted"><Texto>Registrada por: </Texto><span translate="no">{seleccion.item.registrado_por_nombre}</span></p>}
        {seleccion.item.revisado_por_nombre && <p className="text-sm text-muted"><Texto>Revisada por: </Texto><span translate="no">{seleccion.item.revisado_por_nombre}</span></p>}
        {seleccion.item.observacion_revision && <Aviso tipo="info"><span translate="no">{seleccion.item.observacion_revision}</span></Aviso>}
        <AdjuntosCuidado base={props.base} token={props.token} tipo="administracion" referencia={seleccion.item.cuidado_ocurrencia_id} />
        {seleccion.item.puede_registrar && <Button disabled={!enLinea || new Date(seleccion.item.fecha_programada).getTime() > ahora} onClick={() => setSeleccion({ item: seleccion.item })}><Texto>Registrar constancia</Texto></Button>}
        {seleccion.item.puede_registrar && new Date(seleccion.item.fecha_programada).getTime() > ahora && <p className="text-sm text-muted"><Texto>El registro se habilita al llegar la hora programada.</Texto></p>}
        {seleccion.item.puede_revisar && <Button variant="outline" disabled={!enLinea} onClick={() => setSeleccion({ item: seleccion.item, revisar: true })}><Texto>Revisar constancia</Texto></Button>}
      </> : <Constancia key={seleccion.item.cuidado_ocurrencia_id + String(seleccion.revisar)} item={seleccion.item} revisar={!!seleccion.revisar} props={props} cerrar={() => setSeleccion(undefined)} guardado={() => { setSeleccion(undefined); cambio() }} />}
    </PanelSeguimiento>}
  </section>
}

export function Agenda(props: OperacionProps & { cola: ColaOperaciones }) {
  const [params, setParams] = useSearchParams()
  const [vistaElegida, setVista] = useState<Vista>(() => params.has('alerta') ? 'alertas' : params.has('tarea') || params.get('accion') === 'nueva' ? 'tareas' : props.cuenta.rol === 'cuidador' ? 'administraciones' : 'tareas')
  const vista = params.has('alerta') ? 'alertas' : params.has('tarea') || params.get('accion') === 'nueva' ? 'tareas' : vistaElegida
  const [adulto, setAdulto] = useState<AdultoNombre>()
  const [revision, setRevision] = useState(0)
  const adultos = usePagina<AdultoNombre>(`${props.base}/envejecientes`, props.token, 0, { filters: { estado: 'activo' } })
  const opciones = adulto && !adultos.datos?.data.some(a => a.envejeciente_id === adulto.envejeciente_id) ? [adulto, ...(adultos.datos?.data ?? [])] : adultos.datos?.data ?? []
  const pendientes = useDatos<PendientesCuidados>(`${props.base}/cuidados/pendientes`, props.token, revision)
  useEffect(() => {
    const refrescar = () => { if (document.visibilityState === 'visible') setRevision(n => n + 1) }
    const cambio = (event: Event) => { if ((event as CustomEvent<{ cuentaId: string }>).detail?.cuentaId === props.cuenta.cuenta_id) refrescar() }
    const timer = window.setInterval(refrescar, 30_000)
    window.addEventListener(EVENTO_CAMBIO_CUENTA, cambio); window.addEventListener('focus', refrescar)
    return () => { window.clearInterval(timer); window.removeEventListener(EVENTO_CAMBIO_CUENTA, cambio); window.removeEventListener('focus', refrescar) }
  }, [props.cuenta.cuenta_id])
  const vistas = [
    { value: 'administraciones' as const, label: 'Medicamentos y cuidados' }, { value: 'tareas' as const, label: 'Tareas' },
    ...(props.cuenta.permisos.includes('necesidades:ver') ? [{ value: 'necesidades' as const, label: 'Necesidades' }] : []),
    ...(props.cuenta.permisos.includes('alertas:ver') ? [{ value: 'alertas' as const, label: 'Alertas' }] : []),
  ]
  return <section className="grid min-w-0 gap-5" aria-label={tr('Seguimiento de cuidados')}>
    <header className="grid gap-2"><TituloPantalla className="text-pantalla text-ink wrap-anywhere"><Texto>Cuidados y pendientes</Texto></TituloPantalla><p className="text-ayuda text-ink-2"><Texto>Consulta las atenciones por adulto, registra lo realizado y revisa las evidencias desde su agenda.</Texto></p></header>
    {pendientes.datos && <dl className="grid grid-cols-2 gap-3 rounded-md border border-line-soft bg-surface p-4 lg:grid-cols-4">{[
      ['Alertas activas', pendientes.datos.alertas_activas], ['Necesidades pendientes', pendientes.datos.necesidades_pendientes], ['Tareas para hoy o vencidas', pendientes.datos.tareas_pendientes], ['Cuidados para registrar', pendientes.datos.administraciones_pendientes],
    ].map(([label, numero]) => <div key={label} className="grid gap-1"><dt className="text-sm text-muted">{tr(label)}</dt><dd className="text-2xl font-bold text-ink">{numero}</dd></div>)}</dl>}
    <div className="grid gap-2 rounded-md border border-line-soft bg-surface p-4"><Estado consulta={adultos} /><SelectField label={tr('Filtrar por adulto mayor')} value={adulto?.envejeciente_id ?? ''} onChange={e => setAdulto(opciones.find(a => a.envejeciente_id === e.target.value))} options={[{ value: '', label: 'Todos los adultos' }, ...opciones.map(a => ({ value: a.envejeciente_id, label: `${a.nombres} ${a.apellidos}`, traducir: false }))]} />{adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}</div>
    <div className="[&>[role=tablist]]:grid [&>[role=tablist]]:grid-cols-2 sm:[&>[role=tablist]]:flex"><Segmented<Vista> label={tr('Contenido de la agenda')} options={vistas} value={vista} onChange={v => { setVista(v); setParams(v === 'alertas' ? { bandeja: 'alertas' } : {}) }} /></div>
    {vista === 'administraciones' && <Administraciones props={props} adultoId={adulto?.envejeciente_id ?? ''} revision={revision} cambio={() => setRevision(n => n + 1)} />}
    {vista === 'tareas' && <AgendaTareas {...props} adultoId={adulto?.envejeciente_id} filtroAdultoExterno />}
    {vista === 'necesidades' && <Necesidades key={adulto?.envejeciente_id ?? 'todos'} {...props} adultoId={adulto?.envejeciente_id} adultoActivo={adulto ? true : undefined} />}
    {vista === 'alertas' && <Alertas key={adulto?.envejeciente_id ?? 'todos'} {...props} adultoId={adulto?.envejeciente_id} alLeerAviso={() => setRevision(n => n + 1)} />}
  </section>
}
