import { RegistroNecesidad } from './necesidad-registro'
import { AdjuntosCuidado } from './cuidados-adjuntos'
import type { PlanCuidado } from './cuidados-modelo'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/* Registro y consulta de necesidades conectadas · ID05, RF-03/RF-10. © 2026 Equipo CuidaRed – INTEC. */
import { avisar } from '@/domain/avisos'
import { useEffect, useRef, useState } from 'react'
import { ChevronRight, HandHelping, Plus } from '@/components/icons'
import { Badge, Button, Card, Datum, IconTile, Segmented, SelectField, TextareaField, type Tone } from '@/components/ui'
import { TableroSeguimiento } from './tablero-seguimiento'
import { fechaHora } from '@/domain/dates'
import { api } from '../client'
import type { ColaOperaciones } from './cola-operaciones'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import type { AdultoNombre, OperacionProps } from './visitas'

const ESTADOS = {
  pendiente: { nombre: 'Pendiente', tono: 'warning' },
  en_proceso: { nombre: 'En proceso', tono: 'info' },
  resuelta: { nombre: 'Resuelta', tono: 'success' },
  cancelada: { nombre: 'Cancelada', tono: 'neutral' },
} satisfies Record<string, { nombre: string; tono: Tone }>

export interface Necesidad {
  envejeciente_necesidad_id: string
  envejeciente_id: string
  envejeciente_nombre: string
  envejeciente_estado: 'activo' | 'inactivo' | 'fallecido'
  necesidad_id: number
  necesidad_nombre: string
  tipo_necesidad_id: number
  tipo_necesidad_nombre: string
  prioridad_id: number
  prioridad: string
  estado: keyof typeof ESTADOS
  descripcion: string | null
  cantidad: number | null
  unidad_medida: string | null
  fecha_necesidad: string
  fecha_actualizacion: string
  usuario_responsable_id: string | null
  responsable: string | null
  indicacion_medica_id: string | null
  fecha_resolucion: string | null
  motivo_resolucion: string | null
  plan_cuidado?: PlanCuidado | null
  registrado_por?: string | null
  es_recurrente: boolean
}

interface EventoNecesidad {
  necesidad_evento_id: string
  fecha: string
  actor: string | null
  estado_anterior: Necesidad['estado'] | null
  estado: Necesidad['estado']
  prioridad: string
  prioridad_anterior: string | null
  responsable_anterior: string | null
  responsable: string | null
  motivo: string | null
}

export interface TipoNecesidad { tipo_necesidad_id: number; nombre: string }
export interface ItemNecesidad { necesidad_id: number; nombre: string; tipo_necesidad_id: number }
export interface Prioridad { prioridad_id: number; nombre: string }
interface Responsable { usuario_id: string; nombre: string }
interface ExpedienteNecesidad { adultoId?: string; adultoActivo?: boolean }

const OPCIONES_ESTADO = Object.entries(ESTADOS).map(([value, info]) => ({ value, label: info.nombre }))
const TRANSICIONES: Record<Necesidad['estado'], Necesidad['estado'][]> = {
  pendiente: ['en_proceso', 'resuelta', 'cancelada'],
  en_proceso: ['resuelta', 'cancelada'],
  resuelta: [],
  cancelada: [],
}

function EstadoNecesidad({ valor }: { valor: Necesidad['estado'] }) {
  return <Badge tone={ESTADOS[valor].tono}>{tr(ESTADOS[valor].nombre)}</Badge>
}

function HistorialNecesidad({ ruta, token, revision }: { ruta: string; token: string; revision: number }) {
  const consulta = usePagina<EventoNecesidad>(`${ruta}/historial`, token, revision)
  return <section className="grid grid-cols-1 gap-2" aria-label={tr("Historial de la necesidad")}>
    <h3 className="font-semibold wrap-anywhere"><Texto>{"Historial de la necesidad"}</Texto></h3>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin cambios registrados.' : undefined} />
    {!!consulta.datos?.data.length && <ol className="grid grid-cols-1 gap-2">
      {consulta.datos.data.map((evento) => (
        <li key={evento.necesidad_evento_id}>
          <Card className="grid grid-cols-1 gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <EstadoNecesidad valor={evento.estado} />
              <span className="text-sm text-ink-2">{tr(evento.prioridad_anterior && evento.prioridad_anterior !== evento.prioridad
                ? `Prioridad: ${evento.prioridad_anterior} → ${evento.prioridad}` : `Prioridad ${evento.prioridad}`)}</span>
            </div>
            {!!(evento.responsable_anterior || evento.responsable) && evento.responsable_anterior !== evento.responsable &&
              <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Responsable: "}</Texto>{tr(evento.responsable ?? 'Sin asignar')}</p>}
            <div className="flex flex-wrap gap-x-2 text-sm text-muted">
              <time dateTime={evento.fecha}>{tr(fechaHora(evento.fecha))}</time>
              {evento.actor && <span className="wrap-anywhere">· {tr(evento.actor)}</span>}
            </div>
            {evento.motivo && <p className="text-sm whitespace-pre-line wrap-anywhere">{evento.motivo}</p>}
          </Card>
        </li>
      ))}
    </ol>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

function DetalleNecesidad({ base, token, cuenta, usuarioId, id, reciente, cola, revision, cambio, adultoActivo }: OperacionProps & {
  id: string; reciente?: Necesidad; cola: ColaOperaciones; revision: number; cambio: () => void; adultoActivo?: boolean
}) {
  const [gestion, fijarGestion] = useState<'prioridad' | 'estado'>()
  const [estado, fijarEstado] = useState('')
  const enLinea = useConexionReal()
  const ruta = `${base}/necesidades/${idRuta(id)}`
  const consulta = useDatos<Necesidad>(ruta, token, revision)
  const puedeSinConexion = cuenta.permisos.includes('sync:usar')
  const necesidad = consulta.datos ?? (!enLinea && !consulta.error && puedeSinConexion ? reciente : undefined)
  if (!necesidad) return <Estado consulta={consulta} />

  const pendiente = cola.capturas.some((c) => c.cuentaId === cuenta.cuenta_id
    && c.operacion.entidad === 'necesidad' && c.operacion.registro_id === id)
  const puedeEditar = adultoActivo !== false && cuenta.permisos.includes('necesidades:actualizar')
    && necesidad.envejeciente_estado === 'activo' && TRANSICIONES[necesidad.estado].length > 0 && !pendiente
  const cierre = estado === 'resuelta' || estado === 'cancelada'
  const cerrar = () => { fijarGestion(undefined); fijarEstado('') }
  return <>
    <Card className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-muted wrap-anywhere">{tr(necesidad.tipo_necesidad_nombre)}</p>
          <h2 className="text-xl font-bold wrap-anywhere">{necesidad.plan_cuidado?.medicamento?.nombre ?? tr(necesidad.necesidad_nombre)}</h2>
        </div>
        <EstadoNecesidad valor={necesidad.estado} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Datum label={tr("Adulto mayor")} value={necesidad.envejeciente_nombre} />
        <Datum label={tr("Prioridad")} value={necesidad.prioridad} />
        <Datum label={tr("Registrada")} value={fechaHora(necesidad.fecha_necesidad)} />
        <Datum label={tr("Responsable")} value={necesidad.responsable ?? 'Sin asignar'} />
        {necesidad.cantidad !== null && <Datum label={tr("Cantidad")} value={`${necesidad.cantidad} ${necesidad.unidad_medida ?? ''}`.trim()} />}
        {necesidad.fecha_resolucion && <Datum label={tr("Fecha de resolución")} value={fechaHora(necesidad.fecha_resolucion)} />}
        {necesidad.indicacion_medica_id && <Datum label={tr("Indicación médica")} value="Vinculada al expediente" />}
        {necesidad.plan_cuidado?.medicamento && <Datum label={tr("Frecuencia indicada")} value={necesidad.plan_cuidado.medicamento.frecuencia_uso} />}
        {necesidad.es_recurrente && <Datum label={tr("Recurrencia")} value="Recurrente" />}
      </div>
      {necesidad.descripcion && <section className="grid grid-cols-1 gap-1">
        <h3 className="font-semibold wrap-anywhere"><Texto>{"Descripción"}</Texto></h3>
        <p className="text-sm text-ink-2 whitespace-pre-line wrap-anywhere">{necesidad.descripcion}</p>
      </section>}
      {necesidad.plan_cuidado && <section className="grid gap-2 rounded-md border border-line-soft bg-bg p-3" aria-label={tr('Programación del cuidado')}>
        <h3 className="font-semibold"><Texto>Programación del cuidado</Texto></h3>
        <p className="text-sm text-ink-2"><Texto>Inicio: </Texto><time dateTime={necesidad.plan_cuidado.programacion.fecha_inicio}>{necesidad.plan_cuidado.programacion.fecha_inicio}</time><Texto> · Horarios: </Texto>{necesidad.plan_cuidado.programacion.horas.join(', ')}</p>
        <p className="text-sm text-ink-2">{tr(necesidad.plan_cuidado.programacion.frecuencia === 'unica' ? 'Una sola vez' : necesidad.plan_cuidado.programacion.frecuencia === 'diaria' ? 'Todos los días' : necesidad.plan_cuidado.programacion.frecuencia === 'semanal' ? 'Días de la semana seleccionados' : 'Por intervalo de horas')}
          {necesidad.plan_cuidado.programacion.intervalo_horas && <> · {necesidad.plan_cuidado.programacion.intervalo_horas} <Texto>horas</Texto></>}
          {necesidad.plan_cuidado.programacion.dias_semana && <> · {necesidad.plan_cuidado.programacion.dias_semana.map(d => tr(['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'][d-1]!)).join(', ')}</>}
        </p>
        <p className="text-sm text-ink-2">{tr(necesidad.plan_cuidado.programacion.fin === 'nunca' ? 'Sin fecha de fin' : necesidad.plan_cuidado.programacion.fin === 'fecha' ? 'Fecha de fin' : 'Cantidad de ocurrencias')}: {necesidad.plan_cuidado.programacion.fecha_fin ?? necesidad.plan_cuidado.programacion.ocurrencias ?? tr('Continúa hasta que se cierre la necesidad')}</p>
      </section>}
      {necesidad.motivo_resolucion && <section className="grid grid-cols-1 gap-1">
        <h3 className="font-semibold wrap-anywhere"><Texto>{"Motivo de resolución"}</Texto></h3>
        <p className="text-sm text-ink-2 whitespace-pre-line wrap-anywhere">{tr(necesidad.motivo_resolucion)}</p>
      </section>}
      {necesidad.envejeciente_estado !== 'activo' &&
        <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Los cambios requieren un expediente activo."}</Texto></p>}
      {puedeEditar && !gestion && <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!enLinea} onClick={() => fijarGestion('prioridad')}><Texto>{"Editar prioridad y responsable"}</Texto></Button>
        <Button size="sm" disabled={!enLinea && !puedeSinConexion} onClick={() => fijarGestion('estado')}><Texto>{"Cambiar estado"}</Texto></Button>
      </div>}
    </Card>
    {puedeEditar && gestion === 'prioridad' && <EditarNecesidad base={base} token={token} ruta={ruta} necesidad={necesidad}
      cancelar={cerrar} guardada={() => { cerrar(); cambio() }} />}
    {puedeEditar && gestion === 'estado' && <Formulario titulo={tr("Cambiar estado de la necesidad")} accion="Confirmar estado"
      disabled={!enLinea && !puedeSinConexion} submitDisabled={!estado} cancelar={cerrar} campos={[]}
      exito="" enviar={async (datos) => {
        const motivo = campo(datos, 'motivo')
        if (cierre && motivo.length < 3) throw new Error('Escribe el motivo del cierre.')
        const cuerpo = { estado, ...(cierre && { motivo }) }
        if (!navigator.onLine) {
          await cola.agregar(cuenta.cuenta_id, {
            entidad: 'necesidad', tipo: 'cambiar_estado', registro_id: id, datos: cuerpo,
            base_actualizado_en: new Date(necesidad.fecha_actualizacion).toISOString(),
          })
        } else {
          await api(`${ruta}/estado`, token, 'POST', cuerpo)
          avisar('Estado de la necesidad actualizado.')
        }
        cerrar()
        cambio()
      }}>
      <SelectField label={tr("Nuevo estado")} required value={estado} placeholder={tr("Selecciona el estado")}
        options={TRANSICIONES[necesidad.estado].map((value) => ({ value, label: ESTADOS[value].nombre }))}
        onChange={(event) => fijarEstado(event.currentTarget.value)} />
      {cierre && <TextareaField label={tr("Motivo del cierre")} name="motivo" required minLength={3} maxLength={500} />}
      {cierre && necesidad.plan_cuidado && <p className="rounded-md bg-blue-100 p-3 text-sm text-ink-2"><Texto>Al cerrar esta necesidad se cancelan los cuidados que quedan pendientes. Se conservan las constancias ya registradas.</Texto></p>}
    </Formulario>}
    <AdjuntosCuidado base={base} token={token} tipo="necesidad" referencia={id} permiteSubir={adultoActivo !== false && necesidad.envejeciente_estado === 'activo' && ['pendiente','en_proceso'].includes(necesidad.estado) && (puedeEditar || (cuenta.permisos.includes('necesidades:registrar') && necesidad.registrado_por === usuarioId))} />
    <HistorialNecesidad ruta={ruta} token={token} revision={revision} />
  </>
}

function TarjetaNecesidad({ necesidad, abrir, tablero = false }: { necesidad: Necesidad; abrir: (id: string) => void; tablero?: boolean }) {
  return (
    <Card className={`grid h-full min-w-0 grid-cols-1 content-start gap-3 ${tablero ? '' : 'sm:flex sm:items-start sm:justify-between'}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <IconTile size={40}><HandHelping size={20} aria-hidden /></IconTile>
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
          <p className="text-xs text-muted wrap-anywhere">{tr(necesidad.tipo_necesidad_nombre)}</p>
          <h3 className="font-semibold text-ink wrap-anywhere">{tr(necesidad.necesidad_nombre)}</h3>
          <p className="text-sm text-ink-2 wrap-anywhere">{tr(necesidad.envejeciente_nombre)}</p>
          <div className="flex flex-wrap gap-1.5">
            <EstadoNecesidad valor={necesidad.estado} />
            <Badge><Texto>{"Prioridad "}</Texto>{tr(necesidad.prioridad)}</Badge>
          </div>
          <time dateTime={necesidad.fecha_necesidad} className="text-xs text-muted">{tr(fechaHora(necesidad.fecha_necesidad))}</time>
        </div>
      </div>
      <Button variant="ghost" size="sm" className="justify-self-start" icon={<ChevronRight size={18} aria-hidden />} aria-label={tr(`Ver necesidad: ${necesidad.necesidad_nombre}, ${necesidad.envejeciente_nombre}`)}
        onClick={() => abrir(necesidad.envejeciente_necesidad_id)}><Texto>{"Ver necesidad"}</Texto></Button>
    </Card>
  )
}

function Responsables({ base, token, adulto, inicial }: Pick<OperacionProps, 'base' | 'token'> & { adulto: string; inicial?: Responsable }) {
  const [responsable, fijar] = useState(inicial)
  const consulta = usePagina<Responsable>(`${base}/envejecientes/${idRuta(adulto)}/necesidades/candidatos`, token, 0, { sort: ['nombre'] })
  const disponibles = consulta.datos?.data ?? []
  const opciones = responsable && !disponibles.some((item) => item.usuario_id === responsable.usuario_id)
    ? [responsable, ...disponibles] : disponibles
  return <div className="grid grid-cols-1 gap-2">
    <Estado consulta={consulta} />
    <SelectField label={tr("Responsable (opcional)")} name="responsable" value={responsable?.usuario_id ?? ''}
      onChange={(event) => fijar(opciones.find((item) => item.usuario_id === event.currentTarget.value))}
      options={[{ value: '', label: 'Sin asignar' }, ...opciones.map((item) => ({ value: item.usuario_id, label: item.nombre, traducir: false }))]} />
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </div>
}

function ResponsablePlan({ base, token, necesidad }: Pick<OperacionProps, 'base' | 'token'> & { necesidad: Necesidad }) {
  const consulta = useDatos<Responsable[]>(`${base}/cuidados/responsables/${idRuta(necesidad.envejeciente_id)}`, token)
  const [valor, setValor] = useState(necesidad.usuario_responsable_id ?? '')
  const opciones = consulta.datos ?? []
  return <div className="grid gap-2"><Estado consulta={consulta} />
    <SelectField required name="responsable" label={tr('Cuidador asignado responsable')} value={valor} onChange={e => setValor(e.target.value)} placeholder={tr('Selecciona un cuidador')} options={opciones.map(p => ({ value: p.usuario_id, label: p.nombre, traducir: false }))} />
    {consulta.datos?.length === 0 && <p className="text-sm text-ink-2"><Texto>Asigna un cuidador vigente al adulto para continuar este plan.</Texto></p>}
  </div>
}

function EditarNecesidad({ base, token, ruta, necesidad, cancelar, guardada }: Pick<OperacionProps, 'base' | 'token'> & {
  ruta: string; necesidad: Necesidad; cancelar: () => void; guardada: () => void
}) {
  const enLinea = useConexionReal()
  const prioridades = useDatos<Prioridad[]>('/catalogos/prioridades', token)
  const responsable = necesidad.usuario_responsable_id ? {
    usuario_id: necesidad.usuario_responsable_id,
    nombre: necesidad.responsable ?? 'Responsable actual',
  } : undefined
  return <Formulario titulo={tr("Prioridad y responsable")} campos={[]} accion="Guardar cambios" cancelar={cancelar}
    disabled={!enLinea} submitDisabled={!prioridades.datos?.length}
    exito="Prioridad y responsable actualizados." enviar={async (datos) => {
      const prioridad = Number(campo(datos, 'prioridad'))
      const usuario = campo(datos, 'responsable') || null
      const cuerpo = {
        ...(prioridad !== necesidad.prioridad_id && { prioridad_id: prioridad }),
        ...(usuario !== necesidad.usuario_responsable_id && { usuario_responsable_id: usuario }),
      }
      if (!Object.keys(cuerpo).length) throw new Error('Cambia la prioridad o el responsable antes de guardar.')
      await api(ruta, token, 'PATCH', cuerpo)
      guardada()
    }}>
    <Estado consulta={prioridades} vacio={prioridades.datos?.length === 0 ? 'No hay prioridades disponibles.' : undefined} />
    {!!prioridades.datos?.length && <SelectField label={tr("Prioridad")} name="prioridad" required defaultValue={String(necesidad.prioridad_id)}
      options={prioridades.datos.map((item) => ({ value: String(item.prioridad_id), label: item.nombre }))} />}
    {necesidad.plan_cuidado ? <ResponsablePlan base={base} token={token} necesidad={necesidad} /> : <Responsables base={base} token={token} adulto={necesidad.envejeciente_id} inicial={responsable} />}
  </Formulario>
}

function ListaNecesidades({ base, token, adultoId, abrir, revision }: Pick<OperacionProps, 'base' | 'token'> & {
  adultoId?: string; abrir: (necesidad: Necesidad) => void; revision: number
}) {
  const [estado, fijarEstado] = useState('activas')
  const [vista, setVista] = useState<'lista' | 'tablero'>('lista')
  const [prioridad, fijarPrioridad] = useState('')
  const [tipo, fijarTipo] = useState('')
  const [orden, fijarOrden] = useState('-fecha_necesidad')
  const tipos = useDatos<TipoNecesidad[]>('/catalogos/tipos-necesidad', token)
  const prioridades = useDatos<Prioridad[]>('/catalogos/prioridades', token)
  const consulta = usePagina<Necesidad>(`${base}/necesidades`, token, revision, {
    sort: [orden],
    filters: {
      ...(adultoId && { envejeciente_id: adultoId }),
      ...(estado === 'activas' ? { activas: true } : estado ? { estado } : {}),
      ...(prioridad && { prioridad_id: prioridad }),
      ...(tipo && { tipo_necesidad_id: tipo }),
    },
  })

  return <section className="grid grid-cols-1 gap-3" aria-label={tr("Listado de necesidades")}>
    <Segmented label={tr('Vista de necesidades')} options={[{ value: 'lista', label: 'Listado' }, { value: 'tablero', label: 'Tablero' }]} value={vista} onChange={setVista} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SelectField label={tr("Estado de la necesidad")} value={estado} onChange={(event) => fijarEstado(event.currentTarget.value)}
        options={[{ value: 'activas', label: 'Activas' }, { value: '', label: 'Todos los estados' }, ...OPCIONES_ESTADO]} />
      <SelectField label={tr("Tipo de necesidad")} value={tipo} onChange={(event) => fijarTipo(event.currentTarget.value)}
        options={[{ value: '', label: 'Todos los tipos' }, ...(tipos.datos ?? []).map((item) => ({ value: String(item.tipo_necesidad_id), label: item.nombre }))]} />
      <SelectField label={tr("Prioridad")} value={prioridad} onChange={(event) => fijarPrioridad(event.currentTarget.value)}
        options={[{ value: '', label: 'Todas las prioridades' }, ...(prioridades.datos ?? []).map((item) => ({ value: String(item.prioridad_id), label: item.nombre }))]} />
      <SelectField label={tr("Orden")} value={orden} onChange={(event) => fijarOrden(event.currentTarget.value)}
        options={[{ value: '-fecha_necesidad', label: 'Más recientes primero' }, { value: 'prioridad', label: 'Mayor prioridad primero' }]} />
    </div>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin necesidades que coincidan con los filtros.' : undefined} />
    {vista === 'tablero' && consulta.datos ? <TableroSeguimiento titulo="Tablero de necesidades" items={consulta.datos.data}
      columnas={Object.entries(ESTADOS).map(([codigo, e]) => ({ codigo, nombre: e.nombre, tono: e.tono }))}
      estado={n => n.estado} id={n => n.envejeciente_necesidad_id} render={n => <TarjetaNecesidad necesidad={n} tablero abrir={() => abrir(n)} />} />
    : !!consulta.datos?.data.length && <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {consulta.datos.data.map((necesidad) => <li key={necesidad.envejeciente_necesidad_id} className="min-w-0">
        <TarjetaNecesidad necesidad={necesidad} abrir={() => abrir(necesidad)} />
      </li>)}
    </ul>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

export function Necesidades({ adultoId, adultoActivo, cola, ...props }: OperacionProps & ExpedienteNecesidad & { cola: ColaOperaciones }) {
  const { base, token, cuenta } = props
  const [detalle, abrir] = useState<Necesidad>()
  const [registrar, mostrarRegistro] = useState(false)
  const [revisionLocal, actualizar] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const revision = revisionLocal + cola.revision
  const enLinea = useConexionReal()
  const puedeRegistrar = cuenta.permisos.includes('necesidades:registrar') && (!adultoId || adultoActivo)
  const tipos = useDatos<TipoNecesidad[]>(puedeRegistrar ? '/catalogos/tipos-necesidad' : null, token)
  const items = useDatos<ItemNecesidad[]>(puedeRegistrar ? '/catalogos/necesidades' : null, token)
  const prioridades = useDatos<Prioridad[]>(puedeRegistrar ? '/catalogos/prioridades' : null, token)
  const adultos = usePagina<AdultoNombre>(puedeRegistrar && !adultoId ? `${base}/envejecientes` : null,
    token, 0, { filters: { estado: 'activo' } })
  const puedeRegistrarOffline = cuenta.permisos.includes('sync:usar')
    && !!tipos.datos?.length && !!items.datos?.length && !!prioridades.datos?.length
    && (!!adultoId || !!adultos.datos?.data.length)
  const pendientes = cola.capturas.filter((item) => item.cuentaId === cuenta.cuenta_id && item.operacion.entidad === 'necesidad')
  const mensaje = cola.mensaje(cuenta.cuenta_id, 'necesidad')
  const cambio = () => actualizar((n) => n + 1)
  const vista = detalle ? 'detalle' : registrar ? 'registro' : 'lista'
  const vistaAnterior = useRef(vista)
  useEffect(() => {
    if (vista === vistaAnterior.current) return
    vistaAnterior.current = vista
    const destino = vista === 'lista' ? lista.current : panel.current
    destino?.focus({ preventScroll: true })
    destino?.scrollIntoView({ block: 'nearest' })
  }, [vista])

  return <section className="grid grid-cols-1 gap-3">
    {(pendientes.length > 0 || mensaje) && <div className="grid grid-cols-1 gap-2 rounded-sm border border-blue bg-blue-100 p-3">
      <p role="status" className="text-sm font-semibold">{tr(pendientes.length)}<Texto>{" necesidad(es) pendiente(s) de sincronización. "}</Texto>{tr(mensaje)}</p>
      {pendientes.length > 0 && <>
        <p className="text-sm wrap-anywhere"><Texto>{"Las capturas se conservan mientras esta pestaña siga abierta."}</Texto></p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!enLinea} onClick={() => cola.reintentar(cuenta.cuenta_id, 'necesidad')}><Texto>{"Reintentar sincronización"}</Texto></Button>
          {pendientes.some((captura) => captura.rechazada) && <Button size="sm" variant="outline" onClick={() => cola.quitarRechazadas(cuenta.cuenta_id, 'necesidad')}><Texto>{"Descartar capturas rechazadas"}</Texto></Button>}
        </div>
      </>}
    </div>}
    <div ref={lista} tabIndex={-1} hidden={vista !== 'lista'} className="space-y-3 outline-none">
      {puedeRegistrar && <Button size="sm" icon={<Plus size={18} aria-hidden />} disabled={!enLinea && !puedeRegistrarOffline} onClick={() => mostrarRegistro(true)}><Texto>{"Registrar necesidad"}</Texto></Button>}
      {puedeRegistrar && !enLinea && !puedeRegistrarOffline &&
        <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Conéctate para consultar expedientes y catálogos antes de registrar sin conexión."}</Texto></p>}
      <ListaNecesidades base={base} token={token} adultoId={adultoId} abrir={abrir} revision={revision} />
    </div>
    {vista !== 'lista' && <div ref={panel} tabIndex={-1} className="grid grid-cols-1 gap-3 outline-none">
      {registrar && puedeRegistrar && <RegistroNecesidad {...props} cola={cola} adultoId={adultoId}
        adultos={adultos} tipos={tipos} items={items} prioridades={prioridades}
        cancelar={() => mostrarRegistro(false)} registrada={(nueva) => {
          mostrarRegistro(false)
          cambio()
          abrir(nueva)
        }} />}
      {detalle && <>
        <div><Button variant="outline" size="sm" onClick={() => abrir(undefined)}><Texto>{"Volver a necesidades"}</Texto></Button></div>
        <DetalleNecesidad {...props} id={detalle.envejeciente_necesidad_id} reciente={detalle} cola={cola}
          adultoActivo={adultoActivo} revision={revision} cambio={cambio} />
      </>}
    </div>}
  </section>
}
