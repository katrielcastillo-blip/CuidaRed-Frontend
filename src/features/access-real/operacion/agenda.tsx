import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Agenda de cuidado y evidencias conectadas · RF-16, RS-013.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { avisar } from '@/domain/avisos'
import { useState } from 'react'
import { ArrowLeft, CalendarDays, CalendarPlus, ClipboardCheck, Repeat, UserRound, WifiOff } from '@/components/icons'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Checkbox, CheckboxGroup, ChoicePills, IconTile, Segmented, SelectField, TextField, type Tone } from '@/components/ui'
import { MAX_OCURRENCIAS, fechasDeSerie, type Repeticion } from '@/domain/recurrencia'
import { fechaCorta, hhmmA12 } from '@/domain/dates'
import { VistaPreviaSerie } from '@/features/agenda/components/RepeticionCampos'
import { sumarDias } from '@/features/agenda/lib/fechas'
import { api } from '../client'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import type { AdultoNombre, Candidato, OperacionProps } from './visitas'
import { Evidencias } from './visitas-evidencias'
import { fechaDominicana } from './visitas-fechas'
import { CalendarioOperativo } from './calendario-operativo'
import { usePeriodoCalendario } from './calendario-periodo'

interface Tarea {
  tarea_id: string
  visita_id?: string | null
  envejeciente_id: string
  envejeciente_nombre: string
  cuidador_id: string
  cuidador_nombre: string
  indicacion_medica_id?: string | null
  indicacion_titulo?: string | null
  prioridad_id?: number
  prioridad?: string
  titulo: string
  fecha_programada: string
  hora_programada: string | null
  estado: 'pendiente' | 'en_progreso' | 'completada' | 'cancelada'
  requiere_evidencia: boolean
  es_repetitiva: boolean
  es_historica?: boolean
  motivo_cancelacion?: string | null
  ultimo_motivo_rechazo?: string | null
  evidencias: { validadas: number; pendientes?: number; rechazadas?: number }
}

type Opcion = { value: string; label: string; traducir?: boolean }
const ESTADOS: Record<Tarea['estado'], { texto: string; tono: Tone }> = {
  pendiente: { texto: 'Pendiente', tono: 'warning' },
  en_progreso: { texto: 'En progreso', tono: 'info' },
  completada: { texto: 'Completada', tono: 'success' },
  cancelada: { texto: 'Cancelada', tono: 'neutral' },
}
const PRIORIDADES: Record<string, Tone> = { alta: 'danger', media: 'warning', baja: 'success' }
const REPETICIONES: Array<{ value: Repeticion; label: string }> = [
  { value: 'ninguna', label: 'No se repite' }, { value: 'diaria', label: 'Diaria' }, { value: 'semanal', label: 'Semanal' },
]
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((label, i) => ({ label, value: String(i + 1) }))
type Alcance = 'esta' | 'siguientes'
const ALCANCES: Array<{ value: Alcance; label: string }> = [
  { value: 'esta', label: 'Solo esta tarea' }, { value: 'siguientes', label: 'Esta y las siguientes' },
]
const abierta = (tarea: Tarea) => tarea.estado === 'pendiente' || tarea.estado === 'en_progreso'
const fechaHora = (tarea: Tarea) => `${fechaCorta(tarea.fecha_programada)} · ${tarea.hora_programada ? hhmmA12(tarea.hora_programada) : 'Sin hora fija'}`

function SelectorPaginado({ label, opciones, seleccion, elegir, consulta, required, vacio, opcionVacia = 'Todos' }: {
  label: string
  opciones: Opcion[]
  seleccion: Opcion | undefined
  elegir: (opcion: Opcion | undefined) => void
  consulta: ReturnType<typeof usePagina>
  required?: boolean
  vacio?: string
  opcionVacia?: string
}) {
  const actuales = seleccion && !opciones.some((opcion) => opcion.value === seleccion.value) ? [seleccion, ...opciones] : opciones
  return <div className="grid min-w-0 gap-2">
    <SelectField label={tr(label)} value={seleccion?.value ?? ''} onChange={(evento) => elegir(actuales.find((opcion) => opcion.value === evento.currentTarget.value))}
      options={required ? actuales : [{ value: '', label: opcionVacia }, ...actuales]} required={required}
      disabled={required && (!!consulta.error || !consulta.datos || actuales.length === 0)}
      placeholder={tr(required ? 'Selecciona una opción' : undefined)} />
    <Estado consulta={consulta} vacio={opciones.length === 0 ? vacio : undefined} />
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </div>
}

const opcionAdulto = (adulto: AdultoNombre) => ({ value: adulto.envejeciente_id, label: `${adulto.nombres} ${adulto.apellidos}`, traducir: false })
const opcionCuidador = (cuidador: Candidato) => ({ value: cuidador.cuidador_id ?? '', label: cuidador.nombre, traducir: false })
type Indicacion = { indicacion_medica_id: string; titulo: string }

function ResponsableTarea({ base, token, adulto, cuidador, indicacion, cambiarCuidador, cambiarIndicacion, puedeVerIndicaciones }: Pick<OperacionProps, 'base' | 'token'> & {
  adulto: Opcion | undefined
  cuidador: Opcion | undefined
  indicacion: Opcion | undefined
  cambiarCuidador: (opcion: Opcion | undefined) => void
  cambiarIndicacion: (opcion: Opcion | undefined) => void
  puedeVerIndicaciones: boolean
}) {
  const rutaAdulto = adulto ? `${base}/envejecientes/${idRuta(adulto.value)}` : null
  const asignaciones = useDatos<{ cuidadores: { usuario_id: string }[] }>(rutaAdulto ? `${rutaAdulto}/asignaciones` : null, token)
  const cuidadores = usePagina<Candidato>(rutaAdulto ? `${base}/candidatos/agenda` : null, token)
  const indicaciones = usePagina<Indicacion>(rutaAdulto && puedeVerIndicaciones ? `${rutaAdulto}/indicaciones` : null, token, 0, { filters: { estado: 'activa' } })
  if (!adulto) return <p className="text-sm text-muted md:col-span-2"><Texto>{"Selecciona el adulto mayor para ver sus cuidadores e indicaciones disponibles."}</Texto></p>
  const disponibles = new Set(asignaciones.datos?.cuidadores.map(({ usuario_id }) => usuario_id))
  return <>
    <div className="grid gap-2">
      <SelectorPaginado label={tr("Cuidador asignado")} required seleccion={cuidador} elegir={cambiarCuidador} consulta={cuidadores}
        opciones={cuidadores.datos?.data.filter((candidato) => candidato.cuidador_id && disponibles.has(candidato.usuario_id)).map(opcionCuidador) ?? []}
        vacio={asignaciones.datos ? 'No hay cuidadores asignados disponibles en esta página.' : undefined} />
      <Estado consulta={asignaciones} />
    </div>
    {puedeVerIndicaciones && <SelectorPaginado label={tr("Indicación médica (opcional)")} seleccion={indicacion} elegir={cambiarIndicacion}
      consulta={indicaciones} opciones={indicaciones.datos?.data.map((dato) => ({ value: dato.indicacion_medica_id, label: dato.titulo, traducir: false })) ?? []}
      vacio="No hay indicaciones activas en esta página." opcionVacia="Sin indicación médica" />}
  </>
}

function FormularioTarea({ base, token, cuenta, tarea, listo, volver }: Pick<OperacionProps, 'base' | 'token' | 'cuenta'> & {
  tarea?: Tarea; listo: (tareas: Tarea[]) => void; volver: () => void
}) {
  const hoy = fechaDominicana()
  const adultos = usePagina<AdultoNombre>(tarea ? null : `${base}/envejecientes`, token, 0, { filters: { estado: 'activo' } })
  const prioridades = useDatos<{ prioridad_id: number; nombre: string }[]>('/catalogos/prioridades', token)
  const [adulto, setAdulto] = useState<Opcion | undefined>(tarea ? { value: tarea.envejeciente_id, label: tarea.envejeciente_nombre, traducir: false } : undefined)
  const [visita, setVisita] = useState<Opcion>()
  const visitas = usePagina<{ visita_id: string; fecha: string; razon: string; estado: string }>(
    !tarea && adulto && cuenta.tipo === 'organizacion' && cuenta.permisos.includes('visitas:programar') ? `${base}/visitas` : null,
    token, 0, { filters: adulto ? { envejeciente_id: adulto.value } : {} },
  )
  const [cuidador, setCuidador] = useState<Opcion | undefined>(tarea ? { value: tarea.cuidador_id, label: tarea.cuidador_nombre, traducir: false } : undefined)
  const [indicacion, setIndicacion] = useState<Opcion | undefined>(tarea?.indicacion_medica_id ? { value: tarea.indicacion_medica_id, label: tarea.indicacion_titulo ?? tr('Indicación actual'), traducir: false } : undefined)
  const [prioridadId, setPrioridadId] = useState(tarea?.prioridad_id ? String(tarea.prioridad_id) : '')
  const [repeticion, setRepeticion] = useState<Repeticion>('ninguna')
  const [dias, setDias] = useState<string[]>([])
  const [fecha, setFecha] = useState(tarea?.fecha_programada ?? hoy)
  const [hora, setHora] = useState(tarea?.hora_programada ?? '')
  const [hasta, setHasta] = useState('')
  const [alcance, setAlcance] = useState<Alcance>('esta')
  const enLinea = useConexionReal()
  const puedeVerIndicaciones = cuenta.permisos.includes('indicaciones:ver')
  const valores = { fechaProgramada: fecha, horaProgramada: hora, repeticion, diasSemana: dias.map((dia) => Number(dia) % 7), fechaFin: hasta }
  const fechas = fechasDeSerie(valores)

  return <Formulario titulo={tr(tarea ? 'Editar tarea' : 'Nueva tarea de cuidado')} campos={[]} accion={tarea ? 'Guardar cambios' : 'Crear tarea'} cancelar={volver}
    disabled={!enLinea} submitDisabled={!adulto || !cuidador || !prioridadId} exito={tarea ? 'Tarea actualizada.' : ''} enviar={async (datos) => {
      const titulo = campo(datos, 'titulo')
      if (titulo.length < 3) throw new Error('Escribe un título de al menos 3 caracteres.')
      if (!adulto || !cuidador) throw new Error('Selecciona el adulto mayor y su cuidador asignado.')
      const prioridad = Number(prioridadId)
      if (fecha !== tarea?.fecha_programada && alcance === 'esta' && fecha < hoy) throw new Error('La fecha programada debe ser hoy o después.')
      if (!tarea && repeticion !== 'ninguna' && (!fechas.length || fechas.length > MAX_OCURRENCIAS || hasta > sumarDias(fecha, 730))) {
        throw new Error('Revisa los días y la fecha de fin. Puedes crear hasta 60 tareas en un plazo de 730 días.')
      }
      const indicacionId = indicacion?.value ?? null
      const horaProgramada = hora || null
      const requiereEvidencia = datos.has('requiere_evidencia')
      const datosComunes = {
        titulo, cuidador_id: cuidador.value, prioridad_id: prioridad, hora_programada: horaProgramada,
        requiere_evidencia: requiereEvidencia,
        ...(puedeVerIndicaciones ? { indicacion_medica_id: indicacionId } : {}),
      }
      if (tarea) {
        const cambios = {
          ...(titulo !== tarea.titulo ? { titulo } : {}),
          ...(cuidador.value !== tarea.cuidador_id ? { cuidador_id: cuidador.value } : {}),
          ...(prioridad !== tarea.prioridad_id ? { prioridad_id: prioridad } : {}),
          ...(horaProgramada !== tarea.hora_programada ? { hora_programada: horaProgramada } : {}),
          ...(requiereEvidencia !== tarea.requiere_evidencia ? { requiere_evidencia: requiereEvidencia } : {}),
          ...(puedeVerIndicaciones && indicacionId !== (tarea.indicacion_medica_id ?? null) ? { indicacion_medica_id: indicacionId } : {}),
          ...(alcance === 'esta' && fecha !== tarea.fecha_programada ? { fecha_programada: fecha } : {}),
        }
        if (!Object.keys(cambios).length) throw new Error('Modifica al menos un campo antes de guardar.')
        await api(`${base}/tareas/${idRuta(tarea.tarea_id)}`, token, 'PATCH', {
          ...cambios, alcance,
        })
        listo([])
      } else {
        const resultado = await api<{ tareas: Tarea[] }>(`${base}/tareas`, token, 'POST', {
          ...datosComunes, envejeciente_id: adulto.value, fecha_programada: fecha,
          ...(visita ? { visita_id: visita.value } : {}),
          ...(repeticion === 'ninguna' ? {} : { repeticion: { frecuencia: repeticion, hasta, ...(repeticion === 'semanal' ? { dias_semana: dias.map(Number) } : {}) } }),
        })
        listo(resultado.tareas)
      }
    }}>
    <TextField label={tr("Título de la tarea")} name="titulo" required minLength={3} maxLength={80} defaultValue={tarea?.titulo} />
    <div className="grid gap-2">
      <SelectField label={tr("Prioridad")} required value={prioridadId} onChange={(evento) => setPrioridadId(evento.currentTarget.value)}
        placeholder={tr("Selecciona la prioridad")} options={prioridades.datos?.map((dato) => ({ value: String(dato.prioridad_id), label: dato.nombre })) ?? []} />
      <Estado consulta={prioridades} />
    </div>
    {tarea ? <p className="rounded-sm bg-blue-100 p-3 text-sm md:col-span-2"><strong><Texto>{"Adulto mayor:"}</Texto></strong> {tr(tarea.envejeciente_nombre)}</p>
      : <SelectorPaginado label={tr("Adulto mayor")} required opciones={adultos.datos?.data.map(opcionAdulto) ?? []} seleccion={adulto}
          consulta={adultos} vacio="No hay adultos activos en esta página." elegir={(opcion) => { setAdulto(opcion); setCuidador(undefined); setIndicacion(undefined); setVisita(undefined) }} />}
    {!tarea && adulto && cuenta.tipo === 'organizacion' && cuenta.permisos.includes('visitas:programar') &&
      <SelectorPaginado label={tr("Visita asociada (opcional)")} opcionVacia="Sin visita asociada" consulta={visitas}
        opciones={visitas.datos?.data.filter(({ estado }) => estado !== 'cancelada').map((item) => ({ value: item.visita_id, label: `${fechaCorta(item.fecha)} · ${item.razon}` })) ?? []}
        seleccion={visita} elegir={setVisita} />}
    <ResponsableTarea base={base} token={token} adulto={adulto} cuidador={cuidador} indicacion={indicacion} cambiarCuidador={setCuidador}
      cambiarIndicacion={setIndicacion} puedeVerIndicaciones={puedeVerIndicaciones} />
    {tarea?.es_repetitiva && <div className="md:col-span-2">
      <ChoicePills label={tr("Aplicar cambios a")} options={ALCANCES} value={alcance} onChange={setAlcance} />
    </div>}
    <TextField label={tr("Fecha programada")} type="date" required min={tarea && tarea.fecha_programada < hoy ? tarea.fecha_programada : hoy}
      value={fecha} disabled={alcance === 'siguientes'} onChange={(evento) => setFecha(evento.currentTarget.value)}
      hint={tr(alcance === 'siguientes' ? 'Para cambiar la fecha, aplica los cambios solo a esta tarea.' : undefined)} />
    <TextField label={tr("Hora (opcional)")} type="time" value={hora} onChange={(evento) => setHora(evento.currentTarget.value)} />
    <Checkbox name="requiere_evidencia" label={tr("Requiere evidencia para completar")} defaultChecked={tarea?.requiere_evidencia} className="md:col-span-2" />
    {!tarea && <div className="grid gap-3 md:col-span-2">
      <ChoicePills label={tr("Repetición")} options={REPETICIONES} value={repeticion} onChange={setRepeticion} />
      {repeticion === 'semanal' && <CheckboxGroup label={tr("Días de la semana")} required options={DIAS} value={dias} onChange={setDias} />}
      {repeticion !== 'ninguna' && <TextField label={tr("Se repite hasta")} type="date" required min={fecha} max={fecha ? sumarDias(fecha, 730) : undefined}
        value={hasta} onChange={(evento) => setHasta(evento.currentTarget.value)} hint={tr("La fecha final se incluye. Máximo 60 tareas.")} />}
      {repeticion !== 'ninguna' && <VistaPreviaSerie valores={valores} nombreCuidador={cuidador?.label} />}
    </div>}
  </Formulario>
}

function EstadoTarea({ tarea }: { tarea: Tarea }) {
  const estado = ESTADOS[tarea.estado]
  const prioridad = tarea.prioridad?.toLowerCase()
  return <div className="flex flex-wrap gap-1.5">
    <Badge tone={estado.tono}>{tr(estado.texto)}</Badge>
    {tarea.prioridad && <Badge tone={PRIORIDADES[prioridad ?? ''] ?? 'neutral'}><Texto>{"Prioridad "}</Texto>{tr(prioridad)}</Badge>}
    {tarea.es_historica && <Badge tone="neutral"><Texto>{"Histórica"}</Texto></Badge>}
    {!tarea.es_historica && abierta(tarea) && tarea.fecha_programada < fechaDominicana() && <Badge tone="danger"><Texto>{"Vencida"}</Texto></Badge>}
    {tarea.es_repetitiva && <Badge tone="info"><Repeat size={14} aria-hidden /><Texto>{" Repetitiva"}</Texto></Badge>}
    {tarea.requiere_evidencia && <Badge tone={tarea.evidencias.validadas ? 'success' : tarea.evidencias.pendientes ? 'info' : 'warning'}>
      {tr(tarea.evidencias.validadas ? 'Evidencia validada' : tarea.evidencias.pendientes ? 'Evidencia por validar' : 'Requiere evidencia')}
    </Badge>}
  </div>
}

function TarjetaTarea({ tarea, abrir, tablero = false }: { tarea: Tarea; abrir: () => void; tablero?: boolean }) {
  return <Card className={'grid min-w-0 gap-3 bg-white ' + (tablero ? '' : 'sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center')}>
    <div className="flex items-start gap-3">
      <IconTile><ClipboardCheck size={24} aria-hidden /></IconTile>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold wrap-anywhere">{tarea.titulo}</h3>
        <p className="text-sm font-semibold text-navy">{tr(fechaHora(tarea))}</p>
        {tarea.envejeciente_nombre && <p className="text-sm text-muted">{tr(tarea.envejeciente_nombre)}</p>}
      </div>
    </div>
    <div className={tablero ? '' : 'sm:col-start-1'}><EstadoTarea tarea={tarea} /></div>
    <Button variant="outline" size="sm" className={tablero ? 'w-full' : 'sm:col-start-2 sm:row-span-2 sm:row-start-1'} aria-label={tr(`Ver detalle: ${tarea.titulo}`)} onClick={abrir}><Texto>{"Ver detalle"}</Texto></Button>
  </Card>
}

export function AgendaTareas({ base, token, cuenta, adultoId, filtroAdultoExterno }: OperacionProps & { adultoId?: string; filtroAdultoExterno?: boolean }) {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [fecha, setFecha] = useState('')
  const [estado, setEstado] = useState('')
  const [adultoFiltro, setAdultoFiltro] = useState<Opcion>()
  const [cuidadorFiltro, setCuidadorFiltro] = useState<Opcion>()
  const [alcanceCancelacion, setAlcanceCancelacion] = useState<Alcance>('esta')

  const [vistaTareas, setVistaTareas] = useState<'lista' | 'tablero' | 'calendario'>('lista')
  const periodo = usePeriodoCalendario()
  const enLinea = useConexionReal()
  const gestionar = cuenta.permisos.includes('agenda:gestionar')
  const ejecutar = cuenta.permisos.includes('agenda:ejecutar')
  const validar = cuenta.permisos.includes('evidencias:validar')
  const id = params.get('tarea')
  const panel = params.get('accion')
  const nueva = panel === 'nueva' && gestionar
  const enListado = !id && !nueva
  const listado = usePagina<Tarea>(enListado ? `${base}/tareas` : null, token, revision, { filters: {
    ...(vistaTareas === 'calendario' ? { desde: periodo.desde, hasta: periodo.hasta } : fecha ? { desde: fecha, hasta: fecha } : {}), ...(estado ? { estado } : {}),
    ...((adultoId ?? adultoFiltro?.value) ? { envejeciente_id: adultoId ?? adultoFiltro?.value } : {}), ...(cuidadorFiltro ? { cuidador_id: cuidadorFiltro.value } : {}),
  } })
  const adultos = usePagina<AdultoNombre>(enListado && gestionar ? `${base}/envejecientes` : null, token)
  const cuidadores = usePagina<Candidato>(enListado && gestionar ? `${base}/candidatos/agenda` : null, token)
  const ruta = id ? `${base}/tareas/${idRuta(id)}` : null
  const consulta = useDatos<Tarea>(ruta, token, revision)
  const tarea = consulta.datos
  const editable = tarea && !tarea.es_historica && gestionar && tarea.estado === 'pendiente'
  const operativa = tarea && !tarea.es_historica && abierta(tarea)
  const editando = panel === 'editar' && editable
  const cancelando = panel === 'cancelar' && operativa && gestionar
  const refrescar = () => setRevision((actual) => actual + 1)
  const abrir = (tareaId: string, accion?: string) => setParams({ tarea: tareaId, ...(accion ? { accion } : {}) })
  const volver = () => setParams({})
  const post = async (path: string, datos?: object) => {
    await api(path, token, 'POST', datos)
    refrescar()
  }

  return <section className="grid gap-4" aria-label={tr("Agenda de cuidado")}>
    {!enLinea && <p className="flex items-center gap-2 rounded-sm bg-blue-100 p-3 text-sm"><WifiOff size={18} aria-hidden /><Texto>{" Conéctate a internet para guardar cambios en la agenda."}</Texto></p>}

    {!enListado && <Button variant="ghost" size="sm" className="justify-self-start" icon={<ArrowLeft size={18} aria-hidden />}
      onClick={() => id && (editando || cancelando) ? abrir(id) : volver()}>{tr(editando || cancelando ? 'Volver al detalle' : 'Volver a la agenda')}</Button>}
    {enListado && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold"><Texto>{"Agenda de cuidado"}</Texto></h2>
        {gestionar && <Button size="sm" disabled={!enLinea} icon={<CalendarPlus size={20} aria-hidden />} onClick={() => setParams({ accion: 'nueva' })}><Texto>{"Nueva tarea"}</Texto></Button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted"><Texto>{"Organiza el cuidado y abre cada tarea para registrar su avance."}</Texto></p><div className="max-w-full shrink-0 [&_[role=tablist]]:flex-wrap [&_[role=tab]]:flex-none [&_[role=tab]]:whitespace-nowrap"><Segmented label={tr("Vista de tareas")} options={[{ value: 'lista', label: 'Listado' }, { value: 'tablero', label: 'Tablero' }, { value: 'calendario', label: 'Calendario' }]} value={vistaTareas} onChange={setVistaTareas} /></div></div>
      <details open={vistaTareas === 'lista'} className="rounded-card border border-line-soft bg-white p-4 [&>div]:border-0 [&>div]:p-0 [&>div]:shadow-none">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-navy"><Texto>{"Filtros de la agenda"}</Texto></summary>
      <Card className="grid gap-3 bg-bg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold"><Texto>{"Filtrar tareas"}</Texto></h3>
          <Button size="sm" variant="ghost" disabled={!fecha && !estado && !adultoFiltro && !cuidadorFiltro} onClick={() => {
            setFecha(''); setEstado(''); setAdultoFiltro(undefined); setCuidadorFiltro(undefined)
          }}><Texto>{"Limpiar filtros"}</Texto></Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {vistaTareas !== 'calendario' && <div className="grid gap-2">
            <TextField label={tr("Fecha programada")} type="date" value={fecha} onChange={(evento) => setFecha(evento.currentTarget.value)} />
            <Button variant="light" size="sm" icon={<CalendarDays size={18} aria-hidden />} onClick={() => setFecha(fechaDominicana())}><Texto>{"Hoy"}</Texto></Button>
          </div>}
          <SelectField label={tr("Estado")} value={estado} onChange={(evento) => setEstado(evento.currentTarget.value)} options={[
            { value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, dato]) => ({ value, label: dato.texto })),
          ]} />
          {gestionar && <>
            {!filtroAdultoExterno && <SelectorPaginado label={tr("Filtrar por adulto mayor")} opciones={adultos.datos?.data.map(opcionAdulto) ?? []} seleccion={adultoFiltro} consulta={adultos} elegir={setAdultoFiltro} />}
            <SelectorPaginado label={tr("Filtrar por cuidador")} opciones={cuidadores.datos?.data.filter((item) => item.cuidador_id).map(opcionCuidador) ?? []} seleccion={cuidadorFiltro} consulta={cuidadores} elegir={setCuidadorFiltro} />
          </>}
        </div>
      </Card>
      </details>
      <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'No hay tareas para estos filtros.' : undefined} />
      {listado.datos && listado.datos.meta.total > 0 && <p className="text-sm font-semibold text-muted" role="status">{tr(listado.datos.meta.total)} {tr(listado.datos.meta.total === 1 ? 'tarea' : 'tareas')}</p>}
      {vistaTareas === 'lista' ? <div className="grid gap-3">{listado.datos?.data.map(item => <TarjetaTarea key={item.tarea_id} tarea={item} abrir={() => abrir(item.tarea_id)} />)}</div>
        : vistaTareas === 'calendario' ? <CalendarioOperativo periodo={periodo} titulo="Calendario de tareas" etiqueta="Horario de tareas" nombreEvento="Abrir tarea" abrir={abrir} total={listado.datos?.meta.total}
          eventos={(listado.datos?.data ?? []).map(t => ({ id: t.tarea_id, fecha: t.fecha_programada, hora: t.hora_programada, titulo: t.titulo,
            subtitulo: t.envejeciente_nombre, estado: ESTADOS[t.estado].texto, tono: ESTADOS[t.estado].tono }))} />
        : listado.datos && <><p className="text-sm text-muted"><Texto>{"El tablero agrupa las tareas de esta página y respeta los filtros seleccionados."}</Texto></p><div className="grid min-w-0 items-start gap-4 md:grid-cols-2 lg:grid-cols-4" aria-label={tr("Tablero de tareas")}>
          {Object.entries(ESTADOS).map(([codigo, dato]) => {
            const tareas = listado.datos?.data.filter(item => item.estado === codigo) ?? []
            return <section key={codigo} aria-label={tr(dato.texto)} className="grid min-w-0 gap-3 rounded-card border border-line-soft bg-surface-2/40 p-3"><header className="flex items-center justify-between gap-2 border-b border-line-soft pb-3"><h3 className="text-base font-semibold">{tr(dato.texto)}</h3><Badge tone={dato.tono}>{tr(tareas.length)}</Badge></header><ul className="grid gap-3">{tareas.map(item => <li key={item.tarea_id} className="min-w-0"><TarjetaTarea tarea={item} tablero abrir={() => abrir(item.tarea_id)} /></li>)}</ul>{!tareas.length && <p className="py-4 text-sm text-muted"><Texto>{"Sin tareas en esta página."}</Texto></p>}</section>
          })}
        </div></>}
      {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
    </>}
    {nueva && <FormularioTarea base={base} token={token} cuenta={cuenta} volver={volver} listo={(creadas) => {
      refrescar()
      avisar(creadas.length > 1 ? `${creadas.length} tareas guardadas en la agenda.` : 'Tarea guardada en la agenda.')
      if (creadas[0]) abrir(creadas[0].tarea_id)
      else volver()
    }} />}
    {id && <Estado consulta={consulta} />}
    {tarea && ruta && <section key={tarea.tarea_id} className="grid gap-4">
      <Card className="grid gap-3 bg-bg">
        <h2 className="text-xl font-bold wrap-anywhere">{tarea.titulo}</h2>
        <EstadoTarea tarea={tarea} />
        <p className="text-sm font-semibold text-navy">{tr(fechaHora(tarea))}</p>
        <dl className="grid gap-2 text-sm">
          {tarea.envejeciente_nombre && <div className="flex items-center gap-2"><UserRound size={18} aria-hidden /><dt className="font-semibold"><Texto>{"Adulto mayor:"}</Texto></dt><dd>{tr(tarea.envejeciente_nombre)}</dd></div>}
          {tarea.cuidador_nombre && <div className="flex items-center gap-2"><ClipboardCheck size={18} aria-hidden /><dt className="font-semibold"><Texto>{"Cuidador:"}</Texto></dt><dd>{tr(tarea.cuidador_nombre)}</dd></div>}
          {tarea.visita_id && cuenta.permisos.includes('visitas:ver') && <div><dt className="sr-only"><Texto>{"Visita asociada"}</Texto></dt><dd><Link
            to={`/operacion/${idRuta(cuenta.cuenta_id)}/visitas?visita=${idRuta(tarea.visita_id)}`} className="inline-flex min-h-12 items-center font-semibold text-navy underline"><Texto>{"Abrir visita asociada"}</Texto></Link></dd></div>}
          {tarea.indicacion_titulo && <div><dt className="inline font-semibold"><Texto>{"Indicación médica:"}</Texto></dt> <dd className="inline">{tarea.indicacion_titulo}</dd></div>}
        </dl>
        {tarea.es_historica && <p className="text-sm text-muted"><Texto>{"Esta tarea histórica está disponible para consulta."}</Texto></p>}
        {tarea.motivo_cancelacion && <p className="rounded-sm bg-danger-100 p-3 text-sm"><strong><Texto>{"Motivo de cancelación:"}</Texto></strong> {tarea.motivo_cancelacion}</p>}
        {tarea.ultimo_motivo_rechazo && <p className="rounded-sm bg-danger-100 p-3 text-sm"><strong><Texto>{"Evidencia rechazada:"}</Texto></strong> {tarea.ultimo_motivo_rechazo}</p>}
      </Card>
      {editando ? <FormularioTarea base={base} token={token} cuenta={cuenta} tarea={tarea}
        volver={() => abrir(tarea.tarea_id)} listo={() => { refrescar(); abrir(tarea.tarea_id) }} />
        : cancelando ? <Formulario titulo={tr("Cancelar tarea")} accion="Confirmar cancelación" cancelar={() => abrir(tarea.tarea_id)} disabled={!enLinea}
          campos={[{ name: 'motivo', label: 'Motivo', type: 'textarea', min: 3, max: 300 }]} exito="Tarea cancelada." enviar={async (datos) => {
            await post(`${ruta}/cancelar`, { motivo: campo(datos, 'motivo'), alcance: alcanceCancelacion })
            abrir(tarea.tarea_id)
          }}>
          {tarea.es_repetitiva && <ChoicePills label={tr("Aplicar cancelación a")} options={ALCANCES} value={alcanceCancelacion} onChange={setAlcanceCancelacion} />}
        </Formulario> : <>
          {gestionar && operativa && <div className="flex flex-wrap gap-2">
            {editable && <Button size="sm" variant="outline" disabled={!enLinea} onClick={() => abrir(tarea.tarea_id, 'editar')}><Texto>{"Editar tarea"}</Texto></Button>}
            <Button size="sm" variant="danger-soft" disabled={!enLinea} onClick={() => { setAlcanceCancelacion('esta'); abrir(tarea.tarea_id, 'cancelar') }}><Texto>{"Cancelar tarea"}</Texto></Button>
          </div>}
          {ejecutar && operativa && tarea.estado === 'pendiente' && <Formulario titulo={tr("Iniciar tarea")} accion="Iniciar" campos={[]} disabled={!enLinea}
            exito="Tarea iniciada." enviar={() => post(`${ruta}/iniciar`)} />}
          {ejecutar && operativa && (tarea.requiere_evidencia && tarea.evidencias.validadas === 0
            ? <p className="rounded-sm border border-blue bg-blue-100 p-3 text-sm" role="status"><Texto>{"Para completar esta tarea hace falta una evidencia validada."}</Texto></p>
            : <Formulario titulo={tr("Completar tarea")} accion="Completar" campos={[]} disabled={!enLinea} exito="Tarea completada." enviar={() => post(`${ruta}/completar`)} />)}
          <Evidencias ruta={ruta} token={token} puedeAdjuntar={!!(ejecutar && operativa)} tarea revision={revision} refrescar={refrescar}
            validar={validar && operativa ? (evidencia, aceptar, motivo) => post(`${base}/evidencias/${idRuta(evidencia)}/${aceptar ? 'validar' : 'rechazar'}`, motivo ? { motivo } : undefined) : undefined} />
        </>}
    </section>}
  </section>
}
