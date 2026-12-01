import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/* Bandeja conectada de alertas y casos prioritarios · ID06, RF-04/05/18. © 2026 Equipo CuidaRed – INTEC. */
import { avisar } from '@/domain/avisos'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronRight } from '@/components/icons'
import { useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Chip, Datum, IconTile, Segmented, SelectField, type Tone } from '@/components/ui'
import { TableroSeguimiento } from './tablero-seguimiento'
import { fechaHora } from '@/domain/dates'
import { api, ApiError, type CuentaMe } from '../client'
import { recibeAvisosDeAlertas } from '../cuentas-datos'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import { NotificacionesPush } from './notificaciones-push'
import { AdjuntosCuidado } from './cuidados-adjuntos'
import type { AdultoNombre, OperacionProps } from './visitas'

const ESTADOS = {
  pendiente: { nombre: 'Pendiente', tono: 'danger' },
  en_proceso: { nombre: 'En atención', tono: 'warning' },
  resuelta: { nombre: 'Resuelta', tono: 'success' },
} satisfies Record<string, { nombre: string; tono: Tone }>

const FUENTES = {
  riesgo: 'Factor de riesgo',
  necesidad: 'Necesidad registrada',
  visita: 'Visita realizada de referencia',
  perfil: 'Alta del expediente',
}

type Bandeja = 'casos' | 'alertas' | 'avisos'

const BANDEJAS: { value: Bandeja; label: string }[] = [
  { value: 'casos', label: 'Casos prioritarios' },
  { value: 'alertas', label: 'Alertas' },
  { value: 'avisos', label: 'Notificaciones' },
]

interface Alerta {
  alerta_envejeciente_id: string
  envejeciente_id: string
  nombres: string
  apellidos: string
  tipo: { codigo: string; nombre: string }
  prioridad: { nombre: string; orden: number }
  descripcion: string | null
  contexto_necesidad?: { nombre: string; descripcion: string | null; cantidad: number | null; unidad_medida: string | null } | null
  estado: keyof typeof ESTADOS
  fecha_alerta: string
  fecha_atencion: string | null
  accion_tomada: string | null
  atendida_por: string | null
  cierre_automatico: boolean
  fuente: { tipo: keyof typeof FUENTES; referencia_id: string } | null
  es_prioritaria: boolean
}

interface Caso {
  envejeciente_id: string
  nombres: string
  apellidos: string
  fecha_alerta: string
  total_alertas: number
  alertas: Alerta[]
}

interface Notificacion {
  notificacion_id: string
  alerta_envejeciente_id: string | null
  mensaje: string
  estado: 'no_leida' | 'leida' | 'archivada'
  fecha_notificacion: string
  fecha_lectura: string | null
}

interface TipoAlerta { codigo: string; nombre: string }
type PropsBandeja = Pick<OperacionProps, 'base' | 'token'> & { abrir: (id: string) => void; revision: number; adultoId?: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function EstadoAlerta({ valor }: { valor: Alerta['estado'] }) {
  return <Badge tone={ESTADOS[valor].tono}>{tr(ESTADOS[valor].nombre)}</Badge>
}

function ContextoAlerta({ alerta }: { alerta: Alerta }) {
  const contexto = alerta.contexto_necesidad
  if (!contexto) return alerta.descripcion ? <p className="text-sm text-ink-2 whitespace-pre-line wrap-anywhere" translate="no">{alerta.descripcion}</p> : null
  return <div className="grid gap-1 text-sm text-ink-2 wrap-anywhere"><p><span translate="no">{alerta.nombres} {alerta.apellidos}</span> <Texto>necesita </Texto><span translate="no">{contexto.nombre}</span>{contexto.cantidad !== null && <> · <span translate="no">{contexto.cantidad} {contexto.unidad_medida}</span></>}</p>{contexto.descripcion && <p className="whitespace-pre-line" translate="no">{contexto.descripcion}</p>}</div>
}

function TarjetaAlerta({ alerta, abrir, mostrarAdulto, tablero }: {
  alerta: Alerta; abrir: (id: string) => void; mostrarAdulto?: boolean; tablero?: boolean
}) {
  return (
    <Card className={`grid grid-cols-1 min-w-0 gap-3 ${tablero ? '' : 'sm:flex sm:items-start sm:justify-between'}`}>
      <div className="flex min-w-0 flex-1 gap-3">
        <IconTile size={40}><Bell size={19} aria-hidden /></IconTile>
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
          <h3 className="font-semibold text-ink wrap-anywhere">{tr(alerta.tipo.nombre)}</h3>
          {mostrarAdulto && <p className="text-sm text-ink-2 wrap-anywhere">{alerta.nombres} {alerta.apellidos}</p>}
          <ContextoAlerta alerta={alerta} />
          <p className="text-xs text-muted wrap-anywhere"><time dateTime={alerta.fecha_alerta}>{tr(fechaHora(alerta.fecha_alerta))}</time></p>
          <div className="flex flex-wrap gap-1.5">
            <EstadoAlerta valor={alerta.estado} />
            <Badge tone={alerta.es_prioritaria ? 'danger' : 'neutral'}><Texto>{"Prioridad "}</Texto>{tr(alerta.prioridad.nombre)}</Badge>
          </div>
        </div>
      </div>
      <Button variant="ghost" size="sm" className="justify-self-start" icon={<ChevronRight size={18} aria-hidden />}
        aria-label={tr(`Ver alerta: ${tr(alerta.tipo.nombre)}, ${alerta.nombres} ${alerta.apellidos}`)}
        onClick={() => abrir(alerta.alerta_envejeciente_id)}><Texto>{"Ver alerta"}</Texto></Button>
    </Card>
  )
}

function DetalleAlerta({ base, token, cuenta, id, revision, cambio }: OperacionProps & { id: string; revision: number; cambio: () => void }) {
  const [gestion, setGestion] = useState<'atender' | 'resolver'>()
  const [subiendo, setSubiendo] = useState(false)

  const enLinea = useConexionReal()
  const ruta = `${base}/alertas/${idRuta(id)}`
  const consulta = useDatos<Alerta>(ruta, token, revision)
  const alerta = consulta.datos
  const puedeResolver = (alerta?.estado === 'pendiente' || alerta?.estado === 'en_proceso') &&
    (cuenta.permisos.includes('alertas:gestionar') || cuenta.permisos.includes('alertas:cerrar'))
  const puedeAtender = alerta?.estado === 'pendiente' && cuenta.permisos.includes('alertas:gestionar')
  const guardar = async (accion?: string) => {
    try {
      await api(`${ruta}/${accion ? 'resolver' : 'en-atencion'}`, token, 'POST', accion ? { accion_tomada: accion } : {})
    } catch (error) {
      // El motor puede cerrar la alerta mientras se gestiona: se vuelve a consultar en lugar de mostrar el error de un registro ajeno.
      if (!(error instanceof ApiError) || error.code !== 'INVALID_STATE') throw error
      setGestion(undefined)
      avisar('La alerta ya no admite ese cambio porque cambió de estado. Se actualizó el detalle.', 'warning')
      cambio()
      return
    }
    setGestion(undefined)
    avisar(accion ? 'Alerta resuelta.' : 'Alerta en atención.')
    cambio()
  }
  return <>

    <Estado consulta={consulta} />
    {alerta && <Card className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold wrap-anywhere">{tr(alerta.tipo.nombre)}</h2>
        <EstadoAlerta valor={alerta.estado} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Datum label={tr("Adulto mayor")} value={`${alerta.nombres} ${alerta.apellidos}`} />
        <Datum label={tr("Prioridad")} value={tr(alerta.prioridad.nombre)} />
        <Datum label={tr("Registrada")} value={fechaHora(alerta.fecha_alerta)} />
        {alerta.fuente && <Datum label={tr("Fuente")} value={FUENTES[alerta.fuente.tipo]} />}
        {alerta.fecha_atencion && <Datum label={tr("Fecha de atención")} value={fechaHora(alerta.fecha_atencion)} />}
        {alerta.atendida_por && <Datum label={tr("Atendida por")} value={alerta.atendida_por} />}
      </div>
      {alerta.cierre_automatico && <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"La alerta se cerró automáticamente al dejar de cumplirse su causa."}</Texto></p>}
      <ContextoAlerta alerta={alerta} />
      {alerta.accion_tomada && <section className="grid grid-cols-1 gap-1">
        <h3 className="font-semibold wrap-anywhere"><Texto>{"Acción tomada"}</Texto></h3>
        <p className="text-sm text-ink-2 whitespace-pre-line wrap-anywhere">{tr(alerta.accion_tomada)}</p>
      </section>}
      {gestion !== 'resolver' && <AdjuntosCuidado base={base} token={token} tipo="alerta" referencia={id} />}
      {(puedeResolver || puedeAtender) && !gestion && <div className="flex flex-wrap gap-2">
        {puedeAtender && <Button variant="outline" size="sm" onClick={() => setGestion('atender')} disabled={!enLinea}><Texto>{"Iniciar atención"}</Texto></Button>}
        {puedeResolver && <Button size="sm" onClick={() => setGestion('resolver')} disabled={!enLinea}><Texto>{"Resolver alerta"}</Texto></Button>}
      </div>}
    </Card>}
    {puedeAtender && gestion === 'atender' && <Formulario titulo={tr("Iniciar atención")} accion="Confirmar inicio" disabled={!enLinea}
      cancelar={() => setGestion(undefined)} campos={[]} exito="" enviar={() => guardar()} />}
    {puedeResolver && gestion === 'resolver' && <Formulario titulo={tr("Resolver alerta")} accion="Confirmar resolución" disabled={!enLinea} submitDisabled={subiendo}
      cancelar={() => setGestion(undefined)}
      campos={[{ name: 'accion', type: 'textarea', label: 'Acción tomada', max: 500 }]}
      exito="" enviar={async (datos) => {
        const accion = campo(datos, 'accion')
        if (!accion) throw new Error('Describe la acción tomada.')
        await guardar(accion)
      }}><AdjuntosCuidado base={base} token={token} tipo="alerta" referencia={id} permiteSubir alOcuparse={setSubiendo} /></Formulario>}
  </>
}

function Casos({ base, token, abrir, revision, adultoId }: PropsBandeja) {
  const consulta = usePagina<Caso>(`${base}/casos-prioritarios`, token, revision, { filters: adultoId ? { envejeciente_id: adultoId } : undefined })
  return <section className="grid grid-cols-1 gap-4" aria-label={tr("Casos prioritarios")}>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin casos prioritarios abiertos.' : undefined} />
    {consulta.datos?.data.map((caso) => (
      <section key={caso.envejeciente_id} className="grid grid-cols-1 gap-2 rounded-md border border-line-soft bg-bg p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold wrap-anywhere">{caso.nombres} {caso.apellidos}</h2>
          <p className="text-sm text-ink-2 wrap-anywhere">{tr(caso.total_alertas)} {tr(caso.total_alertas === 1 ? 'alerta abierta' : 'alertas abiertas')}</p>
        </div>
        <ul className="grid grid-cols-1 gap-2">
          {caso.alertas.map((alerta) => <li key={alerta.alerta_envejeciente_id}><TarjetaAlerta alerta={alerta} abrir={abrir} /></li>)}
        </ul>
      </section>
    ))}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

function ListaAlertas({ base, token, cuenta, abrir, revision, adultoInicial, adultoId }: PropsBandeja & { cuenta: CuentaMe; adultoInicial?: string }) {
  const [vista, setVista] = useState<'lista' | 'tablero'>('lista')
  const puedeVerAdultos = cuenta.permisos.includes('adultos:ver')
  const [estado, fijarEstado] = useState('')
  const [tipo, fijarTipo] = useState('')
  const [adulto, fijarAdulto] = useState(adultoId ?? (puedeVerAdultos && adultoInicial && UUID.test(adultoInicial) ? adultoInicial : ''))
  const tipos = useDatos<TipoAlerta[]>('/catalogos/tipos-alerta', token)
  const adultos = usePagina<AdultoNombre>(puedeVerAdultos ? `${base}/envejecientes` : null, token, 0, { limit: 100, filters: { estado: 'activo' } })
  const opcionesAdulto = adultos.datos?.data ?? []
  // El adulto elegido puede quedar fuera de la página de opciones (enlace desde su expediente): se consulta su nombre aparte.
  const fueraDeLista = adulto !== '' && !opcionesAdulto.some((item) => item.envejeciente_id === adulto)
  const perfil = useDatos<AdultoNombre>(fueraDeLista && adultos.datos ? `${base}/envejecientes/${idRuta(adulto)}` : null, token)
  const consulta = usePagina<Alerta>(`${base}/alertas`, token, revision, {
    filters: { ...(estado && { estado }), ...(tipo && { tipo }), ...(adulto && { envejeciente_id: adulto }) },
  })
  return <section className="grid grid-cols-1 gap-3" aria-label={tr("Listado de alertas")}>
    <Segmented label={tr('Vista de alertas')} options={[{ value: 'lista', label: 'Listado' }, { value: 'tablero', label: 'Tablero' }]} value={vista} onChange={setVista} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <SelectField label={tr("Estado de la alerta")} value={estado} onChange={(event) => fijarEstado(event.currentTarget.value)}
        options={[{ value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, info]) => ({ value, label: info.nombre }))]} />
      <SelectField label={tr("Tipo de alerta")} value={tipo} onChange={(event) => fijarTipo(event.currentTarget.value)}
        options={[{ value: '', label: 'Todos los tipos' }, ...(tipos.datos ?? []).map((item) => ({ value: item.codigo, label: item.nombre }))]} />
      {puedeVerAdultos && !adultoId && <SelectField label={tr("Adulto mayor")} value={adulto} onChange={(event) => fijarAdulto(event.currentTarget.value)}
        options={[
          { value: '', label: 'Todos los adultos' },
          ...(fueraDeLista ? [{ value: adulto, label: perfil.datos ? `${perfil.datos.nombres} ${perfil.datos.apellidos}` : 'Adulto seleccionado' }] : []),
          ...opcionesAdulto.map((item) => ({ value: item.envejeciente_id, label: `${item.nombres} ${item.apellidos}`, traducir: false })),
        ]} />}
    </div>
    {adultos.datos && adultos.datos.meta.totalPages > 1 &&
      <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin alertas en este listado.' : undefined} />
    {vista === 'tablero' && consulta.datos ? <TableroSeguimiento titulo="Tablero de alertas" items={consulta.datos.data}
      columnas={Object.entries(ESTADOS).map(([codigo, e]) => ({ codigo, nombre: e.nombre, tono: e.tono }))}
      estado={a => a.estado} id={a => a.alerta_envejeciente_id} render={a => <TarjetaAlerta alerta={a} abrir={abrir} mostrarAdulto tablero />} />
    : !!consulta.datos?.data.length && <ul className="grid grid-cols-1 gap-3">
      {consulta.datos.data.map((alerta) => <li key={alerta.alerta_envejeciente_id}><TarjetaAlerta alerta={alerta} abrir={abrir} mostrarAdulto /></li>)}
    </ul>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

function Notificaciones({ base, token, abrir, revision, cambio }: PropsBandeja & { cambio: () => void }) {
  const [confirmacion, setConfirmacion] = useState(false)
  const [estado, fijarEstado] = useState('')
  const enLinea = useConexionReal()
  const consulta = usePagina<Notificacion>(`${base}/notificaciones-alerta`, token, revision, { filters: estado ? { estado } : undefined })
  return <section className="grid grid-cols-1 gap-3" aria-label={tr("Notificaciones de alertas")}>
    <div className="max-w-sm">
      <SelectField label={tr("Lectura de notificaciones")} value={estado} onChange={(event) => fijarEstado(event.currentTarget.value)}
        options={[{ value: '', label: 'Todas' }, { value: 'no_leida', label: 'Sin leer' }, { value: 'leida', label: 'Leídas' }]} />
    </div>
    {confirmacion && <p role="status" className="rounded-sm bg-teal-100 p-3 text-sm font-semibold"><Texto>{"Notificación marcada como leída."}</Texto></p>}
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin notificaciones de alertas.' : undefined} />
    {consulta.datos?.data.map((aviso) => (
      <Card key={aviso.notificacion_id} className="grid grid-cols-1 gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold whitespace-pre-line wrap-anywhere">{tr(aviso.mensaje)}</p>
          <Badge tone={aviso.estado === 'no_leida' ? 'info' : 'neutral'}>
            {tr(aviso.estado === 'no_leida' ? 'Sin leer' : aviso.estado === 'archivada' ? 'Archivada' : 'Leída')}
          </Badge>
        </div>
        <time className="text-sm text-muted" dateTime={aviso.fecha_notificacion}>{tr(fechaHora(aviso.fecha_notificacion))}</time>
        {aviso.fecha_lectura && <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Leída el "}</Texto><time dateTime={aviso.fecha_lectura}>{tr(fechaHora(aviso.fecha_lectura))}</time></p>}
        {aviso.alerta_envejeciente_id && <div><Button variant="ghost" size="sm" onClick={() => {
          if (aviso.alerta_envejeciente_id) abrir(aviso.alerta_envejeciente_id)
        }}><Texto>{"Ver alerta"}</Texto></Button></div>}
        {aviso.estado === 'no_leida' && <Formulario titulo={tr("Lectura de la notificación")} campos={[]} accion="Marcar como leída"
          disabled={!enLinea} exito="Notificación marcada como leída." enviar={async () => {
            await api(`${base}/notificaciones-alerta/${idRuta(aviso.notificacion_id)}/leer`, token, 'POST', {})
            setConfirmacion(true)
            cambio()
          }} />}
      </Card>
    ))}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

export function Alertas({ alLeerAviso, adultoId, ...props }: OperacionProps & { alLeerAviso: () => void; adultoId?: string }) {
  const { base, token, cuenta } = props
  const puedeRecibirAvisos = recibeAvisosDeAlertas(cuenta)
  const [parametros, fijarParametros] = useSearchParams()
  // Quien no recibe avisos no tiene bandeja de notificaciones: solo vería una lista vacía.
  const bandejas = BANDEJAS.filter((item) => item.value !== 'avisos' || (puedeRecibirAvisos && !adultoId))
  const bandeja = bandejas.find((item) => item.value === parametros.get('bandeja'))?.value ?? 'casos'
  // /alertas?alerta=<id> (enlace desde Notificaciones) abre directamente el detalle de esa alerta.
  const [id, abrir] = useState<string | undefined>(() => { const pedida = parametros.get('alerta'); return pedida && UUID.test(pedida) ? pedida : undefined })
  const [revision, setRevision] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  const bandejaRef = useRef<HTMLDivElement>(null)
  const anterior = useRef(id)
  useEffect(() => {
    if (id === anterior.current) return
    anterior.current = id
    const destino = id ? panel.current : bandejaRef.current
    destino?.focus({ preventScroll: true })
    destino?.scrollIntoView({ block: 'nearest' })
  }, [id])
  const cambio = () => setRevision((n) => n + 1)
  const listado = { base, token, abrir, revision, adultoId }
  return <section className="grid grid-cols-1 gap-4">
    <div ref={bandejaRef} tabIndex={-1} hidden={!!id} className="space-y-4 outline-none">
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Bandeja de alertas")}>
        {bandejas.map((item) => <Chip key={item.value} active={bandeja === item.value}
          onClick={() => fijarParametros(item.value === 'casos' ? {} : { bandeja: item.value }, { replace: true })}>{tr(item.label)}</Chip>)}
      </div>
      {bandeja === 'casos' && <Casos {...listado} />}
      {bandeja === 'alertas' && <ListaAlertas {...listado} cuenta={cuenta} adultoInicial={parametros.get('adulto') ?? undefined} />}
      {bandeja === 'avisos' && <>
        <NotificacionesPush token={token} />
        <Notificaciones {...listado} cambio={() => { cambio(); alLeerAviso() }} />
      </>}
    </div>
    {id && <div ref={panel} tabIndex={-1} className="grid grid-cols-1 gap-3 outline-none">
      <div><Button variant="outline" size="sm" onClick={() => abrir(undefined)}><Texto>{"Volver a la bandeja"}</Texto></Button></div>
      <DetalleAlerta {...props} id={id} revision={revision} cambio={cambio} />
    </div>}
  </section>
}
