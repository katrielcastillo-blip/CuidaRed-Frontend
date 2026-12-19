import { tr } from '@/i18n/traducir'
/*
 * Agenda de cuidado y evidencias conectadas · RF-16, RS-013 (Figma «Agenda»: por día, por validar, detalle de tarea,
 * nueva tarea, rechazar evidencia y cancelar tarea).
 * El listado abre en «Hoy y próximas» (filter[desde] = hoy): con el orden ascendente del servidor, las tareas pasadas
 * dejarían las de hoy en otra página. Las atrasadas (abiertas de días anteriores) se ven arriba, en «Atrasadas»; el historial
 * completo está en «Días anteriores», de la más reciente a la más antigua. La semana elige un día: equivale a «Un día».
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Aviso,Button,Chip,Icono,Segmented,SelectField,Sheet,TextareaField,TextField,type NombreIcono } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { sumarDias } from '@/features/agenda/lib/fechas'
import { cn } from '@/lib/cn'
import { useState,type FormEvent } from 'react'
import { useNavigate,useSearchParams } from 'react-router-dom'
import { api,ApiError } from '../client'
import { mensajeDeError } from '../errores'
import { ListaEvidencias,PorValidar,type Validar } from './agenda-evidencias'
import { diaDelMes,etiquetaDia,etiquetaDiaCompleta,fechaConDia,hora12,lunesDe,mesYAnio,partesHora,textoAtraso } from './agenda-fechas'
import { FormularioTarea,SelectorPaginado } from './agenda-formulario'
import { abierta,ALCANCES,ESTADOS,opcionAdulto,opcionCuidador,PRIORIDADES,type Alcance,type Opcion,type Tarea } from './agenda-tipos'
import { CalendarioOperativo } from './calendario-operativo'
import { usePeriodoCalendario } from './calendario-periodo'
import { Estado,idRuta,OpcionesRadio,Paginador,useConexionReal,useDatos,usePagina } from './controles'
import { FilaDato,Panel,PestanasPerfil } from './expediente-ui'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { TableroSeguimiento } from './tablero-seguimiento'
import type { AdultoNombre,Candidato,OperacionProps } from './visitas'
import { Evidencias } from './visitas-evidencias'
import { fechaDominicana } from './visitas-fechas'

type Periodo = 'proximas' | 'anteriores' | 'dia' | 'todas'
const PERIODOS: Array<{ value: Periodo; label: string }> = [
  { value: 'proximas', label: 'Hoy y próximas' }, { value: 'anteriores', label: 'Días anteriores' },
  { value: 'dia', label: 'Un día' }, { value: 'todas', label: 'Todas las fechas' },
]
const INICIALES_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const ATRASADAS_VISIBLES = 5

/** Filtros de fecha y orden del listado según el período (campos y orden permitidos por `GET /tareas`). */
function consultaDePeriodo(periodo: Periodo, fecha: string): { filtros: Record<string, string>; sort?: string[] } {
  if (periodo === 'proximas') return { filtros: { desde: fechaDominicana() } }
  if (periodo === 'anteriores') return { filtros: { hasta: fechaDominicana(-1) }, sort: ['-fecha_programada', '-hora_programada'] }
  if (periodo === 'dia' && fecha) return { filtros: { desde: fecha, hasta: fecha } }
  return { filtros: {} }
}
const porFechaYHora = (a: Tarea, b: Tarea) => `${a.fecha_programada}${a.hora_programada ?? ''}`.localeCompare(`${b.fecha_programada}${b.hora_programada ?? ''}`)
const mensaje = (error: unknown) => error instanceof ApiError ? mensajeDeError(error) : error instanceof Error ? error.message : 'No se pudo completar la operación.'
const sinEvidenciaPendiente = (tarea: Tarea) => !tarea.es_historica && tarea.requiere_evidencia && (tarea.evidencias.pendientes ?? 0) > 0

function Punto({ clase }: { clase: string }) {
  return <span aria-hidden className={cn('size-2 flex-none rounded-full', clase)} />
}

const TONOS_CIFRA = { azul: 'bg-blue-100 text-blue-principal', ambar: 'bg-warning-100 text-warning-700', verde: 'bg-teal-100 text-success-700' }

/**
 * Cifra del resumen (Figma «Por día»): baldosa de 40 px arriba y, debajo, la cifra y su etiqueta. Apiladas, las tres
 * tarjetas caben en una fila desde 320 px sin que la cifra se parta (al lado de la baldosa le quedarían 16 px).
 */
function Cifra({ tono, icono, valor, etiqueta, onClick }: {
  tono: keyof typeof TONOS_CIFRA; icono: NombreIcono; valor: number | string; etiqueta: string; onClick?: () => void
}) {
  const clases = 'flex min-h-24 min-w-0 flex-col items-start gap-1 rounded-2xl bg-surface p-3 text-left shadow-1 sm:p-4'
  const contenido = <>
    <span aria-hidden className={cn('mb-1 grid size-10 flex-none place-items-center rounded-[10px]', TONOS_CIFRA[tono])}><Icono nombre={icono} tamano={24} /></span>
    <span className="max-w-full text-pantalla text-ink wrap-anywhere">{valor}</span>
    <span className="max-w-full text-ayuda text-muted wrap-anywhere">{etiqueta}</span>
  </>
  return onClick
    ? <button type="button" onClick={onClick} className={cn(clases, 'transition hover:bg-blue-100/40 active:translate-y-px')}>{contenido}</button>
    : <div className={clases}>{contenido}</div>
}

/** Evidencia de una tarea en una línea: punto de color y texto (nunca solo color). */
function LineaEvidencia({ tarea }: { tarea: Tarea }) {
  if (!tarea.requiere_evidencia) return null
  const { validadas, pendientes } = tarea.evidencias
  const [punto, texto] = validadas ? ['bg-teal', 'Evidencia validada'] : pendientes ? ['bg-warning', 'Evidencia por validar'] : ['bg-muted', 'Requiere evidencia']
  return <span className="inline-flex items-center gap-1.5"><Punto clase={punto} />{texto}</span>
}

/** Fila de tarea (Figma «Tareas del día»): hora en una baldosa del color del estado, título, personas y estado. */
function FilaTarea({ tarea, abrir }: { tarea: Tarea; abrir: () => void }) {
  const atrasada = !tarea.es_historica && abierta(tarea) && tarea.fecha_programada < fechaDominicana()
  const estado = ESTADOS[tarea.estado]
  const hora = tarea.hora_programada ? partesHora(tarea.hora_programada) : undefined
  return <li>
    <button type="button" onClick={abrir} className="flex min-h-[88px] w-full min-w-0 items-center gap-3 py-3 text-left hover:bg-blue-100/40">
      <span className={cn('grid w-16 flex-none place-items-center rounded-md px-1 py-3 text-center', atrasada ? 'bg-danger-100 text-danger' : estado.baldosa)}>
        {hora
          ? <><span className="text-tarjeta leading-6 font-bold">{hora.hora}</span><span className="text-ayuda leading-4">{hora.meridiano}</span></>
          : <span className="text-ayuda font-semibold leading-4">{tr("Sin hora fija")}</span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-tarjeta text-ink wrap-anywhere">{tarea.titulo}</span>
        <span className="text-ayuda text-muted wrap-anywhere">{[tarea.envejeciente_nombre, tarea.cuidador_nombre].filter(Boolean).join(' · ')}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ayuda text-ink-2">
          <span className="inline-flex items-center gap-1.5"><Punto clase={atrasada ? 'bg-danger' : estado.punto} />{atrasada ? textoAtraso(tarea.fecha_programada) : estado.texto}</span>
          {tarea.es_repetitiva && <span className="inline-flex items-center gap-1"><Icono nombre="repeat" tamano={16} className="flex-none" />{tr("Repetitiva")}</span>}
          {tarea.es_historica && <span>{tr("Histórica")}</span>}
        </span>
        {tarea.requiere_evidencia && <span className="flex flex-wrap text-ayuda text-ink-2"><LineaEvidencia tarea={tarea} /></span>}
      </span>
      <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
    </button>
  </li>
}

function ListaTareas({ etiqueta, tareas, abrir }: { etiqueta: string; tareas: Tarea[]; abrir: (id: string) => void }) {
  return <ul aria-label={etiqueta} className="divide-y divide-surface-2 overflow-hidden rounded-2xl border border-surface-2 bg-surface px-4">
    {tareas.map((tarea) => <FilaTarea key={tarea.tarea_id} tarea={tarea} abrir={() => abrir(tarea.tarea_id)} />)}
  </ul>
}

/** Semana de lunes a domingo (Figma «Por día»): una columna por día, con un punto si hay tareas; elegir un día equivale a «Un día». */
function Semana({ lunes, hoy, seleccionado, conTareas, elegir, mover }: {
  lunes: string; hoy: string; seleccionado?: string; conTareas: Set<string>; elegir: (dia: string) => void; mover: (dias: number) => void
}) {
  return <div className="rounded-2xl bg-surface p-4 shadow-1">
    <div className="flex items-center justify-between gap-2">
      <button type="button" aria-label={tr("Semana anterior")} onClick={() => mover(-7)} className="grid size-12 flex-none place-items-center rounded-xl bg-blue-100 text-blue-principal hover:bg-blue-100/70">
        <Icono nombre="chevron_left" />
      </button>
      <h3 className="min-w-0 text-center text-tarjeta text-ink wrap-anywhere" aria-live="polite">{mesYAnio(sumarDias(lunes, 3))}</h3>
      <button type="button" aria-label={tr("Semana siguiente")} onClick={() => mover(7)} className="grid size-12 flex-none place-items-center rounded-xl bg-blue-100 text-blue-principal hover:bg-blue-100/70">
        <Icono nombre="chevron_right" />
      </button>
    </div>
    <div role="group" aria-label={tr("Días de la semana")} className="mt-3 grid grid-cols-7 gap-1">
      {INICIALES_SEMANA.map((inicial, i) => {
        const dia = sumarDias(lunes, i)
        const activo = dia === seleccionado
        const hayTareas = conTareas.has(dia)
        return <button key={dia} type="button" aria-pressed={activo} onClick={() => elegir(dia)}
          aria-label={`${fechaConDia(dia)}${dia === hoy ? ', hoy' : ''}${hayTareas ? ', con tareas' : ''}`}
          className={cn('flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-2 transition',
            activo ? 'bg-navy text-white' : dia === hoy ? 'border-2 border-navy text-ink' : 'text-ink hover:bg-blue-100/60')}>
          <span className={cn('text-ayuda font-semibold', activo ? 'text-white' : 'text-ink-2')}>{inicial}</span>
          <span className="text-tarjeta">{diaDelMes(dia)}</span>
          <span aria-hidden className={cn('size-1.5 rounded-full', hayTareas ? (activo ? 'bg-white' : 'bg-blue-principal') : 'bg-transparent')} />
        </button>
      })}
    </div>
  </div>
}

/** Botón de una acción de la persona que ejecuta (Iniciar, Completar) con su error. */
function AccionTarea({ etiqueta, accion, desactivada }: { etiqueta: string; accion: () => Promise<void>; desactivada: boolean }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  return <div className="grid grid-cols-1 gap-2">
    <Button className="md:justify-self-start" loading={ocupado} disabled={desactivada} onClick={async () => {
      if (ocupado) return
      setOcupado(true)
      setError('')
      try {
        await accion()
        avisar(etiqueta === tr('Completar') ? 'Tarea completada.' : 'Tarea iniciada.')
      } catch (fallo) {
        setError(mensaje(fallo))
      } finally {
        setOcupado(false)
      }
    }}>{etiqueta}</Button>
    {error && <Aviso tipo="error">{error}</Aviso>}
  </div>
}

/** Confirmación «¿Cancelar la tarea?» (Figma): el motivo (3 a 300 caracteres) lo exige el servidor y se avisa al cuidador. */
function HojaCancelar({ tarea, abierta: visible, cerrar, confirmar }: {
  tarea: Tarea; abierta: boolean; cerrar: () => void; confirmar: (motivo: string, alcance: Alcance) => Promise<void>
}) {
  const enLinea = useConexionReal()
  const [motivo, setMotivo] = useState('')
  const [alcance, setAlcance] = useState<Alcance>('esta')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (enviando) return
    const texto = motivo.trim()
    if (texto.length < 3) return setError('Describe el motivo con al menos 3 caracteres.')
    setEnviando(true)
    setError('')
    try {
      await confirmar(texto, tarea.es_repetitiva ? alcance : 'esta')
    } catch (fallo) {
      setError(mensaje(fallo))
    } finally {
      setEnviando(false)
    }
  }
  return <Sheet open={visible} onClose={cerrar} title={tr("¿Cancelar la tarea?")}>
    <form onSubmit={(evento) => void enviar(evento)} className="grid grid-cols-1 gap-5" aria-busy={enviando}>
      <p className="text-cuerpo text-ink-2 wrap-anywhere">
        «{tarea.titulo}{tr("» se cancelará")}{tarea.cuidador_nombre ? ` y ${tarea.cuidador_nombre}, que la tiene asignada, recibirá un aviso` : ''}.
      </p>
      {tarea.es_repetitiva && <OpcionesRadio name="alcance-cancelacion" label={tr("¿Qué tareas cancelar?")} options={ALCANCES} value={alcance} onChange={(valor) => setAlcance(valor as Alcance)} />}
      <TextareaField label={tr("Motivo de la cancelación")} required minLength={3} maxLength={300} value={motivo} disabled={enviando}
        onChange={(evento) => setMotivo(evento.currentTarget.value)} placeholder={tr("Ej.: El adulto mayor está hospitalizado.")} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Button type="submit" variant="danger-soft" fullWidth loading={enviando} disabled={!enLinea}>{tr("Confirmar cancelación")}</Button>
        <Button variant="outline" fullWidth disabled={enviando} onClick={cerrar}>{tr("Cancelar")}</Button>
      </div>
    </form>
  </Sheet>
}

/** Estado de la tarea en el detalle: punto y texto (estado, prioridad, atraso, histórica). */
function EstadoTarea({ tarea }: { tarea: Tarea }) {
  const estado = ESTADOS[tarea.estado]
  const prioridad = tarea.prioridad?.toLowerCase()
  const atrasada = !tarea.es_historica && abierta(tarea) && tarea.fecha_programada < fechaDominicana()
  return <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ayuda text-ink-2">
    <span className="inline-flex items-center gap-1.5"><Punto clase={estado.punto} />{estado.texto}</span>
    {tarea.prioridad && <span className="inline-flex items-center gap-1.5"><Punto clase={PRIORIDADES[prioridad ?? '']?.punto ?? 'bg-muted'} />{tr("Prioridad ")}{prioridad}</span>}
    {atrasada && <span className="inline-flex items-center gap-1.5"><Punto clase="bg-danger" />{textoAtraso(tarea.fecha_programada)}</span>}
    {tarea.es_historica && <span>{tr("Histórica")}</span>}
  </p>
}

export function AgendaTareas({ base, token, cuenta, adultoId, filtroAdultoExterno }: OperacionProps & { adultoId?: string; filtroAdultoExterno?: boolean }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const hoy = fechaDominicana()
  const [revision, setRevision] = useState(0)
  const [periodo, setPeriodo] = useState<Periodo>('proximas')
  const [fecha, setFecha] = useState('')
  const [lunes, setLunes] = useState(() => lunesDe(hoy))
  const [pestana, setPestana] = useState<'dia' | 'validar'>('dia')
  const [estado, setEstado] = useState('')
  const [adultoFiltro, setAdultoFiltro] = useState<Opcion>()
  const [cuidadorFiltro, setCuidadorFiltro] = useState<Opcion>()
  const [vistaTareas, setVistaTareas] = useState<'lista' | 'tablero' | 'calendario'>('lista')
  const periodoCalendario = usePeriodoCalendario()
  const [filtrando, setFiltrando] = useState(false)
  const [aviso, setAviso] = useState('')
  const enLinea = useConexionReal()
  const gestionar = cuenta.permisos.includes('agenda:gestionar')
  const ejecutar = cuenta.permisos.includes('agenda:ejecutar')
  const validar = cuenta.permisos.includes('evidencias:validar')
  const id = params.get('tarea')
  const panel = params.get('accion')
  const nueva = panel === 'nueva' && gestionar
  const enListado = !id && !nueva
  const rutaTareas = enListado ? `${base}/tareas` : null

  const fechas = vistaTareas === 'calendario' ? { filtros: { desde: periodoCalendario.desde, hasta: periodoCalendario.hasta }, sort: undefined } : consultaDePeriodo(periodo, fecha)
  const filtrosPersonas = { ...((adultoId ?? adultoFiltro?.value) ? { envejeciente_id: adultoId ?? adultoFiltro?.value } : {}), ...(cuidadorFiltro ? { cuidador_id: cuidadorFiltro.value } : {}) }
  const listado = usePagina<Tarea>(rutaTareas, token, revision, { ...(fechas.sort ? { sort: fechas.sort } : {}), filters: {
    ...fechas.filtros, ...(estado ? { estado } : {}), ...filtrosPersonas,
  } })
  // Consultas de apoyo de la pantalla «Por día»: la semana (puntos), las abiertas (atrasadas y por validar) y las cifras de arriba.
  const semana = usePagina<Tarea>(rutaTareas, token, revision, { limit: 100, filters: { desde: lunes, hasta: sumarDias(lunes, 6), ...(estado ? { estado } : {}), ...filtrosPersonas } })
  const pendientes = usePagina<Tarea>(rutaTareas, token, revision, { limit: 100, filters: { estado: 'pendiente', ...filtrosPersonas } })
  const enCurso = usePagina<Tarea>(rutaTareas, token, revision, { limit: 100, filters: { estado: 'en_progreso', ...filtrosPersonas } })
  const proximas = usePagina<Tarea>(rutaTareas, token, revision, { limit: 1, filters: { estado: 'pendiente', desde: hoy, ...filtrosPersonas } })
  const completadas = usePagina<Tarea>(rutaTareas, token, revision, { limit: 1, filters: { estado: 'completada', ...filtrosPersonas } })
  const adultos = usePagina<AdultoNombre>(enListado && gestionar && filtrando ? `${base}/envejecientes` : null, token)
  const cuidadores = usePagina<Candidato>(enListado && gestionar && filtrando ? `${base}/candidatos/agenda` : null, token)

  const ruta = id ? `${base}/tareas/${idRuta(id)}` : null
  const consulta = useDatos<Tarea>(ruta, token, revision)
  const tarea = consulta.datos
  const editable = tarea && !tarea.es_historica && gestionar && tarea.estado === 'pendiente'
  const operativa = tarea && !tarea.es_historica && abierta(tarea)
  const editando = panel === 'editar' && editable
  const cancelando = panel === 'cancelar' && operativa && gestionar
  const refrescar = () => setRevision((actual) => actual + 1)
  const abrir = (tareaId: string, accion?: string) => setParams({ tarea: tareaId, ...(accion ? { accion } : {}) })
  const volver = () => { setAviso(''); setParams({}) }
  const post = async (path: string, datos?: object) => {
    await api(path, token, 'POST', datos)
    refrescar()
  }
  usePantallaSecundaria(id && !editando ? { titulo: 'Tarea', volver } : null)

  const elegirPeriodo = (valor: Periodo) => {
    setPeriodo(valor)
    if (valor === 'dia' && !fecha) { setFecha(hoy); setLunes(lunesDe(hoy)) }
  }
  const cambiarFecha = (valor: string) => {
    setFecha(valor)
    if (valor) setLunes(lunesDe(valor))
  }
  const elegirDia = (dia: string) => {
    if (periodo === 'dia' && fecha === dia) return setPeriodo('proximas')
    setPeriodo('dia')
    setFecha(dia)
  }
  const sinFiltros = periodo === 'proximas' && !estado && !adultoFiltro && !cuidadorFiltro
  const limpiar = () => {
    setPeriodo('proximas'); setFecha(''); setLunes(lunesDe(hoy)); setEstado(''); setAdultoFiltro(undefined); setCuidadorFiltro(undefined)
  }
  const activos = (periodo === 'proximas' ? 0 : 1) + (estado ? 1 : 0) + (adultoFiltro ? 1 : 0) + (cuidadorFiltro ? 1 : 0)

  // Tareas abiertas (pendientes y en curso): de ahí salen las atrasadas y las evidencias por validar. Una tarea que se inicia
  // entre las dos consultas llega en ambas: se toma una sola vez, con su estado más reciente (en curso), para no repetir su
  // fila en «Atrasadas» ni contar dos veces sus evidencias.
  const abiertas = [...new Map([...(pendientes.datos?.data ?? []), ...(enCurso.datos?.data ?? [])].map((item) => [item.tarea_id, item])).values()]
  const atrasadas = (periodo === 'proximas' || (periodo === 'dia' && fecha === hoy)) && (!estado || estado === 'pendiente' || estado === 'en_progreso')
    ? abiertas.filter((item) => !item.es_historica && item.fecha_programada < hoy && (!estado || item.estado === estado)).sort(porFechaYHora) : []
  const idsAtrasadas = new Set(atrasadas.map((item) => item.tarea_id))
  const porValidar = abiertas.filter(sinEvidenciaPendiente).sort(porFechaYHora)
  const hayPorValidar = !!pendientes.datos && !!enCurso.datos
  const totalPorValidar = porValidar.reduce((suma, item) => suma + (item.evidencias.pendientes ?? 0), 0)
  const tareasListado = listado.datos?.data.filter((item) => !idsAtrasadas.has(item.tarea_id)) ?? []
  const grupos = periodo === 'dia' ? [] : tareasListado.reduce<Array<{ fecha: string; tareas: Tarea[] }>>((acumulado, item) => {
    const ultimo = acumulado.at(-1)
    if (ultimo?.fecha === item.fecha_programada) ultimo.tareas.push(item)
    else acumulado.push({ fecha: item.fecha_programada, tareas: [item] })
    return acumulado
  }, [])
  const validarEvidencia: Validar = (evidencia, aceptar, motivo) =>
    post(`${base}/evidencias/${idRuta(evidencia)}/${aceptar ? 'validar' : 'rechazar'}`, motivo ? { motivo } : undefined)
  const tituloLista = periodo === 'dia' ? 'Tareas del día' : (PERIODOS.find((item) => item.value === periodo)?.label ?? '')
  const mostrarPorValidar = validar && pestana === 'validar'

  return <section className="grid grid-cols-1 gap-5" aria-label={tr("Agenda de cuidado")}>
    {!enLinea && <Aviso tipo="advertencia" icono="wifi_off">{tr("Conéctate a internet para guardar cambios en la agenda.")}</Aviso>}
    {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
    {enListado && <>
      <h2 className="sr-only">{tr("Agenda de cuidado")}</h2>
      {gestionar && <Button className="md:justify-self-start" disabled={!enLinea} onClick={() => setParams({ accion: 'nueva' })}>{tr("Nueva tarea")}</Button>}
      <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label={tr("Resumen de la agenda")}>
        <Cifra tono="azul" icono="calendar_month" valor={proximas.datos?.meta.total ?? '–'} etiqueta={tr("Próximas")} />
        <Cifra tono="ambar" icono="check_circle" valor={hayPorValidar ? totalPorValidar : '–'} etiqueta={tr("Por validar")}
          {...(validar ? { onClick: () => setPestana('validar') } : {})} />
        <Cifra tono="verde" icono="checklist" valor={completadas.datos?.meta.total ?? '–'} etiqueta={tr("Completadas")} />
      </div>
      {validar && <PestanasPerfil etiqueta={tr("Vistas de la agenda")} valor={pestana} alCambiar={setPestana} opciones={[
        { value: 'dia', label: 'Por día' }, { value: 'validar', label: `Por validar${hayPorValidar ? ` (${totalPorValidar})` : ''}` },
      ]} />}
      {!mostrarPorValidar && <div className="flex flex-wrap items-center justify-between gap-3"><Segmented label={tr('Vista de tareas')} options={[{ value: 'lista', label: 'Listado' }, { value: 'tablero', label: 'Tablero' }, { value: 'calendario', label: 'Calendario' }]} value={vistaTareas} onChange={setVistaTareas} />{vistaTareas !== 'lista' && <Button variant="outline" size="sm" className="rounded-full!" onClick={() => setFiltrando(true)}>{tr("Filtros")}</Button>}</div>}
      {mostrarPorValidar ? <div role="tabpanel" id="panel-validar" aria-labelledby="pestana-validar" className="grid grid-cols-1 gap-4">
        {!hayPorValidar ? <Estado consulta={pendientes.datos ? enCurso : pendientes} />
          : <PorValidar tareas={porValidar} rutaTarea={(tareaId) => `${base}/tareas/${idRuta(tareaId)}`} token={token} revision={revision}
            validar={validarEvidencia} abrir={(tareaId) => abrir(tareaId)} />}
      </div> : vistaTareas === 'calendario' ? <CalendarioOperativo periodo={periodoCalendario} titulo={tr("Calendario de tareas")} etiqueta={tr("Horario de tareas")} nombreEvento="Abrir tarea" abrir={abrir} total={listado.datos?.meta.total} eventos={(listado.datos?.data ?? []).map(t => ({ id: t.tarea_id, fecha: t.fecha_programada, hora: t.hora_programada, titulo: t.titulo, subtitulo: t.envejeciente_nombre, estado: ESTADOS[t.estado].texto, tono: ESTADOS[t.estado].tono }))} /> : vistaTareas === 'tablero' ? <TableroSeguimiento titulo={tr("Tablero de tareas")} items={listado.datos?.data ?? []} columnas={Object.entries(ESTADOS).map(([codigo, e]) => ({ codigo, nombre: e.texto, tono: e.tono }))} estado={t => t.estado} id={t => t.tarea_id} render={t => <ListaTareas etiqueta={t.titulo} tareas={[t]} abrir={abrir} />} /> : <div role={validar ? 'tabpanel' : undefined} id={validar ? 'panel-dia' : undefined} aria-labelledby={validar ? 'pestana-dia' : undefined}
        className="grid grid-cols-1 gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <Semana lunes={lunes} hoy={hoy} seleccionado={periodo === 'dia' ? fecha : undefined}
          conTareas={new Set(semana.datos?.data.map((item) => item.fecha_programada))}
          elegir={elegirDia} mover={(dias) => setLunes(sumarDias(lunes, dias))} />
        <div className="grid min-w-0 grid-cols-1 gap-5">
          {atrasadas.length > 0 && <section className="grid grid-cols-1 gap-3" aria-label={tr("Tareas atrasadas")}>
            <h3 className="text-seccion text-ink">{tr("Atrasadas")}</h3>
            <ListaTareas etiqueta={tr("Tareas atrasadas")} tareas={atrasadas.slice(0, ATRASADAS_VISIBLES)} abrir={(tareaId) => abrir(tareaId)} />
            {atrasadas.length > ATRASADAS_VISIBLES && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setPeriodo('anteriores')}>
              {tr("Ver las ")}{atrasadas.length}{tr(" atrasadas en «Días anteriores»")}</Button>}
          </section>}
          <section className="grid grid-cols-1 gap-3" aria-label={tituloLista}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <h3 className="text-seccion text-ink wrap-anywhere">{tituloLista}</h3>
                {periodo === 'dia' && fecha && <p className="text-ayuda text-muted">{etiquetaDiaCompleta(fecha)}</p>}
              </div>
              <Button variant="outline" size="sm" className="rounded-full!" icon={<Icono nombre="tune" tamano={20} />} onClick={() => setFiltrando(true)}
                aria-label={activos ? `Filtros, ${activos} ${activos === 1 ? 'activo' : 'activos'}` : 'Filtros'}>
                {tr("Filtros")}{activos > 0 && ` (${activos})`}
              </Button>
            </div>
            <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? (periodo === 'proximas'
              ? 'No hay tareas de hoy en adelante con estos filtros. Para ver las de días anteriores, elige «Días anteriores» en Período.'
              : 'No hay tareas para estos filtros.') : undefined} />
            {listado.datos && listado.datos.meta.total > 0 && <p className="text-ayuda font-semibold text-muted wrap-anywhere" role="status">{listado.datos.meta.total} {listado.datos.meta.total === 1 ? 'tarea' : 'tareas'}</p>}
            {periodo === 'dia' && tareasListado.length > 0 && <ListaTareas etiqueta={tituloLista} tareas={tareasListado} abrir={(tareaId) => abrir(tareaId)} />}
            {grupos.map((grupo) => <div key={grupo.fecha} className="grid grid-cols-1 gap-2">
              <h4 className="text-cuerpo font-semibold text-ink-2 wrap-anywhere">{etiquetaDiaCompleta(grupo.fecha)}</h4>
              <ListaTareas etiqueta={`Tareas del ${fechaConDia(grupo.fecha)}`} tareas={grupo.tareas} abrir={(tareaId) => abrir(tareaId)} />
            </div>)}
            {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
          </section>
        </div>
      </div>}
      <Sheet open={filtrando} onClose={() => setFiltrando(false)} title={tr("Filtros")} footer={<>
        <Button variant="outline" disabled={sinFiltros} onClick={limpiar}>{tr("Limpiar filtros")}</Button>
        <Button onClick={() => setFiltrando(false)}>{tr("Listo")}</Button>
      </>}>
        <div className="grid grid-cols-1 gap-2">
          <SelectField label={tr("Período")} value={periodo} onChange={(evento) => elegirPeriodo(evento.currentTarget.value as Periodo)} options={PERIODOS}
            hint={periodo === 'proximas' ? 'Las tareas atrasadas sin completar aparecen arriba, en «Atrasadas».' : periodo === 'anteriores' ? 'De la más reciente a la más antigua.' : undefined} />
          {periodo === 'dia' && <>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField label={tr("Fecha programada")} type="date" value={fecha} onChange={(evento) => cambiarFecha(evento.currentTarget.value)} />
              </div>
              <Chip active={fecha === hoy} onClick={() => cambiarFecha(hoy)}>{tr("Hoy")}</Chip>
            </div>
            {!fecha && <p className="text-ayuda text-muted">{tr("Elige el día que quieres ver.")}</p>}
          </>}
        </div>
        <SelectField label={tr("Estado")} value={estado} onChange={(evento) => setEstado(evento.currentTarget.value)} options={[
          { value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, dato]) => ({ value, label: dato.texto })),
        ]} />
        {gestionar && <>
          {!filtroAdultoExterno && <SelectorPaginado label={tr("Filtrar por adulto mayor")} opciones={adultos.datos?.data.map(opcionAdulto) ?? []} seleccion={adultoFiltro} consulta={adultos} elegir={setAdultoFiltro} />}
          <SelectorPaginado label={tr("Filtrar por cuidador")} opciones={cuidadores.datos?.data.filter((item) => item.cuidador_id).map(opcionCuidador) ?? []} seleccion={cuidadorFiltro} consulta={cuidadores} elegir={setCuidadorFiltro} />
        </>}
      </Sheet>
    </>}
    {nueva && <FormularioTarea base={base} token={token} cuenta={cuenta} volver={volver} listo={(creadas) => {
      refrescar()
      avisar(creadas.length > 1 ? `${creadas.length} tareas guardadas en la agenda.` : 'Tarea guardada en la agenda.')
      if (creadas[0]) abrir(creadas[0].tarea_id)
      else setParams({})
    }} />}
    {id && <Estado consulta={consulta} />}
    {tarea && ruta && editando && <FormularioTarea key={tarea.tarea_id} base={base} token={token} cuenta={cuenta} tarea={tarea}
      volver={() => abrir(tarea.tarea_id)} listo={() => { refrescar(); abrir(tarea.tarea_id) }} />}
    {tarea && ruta && !editando && <section key={tarea.tarea_id} className="grid max-w-form grid-cols-1 gap-5">
      <header className="grid grid-cols-1 gap-2">
        <h2 className="text-pantalla text-ink wrap-anywhere">{tarea.titulo}</h2>
        <EstadoTarea tarea={tarea} />
      </header>
      <Panel aria-label={tr("Datos de la tarea")}>
        {tarea.envejeciente_nombre && <FilaDato icono="elderly" etiqueta={tr("Adulto mayor")} valor={tarea.envejeciente_nombre}
          onClick={cuenta.permisos.includes('adultos:ver') ? () => navigate(`/operacion/${idRuta(cuenta.cuenta_id)}/envejecientes?adulto=${idRuta(tarea.envejeciente_id)}`) : undefined} />}
        {tarea.cuidador_nombre && <FilaDato icono="person" etiqueta={tr("Cuidador")} valor={tarea.cuidador_nombre} />}
        <FilaDato icono="schedule" etiqueta={tr("Cuándo")} valor={`${etiquetaDia(tarea.fecha_programada)}${tarea.hora_programada ? `, ${hora12(tarea.hora_programada)}` : ' · Sin hora fija'}${tarea.es_repetitiva ? ' · Repetitiva' : ''}`} />
        {tarea.indicacion_titulo && <FilaDato icono="medication" etiqueta={tr("Indicación médica relacionada")} valor={tarea.indicacion_titulo} />}
        {tarea.visita_id && cuenta.permisos.includes('visitas:ver') && <FilaDato icono="event" etiqueta={tr("Visita asociada")} valor="Abrir visita asociada"
          onClick={() => navigate(`/operacion/${idRuta(cuenta.cuenta_id)}/visitas?visita=${idRuta(tarea.visita_id!)}`)} />}
      </Panel>
      {tarea.es_historica && <p className="text-ayuda text-muted wrap-anywhere">{tr("Esta tarea histórica está disponible para consulta.")}</p>}
      {tarea.motivo_cancelacion && <Aviso tipo="error" role="none"><strong>{tr("Motivo de cancelación:")}</strong> {tarea.motivo_cancelacion}</Aviso>}
      {tarea.ultimo_motivo_rechazo && <Aviso tipo="error" role="none"><strong>{tr("Evidencia rechazada:")}</strong> {tarea.ultimo_motivo_rechazo}</Aviso>}
      {ejecutar && operativa && tarea.estado === 'pendiente' && <AccionTarea etiqueta={tr("Iniciar")} desactivada={!enLinea} accion={() => post(`${ruta}/iniciar`)} />}
      {ejecutar && operativa && (tarea.requiere_evidencia && tarea.evidencias.validadas === 0
        ? <Aviso tipo="info" role="status">{tr("Para completar esta tarea hace falta una evidencia validada.")}</Aviso>
        : <AccionTarea etiqueta={tr("Completar")} desactivada={!enLinea} accion={() => post(`${ruta}/completar`)} />)}
      {ejecutar && operativa
        ? <Evidencias ruta={ruta} token={token} puedeAdjuntar tarea revision={revision} refrescar={refrescar}
          validar={validar ? validarEvidencia : undefined} />
        : <ListaEvidencias ruta={ruta} token={token} tarea={tarea} revision={revision} validar={validar && operativa ? validarEvidencia : undefined} />}
      {gestionar && operativa && <div className="flex gap-3">
        {editable && <Button variant="outline" fullWidth={false} className="flex-1 md:min-w-44 md:flex-none" disabled={!enLinea} onClick={() => abrir(tarea.tarea_id, 'editar')}>{tr("Editar tarea")}</Button>}
        <Button variant="danger-soft" fullWidth={false} className="flex-1 md:min-w-44 md:flex-none" disabled={!enLinea} onClick={() => abrir(tarea.tarea_id, 'cancelar')}>{tr("Cancelar tarea")}</Button>
      </div>}
      {operativa && gestionar && <HojaCancelar key={tarea.tarea_id} tarea={tarea} abierta={!!cancelando} cerrar={() => abrir(tarea.tarea_id)}
        confirmar={async (motivo, alcance) => { await post(`${ruta}/cancelar`, { motivo, alcance }); abrir(tarea.tarea_id) }} />}
    </section>}
  </section>
}
