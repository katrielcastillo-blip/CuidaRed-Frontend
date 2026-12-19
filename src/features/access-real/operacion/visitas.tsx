import { formatoFecha } from '@/i18n/formatos'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Visitas conectadas: programación, registro autorizado e historial · RF-02, RF-10.
 * Figma «Visitas»: lista, detalle (programada y completada), registrar, programar, reprogramar y cancelar.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Avatar,Aviso,Button,Chip,Icono,Segmented,SelectField,Sheet,TextareaField,TextField,type NombreIcono } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { ASPECTOS_VISITA } from '@/domain/catalogos'
import { fechaCorta,hhmmA12 } from '@/domain/dates'
import { fechasDeSerie,MAX_OCURRENCIAS,type Repeticion } from '@/domain/recurrencia'
import { DIAS_SEMANA } from '@/features/agenda/lib/fechas'
import type { CollectionQuery } from '@/lib/api-contract'
import { cn } from '@/lib/cn'
import { useEffect,useId,useRef,useState,type FormEvent,type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api,ApiError,type CuentaMe,type RolCuenta } from '../client'
import { mensajeDeError } from '../errores'
import { CalendarioEquipo } from './calendario-equipo'
import { usePeriodoCalendario } from './calendario-periodo'
import { VentanaVisita } from './calendario-visitas'
import { altaSinDuplicar,esFalloDeConexion,type ColaOperaciones } from './cola-operaciones'
import { ConfirmarVisita } from './confirmar-visita'
import { ContactoVisitante,type ContactoProgramado } from './contacto-visitante'
import { campo,Estado,Formulario,idRuta,OpcionesRadio,Paginador,useConexionReal,useDatos,usePagina } from './controles'
import { FilaDato,PestanasPerfil,TituloBloque } from './expediente-ui'
import { TituloPantalla,usePantallaSecundaria } from './marco/pantalla-secundaria'
import { SolicitudesExternas } from './solicitudes-externas'
import { AportesVisitante } from './visitas-aportes'
import { Evidencias } from './visitas-evidencias'
import { cuando,fechaConDia,fechaDominicana,horasRealizacion,inicioRecordado,instanteActual,leerVentana,olvidarInicio,partesHora,recordarInicio } from './visitas-fechas'
import { avisoPerfilCuidador,responsablesVisita } from './visitas-responsables'

export interface AdultoNombre { envejeciente_id: string; nombres: string; apellidos: string }
export interface Candidato { usuario_id: string; membresia_id: string; cuidador_id: string | null; nombre: string; rol: RolCuenta }
export interface OperacionProps { base: string; token: string; cuenta: CuentaMe; usuarioId: string }

interface Persona { usuario_id: string; nombres?: string; apellidos?: string }
interface Visita {
  tipo_visita?: 'personal' | 'institucional'
  entidad_visitante?: string | null
  cantidad_visitantes?: number | null
  aporte_previsto?: string | null
  informe_general?: string | null
  visita_id: string
  fecha: string
  hora_programada: string | null
  hora_fin_programada?: string | null
  fecha_realizacion?: string | null
  registro_campo_en?:string|null
  confirmada_en?:string|null
  confirmacion_notas?:string|null
  puede_confirmar_realizacion?:boolean
  observacion_visitante?:string|null
  reprogramada_en?: string | null
  pendiente_autorizacion?: boolean
  hora_inicio?: string | null
  hora_fin?: string | null
  razon: string
  notas?: string | null
  estado: 'programada' | 'en_curso' | 'completada' | 'cancelada'
  motivo_cancelacion?: string | null
  checklist?: string[]
  fecha_actualizacion: string
  autorizada_por: Persona | null
  participantes: Persona[]
  adultos: (AdultoNombre & { observacion?: string | null; estado_general?: string | null })[]
  visitante?: { nombre: string } | null
}

type Vista = 'hoy' | 'proximas' | 'historial'
const VISTAS: Array<{ value: Vista; label: string }> = [
  { value: 'hoy', label: 'Hoy' }, { value: 'proximas', label: 'Próximas' }, { value: 'historial', label: 'Historial' },
]
/** Estado de la visita: texto, punto de color (siempre junto al texto) y colores de la ficha de hora. */
type EstadoVisual = { texto: string; punto: string; ficha: string }
const ESTADOS: Record<Visita['estado'] | 'pendiente', EstadoVisual> = {
  programada: { texto: 'Programada', punto: 'bg-blue-principal', ficha: 'bg-blue-100 text-navy' },
  en_curso: { texto: 'En curso', punto: 'bg-warning', ficha: 'bg-warning-100 text-warning-700' },
  completada: { texto: 'Completada', punto: 'bg-success-700', ficha: 'bg-teal-100 text-success-700' },
  cancelada: { texto: 'Cancelada', punto: 'bg-danger', ficha: 'bg-danger-100 text-danger' },
  pendiente: { texto: 'Pendiente de autorización', punto: 'bg-warning', ficha: 'bg-warning-100 text-warning-700' },
}
const estadoVisual = (visita: Visita, enCurso = false) =>
  visita.puede_confirmar_realizacion ? { texto: 'Confirmar realización', punto: 'bg-warning', ficha: 'bg-warning-100 text-warning-700' } : visita.registro_campo_en && visita.estado === 'en_curso' ? { texto: 'Pendiente de confirmación', punto: 'bg-warning', ficha: 'bg-warning-100 text-warning-700' } : visita.estado === 'programada' && visita.pendiente_autorizacion ? ESTADOS.pendiente : ESTADOS[enCurso ? 'en_curso' : visita.estado]

const RESULTADOS: Array<{ value: string; label: string; icono: NombreIcono; color: string; marcado: string; ficha: string }> = [
  { value: 'estable', label: 'Estable', icono: 'sentiment_satisfied', color: 'text-success-700', marcado: 'has-[:checked]:border-teal has-[:checked]:bg-teal-100', ficha: 'bg-teal-100' },
  { value: 'requiere_atencion', label: 'Requiere atención', icono: 'sentiment_neutral', color: 'text-warning-700', marcado: 'has-[:checked]:border-warning has-[:checked]:bg-warning-100', ficha: 'bg-warning-100' },
  { value: 'situacion_critica', label: 'Situación crítica', icono: 'sentiment_dissatisfied', color: 'text-danger', marcado: 'has-[:checked]:border-danger has-[:checked]:bg-danger-100', ficha: 'bg-danger-100' },
]
const permite = (cuenta: CuentaMe, permiso: string) => cuenta.permisos.includes(permiso)
const nombre = (persona: { nombres?: string; apellidos?: string }) => [persona.nombres, persona.apellidos].filter(Boolean).join(' ')
const hora = (valor: string | null | undefined) => valor ? hhmmA12(valor) : 'Sin hora'
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const aspectosVisita = [...ASPECTOS_VISITA, { value: 'caidas', label: 'Caídas' }]
const fechaEfectiva = formatoFecha( { timeZone: 'America/Santo_Domingo', dateStyle: 'medium', timeStyle: 'short' })
const OBLIGATORIO = <><span aria-hidden> *</span><span className="sr-only">{tr(" (obligatorio)")}</span></>
const LEYENDA = 'mb-2 text-cuerpo font-semibold text-ink wrap-anywhere'

type Opcion = { id: string; etiqueta: string }
type PaginaOpciones = Pick<ReturnType<typeof usePagina>, 'pagina' | 'cambiar'> & { total: number }

/** Punto de color + texto del estado (el estado nunca depende solo del color). */
function PuntoEstado({ estado }: { estado: EstadoVisual }) {
  return <span className="inline-flex items-center gap-1.5 text-ink"><span aria-hidden className={cn('size-2 flex-none rounded-full', estado.punto)} /><span>{estado.texto}</span></span>
}

/**
 * Elección de varias personas con fichas (Figma «Adultos de la visita»): las elegidas aparecen como fichas con «×» y
 * «Añadir» abre una hoja con la lista, que conserva la paginación y el máximo permitido.
 */
function SeleccionMultiple({ titulo, tituloHoja, opciones, seleccionadas, maximo, pagina, cambiar, estado, vacio }: {
  titulo: string; tituloHoja: string; opciones: Opcion[]; seleccionadas: Opcion[]; maximo: number; pagina?: PaginaOpciones
  cambiar: (opciones: Opcion[]) => void; estado: ReactNode; vacio?: ReactNode
}) {
  const [abierta, setAbierta] = useState(false)
  const lleno = seleccionadas.length >= maximo
  return (
    <fieldset className="m-0 grid min-w-0 grid-cols-1 gap-2 border-0 p-0">
      <legend className={LEYENDA}>{titulo}{OBLIGATORIO}</legend>
      <ul aria-label={`${titulo} elegidos`} className="flex flex-wrap gap-2">
        {seleccionadas.map((opcion) => <li key={opcion.id} className="min-w-0 max-w-full">
          <button type="button" aria-label={`Quitar ${opcion.etiqueta}`} className="inline-flex min-h-12 max-w-full items-center gap-2 rounded-pill bg-blue-100 px-4 text-left text-cuerpo font-semibold text-navy hover:brightness-95"
            onClick={() => cambiar(seleccionadas.filter((seleccionada) => seleccionada.id !== opcion.id))}>
            <span className="wrap-anywhere">{opcion.etiqueta}</span><Icono nombre="close" tamano={20} className="flex-none" />
          </button>
        </li>)}
        {!lleno && <li>
          <button type="button" onClick={() => setAbierta(true)} aria-haspopup="dialog"
            className="inline-flex min-h-12 items-center gap-1.5 rounded-pill border border-surface-2 bg-surface px-4 text-cuerpo font-semibold text-blue-principal hover:bg-blue-100/50">
            <Icono nombre="add" tamano={22} className="flex-none" />{tr(" Añadir")}<span className="sr-only">: {titulo.toLowerCase()}</span>
          </button>
        </li>}
      </ul>
      <p className="text-ayuda text-muted">{seleccionadas.length}{tr(" de ")}{maximo}{tr(" elegidos.")}</p>
      <Sheet open={abierta} onClose={() => setAbierta(false)} title={tituloHoja} footer={<Button fullWidth onClick={() => setAbierta(false)}>{tr("Listo")}</Button>}>
        {estado}
        {vacio}
        <div className="grid grid-cols-1 gap-2">
          {opciones.map((opcion) => {
            const marcada = seleccionadas.some((seleccionada) => seleccionada.id === opcion.id)
            const bloqueada = !marcada && lleno
            return <label key={opcion.id} className={cn('relative flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-surface-2 bg-surface px-3 py-2 text-cuerpo text-ink',
              'has-[:checked]:border-blue-principal has-[:checked]:bg-blue-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55')}>
              <input type="checkbox" className="absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" checked={marcada} disabled={bloqueada}
                onChange={() => cambiar(marcada ? seleccionadas.filter((seleccionada) => seleccionada.id !== opcion.id) : [...seleccionadas, opcion])} />
              <Icono nombre={marcada ? 'check_box' : 'check_box_outline_blank'} tamano={28} className={cn('flex-none', marcada ? 'text-blue-principal' : 'text-muted')} />
              <span className="min-w-0 wrap-anywhere">{opcion.etiqueta}</span>
            </label>
          })}
        </div>
        {pagina && <Paginador pagina={pagina.pagina} total={pagina.total} cambiar={pagina.cambiar} />}
      </Sheet>
    </fieldset>
  )
}

/** Días de la semana como círculos (Figma): casillas nativas con el nombre completo para los lectores de pantalla. */
function DiasDeLaSemana({ dias, cambiar }: { dias: string[]; cambiar: (dias: string[]) => void }) {
  return <fieldset className="m-0 grid min-w-0 grid-cols-1 gap-2 border-0 p-0">
    <legend className={LEYENDA}>{tr("Días de la semana")}</legend>
    <div className="grid grid-cols-7 gap-1">
      {DIAS_SEMANA.map((dia) => {
        const valor = String(dia.value)
        const marcado = dias.includes(valor)
        return <label key={valor} className={cn('relative grid h-11 w-full max-w-11 cursor-pointer select-none place-items-center justify-self-center rounded-full border text-cuerpo font-semibold',
          'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue', marcado ? 'border-navy bg-navy text-white' : 'border-surface-2 bg-surface text-ink')}>
          <input type="checkbox" className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" aria-label={dia.largo} checked={marcado}
            onChange={() => cambiar(marcado ? dias.filter((actual) => actual !== valor) : [...dias, valor])} />
          <span aria-hidden>{dia.largo.charAt(0)}</span>
        </label>
      })}
    </div>
  </fieldset>
}

function Programar({ base, token, cuenta, usuarioId, listo, volver }: Pick<OperacionProps, 'base' | 'token' | 'cuenta' | 'usuarioId'> & { listo: (visita: Visita, cantidad?: number) => void; volver: () => void }) {
  const adultos = usePagina<AdultoNombre>(`${base}/envejecientes`, token, 0, { filters: { estado: 'activo' } })
  const personas = usePagina<Candidato>(`${base}/candidatos/visita`, token)
  const { disponibles, faltanPerfiles } = responsablesVisita(personas.datos?.data)
  const [seleccionAdultos, setAdultos] = useState<Opcion[]>([])
  const [seleccionPersonas, setPersonas] = useState<Opcion[]>([{id:usuarioId,etiqueta:'Yo coordino la visita'}])
  const [paso,setPaso]=useState<'contacto'|'agenda'>('contacto')
  const [contacto,setContacto]=useState<ContactoProgramado>({tipo:'personal',nombre:'',correo:'',cantidad:1})
  const institucional=contacto.tipo==='institucional'
  const [frecuencia, setFrecuencia] = useState<Repeticion>('ninguna')
  const [dias, setDias] = useState<string[]>([])
  const recurrentes = cuenta.funcionalidades?.includes('visitas_recurrentes')
  const enLinea = useConexionReal()
  const prepararPagina = (consulta: typeof adultos | typeof personas) =>
    consulta.datos && { pagina: consulta.pagina, total: consulta.datos.meta.totalPages, cambiar: consulta.cambiar }

  return <><div hidden={paso!=='contacto'}><ContactoVisitante valor={contacto} cambiar={setContacto} continuar={()=>setPaso('agenda')} disabled={!enLinea}/></div><div hidden={paso!=='agenda'}>
  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-sm bg-blue-100 p-3 text-sm"><p><strong>{institucional?contacto.entidad:contacto.nombre}</strong><br/>{contacto.correo} · {tr(contacto.cantidad)}<Texto>{" visitante(s)"}</Texto></p><Button size="sm" variant="ghost" onClick={()=>setPaso('contacto')}><Texto>{"Editar visitante"}</Texto></Button></div>
  <Formulario titulo={tr("Paso 2 de 2 · Horario y coordinación")} campos={[]} variante="pagina" tamanoAccion="sm" accion={frecuencia === 'ninguna' ? 'Programar y autorizar visita' : 'Programar y autorizar serie'} cancelar={volver} disabled={!enLinea}
    submitDisabled={(!institucional && !seleccionAdultos.length) || !seleccionPersonas.length}
    exito="" enviar={async (datos) => {
      if ((!institucional && !seleccionAdultos.length) || !seleccionPersonas.length) throw new Error('Selecciona la persona a visitar y un responsable de la organización.')
      const { fecha, hora, hora_fin_programada } = leerVentana(datos)
      const entrada = {
        fecha, hora_programada: hora, hora_fin_programada, razon: campo(datos, 'razon'),
        notas: campo(datos, 'notas') || undefined, envejeciente_ids: seleccionAdultos.map((adulto) => adulto.id),
        participante_ids: seleccionPersonas.map((persona) => persona.id),
        visitante_externo:{...contacto,nombre:contacto.nombre.trim(),correo:contacto.correo.trim(),telefono:contacto.telefono||undefined,entidad:contacto.entidad?.trim()||undefined,aporte:contacto.aporte?.trim()||undefined},
      }
      if (frecuencia === 'ninguna') {
        listo(await altaSinDuplicar(api<Visita>(`${base}/visitas`, token, 'POST', { ...entrada, autorizar: true }),
          'la programación de la visita', 'el listado de visitas'))
        return
      }
      const hasta = campo(datos, 'hasta')
      const diasSemana = dias.map(Number)
      const fechas = fechasDeSerie({ fechaProgramada: entrada.fecha, fechaFin: hasta, repeticion: frecuencia, diasSemana })
      if (!fechas.length || fechas.length > MAX_OCURRENCIAS) {
        throw new Error(`Elige un intervalo de 1 a ${MAX_OCURRENCIAS} visitas.`)
      }
      const serie = await altaSinDuplicar(api<{ visitas: Visita[] }>(`${base}/visitas/recurrentes`, token, 'POST', {
        ...entrada,
        repeticion: { frecuencia, hasta, ...(frecuencia === 'semanal' ? { dias_semana: diasSemana.map((dia) => dia || 7) } : {}) },
      }), 'la programación de la serie', 'el listado de visitas')
      const primera = serie.visitas[0]
      if (!primera) throw new Error('No se recibió la serie programada.')
      listo(primera, serie.visitas.length)
    }}>
    <TextField label={tr("Motivo de la visita")} name="razon" required minLength={3} maxLength={120} placeholder={tr("Ej.: Chequeo semanal")} />
    <VentanaVisita base={base} token={token} />
    <SeleccionMultiple titulo={institucional ? 'Personas previstas (opcional)' : 'Adultos de la visita'} tituloHoja="Añadir adultos" opciones={adultos.datos?.data.map((adulto) => ({ id: adulto.envejeciente_id, etiqueta: nombre(adulto) })) ?? []}
      seleccionadas={seleccionAdultos} maximo={4} pagina={prepararPagina(adultos)} cambiar={setAdultos}
      estado={<Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'Sin adultos activos disponibles.' : undefined} />} />
    <div className="grid grid-cols-1 gap-2">
      <SeleccionMultiple titulo={tr("Responsables de la organización")} tituloHoja="Añadir responsables" opciones={[{ id: usuarioId, etiqueta: 'Yo coordino la visita' }, ...disponibles.filter(persona => persona.usuario_id !== usuarioId).map((persona) => ({ id: persona.usuario_id, etiqueta: persona.nombre }))]}
        seleccionadas={seleccionPersonas} maximo={3} pagina={prepararPagina(personas)} cambiar={setPersonas}
        estado={<Estado consulta={personas} vacio={personas.datos && !disponibles.length ? 'No hay responsables disponibles en esta página.' : undefined} />} />
      {faltanPerfiles && <p className="text-ayuda text-muted wrap-anywhere">{avisoPerfilCuidador}</p>}
    </div>
    {recurrentes && <>
      <OpcionesRadio name="repeticion" label={tr("Repetición")} variante="fila" value={frecuencia} onChange={(valor) => setFrecuencia(valor as Repeticion)}
        options={[{ value: 'ninguna', label: 'No se repite' }, { value: 'diaria', label: 'Diaria' }, { value: 'semanal', label: 'Semanal' }]} />
      {frecuencia === 'semanal' && <DiasDeLaSemana dias={dias} cambiar={setDias} />}
      {frecuencia !== 'ninguna' && <TextField label={tr("Se repite hasta")} type="date" name="hasta" min={fechaDominicana()} required
        hint={`Máximo ${MAX_OCURRENCIAS} visitas.`} />}
    </>}
    <TextareaField label={tr("Notas (opcional)")} name="notas" maxLength={300} placeholder={tr("Algo que el responsable deba saber")} />
    <p className="text-ayuda text-muted wrap-anywhere">{tr("La visita quedará autorizada en el calendario. El visitante recibirá el horario y un código de seguimiento por correo cuando el servicio de correo esté activo.")}</p>
  </Formulario></div></>
}

/** Una visita con nombre y momento: encabezado de las pantallas de reprogramar, cancelar y registrar. */
function ContextoVisita({ visita }: { visita: Visita }) {
  const personas = visita.adultos.map(nombre).filter(Boolean).join(', ')
  return <header className="grid max-w-form grid-cols-1 gap-1.5">
    <h2 className="text-seccion font-bold text-ink wrap-anywhere">{visita.razon}</h2>
    <p className="text-ayuda text-muted wrap-anywhere">{personas && <span className="text-ink">{personas}</span>}{personas && ' · '}{cuando(visita.fecha, visita.hora_programada)}</p>
  </header>
}

/** Fichas de varias opciones en dos columnas (Figma «Aspectos verificados»). */
function AspectosVerificados({ valor, cambiar }: { valor: string[]; cambiar: (valor: string[]) => void }) {
  return <fieldset className="m-0 grid min-w-0 grid-cols-1 gap-2 border-0 p-0">
    <legend className={LEYENDA}>{tr("Aspectos verificados (opcional)")}</legend>
    <div className="grid grid-cols-2 gap-2">
      {aspectosVisita.map((aspecto) => {
        const marcado = valor.includes(aspecto.value)
        return <label key={aspecto.value} className={cn('relative flex min-h-14 min-w-0 cursor-pointer select-none items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-ayuda leading-tight text-ink',
          'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue', marcado ? 'border-blue-principal bg-blue-100 font-semibold' : 'border-surface-2 bg-surface')}>
          <input type="checkbox" className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" checked={marcado} onChange={() => cambiar(marcado ? valor.filter((actual) => actual !== aspecto.value) : [...valor, aspecto.value])} />
          <Icono nombre={marcado ? 'check_box' : 'check_box_outline_blank'} tamano={24} className={cn('flex-none', marcado ? 'text-blue-principal' : 'text-muted')} />
          <span className="min-w-0 wrap-anywhere">{aspecto.label}</span>
        </label>
      })}
    </div>
  </fieldset>
}

/**
 * Registro de la realización (Figma «Registrar visita»): estado de cada adulto, observación, aspectos verificados y la
 * evidencia (`evidencias`). Los botones van fuera del `<form>` (atributo `form`) para que la carga de evidencias, que
 * tiene su propio formulario, pueda quedar entre los aspectos y el botón de registrar.
 */
function RegistroVisita({ visita, voluntario, enviar, volver, deshabilitado, evidencias }: {
  visita: Visita; voluntario: boolean; enviar: (datos: object) => Promise<void>; volver: () => void; deshabilitado: boolean; evidencias: ReactNode
}) {
  const [checklist, setChecklist] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const ocupado = useRef(false)
  const id = useId()
  const institucional = visita.tipo_visita === 'institucional'
  const registrar = async (datos: FormData) => {
    if (institucional) {
      await enviar({ detalles: [], observacion_general: campo(datos, 'observacion_general') })
      return
    }
    const detalles = visita.adultos.map((adulto) => ({
      envejeciente_id: adulto.envejeciente_id,
      ...(!voluntario ? { estado_general: campo(datos, `estado-${adulto.envejeciente_id}`) } : {}),
      observacion: campo(datos, `observacion-${adulto.envejeciente_id}`),
    }))
    if (detalles.some((detalle) => detalle.observacion.length < 3)) throw new Error('Escribe una observación de al menos 3 caracteres por adulto.')
    await enviar({ detalles, ...(checklist.length ? { checklist } : {}) })
  }
  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (ocupado.current || deshabilitado) return
    ocupado.current = true
    setGuardando(true)
    setError('')
    try {
      await registrar(new FormData(event.currentTarget))
    } catch (issue) {
      setError(issue instanceof ApiError ? mensajeDeError(issue) : issue instanceof Error ? issue.message : 'No se pudo completar la operación.')
    } finally {
      ocupado.current = false
      setGuardando(false)
    }
  }
  return <div className="grid w-full max-w-form grid-cols-1 gap-5">
    <form id={id} aria-label={tr("Registrar realización")} aria-busy={guardando} onSubmit={guardar}>
      <fieldset disabled={guardando || deshabilitado} className="m-0 grid min-w-0 grid-cols-1 gap-5 border-0 p-0">
        {institucional && <TextareaField label={tr("Informe de la visita institucional")} name="observacion_general"
          required minLength={3} maxLength={1000} rows={4} placeholder={tr("Registra la actividad realizada, la participación y el aporte recibido.")} />}
        {!institucional && visita.adultos.map((adulto) => <section key={adulto.envejeciente_id} aria-label={`Registro de ${nombre(adulto)}`} className="grid grid-cols-1 gap-5">
          <div className="flex items-center gap-3">
            <Avatar nombre={nombre(adulto)} size={48} />
            <div className="min-w-0">
              <h3 className="text-seccion font-bold text-ink wrap-anywhere">{nombre(adulto)}</h3>
              <p className="text-ayuda text-muted wrap-anywhere">{visita.razon} · {cuando(visita.fecha, visita.hora_programada)}</p>
            </div>
          </div>
          {!voluntario && <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className={LEYENDA}>{tr("¿Cómo encontraste a ")}{nombre(adulto)}?{OBLIGATORIO}</legend>
            <div className="grid grid-cols-3 gap-2">
              {RESULTADOS.map(({ value, label, icono, color, marcado }) => <label key={value} className={cn(
                'relative flex min-h-[84px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-surface-2 bg-surface p-2 text-center text-ayuda leading-tight text-ink',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue', marcado)}>
                <input type="radio" className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0" name={`estado-${adulto.envejeciente_id}`} value={value} required />
                <Icono nombre="check_circle" tamano={16} className="absolute right-1 top-1 hidden text-blue-principal peer-checked:block" />
                <Icono nombre={icono} tamano={28} className={color} /> <span>{label}</span>
              </label>)}
            </div>
          </fieldset>}
          <TextareaField label={`Observación de ${nombre(adulto)}`} name={`observacion-${adulto.envejeciente_id}`}
            required minLength={3} maxLength={1000} rows={4} placeholder={tr("Describe lo que observaste durante la visita")} />
        </section>)}
        {!institucional && <AspectosVerificados valor={checklist} cambiar={setChecklist} />}
      </fieldset>
    </form>
    {evidencias}
    {error && <Aviso tipo="error">{error}</Aviso>}
    <div className="flex flex-wrap gap-3">
      <Button type="submit" form={id} loading={guardando} disabled={deshabilitado}>{tr("Registrar visita")}</Button>
      <Button variant="outline" fullWidth={false} onClick={volver} disabled={guardando}>{tr("Cancelar")}</Button>
    </div>
  </div>
}

/** Fila de la lista (Figma «Lista»): ficha de hora con el color del estado, motivo, personas y estado. */
function FilaVisita({ visita, abrir }: { visita: Visita; abrir: () => void }) {
  const estado = estadoVisual(visita)
  const adulto = visita.adultos[0]
  const responsable = visita.participantes[0]
  const adultos = adulto ? `${nombre(adulto)}${visita.adultos.length > 1 ? ` +${visita.adultos.length - 1}` : ''}` : visita.entidad_visitante ?? ''
  const responsables = responsable ? `${nombre(responsable)}${visita.participantes.length > 1 ? ` +${visita.participantes.length - 1}` : ''}` : ''
  const partes = visita.hora_programada ? partesHora(visita.hora_programada) : undefined
  return <button type="button" onClick={abrir} className="flex h-full min-h-[96px] w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-blue-100/40 md:rounded-2xl">
    <span aria-hidden className={cn('flex size-[60px] flex-none flex-col items-center justify-center rounded-xl text-center leading-tight', estado.ficha)}>
      {partes ? <><span className="text-tarjeta">{partes.hora}</span><span className="text-ayuda">{partes.meridiano}</span></> : <span className="text-ayuda">{tr("Sin hora")}</span>}
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-tarjeta text-ink wrap-anywhere">{visita.razon}</span>
      {(adultos || responsables) && <span className="text-ayuda text-muted wrap-anywhere">{[adultos, responsables].filter(Boolean).join(' · ')}</span>}
      <span className="text-ayuda"><PuntoEstado estado={estado} /></span>
    </span>
    <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
  </button>
}

const Nota = ({ titulo, children }: { titulo: string; children: ReactNode }) => <section className="rounded-2xl border border-surface-2 bg-surface p-4">
  <p className="text-ayuda text-muted">{titulo}</p>
  <p className="mt-1 text-cuerpo whitespace-pre-line text-ink wrap-anywhere">{children}</p>
</section>

function DatosVisita({ visita, enCurso }: { visita: Visita; enCurso: boolean }) {
  const estado = estadoVisual(visita, enCurso)
  const quienes = visita.participantes.map(nombre).filter(Boolean)
  const filas = [
    ...visita.adultos.map((adulto) => <FilaDato key={adulto.envejeciente_id} icono="elderly" etiqueta={tr("Adulto mayor")} valor={nombre(adulto)} />),
    quienes.length > 0 && <FilaDato key="responsables" icono="person" etiqueta={quienes.length > 1 ? 'Responsables' : 'Responsable'} valor={quienes.join(', ')} />,
    visita.entidad_visitante && <FilaDato key="entidad" icono="group" etiqueta={tr("Institución o grupo visitante")} valor={visita.entidad_visitante} />,
    visita.cantidad_visitantes != null && <FilaDato key="cantidad" icono="group" etiqueta={tr("Visitantes previstos")} valor={visita.cantidad_visitantes} />,
    visita.visitante && <FilaDato key="externo" icono="person" etiqueta={tr("Visitante externo")} valor={visita.visitante.nombre} />,
    <FilaDato key="fecha" icono="calendar_month" etiqueta={tr("Fecha")} valor={fechaCorta(visita.fecha)} />,
    <FilaDato key="horario" icono="schedule" etiqueta={tr("Horario pautado")} valor={`${hora(visita.hora_programada)}${visita.hora_fin_programada ? ` – ${hora(visita.hora_fin_programada)}` : ''}`} />,
    visita.fecha_realizacion && <FilaDato key="realizada" icono="event" etiqueta={tr("Realizada el")} valor={fechaEfectiva.format(new Date(visita.fecha_realizacion))} />,
    visita.hora_inicio && <FilaDato key="inicio" icono="schedule" etiqueta={tr("Hora de inicio")} valor={hora(visita.hora_inicio)} />,
    visita.hora_fin && <FilaDato key="fin" icono="schedule" etiqueta={tr("Hora de fin")} valor={hora(visita.hora_fin)} />,
  ].filter(Boolean)
  // Móvil: una columna; escritorio: dos columnas (R6) con la línea divisoria solo entre filas (la última fila no lleva).
  const ultimaFila = filas.length - (filas.length % 2 || 2)
  return <>
    <header className="grid grid-cols-1 gap-1.5">
      <h2 className="text-seccion font-bold text-ink wrap-anywhere">{visita.razon}</h2>
      <p className="flex flex-wrap items-center gap-x-1.5 text-ayuda text-muted"><PuntoEstado estado={estado} /><span aria-hidden>·</span><span>{cuando(visita.fecha, visita.hora_programada)}</span></p>
    </header>
    <div className="overflow-hidden rounded-2xl border border-surface-2 bg-surface px-4 md:grid md:grid-cols-2 md:gap-x-8">
      {filas.map((fila, indice) => <div key={indice} className={cn('border-b border-surface-2', indice === filas.length - 1 && 'border-b-0', indice >= ultimaFila ? 'md:border-b-0' : 'md:border-b')}>{fila}</div>)}
    </div>
    {visita.notas && <Nota titulo={tr("Notas")}>{visita.notas}</Nota>}
    {visita.aporte_previsto && <Nota titulo={tr("Actividad o aporte previsto")}>{visita.aporte_previsto}</Nota>}
    {visita.informe_general && <Nota titulo={tr("Informe de la visita institucional")}>{visita.informe_general}</Nota>}
    {visita.confirmada_en && <Aviso tipo={visita.estado === 'completada' ? 'exito' : 'info'} role="status"><strong>{tr(visita.estado === 'completada' ? 'Realización verificada por la organización' : 'Se confirmó que la visita no se realizó')}</strong><br />{visita.confirmacion_notas}</Aviso>}
    {visita.registro_campo_en && visita.estado === 'en_curso' && <Aviso tipo="info" role="status">{tr("Registro de campo recibido. La organización debe confirmar si la visita se realizó después del horario programado.")}</Aviso>}
    {visita.motivo_cancelacion && <Aviso tipo="error" role="status"><strong>{tr("Motivo de cancelación:")}</strong> {visita.motivo_cancelacion}</Aviso>}
  </>
}

/** «Lo que se registró» (Figma «Detalle · completada»): estado observado, observación y aspectos verificados. */
function RegistroRealizado({ visita }: { visita: Visita }) {
  const registros = visita.adultos.filter((adulto) => adulto.estado_general || adulto.observacion)
  const aspectos = aspectosVisita.filter((opcion) => visita.checklist?.includes(opcion.value))
  if (!registros.length && !aspectos.length) return null
  return <section aria-label={tr("Lo que se registró")} className="grid grid-cols-1 gap-3">
    <TituloBloque>{tr("Lo que se registró")}</TituloBloque>
    <div className="grid grid-cols-1 gap-4 divide-y divide-surface-2 rounded-2xl border border-surface-2 bg-surface p-4 [&>*:not(:first-child)]:pt-4">
      {registros.map((adulto) => {
        const resultado = RESULTADOS.find((opcion) => opcion.value === adulto.estado_general)
        return <div key={adulto.envejeciente_id} className="grid grid-cols-1 gap-3">
          {visita.adultos.length > 1 && <p className="text-cuerpo font-bold text-ink wrap-anywhere">{nombre(adulto)}</p>}
          {resultado && <div className="flex items-center gap-3">
            <span aria-hidden className={cn('grid size-10 flex-none place-items-center rounded-md', resultado.ficha, resultado.color)}><Icono nombre={resultado.icono} tamano={24} /></span>
            <p className="flex min-w-0 flex-col"><span className="text-ayuda text-muted">{tr("Estado observado")}</span><span className="text-cuerpo font-bold text-ink wrap-anywhere">{resultado.label}</span></p>
          </div>}
          {adulto.observacion && <div className={cn(resultado && 'border-t border-surface-2 pt-3')}>
            <p className="text-ayuda text-muted">{tr("Observación")}</p>
            <p className="mt-1 text-cuerpo whitespace-pre-line text-ink wrap-anywhere">{adulto.observacion}</p>
          </div>}
        </div>
      })}
      {aspectos.length > 0 && <div>
        <p className="text-ayuda text-muted">{tr("Aspectos verificados")}</p>
        <ul aria-label={tr("Aspectos verificados")} className="mt-2 flex flex-wrap gap-2">
          {aspectos.map(({ value, label }) => <li key={value} className="inline-flex items-center gap-2 rounded-pill bg-teal-100 px-3 py-2 text-ayuda text-ink wrap-anywhere">
            <Icono nombre="check" tamano={18} className="flex-none text-success-700" />{label}
          </li>)}
        </ul>
      </div>}
    </div>
  </section>
}

export function Visitas({ base, token, cuenta, usuarioId, cola }: OperacionProps & { cola: ColaOperaciones }) {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [vista, setVista] = useState<Vista>('hoy')
  const [historial, setHistorial] = useState('completada')
  const periodoCalendario = usePeriodoCalendario()
  const [estadoCalendario, setEstadoCalendario] = useState('')
  const [presentacion, setPresentacion] = useState<'lista' | 'calendario'>(() => params.get('accion') === 'calendario' ? 'calendario' : 'lista')

  const enLinea = useConexionReal()
  const id = params.get('visita')
  const accion = params.get('accion')
  const puedeProgramar = permite(cuenta, 'visitas:programar') && permite(cuenta, 'visitas:autorizar')
  const puedeRevisarSolicitudes = cuenta.tipo === 'organizacion' && permite(cuenta, 'visitas:autorizar')
  const viendoSolicitudes = !id && ['solicitudes','rechazadas'].includes(accion??'') && puedeRevisarSolicitudes
  const viendoCalendario = !id && (accion === 'calendario' || presentacion === 'calendario') && !viendoSolicitudes && accion !== 'programar'
  const programando = accion === 'programar' && puedeProgramar
  const actualizar = () => setRevision((r) => r + 1)
  const recarga = revision + cola.revision
  const hoy = fechaDominicana()
  const manana = fechaDominicana(1)
  const mostrandoListado = !id && !programando && !viendoSolicitudes && !viendoCalendario
  const conEncabezado = mostrandoListado || viendoSolicitudes || viendoCalendario
  const rutaListado = `${base}/visitas`
  const ruta = id ? `${base}/visitas/${idRuta(id)}` : null
  const filtrosHoy = { desde: hoy, hasta: hoy }
  const filtrosProximas = { desde: manana, estado: 'programada' }
  const historialAbierto = historial === 'programada' || historial === 'en_curso'
  const consulta: Omit<CollectionQuery, 'page'> = vista === 'historial'
    ? { filters: { estado: historial, ...(historialAbierto ? { hasta: fechaDominicana(-1) } : {}) }, sort: ['-fecha_evento'] }
    : { filters: vista === 'hoy' ? filtrosHoy : filtrosProximas, sort: ['fecha', 'hora_programada'] }
  const listado = usePagina<Visita>(rutaListado, token, recarga, consulta)
  const total = usePagina<Visita>(conEncabezado ? rutaListado : null, token, recarga, { limit: 1 })
  const hoyProgramadas = usePagina<Visita>(conEncabezado ? rutaListado : null, token, recarga, { limit: 1, filters: { ...filtrosHoy, estado: 'programada' } })
  const proximas = usePagina<Visita>(conEncabezado && vista !== 'proximas' ? rutaListado : null, token, recarga, { limit: 1, filters: filtrosProximas })
  const detalle = useDatos<Visita>(ruta, token, recarga)
  // El listado ya contiene la autorización, los participantes y los adultos visibles.
  // Solo sirve como respaldo durante la desconexión y no incluye observaciones clínicas.
  const visita = detalle.datos ?? (!enLinea && permite(cuenta, 'sync:usar')
    ? listado.datos?.data.find((item) => item.visita_id === id && (item.estado === 'programada' || item.estado === 'en_curso'))
    : undefined)
  const pendientes = cola.capturas.filter((captura) => captura.cuentaId === cuenta.cuenta_id && captura.operacion.entidad === 'visita')
  const accionesPendientes = pendientes.filter((captura) => captura.operacion.registro_id === id)
  const enCurso = visita?.estado === 'en_curso' || accionesPendientes.some((captura) => !captura.rechazada && captura.operacion.tipo === 'iniciar')
  const registroPendiente = accionesPendientes.some((captura) => captura.operacion.tipo === 'registrar')
  const abierta = visita?.estado === 'programada' || visita?.estado === 'en_curso'
  const reprogramando = accion === 'reprogramar' && puedeProgramar && visita?.estado === 'programada'
  const cancelando = accion === 'cancelar' && !!visita && abierta && permite(cuenta, 'visitas:programar')
  const participante = visita?.participantes.some((persona) => persona.usuario_id === usuarioId) === true
  const autorizada = !!visita?.autorizada_por && !!visita.hora_programada && participante
  const puedeRegistrar = permite(cuenta, 'visitas:registrar') && autorizada
  const puedeCapturar = enLinea || permite(cuenta, 'sync:usar')
  const registrando = accion === 'registrar' && abierta && enCurso && puedeRegistrar && !registroPendiente && !visita?.registro_campo_en
  const confirmando=accion==='confirmar' && visita?.puede_confirmar_realizacion && puedeRevisarSolicitudes
  useEffect(()=>{const recargar=()=>setRevision(r=>r+1);const timer=window.setInterval(()=>{if(navigator.onLine)recargar()},30000);window.addEventListener('focus',recargar);return()=>{clearInterval(timer);window.removeEventListener('focus',recargar)}},[])
  const abrir = (visitaId: string, panel?: string) => setParams({ visita: visitaId, ...(panel ? { accion: panel } : {}) })
  const volver = () => setParams({})
  const cambiarVista = (nueva: Vista) => { setVista(nueva) }
  const subpantalla = registrando || reprogramando || cancelando || confirmando
  // Programar, calendario y detalle son pantallas secundarias (volver + título); las pestañas de la barra inferior desaparecen.
  usePantallaSecundaria(programando ? { titulo: 'Programar visita', volver, etiquetaVolver: 'Volver a Visitas' }
    : viendoCalendario ? { titulo: 'Calendario de visitas', volver, etiquetaVolver: 'Volver a Visitas' }
      : id ? { titulo: confirmando ? 'Confirmar realización' : registrando ? 'Registrar visita' : reprogramando ? 'Reprogramar visita' : cancelando ? 'Cancelar visita' : 'Visita',
        volver: subpantalla ? () => abrir(id) : volver, etiquetaVolver: subpantalla ? 'Volver a la visita' : 'Volver a Visitas' }
        : null)
  // Iniciar y registrar en línea o, sin conexión (o si el servidor no responde), en la cola del dispositivo. Iniciar no
  // admite datos: la hora del toque se recuerda y viaja con el registro (hora_inicio/hora_fin), para que una
  // sincronización tardía no ponga la hora de llegada como inicio y fin de la visita.
  const enviar = async (tipo: 'iniciar' | 'registrar', datos: object = {}) => {
    if (!visita || !ruta || !puedeRegistrar) return
    const tocado = instanteActual()
    const puedeEncolar = permite(cuenta, 'sync:usar')
    const inicioLocal = tipo === 'registrar' ? inicioRecordado(usuarioId, visita.visita_id)
      ?? accionesPendientes.find((captura) => !captura.rechazada && captura.operacion.tipo === 'iniciar')?.operacion.actualizado_en : undefined
    const encolar = async (aviso?: string) => {
      await cola.agregar(cuenta.cuenta_id, {
        entidad: 'visita', registro_id: visita.visita_id, tipo,
        datos: tipo === 'registrar' ? { ...datos, ...horasRealizacion(visita.fecha, inicioLocal, tocado, visita.hora_inicio) } : datos,
        base_actualizado_en: new Date(visita.fecha_actualizacion).toISOString(),
      }, aviso)
      if (tipo === 'iniciar') recordarInicio(usuarioId, visita.visita_id, tocado)
    }
    if (!navigator.onLine && puedeEncolar) {
      await encolar()
    } else {
      try {
        // En línea, el servidor pone sus horas; solo se envían las del dispositivo si el inicio quedó en la cola.
        await api(`${ruta}/${tipo}`, token, 'POST', tipo === 'registrar' && inicioLocal
          ? { ...datos, ...horasRealizacion(visita.fecha, inicioLocal, tocado) } : datos)
        actualizar()
        avisar(tipo === 'iniciar' ? 'Visita iniciada.' : 'Registro de visita guardado. Queda pendiente de confirmación por la coordinación.')
      } catch (error) {
        if (!puedeEncolar || !esFalloDeConexion(error)) throw error
        // Iniciar y registrar son idempotentes por visita: si el primer envío llegó, la sincronización no lo duplica.
        await encolar('No se pudo confirmar con el servidor. La captura quedó guardada en este dispositivo y se sincronizará sola.')
      }
    }
    if (tipo === 'registrar') {
      olvidarInicio(usuarioId, visita.visita_id)
      abrir(visita.visita_id)
    }
  }

  const items = listado.datos?.data ?? []
  const grupos = items.reduce<Array<{ fecha: string; visitas: Visita[] }>>((acc, item) => {
    const grupo = acc.find((candidato) => candidato.fecha === item.fecha)
    if (grupo) grupo.visitas.push(item)
    else acc.push({ fecha: item.fecha, visitas: [item] })
    return acc
  }, [])
  const cifra = (consultaTotal: { datos?: { meta: { total: number } } }) => consultaTotal.datos?.meta.total
  const numeroHoy = cifra(hoyProgramadas)
  const numeroProximas = cifra(vista === 'proximas' ? listado : proximas)
  const numeroTotal = cifra(total)
  // Solo las cifras ya consultadas: mientras cargan (o si alguna consulta falla) no se muestran guiones.
  const resumen = [
    numeroHoy !== undefined && `${numeroHoy} para hoy`,
    numeroProximas !== undefined && plural(numeroProximas, 'próxima', 'próximas'),
    numeroTotal !== undefined && `${numeroTotal} en total`,
  ].filter(Boolean).join(' · ')

  return <section className="grid min-w-0 grid-cols-1 gap-4" aria-label={tr("Visitas y seguimiento")}>
    {cola.almacenamientoNoDisponible && permite(cuenta, 'sync:usar') && <Aviso tipo="advertencia" role="status">
      {tr("No pudimos abrir el almacenamiento de este teléfono. Por ahora las visitas no se pueden guardar sin conexión; lo seguimos intentando.")}</Aviso>}
    {(pendientes.length > 0 || cola.mensaje(cuenta.cuenta_id, 'visita')) && <Aviso tipo="info" role="status">
      <div className="grid grid-cols-1 gap-2">
        <p className="text-ayuda font-semibold wrap-anywhere">{pendientes.length}{tr(" pendiente(s) en esta cuenta. ")}{cola.mensaje(cuenta.cuenta_id, 'visita')}</p>
        {pendientes.length > 0 && <p className="text-ayuda wrap-anywhere">{tr("Las capturas se guardan en este dispositivo y se sincronizan al recuperar la conexión.")}</p>}
        {pendientes.length > 0 && <Button size="sm" variant="outline" disabled={!enLinea} onClick={() => cola.reintentar(cuenta.cuenta_id, 'visita')}>{tr("Reintentar sincronización")}</Button>}
        {pendientes.some((captura) => captura.rechazada) && <Button size="sm" variant="outline" onClick={() => cola.quitarRechazadas(cuenta.cuenta_id, 'visita')}>{tr("Descartar capturas rechazadas")}</Button>}
      </div>
    </Aviso>}
    {conEncabezado && <>
      <header className="grid grid-cols-1 gap-1">
        <TituloPantalla>{tr("Visitas")}</TituloPantalla>
        {resumen && <p className="text-cuerpo text-muted wrap-anywhere">{resumen}</p>}
      </header>
      {puedeProgramar && <Button className="md:justify-self-start" disabled={!enLinea} onClick={() => setParams({ accion: 'programar' })}>{tr("Programar visita")}</Button>}
      {puedeRevisarSolicitudes && <PestanasPerfil etiqueta={tr("Visitas y solicitudes")} valor={viendoSolicitudes ? 'solicitudes' : 'visitas'}
        alCambiar={(valor) => setParams(valor === 'solicitudes' ? { accion: 'solicitudes' } : {})}
        opciones={[{ value: 'visitas', label: 'Visitas' }, { value: 'solicitudes', label: 'Solicitudes' }]} />}
    </>}
    {viendoSolicitudes && <div role="tabpanel" id="panel-solicitudes" aria-labelledby="pestana-solicitudes" className="min-w-0">
      <SolicitudesExternas base={base} token={token} usuarioId={usuarioId} inicial={accion === 'rechazadas' ? 'rechazada' : 'pendiente'} abrirVisita={(visitaId) => { actualizar(); abrir(visitaId) }} />
    </div>}
    {(mostrandoListado || viendoCalendario) && <Segmented label={tr('Vista de visitas')} options={[{ value: 'lista', label: 'Listado' }, { value: 'calendario', label: 'Calendario' }]} value={viendoCalendario ? 'calendario' : 'lista'} onChange={v => { setPresentacion(v); setParams({}) }} />}
    {viendoCalendario && <CalendarioEquipo base={base} token={token} periodo={periodoCalendario} estado={estadoCalendario} cambiarEstado={setEstadoCalendario} abrir={abrir} revision={recarga} />}
    {programando && <Programar base={base} token={token} cuenta={cuenta} usuarioId={usuarioId} volver={volver} listo={(creada, cantidad) => {
      actualizar()
      avisar(cantidad ? `${cantidad} visita(s) programada(s) con sus participantes autorizados.` : 'Visita programada y autorizada. El aviso al visitante quedó preparado para su envío.')
      setVista(creada.fecha === hoy ? 'hoy' : 'proximas')
      abrir(creada.visita_id)
    }} />}
    {mostrandoListado && <div role={puedeRevisarSolicitudes ? 'tabpanel' : undefined} id={puedeRevisarSolicitudes ? 'panel-visitas' : undefined}
      aria-labelledby={puedeRevisarSolicitudes ? 'pestana-visitas' : undefined} className="grid min-w-0 grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Período de visitas")}>
          {VISTAS.map((opcion) => <Chip key={opcion.value} active={vista === opcion.value} onClick={() => cambiarVista(opcion.value)}>{opcion.label}</Chip>)}
        </div>
        {puedeRevisarSolicitudes && <Button size="sm" variant="outline" icon={<Icono nombre="calendar_month" tamano={20} />} onClick={() => setParams({ accion: 'calendario' })}>{tr("Calendario de visitas")}</Button>}
      </div>
      {vista === 'historial' && <div className="max-w-sm">
        <SelectField label={tr("Estado del historial")} value={historial} onChange={(evento) => setHistorial(evento.currentTarget.value)} options={[
          { value: 'completada', label: 'Completadas' }, { value: 'cancelada', label: 'Canceladas' },
          { value: 'programada', label: 'Programadas de fechas anteriores' }, { value: 'en_curso', label: 'En curso de fechas anteriores' },
        ]} />
      </div>}
      {vista === 'historial' && puedeRevisarSolicitudes && <Button variant="outline" fullWidth={false} className="justify-self-start" onClick={() => setParams({ accion: 'rechazadas' })}>{tr("Ver solicitudes rechazadas")}</Button>}
      <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'No hay visitas en este período.' : undefined} />
      {grupos.map((grupo) => <section key={grupo.fecha} aria-label={fechaConDia(grupo.fecha)} className="grid grid-cols-1 gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 text-seccion text-ink wrap-anywhere">{fechaConDia(grupo.fecha)}</h3>
          <p className="flex-none text-ayuda font-semibold text-muted">{plural(grupo.visitas.length, 'visita', 'visitas')}</p>
        </div>
        <ul className="grid grid-cols-1 overflow-hidden rounded-2xl border border-surface-2 bg-surface md:gap-3 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:grid-cols-2 lg:grid-cols-3">
          {grupo.visitas.map((item) => <li key={item.visita_id} className="min-w-0 border-b border-surface-2 last:border-b-0 md:rounded-2xl md:border md:bg-surface md:last:border-b">
            <FilaVisita visita={item} abrir={() => abrir(item.visita_id)} />
          </li>)}
        </ul>
      </section>)}
      {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
    </div>}
    {id && !visita && <Estado consulta={detalle} />}
    {visita && ruta && <section key={visita.visita_id} aria-label={registrando ? 'Registrar visita' : 'Detalle de visita'} className="grid max-w-form grid-cols-1 gap-5">
      {!enLinea && <Aviso tipo="info" icono="wifi_off" role="status">{puedeCapturar ? 'Sin conexión. Las capturas autorizadas se enviarán al reconectar.' : 'Conéctate a internet para registrar cambios.'}</Aviso>}
      {visita.visitante && <AportesVisitante ruta={ruta} token={token} revision={recarga} observacion={visita.observacion_visitante} />}
      {confirmando ? <ConfirmarVisita base={base} token={token} institucional={visita.tipo_visita === 'institucional'} cancelar={() => abrir(visita.visita_id)} guardar={async datos => {
        await api(`${ruta}/confirmar-realizacion`, token, 'POST', datos); actualizar(); abrir(visita.visita_id); avisar('Confirmación guardada. El seguimiento se actualiza únicamente para las personas que participaron.')
      }} /> : registrando ? <RegistroVisita visita={visita} voluntario={cuenta.rol === 'voluntario'} deshabilitado={!puedeCapturar}
        enviar={(datos) => enviar('registrar', datos)} volver={() => abrir(visita.visita_id)}
        evidencias={(puedeRegistrar || permite(cuenta, 'visitas:autorizar')) && <Evidencias enVisita ruta={ruta} token={token} puedeAdjuntar={cuenta.rol === 'cuidador' && visita.estado === 'en_curso' && puedeRegistrar && !registroPendiente} revision={recarga} refrescar={actualizar} />} />
        : reprogramando ? <>
          <ContextoVisita visita={visita} />
          <Formulario variante="pagina" titulo={tr("Reprogramar visita")} campos={[]} accion="Confirmar nuevo horario" cancelar={() => abrir(visita.visita_id)} disabled={!enLinea} exito=""
            enviar={async (datos) => {
              await api(`${ruta}/reprogramar`, token, 'POST', leerVentana(datos))
              actualizar(); abrir(visita.visita_id); avisar('Nuevo horario guardado.')
            }}>
            <VentanaVisita base={base} token={token} etiquetaFecha="Nueva fecha" inicial={{ fecha: visita.fecha, inicio: visita.hora_programada, fin: visita.hora_fin_programada }} excluir={visita.visita_id} />
          </Formulario>
        </>
          : cancelando ? <>
            <ContextoVisita visita={visita} />
            <Formulario variante="pagina" titulo={tr("Cancelar visita")} accion="Confirmar cancelación" cancelar={() => abrir(visita.visita_id)} disabled={!enLinea} peligro exito=""
              campos={[{ name: 'motivo', label: 'Motivo de cancelación', type: 'textarea', min: 3, max: 300, placeholder: 'Ej.: La familia la llevó al médico a esa hora.', hint: 'Mínimo 3 caracteres.' }]}
              enviar={async (datos) => {
                await api(`${ruta}/cancelar`, token, 'POST', { motivo: campo(datos, 'motivo') })
                actualizar()
                abrir(visita.visita_id)
              }} />
          </> : <>
            <DatosVisita visita={visita} enCurso={enCurso} />
            {visita.estado === 'completada' && <RegistroRealizado visita={visita} />}
            {(visita.estado === 'en_curso' || visita.estado === 'completada') && (puedeRegistrar || permite(cuenta, 'visitas:autorizar')) &&
              <Evidencias enVisita ruta={ruta} token={token} puedeAdjuntar={cuenta.rol === 'cuidador' && visita.estado === 'en_curso' && puedeRegistrar && !registroPendiente} revision={recarga} refrescar={actualizar}
                validar={cuenta.rol === 'coordinador' && permite(cuenta, 'evidencias:validar') ? async (evidencia, aceptar, motivo) => {
                  await api(`${ruta}/evidencias/${idRuta(evidencia)}/revision`, token, 'POST', aceptar ? {} : { motivo })
                  actualizar()
                } : undefined} />}
            <div className="flex flex-wrap gap-3 [&>:not(button)]:w-full">
              {visita.puede_confirmar_realizacion && puedeRevisarSolicitudes && <Button disabled={!enLinea} onClick={() => abrir(visita.visita_id, 'confirmar')}>{tr("Confirmar si se realizó")}</Button>}
              {visita.estado === 'programada' && visita.pendiente_autorizacion && puedeRevisarSolicitudes &&
                <Formulario variante="pagina" titulo={tr("Autorizar visita programada")} campos={[]} accion="Autorizar visita" disabled={!enLinea} exito="" enviar={async () => {
                  await api(`${ruta}/autorizar`, token, 'POST', {})
                  actualizar(); avisar('Visita autorizada. El equipo responsable ya puede verla.')
                }} />}
              {puedeRegistrar && abierta && !enCurso && <Formulario variante="pagina" titulo={tr("Iniciar visita autorizada")} campos={[]} accion="Iniciar visita" exito=""
                disabled={!puedeCapturar || accionesPendientes.some((captura) => captura.operacion.tipo === 'iniciar')} enviar={() => enviar('iniciar')} />}
              {puedeRegistrar && abierta && enCurso && !registroPendiente && !visita.registro_campo_en && (visita.adultos.length > 0 || visita.tipo_visita === 'institucional') &&
                <Button disabled={!puedeCapturar} onClick={() => abrir(visita.visita_id, 'registrar')}>{tr("Registrar realización")}</Button>}
              {visita.estado === 'programada' && puedeProgramar && <Button fullWidth={false} variant="outline" disabled={!enLinea} onClick={() => abrir(visita.visita_id, 'reprogramar')}>{tr("Reprogramar visita")}</Button>}
              {abierta && permite(cuenta, 'visitas:programar') && <Button fullWidth={false} variant="danger-soft" disabled={!enLinea} onClick={() => abrir(visita.visita_id, 'cancelar')}>{tr("Cancelar visita")}</Button>}
            </div>
          </>}
    </section>}
  </section>
}

export { Evidencias } from './visitas-evidencias'
