/*
 * alertas.tsx — Bandeja conectada de alertas y casos prioritarios · ID06, RF-04/05/18 (Figma «Alertas» 01–05): lista de
 * alertas por día con filtro de estado, casos prioritarios por adulto, bandeja de notificaciones y detalle de la alerta.
 * El detalle, «Resolver alerta» y la confirmación de «Iniciar atención» siguen el patrón de pantalla secundaria del marco.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Avatar,Aviso,Badge,Button,Chip,Icono,Segmented,SelectField,type NombreIcono } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { diasCalendario,fechaHora,hora12 } from '@/domain/dates'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { cn } from '@/lib/cn'
import { useEffect,useId,useRef,useState,type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link,useSearchParams } from 'react-router-dom'
import { api,ApiError,type CuentaMe } from '../client'
import { recibeAvisosDeAlertas } from '../cuentas-datos'
import { mensajeDeError } from '../errores'
import { campo,Estado,Formulario,idRuta,Paginador,useConexionReal,useDatos,usePagina } from './controles'
import { AdjuntosCuidado } from './cuidados-adjuntos'
import { FilaDato,TituloBloque } from './expediente-ui'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { NotificacionesPush } from './notificaciones-push'
import { TableroSeguimiento } from './tablero-seguimiento'
import type { AdultoNombre,OperacionProps } from './visitas'

const ESTADOS = {
  pendiente: { tono: 'warning' as const, nombre: 'Pendiente', punto: 'bg-danger' },
  en_proceso: { tono: 'info' as const, nombre: 'En atención', punto: 'bg-warning' },
  resuelta: { tono: 'success' as const, nombre: 'Resuelta', punto: 'bg-success-700' },
} satisfies Record<string, { nombre: string; punto: string; tono: 'warning' | 'info' | 'success' }>

const FILTROS_ESTADO = [
  { value: '', label: 'Todas' },
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'en_proceso', label: 'En atención' },
  { value: 'resuelta', label: 'Resueltas' },
]

const FUENTES = {
  riesgo: 'Factor de riesgo',
  necesidad: 'Necesidad registrada',
  visita: 'Visita realizada de referencia',
  perfil: 'Alta del expediente',
}
const ICONO_FUENTE: Record<keyof typeof FUENTES, NombreIcono> = {
  riesgo: 'warning', necesidad: 'volunteer_activism', visita: 'event', perfil: 'person_add',
}

/** Ícono según el tipo de alerta del catálogo; un tipo nuevo usa la campana. */
const ICONO_TIPO: Record<string, NombreIcono> = {
  riesgo_alto: 'notifications_active',
  medicamento_pendiente: 'medication',
  ausencia_visitas: 'warning',
  necesidad_prioritaria: 'volunteer_activism',
}

type Bandeja = 'casos' | 'alertas' | 'avisos'

const BANDEJAS: { value: Bandeja; label: string }[] = [
  { value: 'alertas', label: 'Alertas' },
  { value: 'casos', label: 'Casos prioritarios' },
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

function ContextoAlerta({ alerta }: { alerta: Alerta }) {
  const contexto = alerta.contexto_necesidad
  if (!contexto) return alerta.descripcion ? <span className="block text-sm text-ink-2 whitespace-pre-line wrap-anywhere" translate="no">{alerta.descripcion}</span> : null
  return <span className="grid gap-1 text-sm text-ink-2 wrap-anywhere"><span><span translate="no">{alerta.nombres} {alerta.apellidos}</span> <Texto>necesita </Texto><span translate="no">{contexto.nombre}</span>{contexto.cantidad !== null && <> · <span translate="no">{contexto.cantidad} {contexto.unidad_medida}</span></>}</span>{contexto.descripcion && <span className="whitespace-pre-line" translate="no">{contexto.descripcion}</span>}</span>
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const nombreAdulto = (alerta: { nombres: string; apellidos: string }) => `${alerta.nombres} ${alerta.apellidos}`

/** «17 nov» en hora de República Dominicana. */
const fechaMes = (iso: string) => new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', timeZone: 'America/Santo_Domingo' })
  .format(new Date(iso)).replace('.', '')

/** «hace 10 min» · «hace 2 h» · «hace 3 días»; con más de una semana, la fecha («17 nov»). */
function hace(iso: string) {
  const minutos = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (minutos < 1) return 'hace un momento'
  if (minutos < 60) return `hace ${minutos} min`
  if (minutos < 1_440) return `hace ${Math.floor(minutos / 60)} h`
  const dias = Math.max(1, diasCalendario(iso))
  return dias < 7 ? `hace ${dias} ${dias === 1 ? 'día' : 'días'}` : fechaMes(iso)
}

/** «Hoy», «Esta semana», «Semana pasada», «Hace 3 semanas»… según los días calendario transcurridos. */
function grupoDe(iso: string) {
  const dias = diasCalendario(iso)
  if (dias <= 0) return 'Hoy'
  const semanas = Math.floor(dias / 7)
  return semanas === 0 ? 'Esta semana' : semanas === 1 ? 'Semana pasada' : `Hace ${semanas} semanas`
}

/** Estado de la alerta: punto de color + texto (nunca solo color). */
function IndicadorAlerta({ valor }: { valor: Alerta['estado'] }) {
  return <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className={cn('size-2 flex-none rounded-full', ESTADOS[valor].punto)} />{ESTADOS[valor].nombre}
  </span>
}

/** Baldosa del ícono del tipo de alerta: roja si es prioritaria, ámbar si no. */
function BaldosaTipo({ alerta, tamano = 40 }: { alerta: Alerta; tamano?: 40 | 56 }) {
  return <span aria-hidden className={cn('grid flex-none place-items-center', tamano === 56 ? 'size-14 rounded-2xl' : 'size-10 rounded-md',
    alerta.es_prioritaria ? 'bg-danger-100 text-danger' : 'bg-warning-100 text-warning-700')}>
    <Icono nombre={ICONO_TIPO[alerta.tipo.codigo] ?? 'notifications'} tamano={tamano === 56 ? 30 : 22} />
  </span>
}

function FilaAlerta({ alerta, abrir, mostrarAdulto }: { alerta: Alerta; abrir: (id: string) => void; mostrarAdulto?: boolean }) {
  return <button type="button" onClick={() => abrir(alerta.alerta_envejeciente_id)}
    aria-label={`Ver alerta: ${alerta.tipo.nombre}, ${nombreAdulto(alerta)}, ${ESTADOS[alerta.estado].nombre}`}
    className="flex min-h-[72px] w-full min-w-0 items-center gap-3 py-3 text-left hover:bg-blue-100/40">
    <BaldosaTipo alerta={alerta} />
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-cuerpo font-bold text-ink wrap-anywhere">{alerta.tipo.nombre}</span>
      <span className="text-ayuda text-ink wrap-anywhere">
        {mostrarAdulto && <><span>{nombreAdulto(alerta)}</span> · </>}<IndicadorAlerta valor={alerta.estado} />
      </span>
      {mostrarAdulto && <span className="text-ayuda text-muted wrap-anywhere">
        {tr("Prioridad ")}{alerta.prioridad.nombre.toLowerCase()} · <time dateTime={alerta.fecha_alerta}>{hace(alerta.fecha_alerta)}</time>
      </span>}
      <ContextoAlerta alerta={alerta} />
    </span>
    <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
  </button>
}

/** Confirmación centrada (Figma 05): foco atrapado, Esc y clic fuera la cierran y el foco vuelve a donde estaba. */
function Dialogo({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const alCerrar = useRef(cerrar)
  useEffect(() => {
    alCerrar.current = cerrar
  })
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const alTeclear = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        alCerrar.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href]') ?? [])]
      if (!panel.current || items.length === 0) return
      const primero = items[0]!
      const ultimo = items[items.length - 1]!
      const activo = document.activeElement
      const fuera = !panel.current.contains(activo)
      if (event.shiftKey && (activo === primero || activo === panel.current || fuera)) {
        event.preventDefault()
        ultimo.focus()
      } else if (!event.shiftKey && (activo === ultimo || fuera)) {
        event.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', alTeclear)
    const desborde = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = desborde
      previo?.focus?.()
    }
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/45 p-6 animate-fade"
      onMouseDown={(event) => event.target === event.currentTarget && cerrar()}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
        className="grid max-h-[88dvh] w-full max-w-[400px] gap-3 overflow-y-auto rounded-2xl bg-surface p-6 shadow-2 outline-none animate-pop">
        <h2 id={id} className="text-seccion text-ink wrap-anywhere">{titulo}</h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}

function DetalleAlerta({ base, token, cuenta, id, revision, cambio, volver }: OperacionProps & {
  id: string; revision: number; cambio: () => void; volver: () => void
}) {
  const [gestion, setGestion] = useState<'atender' | 'resolver'>()
  const [subiendo, setSubiendo] = useState(false)

  const enLinea = useConexionReal()
  const ruta = `${base}/alertas/${idRuta(id)}`
  const raiz = `/operacion/${idRuta(cuenta.cuenta_id)}`
  const consulta = useDatos<Alerta>(ruta, token, revision)
  const alerta = consulta.datos
  const puedeResolver = (alerta?.estado === 'pendiente' || alerta?.estado === 'en_proceso') &&
    (cuenta.permisos.includes('alertas:gestionar') || cuenta.permisos.includes('alertas:cerrar'))
  const puedeAtender = alerta?.estado === 'pendiente' && cuenta.permisos.includes('alertas:gestionar')
  const resolviendo = puedeResolver && gestion === 'resolver'
  usePantallaSecundaria({ titulo: resolviendo ? 'Resolver alerta' : 'Alerta', volver: resolviendo ? () => setGestion(undefined) : volver })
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

  if (alerta && resolviendo) {
    return <>
      <Estado consulta={consulta} />
      <Formulario variante="pagina" titulo={tr("Resolver alerta")} accion="Confirmar resolución" disabled={!enLinea} submitDisabled={subiendo} cancelar={() => setGestion(undefined)} exito=""
        contexto={<>{alerta.tipo.nombre}<span className="mt-2 block text-ayuda font-normal text-ink wrap-anywhere">
          {nombreAdulto(alerta)} · <IndicadorAlerta valor={alerta.estado} /></span></>}
        campos={[{ name: 'accion', type: 'textarea', label: 'Acción tomada', max: 500,
          placeholder: 'Ej.: Se compró la penicilina en la farmacia comunitaria y se entregó el 27 nov.',
          hint: 'Cuéntale al equipo qué se hizo. Máximo 500 caracteres.' }]}
        enviar={async (datos) => {
          const accion = campo(datos, 'accion')
          if (!accion) throw new Error('Describe la acción tomada.')
          await guardar(accion)
        }}><AdjuntosCuidado base={base} token={token} tipo="alerta" referencia={id} permiteSubir alOcuparse={setSubiendo} /></Formulario>
    </>
  }

  return <div className="grid max-w-form grid-cols-1 gap-4">

    <Estado consulta={consulta} />
    {alerta && <>
      <header className="flex items-center gap-3">
        <BaldosaTipo alerta={alerta} tamano={56} />
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 className="text-seccion text-ink wrap-anywhere">{alerta.tipo.nombre}</h2>
          <p className="text-ayuda text-ink wrap-anywhere"><IndicadorAlerta valor={alerta.estado} />{tr(" · Prioridad ")}{alerta.prioridad.nombre.toLowerCase()}</p>
        </div>
      </header>
      {alerta.cierre_automatico && <Aviso tipo="info">{tr("La alerta se cerró automáticamente al dejar de cumplirse su causa.")}</Aviso>}
      {(alerta.descripcion || alerta.contexto_necesidad) && <section aria-label={tr("¿Qué pasó?")} className="grid gap-1 rounded-2xl border border-surface-2 bg-surface p-4">
        <p className="text-ayuda text-muted">{tr("¿Qué pasó?")}</p>
        <ContextoAlerta alerta={alerta} />
      </section>}
      <div className="divide-y divide-surface-2 overflow-hidden rounded-2xl border border-surface-2 bg-surface px-4">
        {cuenta.permisos.includes('adultos:ver')
          ? <Link to={`${raiz}/envejecientes?adulto=${encodeURIComponent(alerta.envejeciente_id)}`} className="block hover:bg-blue-100/40">
            <FilaDato icono="elderly" etiqueta={tr("Adulto mayor")} valor={nombreAdulto(alerta)} derecha={<Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />} />
          </Link>
          : <FilaDato icono="elderly" etiqueta={tr("Adulto mayor")} valor={nombreAdulto(alerta)} />}
        <FilaDato icono="calendar_month" etiqueta={tr("Registrada")} valor={<time dateTime={alerta.fecha_alerta}>{fechaMes(alerta.fecha_alerta)} · {hora12(alerta.fecha_alerta)}</time>} />
        {alerta.fuente && <FilaDato icono={ICONO_FUENTE[alerta.fuente.tipo]} etiqueta={tr("Origen")} valor={FUENTES[alerta.fuente.tipo]} />}
        <FilaDato icono="person" etiqueta={tr("Responsable")} valor={alerta.atendida_por ?? 'Sin asignar'} />
        {alerta.fecha_atencion && <FilaDato icono="check_circle" etiqueta={tr("Fecha de atención")} valor={fechaHora(alerta.fecha_atencion)} />}
      </div>
      {alerta.accion_tomada && <section aria-label={tr("Acción tomada")} className="grid gap-1 rounded-2xl border border-surface-2 bg-surface p-4">
        <p className="text-ayuda text-muted">{tr("Acción tomada")}</p>
        <p className="text-cuerpo text-ink whitespace-pre-line wrap-anywhere">{alerta.accion_tomada}</p>
      </section>}
      <AdjuntosCuidado base={base} token={token} tipo="alerta" referencia={id} />
      {(puedeResolver || puedeAtender) && <div className="grid grid-cols-1 gap-3">
        {puedeAtender && <Button fullWidth onClick={() => setGestion('atender')} disabled={!enLinea}>{tr("Iniciar atención")}</Button>}
        {puedeResolver && <Button variant="outline" fullWidth onClick={() => setGestion('resolver')} disabled={!enLinea}>{tr("Resolver alerta")}</Button>}
      </div>}
    </>}
    {alerta && puedeAtender && gestion === 'atender' && <Dialogo titulo={tr("Iniciar atención")} cerrar={() => setGestion(undefined)}>
      <Formulario variante="pagina" titulo={tr("Confirmar el inicio de la atención")} accion="Confirmar inicio" disabled={!enLinea} exito=""
        cancelar={() => setGestion(undefined)} campos={[]} enviar={() => guardar()}>
        <p className="text-cuerpo text-ink wrap-anywhere">{tr("La alerta «")}{alerta.tipo.nombre}{tr("» de ")}{nombreAdulto(alerta)}{tr(" pasará a En atención.")}</p>
      </Formulario>
    </Dialogo>}
  </div>
}

function Casos({ consulta, abrir }: { consulta: ReturnType<typeof usePagina<Caso>>; abrir: (id: string) => void }) {
  return <section className="grid grid-cols-1 gap-4" aria-label={tr("Casos prioritarios")}>
    <p className="text-ayuda text-muted">{tr("Adultos con alertas prioritarias abiertas: riesgo alto, medicamentos pendientes o necesidades prioritarias.")}</p>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin casos prioritarios abiertos.' : undefined} />
    {!!consulta.datos?.data.length && <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
      {consulta.datos.data.map((caso) => (
        <article key={caso.envejeciente_id} className="overflow-hidden rounded-2xl border border-surface-2 bg-surface">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-3">
            <Avatar nombre={nombreAdulto(caso)} size={40} />
            <h3 className="min-w-[8rem] flex-1 text-tarjeta text-ink wrap-anywhere">{nombreAdulto(caso)}</h3>
            <p className="text-ayuda text-muted wrap-anywhere">{plural(caso.total_alertas, 'alerta abierta', 'alertas abiertas')}</p>
          </div>
          <ul className="divide-y divide-surface-2 border-t border-surface-2 px-4">
            {caso.alertas.map((alerta) => <li key={alerta.alerta_envejeciente_id}><FilaAlerta alerta={alerta} abrir={abrir} /></li>)}
          </ul>
        </article>
      ))}
    </div>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

function ListaAlertas({ base, token, cuenta, abrir, revision, adultoInicial, adultoId }: PropsBandeja & { cuenta: CuentaMe; adultoInicial?: string }) {
  const [vista, setVista] = useState<'lista' | 'tablero'>('lista')
  const puedeVerAdultos = cuenta.permisos.includes('adultos:ver')
  const [estado, fijarEstado] = useState('')
  const [tipo, fijarTipo] = useState('')
  const [adulto, fijarAdulto] = useState(adultoId ?? (puedeVerAdultos && adultoInicial && UUID.test(adultoInicial) ? adultoInicial : ''))
  // Tipo y adulto son filtros secundarios: quedan plegados salvo que ya haya uno aplicado (p. ej. al llegar desde un expediente).
  const [masFiltros, fijarMasFiltros] = useState(adulto !== '')
  const idFiltros = useId()
  const tipos = useDatos<TipoAlerta[]>('/catalogos/tipos-alerta', token)
  const adultos = usePagina<AdultoNombre>(puedeVerAdultos ? `${base}/envejecientes` : null, token, 0, { limit: 100, filters: { estado: 'activo' } })
  const opcionesAdulto = adultos.datos?.data ?? []
  // El adulto elegido puede quedar fuera de la página de opciones (enlace desde su expediente): se consulta su nombre aparte.
  const fueraDeLista = adulto !== '' && !opcionesAdulto.some((item) => item.envejeciente_id === adulto)
  const perfil = useDatos<AdultoNombre>(fueraDeLista && adultos.datos ? `${base}/envejecientes/${idRuta(adulto)}` : null, token)
  const consulta = usePagina<Alerta>(`${base}/alertas`, token, revision, {
    filters: { ...(estado && { estado }), ...(tipo && { tipo }), ...(adulto && { envejeciente_id: adulto }) },
  })
  // La lista llega de la más reciente a la más antigua: los días consecutivos forman un grupo.
  const grupos = (consulta.datos?.data ?? []).reduce<Array<{ titulo: string; alertas: Alerta[] }>>((acumulado, alerta) => {
    const titulo = grupoDe(alerta.fecha_alerta)
    const ultimo = acumulado[acumulado.length - 1]
    if (ultimo?.titulo === titulo) ultimo.alertas.push(alerta)
    else acumulado.push({ titulo, alertas: [alerta] })
    return acumulado
  }, [])
  return <section className="grid max-w-3xl grid-cols-1 gap-4" aria-label={tr("Listado de alertas")}>
    <Segmented label={tr("Vista de alertas")} options={[{ value: "lista", label: "Listado" }, { value: "tablero", label: "Tablero" }]} value={vista} onChange={setVista} />
    {/* Las fichas pasan a otra fila en pantallas estrechas: nada sobresale del contenido ni se esconde a la derecha. */}
    <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Estado de la alerta")}>
      {FILTROS_ESTADO.map((opcion) => <Chip key={opcion.value || 'todas'} active={estado === opcion.value}
        onClick={() => fijarEstado(opcion.value)}>{opcion.label}</Chip>)}
    </div>
    <Button variant="ghost" size="sm" className="justify-self-start" icon={<Icono nombre="tune" tamano={20} />}
      aria-expanded={masFiltros} aria-controls={idFiltros} onClick={() => fijarMasFiltros(!masFiltros)}>
      {masFiltros ? 'Ocultar filtros' : 'Filtrar por tipo o adulto'}
    </Button>
    <div id={idFiltros} hidden={!masFiltros} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
    {vista === 'tablero' && consulta.datos ? <TableroSeguimiento titulo={tr("Tablero de alertas")} items={consulta.datos.data} columnas={Object.entries(ESTADOS).map(([codigo, e]) => ({ codigo, nombre: e.nombre, tono: e.tono }))} estado={a => a.estado} id={a => a.alerta_envejeciente_id} render={a => <FilaAlerta alerta={a} abrir={abrir} mostrarAdulto />} /> : grupos.map((grupo, posicion) => <section key={`${grupo.titulo}-${posicion}`} className="grid grid-cols-1 gap-2" aria-label={grupo.titulo}>
      <TituloBloque>{grupo.titulo}</TituloBloque>
      <ul className="divide-y divide-surface-2 overflow-hidden rounded-2xl border border-surface-2 bg-surface px-4">
        {grupo.alertas.map((alerta) => <li key={alerta.alerta_envejeciente_id}><FilaAlerta alerta={alerta} abrir={abrir} mostrarAdulto /></li>)}
      </ul>
    </section>)}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

/** Marca un aviso como leído (POST) con su propio estado de envío y error; el aviso lo confirma quien la usa. */
function MarcarLeida({ alMarcar, disabled }: { alMarcar: () => Promise<void>; disabled: boolean }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const enCurso = useRef(false)
  const marcar = async () => {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    setError('')
    try {
      await alMarcar()
    } catch (issue) {
      setError(issue instanceof ApiError ? mensajeDeError(issue) : 'No se pudo completar la operación.')
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }
  return <>
    <Button variant="outline" size="sm" loading={ocupado} disabled={disabled} onClick={() => { void marcar() }}>{tr("Marcar como leída")}</Button>
    {error && <Aviso tipo="error" className="w-full">{error}</Aviso>}
  </>
}

const FILTROS_LECTURA = [{ value: '', label: 'Todas' }, { value: 'no_leida', label: 'Sin leer' }, { value: 'leida', label: 'Leídas' }]

function Notificaciones({ base, token, abrir, revision, cambio }: PropsBandeja & { cambio: () => void }) {
  const [confirmacion, setConfirmacion] = useState(false)
  const [estado, fijarEstado] = useState('')
  const enLinea = useConexionReal()
  const consulta = usePagina<Notificacion>(`${base}/notificaciones-alerta`, token, revision, { filters: estado ? { estado } : undefined })
  return <section className="grid max-w-3xl grid-cols-1 gap-3" aria-label={tr("Notificaciones de alertas")}>
    <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Lectura de notificaciones")}>
      {FILTROS_LECTURA.map((opcion) => <Chip key={opcion.value || 'todas'} active={estado === opcion.value}
        onClick={() => fijarEstado(opcion.value)}>{opcion.label}</Chip>)}
    </div>
    {confirmacion && <Aviso tipo="exito">{tr("Notificación marcada como leída.")}</Aviso>}
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin notificaciones de alertas.' : undefined} />
    {consulta.datos?.data.map((aviso) => (
      <article key={aviso.notificacion_id} className="grid grid-cols-1 gap-2 rounded-2xl border border-surface-2 bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold whitespace-pre-line wrap-anywhere">{tr(aviso.mensaje)}</p>
          <Badge tone={aviso.estado === 'no_leida' ? 'info' : 'neutral'}>
            {tr(aviso.estado === 'no_leida' ? 'Sin leer' : aviso.estado === 'archivada' ? 'Archivada' : 'Leída')}
          </Badge>
        </div>
        <time className="text-ayuda text-muted" dateTime={aviso.fecha_notificacion}>{fechaHora(aviso.fecha_notificacion)}</time>
        {aviso.fecha_lectura && <p className="text-ayuda text-ink-2 wrap-anywhere">{tr("Leída el ")}<time dateTime={aviso.fecha_lectura}>{fechaHora(aviso.fecha_lectura)}</time></p>}
        <div className="flex flex-wrap items-center gap-2">
          {aviso.alerta_envejeciente_id && <Button variant="ghost" size="sm" onClick={() => {
            if (aviso.alerta_envejeciente_id) abrir(aviso.alerta_envejeciente_id)
          }}>{tr("Ver alerta")}</Button>}
          {aviso.estado === 'no_leida' && <MarcarLeida disabled={!enLinea} alMarcar={async () => {
            await api(`${base}/notificaciones-alerta/${idRuta(aviso.notificacion_id)}/leer`, token, 'POST', {})
            setConfirmacion(true)
            cambio()
          }} />}
        </div>
      </article>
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
  const bandeja = bandejas.find((item) => item.value === parametros.get('bandeja'))?.value ?? 'alertas'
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
  // Subtítulo de la cabecera: las alertas abiertas son las pendientes más las que están en atención; en Casos, los adultos con casos.
  const pendientes = usePagina<unknown>(bandeja === 'alertas' ? `${base}/alertas` : null, token, revision, { limit: 1, filters: { estado: 'pendiente', ...(adultoId && { envejeciente_id: adultoId }) } })
  const enAtencion = usePagina<unknown>(bandeja === 'alertas' ? `${base}/alertas` : null, token, revision, { limit: 1, filters: { estado: 'en_proceso', ...(adultoId && { envejeciente_id: adultoId }) } })
  const casos = usePagina<Caso>(bandeja === 'casos' ? `${base}/casos-prioritarios` : null, token, revision, { filters: adultoId ? { envejeciente_id: adultoId } : undefined })
  const subtitulo = bandeja === 'alertas' && pendientes.datos && enAtencion.datos
    ? (pendientes.datos.meta.total + enAtencion.datos.meta.total === 0 ? 'Sin alertas abiertas'
      : `${plural(pendientes.datos.meta.total + enAtencion.datos.meta.total, 'abierta', 'abiertas')} · ${plural(pendientes.datos.meta.total, 'pendiente', 'pendientes')}`)
    : bandeja === 'casos' && casos.datos ? (casos.datos.meta.total === 0 ? 'Sin casos prioritarios' : `${plural(casos.datos.meta.total, 'adulto', 'adultos')} con casos prioritarios`)
      : undefined
  return <section className="grid grid-cols-1 gap-4">
    <div ref={bandejaRef} tabIndex={-1} hidden={!!id} className="grid grid-cols-1 gap-4 outline-none">
      <header className="grid grid-cols-1 gap-1">
        <h2 className="text-pantalla text-ink wrap-anywhere">{tr("Alertas")}</h2>
        {subtitulo && <p className="text-cuerpo text-muted wrap-anywhere">{subtitulo}</p>}
      </header>
      {/* Con tres bandejas en 320 px, «Casos prioritarios» pasa a dos líneas: cada botón conserva al menos el ancho de su
          palabra más larga (sin min-w-0) y el texto nunca sale de su caja. */}
      <div className="flex max-w-3xl gap-1 rounded-2xl border border-surface-2 bg-surface p-1" role="group" aria-label={tr("Bandeja de alertas")}>
        {bandejas.map((item) => <button key={item.value} type="button" aria-pressed={bandeja === item.value}
          onClick={() => fijarParametros(item.value === 'alertas' ? {} : { bandeja: item.value }, { replace: true })}
          className={cn('min-h-12 flex-auto text-balance rounded-xl px-2 py-1 text-[13px] leading-tight font-semibold sm:px-3 sm:text-ayuda',
            bandeja === item.value ? 'bg-blue-100 text-navy' : 'text-ink-2 hover:bg-blue-100/40')}>{item.label}</button>)}
      </div>
      {bandeja === 'casos' && <Casos consulta={casos} abrir={abrir} />}
      {bandeja === 'alertas' && <ListaAlertas {...listado} cuenta={cuenta} adultoInicial={parametros.get('adulto') ?? undefined} />}
      {bandeja === 'avisos' && <>
        <NotificacionesPush token={token} />
        <Notificaciones {...listado} cambio={() => { cambio(); alLeerAviso() }} />
      </>}
    </div>
    {id && <div ref={panel} tabIndex={-1} className="grid grid-cols-1 gap-3 outline-none">
      <DetalleAlerta {...props} id={id} revision={revision} cambio={cambio} volver={() => abrir(undefined)} />
    </div>}
  </section>
}
