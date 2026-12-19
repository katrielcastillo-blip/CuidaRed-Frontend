import { tr } from '@/i18n/traducir'
/*
 * Formulario de tareas de la agenda conectada · RF-16 (Figma «Nueva tarea»: tres pasos).
 *   1 · Adulto y cuidador (indicación médica, visita asociada y título) · 2 · Fecha y prioridad (hora y evidencia) · 3 · Repetición.
 * Los tres pasos arman el mismo cuerpo de `POST /tareas` (`repeticion` incluida, días ISO 1 = lunes … 7 = domingo). Editar una
 * tarea pendiente muestra los mismos campos en una sola pantalla y envía solo los cambios (`PATCH /tareas/:id`).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Aviso,Checkbox,SelectField,StepBar,TextField } from '@/components/ui'
import { fechaCorta } from '@/domain/dates'
import { fechasDeSerie,MAX_OCURRENCIAS,type Repeticion } from '@/domain/recurrencia'
import { fechaDiaCorta,sumarDias } from '@/features/agenda/lib/fechas'
import { cn } from '@/lib/cn'
import { useEffect,useRef,useState } from 'react'
import { api,ApiError } from '../client'
import { diaYMes,hora12,partesHora } from './agenda-fechas'
import { ALCANCES,opcionAdulto,opcionCuidador,PRIORIDADES,type Alcance,type Opcion,type Tarea } from './agenda-tipos'
import { Estado,Formulario,idRuta,OpcionesRadio,Paginador,useConexionReal,useDatos,usePagina } from './controles'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import type { AdultoNombre,Candidato,OperacionProps } from './visitas'
import { fechaDominicana } from './visitas-fechas'

const REPETICIONES: Array<{ value: Repeticion; label: string }> = [
  { value: 'ninguna', label: 'No se repite' }, { value: 'diaria', label: 'Diaria' }, { value: 'semanal', label: 'Semanal' },
]
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const DIAS_PLURAL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos']
const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const PASOS = ['Adulto y cuidador', 'Fecha y prioridad', 'Repetición']

type Indicacion = { indicacion_medica_id: string; titulo: string }

/** Desplegable que carga de a una página: muestra el estado de la consulta y el paginador bajo el campo. */
export function SelectorPaginado({ label, opciones, seleccion, elegir, consulta, required, vacio, opcionVacia = 'Todos', hint }: {
  label: string
  opciones: Opcion[]
  seleccion: Opcion | undefined
  elegir: (opcion: Opcion | undefined) => void
  consulta: ReturnType<typeof usePagina>
  required?: boolean
  vacio?: string
  opcionVacia?: string
  hint?: string
}) {
  const actuales = seleccion && !opciones.some((opcion) => opcion.value === seleccion.value) ? [seleccion, ...opciones] : opciones
  return <div className="grid grid-cols-1 min-w-0 gap-2">
    <SelectField label={label} value={seleccion?.value ?? ''} onChange={(evento) => elegir(actuales.find((opcion) => opcion.value === evento.currentTarget.value))}
      options={required ? actuales : [{ value: '', label: opcionVacia }, ...actuales]} required={required} hint={hint}
      disabled={required && (!consulta.datos || actuales.length === 0)}
      placeholder={required ? 'Selecciona una opción' : undefined} />
    <Estado consulta={consulta} vacio={opciones.length === 0 ? vacio : undefined} />
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </div>
}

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
  // Se cruzan con las asignaciones del adulto: con la primera página (20) los cuidadores asignados de páginas posteriores no
  // aparecían. 100 es el máximo que acepta el servidor por página (`MAX_LIMIT`).
  const cuidadores = usePagina<Candidato>(rutaAdulto ? `${base}/candidatos/agenda` : null, token, 0, { limit: 100 })
  const indicaciones = usePagina<Indicacion>(rutaAdulto && puedeVerIndicaciones ? `${rutaAdulto}/indicaciones` : null, token, 0, { filters: { estado: 'activa' } })
  if (!adulto) return <p className="text-ayuda text-muted wrap-anywhere">{tr("Selecciona el adulto mayor para ver sus cuidadores e indicaciones disponibles.")}</p>
  const disponibles = new Set(asignaciones.datos?.cuidadores.map(({ usuario_id }) => usuario_id))
  return <>
    <div className="grid grid-cols-1 gap-2">
      <SelectorPaginado label={tr("Cuidador asignado")} required seleccion={cuidador} elegir={cambiarCuidador} consulta={cuidadores}
        opciones={cuidadores.datos?.data.filter((candidato) => candidato.cuidador_id && disponibles.has(candidato.usuario_id)).map(opcionCuidador) ?? []}
        vacio={asignaciones.datos ? 'No hay cuidadores asignados disponibles en esta página.' : undefined} />
      <Estado consulta={asignaciones} />
    </div>
    {puedeVerIndicaciones && <SelectorPaginado label={tr("Indicación médica (opcional)")} seleccion={indicacion} elegir={cambiarIndicacion}
      consulta={indicaciones} opciones={indicaciones.datos?.data.map((dato) => ({ value: dato.indicacion_medica_id, label: dato.titulo })) ?? []}
      vacio={tr("No hay indicaciones activas en esta página.")} opcionVacia="Sin indicación médica"
      hint={indicacion ? undefined : 'Opcional. Si eliges una, el título se completa solo.'} />}
  </>
}

/**
 * Elección única en fichas de una fila (Figma «Opción»): prioridad (con su punto de color, que nunca va solo) y repetición.
 * Radios nativos con el nombre del grupo; la ficha elegida lleva borde grueso y fondo azul claro.
 */
function Pildoras({ leyenda, nombre, opciones, valor, cambiar, requerido, punto }: {
  leyenda: string; nombre: string; opciones: Opcion[]; valor: string; cambiar: (valor: string) => void; requerido?: boolean
  punto?: (opcion: Opcion) => string
}) {
  return <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
    <legend className="mb-2 text-cuerpo font-semibold text-ink">{leyenda}{requerido && <><span aria-hidden> *</span><span className="sr-only">{tr(" (obligatorio)")}</span></>}</legend>
    <div className="grid grid-cols-3 gap-2">
      {opciones.map((opcion) => <label key={opcion.value} className={cn(
        'relative flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 px-1.5 text-center text-ayuda text-ink transition min-[400px]:text-cuerpo',
        'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue',
        valor === opcion.value ? 'border-blue-principal bg-blue-100 font-semibold' : 'border-surface-2 bg-surface')}>
        <input type="radio" name={nombre} value={opcion.value} required={requerido} checked={valor === opcion.value} onChange={() => cambiar(opcion.value)}
          className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" />
        {punto && <span aria-hidden className={cn('size-2 flex-none rounded-full', punto(opcion))} />}
        <span className="min-w-0 wrap-anywhere">{opcion.label}</span>
      </label>)}
    </div>
  </fieldset>
}

/** Días de la semana (L M M J V S D) como círculos de 44 px; cada uno es una casilla con su nombre completo. */
function DiasCirculos({ valor, cambiar }: { valor: string[]; cambiar: (valor: string[]) => void }) {
  const alternar = (dia: string) => cambiar((valor.includes(dia) ? valor.filter((x) => x !== dia) : [...valor, dia]).sort((a, b) => Number(a) - Number(b)))
  return <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
    <legend className="mb-2 text-cuerpo font-semibold text-ink">{tr("Días de la semana")}<span aria-hidden> *</span><span className="sr-only">{tr(" (obligatorio)")}</span></legend>
    <div className="grid grid-cols-7 gap-1">
      {DIAS.map((nombre, i) => {
        const dia = String(i + 1)
        const activo = valor.includes(dia)
        return <label key={dia} className={cn('relative grid aspect-square w-full max-w-11 justify-self-center place-items-center rounded-full border-2 text-cuerpo font-semibold transition',
          'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue',
          activo ? 'border-navy bg-navy text-white' : 'border-surface-2 bg-surface text-ink')}>
          <input type="checkbox" aria-label={nombre} checked={activo} onChange={() => alternar(dia)} className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" />
          <span aria-hidden>{INICIALES[i]}</span>
        </label>
      })}
    </div>
  </fieldset>
}

/** «Se crearán 5 tareas: todos los jueves a las 8:00 a. m. hasta el 24 de diciembre.» y la lista de fechas. */
function VistaSerie({ fecha, hora, repeticion, dias, hasta, cuidador }: {
  fecha: string; hora: string; repeticion: Repeticion; dias: string[]; hasta: string; cuidador?: string
}) {
  if (repeticion === 'ninguna') return null
  const fechas = fechasDeSerie({ fechaProgramada: fecha, repeticion, diasSemana: dias.map((dia) => Number(dia) % 7), fechaFin: hasta })
  if (fechas.length === 0) {
    return <Aviso tipo="info" role="status">{tr("Elige ")}{repeticion === 'semanal' ? 'los días y ' : ''}{tr("la fecha de fin para ver cuántas tareas se crearán.")}</Aviso>
  }
  if (fechas.length > MAX_OCURRENCIAS) {
    return <Aviso tipo="error" role="status">{tr("Esta repetición crearía más de ")}{MAX_OCURRENCIAS}{tr(" tareas y el máximo es ")}{MAX_OCURRENCIAS}{tr(". Acorta la fecha de fin.")}</Aviso>
  }
  const nombres = dias.map((dia) => DIAS_PLURAL[Number(dia) - 1]!)
  const cuando = repeticion === 'diaria' ? 'todos los días'
    : nombres.length === 1 ? `todos los ${nombres[0]}`
      : `los ${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
  const a = /^\d{2}:\d{2}$/.test(hora) ? ` a ${partesHora(hora).hora.startsWith('1:') ? 'la' : 'las'} ${hora12(hora)}` : ''
  return <Aviso tipo="info" role="status">
    <p className="font-semibold">{fechas.length === 1 ? 'Se creará 1 tarea' : `Se crearán ${fechas.length} tareas`}: {cuando}{a}{tr(" hasta el ")}{diaYMes(hasta)}.</p>
    <p className="mt-1 text-ayuda text-ink-2">{tr("Cada ocurrencia es una tarea individual")}{cuidador ? ` y se asigna a ${cuidador}` : ''}{tr(": se inicia, se completa y se cancela por separado.")}</p>
    {fechas.length > 1 && <details className="mt-1">
      <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-navy underline underline-offset-2">{tr("Ver todas las fechas")}</summary>
      <ol className="m-0 grid grid-cols-2 gap-x-3 gap-y-1 pb-1 pl-5 text-ink-2 min-[480px]:grid-cols-3">
        {fechas.map((f) => <li key={f}>{fechaDiaCorta(f)}</li>)}
      </ol>
    </details>}
  </Aviso>
}

export function FormularioTarea({ base, token, cuenta, tarea, listo, volver }: Pick<OperacionProps, 'base' | 'token' | 'cuenta'> & {
  tarea?: Tarea; listo: (tareas: Tarea[]) => void; volver: () => void
}) {
  const hoy = fechaDominicana()
  const editando = !!tarea
  const adultos = usePagina<AdultoNombre>(tarea ? null : `${base}/envejecientes`, token, 0, { filters: { estado: 'activo' } })
  const prioridades = useDatos<{ prioridad_id: number; nombre: string }[]>('/catalogos/prioridades', token)
  const [paso, setPaso] = useState(0)
  const [adulto, setAdulto] = useState<Opcion | undefined>(tarea ? { value: tarea.envejeciente_id, label: tarea.envejeciente_nombre } : undefined)
  const [visita, setVisita] = useState<Opcion>()
  const visitas = usePagina<{ visita_id: string; fecha: string; razon: string; estado: string }>(
    !tarea && adulto && cuenta.tipo === 'organizacion' && cuenta.permisos.includes('visitas:programar') ? `${base}/visitas` : null,
    token, 0, { filters: adulto ? { envejeciente_id: adulto.value } : {} },
  )
  const [cuidador, setCuidador] = useState<Opcion | undefined>(tarea ? { value: tarea.cuidador_id, label: tarea.cuidador_nombre } : undefined)
  const [indicacion, setIndicacion] = useState<Opcion | undefined>(tarea?.indicacion_medica_id ? { value: tarea.indicacion_medica_id, label: tarea.indicacion_titulo ?? 'Indicación actual' } : undefined)
  const [titulo, setTitulo] = useState(tarea?.titulo ?? '')
  const tituloAutomatico = useRef('')
  const [prioridadId, setPrioridadId] = useState(tarea?.prioridad_id ? String(tarea.prioridad_id) : '')
  const [repeticion, setRepeticion] = useState<Repeticion>('ninguna')
  const [dias, setDias] = useState<string[]>([])
  const [fecha, setFecha] = useState(tarea?.fecha_programada ?? hoy)
  const [hora, setHora] = useState(tarea?.hora_programada?.slice(0, 5) ?? '')
  const [hasta, setHasta] = useState('')
  const [alcance, setAlcance] = useState<Alcance>('esta')
  const [requiereEvidencia, setRequiereEvidencia] = useState(tarea?.requiere_evidencia ?? false)
  const enLinea = useConexionReal()
  const puedeVerIndicaciones = cuenta.permisos.includes('indicaciones:ver')
  const fechas = fechasDeSerie({ fechaProgramada: fecha, repeticion, diasSemana: dias.map((dia) => Number(dia) % 7), fechaFin: hasta })
  usePantallaSecundaria({ titulo: editando ? 'Editar tarea' : 'Nueva tarea', volver: !editando && paso > 0 ? () => setPaso(paso - 1) : volver })
  useEffect(() => { window.scrollTo({ top: 0 }) }, [paso])

  /** Con una indicación elegida, el título se completa solo mientras la persona no haya escrito el suyo. */
  const elegirIndicacion = (opcion: Opcion | undefined) => {
    setIndicacion(opcion)
    if (opcion && (!titulo.trim() || titulo === tituloAutomatico.current)) {
      tituloAutomatico.current = opcion.label.slice(0, 80)
      setTitulo(tituloAutomatico.current)
    }
  }
  const revisarPaso1 = () => {
    if (titulo.trim().length < 3) throw new Error('Escribe un título de al menos 3 caracteres.')
    if (!adulto || !cuidador) throw new Error('Selecciona el adulto mayor y su cuidador asignado.')
  }
  const revisarFecha = () => {
    if (fecha !== tarea?.fecha_programada && alcance === 'esta' && fecha < hoy) throw new Error('La fecha programada debe ser hoy o después.')
  }

  const guardar = async () => {
    revisarPaso1()
    revisarFecha()
    if (!adulto || !cuidador) return
    const tituloLimpio = titulo.trim()
    const prioridad = Number(prioridadId)
    if (!editando && repeticion !== 'ninguna' && (!fechas.length || fechas.length > MAX_OCURRENCIAS || hasta > sumarDias(fecha, 730))) {
      throw new Error('Revisa los días y la fecha de fin. Puedes crear hasta 60 tareas en un plazo de 730 días.')
    }
    const indicacionId = indicacion?.value ?? null
    const horaProgramada = hora || null
    if (tarea) {
      const cambios = {
        ...(tituloLimpio !== tarea.titulo ? { titulo: tituloLimpio } : {}),
        ...(cuidador.value !== tarea.cuidador_id ? { cuidador_id: cuidador.value } : {}),
        ...(prioridad !== tarea.prioridad_id ? { prioridad_id: prioridad } : {}),
        ...(horaProgramada !== (tarea.hora_programada?.slice(0, 5) ?? null) ? { hora_programada: horaProgramada } : {}),
        ...(requiereEvidencia !== tarea.requiere_evidencia ? { requiere_evidencia: requiereEvidencia } : {}),
        ...(puedeVerIndicaciones && indicacionId !== (tarea.indicacion_medica_id ?? null) ? { indicacion_medica_id: indicacionId } : {}),
        ...(alcance === 'esta' && fecha !== tarea.fecha_programada ? { fecha_programada: fecha } : {}),
      }
      if (!Object.keys(cambios).length) throw new Error('Modifica al menos un campo antes de guardar.')
      await api(`${base}/tareas/${idRuta(tarea.tarea_id)}`, token, 'PATCH', { ...cambios, alcance })
      listo([])
      return
    }
    const resultado = await api<{ tareas: Tarea[] }>(`${base}/tareas`, token, 'POST', {
      titulo: tituloLimpio, cuidador_id: cuidador.value, prioridad_id: prioridad, hora_programada: horaProgramada,
      requiere_evidencia: requiereEvidencia,
      ...(puedeVerIndicaciones ? { indicacion_medica_id: indicacionId } : {}),
      envejeciente_id: adulto.value, fecha_programada: fecha,
      ...(visita ? { visita_id: visita.value } : {}),
      ...(repeticion === 'ninguna' ? {} : { repeticion: { frecuencia: repeticion, hasta, ...(repeticion === 'semanal' ? { dias_semana: dias.map(Number) } : {}) } }),
    }).catch((error: unknown) => {
      // Sin respuesta (red caída o tiempo agotado) el servidor pudo haberla creado: reintentar sin revisar la duplicaría.
      if (error instanceof ApiError && error.code === 'CONNECTION_UNAVAILABLE') {
        throw new Error('No se pudo confirmar si la tarea se guardó. Revisa tu conexión y comprueba si aparece en la agenda antes de volver a crearla.')
      }
      throw error
    })
    listo(resultado.tareas)
  }

  const campoTitulo = <TextField label={tr("Título de la tarea")} name="titulo" required minLength={3} maxLength={80} value={titulo}
    placeholder={tr("Ej.: Tomar la presión arterial")} hint={tr("Máximo 80 caracteres.")}
    onChange={(evento) => setTitulo(evento.currentTarget.value)} />
  const responsable = <ResponsableTarea base={base} token={token} adulto={adulto} cuidador={cuidador} indicacion={indicacion} cambiarCuidador={setCuidador}
    cambiarIndicacion={elegirIndicacion} puedeVerIndicaciones={puedeVerIndicaciones} />
  const campoPrioridad = <>
    <Pildoras leyenda="Prioridad" nombre="prioridad" requerido valor={prioridadId} cambiar={setPrioridadId} punto={(opcion) => PRIORIDADES[opcion.label.toLowerCase()]?.punto ?? 'bg-muted'}
      opciones={prioridades.datos?.map((dato) => ({ value: String(dato.prioridad_id), label: dato.nombre })) ?? []} />
    <Estado consulta={prioridades} />
  </>
  const campoFecha = <TextField label={tr("Fecha programada")} type="date" required min={tarea && tarea.fecha_programada < hoy ? tarea.fecha_programada : hoy}
    value={fecha} disabled={alcance === 'siguientes'} onChange={(evento) => setFecha(evento.currentTarget.value)}
    hint={alcance === 'siguientes' ? 'Para cambiar la fecha, aplica los cambios solo a esta tarea.' : editando ? undefined : 'Si se repite, es la primera.'} />
  const campoHora = <TextField label={tr("Hora (opcional)")} type="time" value={hora} onChange={(evento) => setHora(evento.currentTarget.value)} />
  const campoEvidencia = <Checkbox name="requiere_evidencia" label={tr("Requiere evidencia para completar")} checked={requiereEvidencia}
    onChange={(evento) => setRequiereEvidencia(evento.currentTarget.checked)} className="rounded-xl border border-surface-2 bg-surface px-4" />

  if (tarea) {
    return <Formulario variante="pagina" titulo={tr("Editar tarea")} contexto={tarea.envejeciente_nombre} campos={[]} accion="Guardar cambios" cancelar={volver}
      disabled={!enLinea} submitDisabled={!cuidador || !prioridadId} exito="" enviar={guardar}>
      {campoTitulo}
      {campoPrioridad}
      {responsable}
      {tarea.es_repetitiva && <OpcionesRadio name="alcance" label={tr("Aplicar cambios a")} options={ALCANCES} value={alcance} onChange={(valor) => setAlcance(valor as Alcance)} />}
      <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2">{campoFecha}{campoHora}</div>
      {campoEvidencia}
    </Formulario>
  }

  return <div className="grid max-w-form grid-cols-1 gap-5">
    <div className="grid grid-cols-1 gap-2">
      <p className="text-ayuda text-muted wrap-anywhere" aria-live="polite">{tr("Paso ")}{paso + 1}{tr(" de ")}{PASOS.length} · {PASOS[paso]}</p>
      <StepBar step={paso + 1} total={PASOS.length} />
    </div>
    {paso === 0 && <Formulario key="quien" variante="pagina" titulo={tr("Adulto y cuidador")} contexto="¿Para quién es la tarea?" campos={[]} accion="Continuar" exito=""
      disabled={!enLinea} submitDisabled={!adulto || !cuidador} enviar={async () => { revisarPaso1(); setPaso(1) }}>
      <SelectorPaginado label={tr("Adulto mayor")} required opciones={adultos.datos?.data.map(opcionAdulto) ?? []} seleccion={adulto}
        consulta={adultos} vacio={tr("No hay adultos activos en esta página.")} elegir={(opcion) => { setAdulto(opcion); setCuidador(undefined); setIndicacion(undefined); setVisita(undefined) }} />
      {responsable}
      {adulto && cuenta.tipo === 'organizacion' && cuenta.permisos.includes('visitas:programar') &&
        <SelectorPaginado label={tr("Visita asociada (opcional)")} opcionVacia="Sin visita asociada" consulta={visitas}
          opciones={visitas.datos?.data.filter(({ estado }) => estado !== 'cancelada').map((item) => ({ value: item.visita_id, label: `${fechaCorta(item.fecha)} · ${item.razon}` })) ?? []}
          seleccion={visita} elegir={setVisita} />}
      {campoTitulo}
    </Formulario>}
    {paso === 1 && <Formulario key="cuando" variante="pagina" titulo={tr("Fecha y prioridad")} contexto="¿Cuándo?" campos={[]} accion="Continuar" exito=""
      disabled={!enLinea} submitDisabled={!prioridadId} enviar={async () => { revisarFecha(); setPaso(2) }}>
      <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2">{campoFecha}{campoHora}</div>
      {campoPrioridad}
      {campoEvidencia}
    </Formulario>}
    {paso === 2 && <Formulario key="repite" variante="pagina" titulo={tr("Repetición")} contexto="¿Se repite?" campos={[]} accion="Crear tarea" exito=""
      disabled={!enLinea} submitDisabled={!adulto || !cuidador || !prioridadId} enviar={guardar}>
      <Pildoras leyenda="Repetición" nombre="repeticion" opciones={REPETICIONES} valor={repeticion} cambiar={(valor) => setRepeticion(valor as Repeticion)} />
      {repeticion === 'semanal' && <DiasCirculos valor={dias} cambiar={setDias} />}
      {repeticion !== 'ninguna' && <TextField label={tr("Se repite hasta")} type="date" required min={fecha} max={fecha ? sumarDias(fecha, 730) : undefined}
        value={hasta} onChange={(evento) => setHasta(evento.currentTarget.value)} hint={tr("Última fecha de la repetición. Máximo 60 tareas.")} />}
      <VistaSerie fecha={fecha} hora={hora} repeticion={repeticion} dias={dias} hasta={hasta} cuidador={cuidador?.label} />
    </Formulario>}
  </div>
}
