/* Agenda unificada por adulto: cuidados programados, tareas, necesidades y alertas. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { avisar } from '@/domain/avisos'
import { fechaHora } from '@/domain/dates'
import { Aviso, Badge, Button, Card, Segmented, SelectField, TextField, TextareaField } from '@/components/ui'
import { api } from '../client'
import { EVENTO_CAMBIO_CUENTA } from '../eventos-cuenta'
import { AgendaTareas } from './agenda'
import { Alertas } from './alertas'
import { Necesidades } from './necesidades'
import { AdjuntosCuidado } from './cuidados-adjuntos'
import type { OcurrenciaCuidado, PendientesCuidados } from './cuidados-modelo'
import type { ColaOperaciones } from './cola-operaciones'
import { Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import type { AdultoNombre, OperacionProps } from './visitas'
import { fechaDominicana } from './visitas-fechas'

type Vista = 'administraciones' | 'tareas' | 'necesidades' | 'alertas'
const ESTADOS = { pendiente: 'Pendiente', realizada: 'Realizada', omitida: 'No realizada', cancelada: 'Cancelada' }
const REVISIONES = { sin_revision: 'Sin revisión', validada: 'Revisada', observada: 'Con observaciones' }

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
  const [seleccion, setSeleccion] = useState<{ item: OcurrenciaCuidado; revisar?: boolean; ver?: boolean }>()
  const enLinea = useConexionReal()
  const consulta = usePagina<OcurrenciaCuidado>(`${props.base}/cuidados/agenda`, props.token, revision, { filters: {
    ...(adultoId && { envejeciente_id: adultoId }), ...(fecha && { desde: fecha, hasta: fecha }), ...(estado && { estado }),
  } })
  return <section className="grid min-w-0 gap-4" aria-label={tr('Medicamentos y cuidados programados')}>
    <div className="grid gap-3 rounded-md border border-line-soft bg-surface p-4 sm:grid-cols-2">
      <TextField type="date" label={tr('Fecha del cuidado')} value={fecha} onChange={e => { setFecha(e.target.value); setSeleccion(undefined) }} />
      <SelectField label={tr('Estado del cuidado')} value={estado} onChange={e => { setEstado(e.target.value); setSeleccion(undefined) }} options={[{ value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, label]) => ({ value, label }))]} />
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button variant="outline" size="sm" onClick={() => setFecha(fechaDominicana())}><Texto>Hoy</Texto></Button><Button variant="ghost" size="sm" onClick={() => setFecha('')}><Texto>Ver todas las fechas</Texto></Button></div>
    </div>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'No hay cuidados para estos filtros.' : undefined} />
    {!!consulta.datos?.data.length && <ol className="grid gap-3">{consulta.datos.data.map(item => {
      const debido = new Date(item.fecha_programada).getTime() <= ahora
      return <li key={item.cuidado_ocurrencia_id} className="min-w-0"><article className="grid min-w-0 gap-3 rounded-md border border-line-soft bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid min-w-0 gap-1"><p className="text-sm text-muted" translate="no">{item.adulto}</p><h3 className="font-bold text-ink wrap-anywhere" translate="no">{item.titulo}</h3>
          <p className="text-sm text-ink-2">{tr(item.necesidad_nombre)}</p>
          {item.descripcion && <p className="text-sm text-ink-2 whitespace-pre-line wrap-anywhere" translate="no">{item.descripcion}</p>}
          <time dateTime={item.fecha_programada} className="text-sm font-semibold text-navy">{fechaHora(item.fecha_programada)}</time>
          {item.cantidad !== null && <p className="text-sm text-ink-2"><Texto>Cantidad indicada: </Texto><span translate="no">{item.cantidad} {item.unidad_medida}</span></p>}
          {item.frecuencia_uso && <p className="text-sm text-ink-2 wrap-anywhere" translate="no">{item.frecuencia_uso}</p>}
          <p className="text-sm text-muted"><Texto>Responsable: </Texto><span translate="no">{item.responsable}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:justify-end"><Badge tone={item.estado === 'pendiente' ? 'warning' : item.estado === 'realizada' ? 'success' : 'neutral'}>{tr(ESTADOS[item.estado])}</Badge>
          {item.estado !== 'pendiente' && item.estado !== 'cancelada' && <Badge tone={item.revision === 'observada' ? 'warning' : 'neutral'}>{tr(REVISIONES[item.revision])}</Badge>}
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {item.puede_registrar && <Button size="sm" disabled={!enLinea || !debido} onClick={() => setSeleccion({ item })}><Texto>Registrar constancia</Texto></Button>}
          {item.puede_revisar && <Button size="sm" variant="outline" disabled={!enLinea} onClick={() => setSeleccion({ item, revisar: true })}><Texto>Revisar constancia</Texto></Button>}
          <Button size="sm" variant="ghost" onClick={() => setSeleccion({ item, ver: true })}><Texto>Ver detalle</Texto></Button>
        </div>
        {item.puede_registrar && !debido && <p className="text-sm text-muted sm:col-span-2"><Texto>El registro se habilita al llegar la hora programada.</Texto></p>}
      </article></li>
    })}</ol>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
    {seleccion && <Card className="grid gap-4">
      {seleccion.ver ? <><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold"><Texto>Detalle del cuidado</Texto></h3><Button size="sm" variant="ghost" onClick={() => setSeleccion(undefined)}><Texto>Cerrar detalle</Texto></Button></div>
        <p translate="no">{seleccion.item.adulto} · {seleccion.item.titulo}</p>
        {seleccion.item.observacion && <p className="whitespace-pre-line text-sm text-ink-2 wrap-anywhere" translate="no">{seleccion.item.observacion}</p>}
        {seleccion.item.registrado_en && <p className="text-sm text-muted"><Texto>Registrada: </Texto>{fechaHora(seleccion.item.registrado_en)}</p>}
        {seleccion.item.registrado_por_nombre && <p className="text-sm text-muted"><Texto>Registrada por: </Texto><span translate="no">{seleccion.item.registrado_por_nombre}</span></p>}
        {seleccion.item.revisado_por_nombre && <p className="text-sm text-muted"><Texto>Revisada por: </Texto><span translate="no">{seleccion.item.revisado_por_nombre}</span></p>}
        {seleccion.item.observacion_revision && <Aviso tipo="info"><span translate="no">{seleccion.item.observacion_revision}</span></Aviso>}
        <AdjuntosCuidado base={props.base} token={props.token} tipo="administracion" referencia={seleccion.item.cuidado_ocurrencia_id} />
      </> : <Constancia key={seleccion.item.cuidado_ocurrencia_id + String(seleccion.revisar)} item={seleccion.item} revisar={!!seleccion.revisar} props={props} cerrar={() => setSeleccion(undefined)} guardado={() => { setSeleccion(undefined); cambio() }} />}
    </Card>}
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
    <header className="grid gap-2"><h2 className="text-xl font-bold"><Texto>Cuidados y pendientes</Texto></h2><p className="text-sm text-ink-2"><Texto>Consulta las atenciones por adulto, registra lo realizado y revisa las evidencias desde su agenda.</Texto></p></header>
    {pendientes.datos && <dl className="grid grid-cols-2 gap-3 rounded-md border border-line-soft bg-surface p-4 lg:grid-cols-4">{[
      ['Alertas activas', pendientes.datos.alertas_activas], ['Necesidades pendientes', pendientes.datos.necesidades_pendientes], ['Tareas para hoy o vencidas', pendientes.datos.tareas_pendientes], ['Cuidados para registrar', pendientes.datos.administraciones_pendientes],
    ].map(([label, numero]) => <div key={label} className="grid gap-1"><dt className="text-sm text-muted">{tr(label)}</dt><dd className="text-2xl font-bold text-ink">{numero}</dd></div>)}</dl>}
    <div className="grid gap-2 rounded-md border border-line-soft bg-surface p-4"><Estado consulta={adultos} /><SelectField label={tr('Filtrar por adulto mayor')} value={adulto?.envejeciente_id ?? ''} onChange={e => setAdulto(opciones.find(a => a.envejeciente_id === e.target.value))} options={[{ value: '', label: 'Todos los adultos' }, ...opciones.map(a => ({ value: a.envejeciente_id, label: `${a.nombres} ${a.apellidos}`, traducir: false }))]} />{adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}</div>
    <div className="[&>[role=tablist]]:grid [&>[role=tablist]]:grid-cols-2 sm:[&>[role=tablist]]:flex"><Segmented<Vista> label={tr('Contenido de la agenda')} options={vistas} value={vista} onChange={v => { setVista(v); setParams(v === 'alertas' ? { bandeja: 'alertas' } : {}) }} /></div>
    {vista === 'administraciones' && <Administraciones key={adulto?.envejeciente_id ?? 'todos'} props={props} adultoId={adulto?.envejeciente_id ?? ''} revision={revision} cambio={() => setRevision(n => n + 1)} />}
    {vista === 'tareas' && <AgendaTareas {...props} adultoId={adulto?.envejeciente_id} filtroAdultoExterno />}
    {vista === 'necesidades' && <Necesidades key={adulto?.envejeciente_id ?? 'todos'} {...props} adultoId={adulto?.envejeciente_id} adultoActivo={adulto ? true : undefined} />}
    {vista === 'alertas' && <Alertas key={adulto?.envejeciente_id ?? 'todos'} {...props} adultoId={adulto?.envejeciente_id} alLeerAviso={() => setRevision(n => n + 1)} />}
  </section>
}
