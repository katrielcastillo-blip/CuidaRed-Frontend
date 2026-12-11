/* Registro y consulta de necesidades conectadas · ID05, RF-03/RF-10. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Aviso, Badge, Button, Card, Chip, Icono, SelectField, Switch, TextField, TextareaField, type NombreIcono, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import { UNIDADES } from '@/domain/catalogos'
import { fechaHora } from '@/domain/dates'
import { api, ApiError } from '../client'
import { esFalloDeConexion, type ColaOperaciones } from './cola-operaciones'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import { FilaDato, Panel, type TonoFila } from './expediente-ui'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import type { AdultoNombre, OperacionProps } from './visitas'

const ESTADOS = {
  pendiente: { nombre: 'Pendiente', tono: 'warning', punto: 'bg-warning' },
  en_proceso: { nombre: 'En proceso', tono: 'info', punto: 'bg-blue-principal' },
  resuelta: { nombre: 'Resuelta', tono: 'success', punto: 'bg-teal' },
  cancelada: { nombre: 'Cancelada', tono: 'neutral', punto: 'bg-muted' },
} satisfies Record<string, { nombre: string; tono: Tone; punto: string }>

interface Necesidad {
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

interface TipoNecesidad { tipo_necesidad_id: number; nombre: string }
interface ItemNecesidad { necesidad_id: number; nombre: string; tipo_necesidad_id: number }
interface Prioridad { prioridad_id: number; nombre: string }
interface Responsable { usuario_id: string; nombre: string }
interface Indicacion { indicacion_medica_id: string; titulo: string; estado: 'activa' | 'suspendida' | 'finalizada' }
const ESTADO_INDICACION = { activa: 'Activa', suspendida: 'Suspendida', finalizada: 'Finalizada' }
/** Dentro del expediente: el adulto y `alCambiar`, que actualiza los contadores de su cabecera. */
interface ExpedienteNecesidad { adultoId?: string; adultoActivo?: boolean; alCambiar?: () => void }
type Gestion = 'prioridad' | 'estado'

const TRANSICIONES: Record<Necesidad['estado'], Necesidad['estado'][]> = {
  pendiente: ['en_proceso', 'resuelta', 'cancelada'],
  en_proceso: ['resuelta', 'cancelada'],
  resuelta: [],
  cancelada: [],
}

/** Chips del listado (Figma): «Abiertas» son las activas (pendientes y en proceso). */
const FILTROS_ESTADO = [
  { valor: 'activas', etiqueta: 'Abiertas' },
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'en_proceso', etiqueta: 'En proceso' },
  { valor: 'resuelta', etiqueta: 'Resueltas' },
  { valor: 'cancelada', etiqueta: 'Canceladas' },
  { valor: '', etiqueta: 'Todas' },
]
const ORDENES = [
  { value: 'prioridad', label: 'Prioridad', titulo: 'Mayor prioridad primero' },
  { value: '-fecha_necesidad', label: 'Más recientes', titulo: 'Más recientes primero' },
]

const normaliza = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')

/* ───────────── Piezas visuales locales ───────────── */
const TONO_BALDOSA: Record<TonoFila, string> = {
  azul: 'bg-blue-100 text-blue-principal',
  verde: 'bg-teal-100 text-success-700',
  ambar: 'bg-warning-100 text-warning-700',
  rojo: 'bg-danger-100 text-danger',
  gris: 'bg-bg border border-surface-2 text-muted',
}

/** Ícono y color de cada categoría de necesidad (Figma): medicamentos, alimentación, transporte, compañía y otros apoyos. */
function visualTipo(nombre: string): { icono: NombreIcono; tono: TonoFila } {
  const n = normaliza(nombre)
  if (n.startsWith('medic')) return { icono: 'medication', tono: 'ambar' }
  if (n.startsWith('aliment')) return { icono: 'restaurant', tono: 'verde' }
  if (n.startsWith('transp')) return { icono: 'directions_car', tono: 'azul' }
  if (n.startsWith('compan')) return { icono: 'group', tono: 'azul' }
  if (n.startsWith('otro')) return { icono: 'more_horiz', tono: 'gris' }
  return { icono: 'volunteer_activism', tono: 'azul' }
}

/** Color del punto de cada prioridad: alta roja, media ámbar y baja verde (siempre va con el texto de la prioridad). */
function puntoPrioridad(nombre: string) {
  const n = normaliza(nombre)
  return n.startsWith('alt') ? 'bg-danger' : n.startsWith('med') ? 'bg-warning' : n.startsWith('baj') ? 'bg-teal' : 'bg-muted'
}

const Punto = ({ clase }: { clase: string }) => <span aria-hidden className={cn('size-2 flex-none rounded-full', clase)} />

function BaldosaTipo({ nombre, tamano = 40 }: { nombre: string; tamano?: 32 | 40 | 56 }) {
  const { icono, tono } = visualTipo(nombre)
  return <span aria-hidden className={cn('grid flex-none place-items-center', TONO_BALDOSA[tono],
    tamano === 56 ? 'size-14 rounded-xl' : tamano === 40 ? 'size-10 rounded-md' : 'size-8 rounded-lg')}>
    <Icono nombre={icono} tamano={tamano === 56 ? 28 : tamano === 40 ? 24 : 20} />
  </span>
}

/** Estado y prioridad en una línea: punto de color + texto (el color nunca va solo). */
function EstadoPrioridad({ necesidad, className }: { necesidad: Pick<Necesidad, 'estado' | 'prioridad'>; className?: string }) {
  return <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5 text-ayuda text-ink-2', className)}>
    <span className="inline-flex items-center gap-1.5"><Punto clase={puntoPrioridad(necesidad.prioridad)} />Prioridad {necesidad.prioridad.toLocaleLowerCase('es')}</span>
    <span aria-hidden>·</span>
    <span className="inline-flex items-center gap-1.5"><Punto clase={ESTADOS[necesidad.estado].punto} />{ESTADOS[necesidad.estado].nombre}</span>
  </span>
}

interface Eleccion { value: string; label: string; icono?: NombreIcono; tono?: TonoFila; punto?: string }

/**
 * Elección única en tarjetas (Figma «Opción»): radios nativos (viajan en el `FormData`) con borde grueso, fondo y marca
 * de verificación al elegir. `tarjetas` = categorías con ícono · `fila` = columnas iguales con punto · `lista` = una por fila.
 */
function Elegir({ name, legend, options, variante, value, defaultValue, onChange, required, hint }: {
  name: string
  legend: string
  options: Eleccion[]
  variante: 'tarjetas' | 'fila' | 'lista'
  value?: string
  defaultValue?: string
  onChange?: (valor: string) => void
  required?: boolean
  hint?: string
}) {
  const id = useId()
  return <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" aria-describedby={hint ? `${id}-hint` : undefined}>
    <legend className="mb-2 text-cuerpo font-semibold text-ink wrap-anywhere">{legend}{required && <><span aria-hidden> *</span><span className="sr-only"> (obligatorio)</span></>}</legend>
    <div className={cn('grid gap-2', variante === 'tarjetas' && 'grid-cols-3 sm:grid-cols-5', variante === 'fila' && 'grid-cols-3', variante === 'lista' && 'grid-cols-1')}>
      {options.map((opcion) => <label key={opcion.value} className={cn(
        'relative flex min-w-0 cursor-pointer border-2 border-surface-2 bg-surface text-ink transition',
        'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue has-[:checked]:border-blue-principal has-[:checked]:bg-blue-100',
        variante === 'tarjetas' && 'min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl px-1 py-3 text-center text-[13px] leading-4',
        variante === 'fila' && 'min-h-12 items-center justify-center gap-2 rounded-xl px-2 py-3 text-cuerpo font-semibold',
        variante === 'lista' && 'min-h-14 items-center gap-3 rounded-xl px-4 py-3 text-cuerpo font-semibold',
      )}>
        <input type="radio" name={name} value={opcion.value} required={required} className="peer absolute inset-0 m-0 size-full cursor-[inherit] opacity-0"
          {...(value === undefined ? { defaultChecked: defaultValue === opcion.value } : { checked: value === opcion.value })}
          onChange={() => onChange?.(opcion.value)} />
        {variante === 'lista' && <>
          <Icono nombre="radio_button_unchecked" tamano={24} className="flex-none text-muted peer-checked:hidden" />
          <Icono nombre="check_circle" tamano={24} className="hidden flex-none text-blue-principal peer-checked:block" />
        </>}
        {variante === 'tarjetas' && <>
          <Icono nombre="check_circle" tamano={16} className="absolute right-1.5 top-1.5 hidden text-blue-principal peer-checked:block" />
          <span aria-hidden className={cn('grid size-8 place-items-center rounded-lg', TONO_BALDOSA[opcion.tono ?? 'gris'])}>
            {opcion.icono && <Icono nombre={opcion.icono} tamano={20} />}
          </span>
        </>}
        {opcion.punto && <Punto clase={opcion.punto} />}
        <span className={cn('min-w-0', variante === 'tarjetas' ? 'break-words font-semibold' : 'wrap-anywhere')}>{opcion.label}</span>
      </label>)}
    </div>
    {hint && <p id={`${id}-hint`} className="text-ayuda text-muted">{hint}</p>}
  </fieldset>
}

const opcionesPrioridad = (prioridades: Prioridad[]): Eleccion[] =>
  prioridades.map((item) => ({ value: String(item.prioridad_id), label: item.nombre, punto: puntoPrioridad(item.nombre) }))

function EstadoNecesidad({ valor }: { valor: Necesidad['estado'] }) {
  return <Badge tone={ESTADOS[valor].tono}>{ESTADOS[valor].nombre}</Badge>
}

function HistorialNecesidad({ ruta, token, revision }: { ruta: string; token: string; revision: number }) {
  const consulta = usePagina<EventoNecesidad>(`${ruta}/historial`, token, revision)
  return <section className="grid grid-cols-1 gap-3" aria-label="Historial de la necesidad">
    <h3 className="text-seccion text-ink wrap-anywhere">Historial de la necesidad</h3>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin cambios registrados.' : undefined} />
    {!!consulta.datos?.data.length && <ol className="grid grid-cols-1 gap-3">
      {consulta.datos.data.map((evento) => (
        <li key={evento.necesidad_evento_id}>
          <Card className="grid grid-cols-1 gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <EstadoNecesidad valor={evento.estado} />
              <span className="text-sm text-ink-2">{evento.prioridad_anterior && evento.prioridad_anterior !== evento.prioridad
                ? `Prioridad: ${evento.prioridad_anterior} → ${evento.prioridad}` : `Prioridad ${evento.prioridad}`}</span>
            </div>
            {!!(evento.responsable_anterior || evento.responsable) && evento.responsable_anterior !== evento.responsable &&
              <p className="text-sm text-ink-2 wrap-anywhere">Responsable: {evento.responsable ?? 'Sin asignar'}</p>}
            <div className="flex flex-wrap gap-x-2 text-sm text-muted">
              <time dateTime={evento.fecha}>{fechaHora(evento.fecha)}</time>
              {evento.actor && <span className="wrap-anywhere">· {evento.actor}</span>}
            </div>
            {evento.motivo && <p className="text-sm whitespace-pre-line wrap-anywhere">{evento.motivo}</p>}
          </Card>
        </li>
      ))}
    </ol>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

/** Tarjeta de texto del detalle: título pequeño (Descripción, Motivo de resolución) y el texto debajo. */
function BloqueTexto({ titulo, texto }: { titulo: string; texto: string }) {
  return <section className="grid grid-cols-1 gap-1 rounded-2xl border border-surface-2 bg-surface p-4">
    <h3 className="text-ayuda font-normal text-muted wrap-anywhere">{titulo}</h3>
    <p className="text-cuerpo text-ink whitespace-pre-line wrap-anywhere">{texto}</p>
  </section>
}

function CambiarEstado({ token, cuenta, cola, id, ruta, necesidad, titulo, secundaria, cancelar, hecho }: Pick<OperacionProps, 'token' | 'cuenta'> & {
  cola: ColaOperaciones; id: string; ruta: string; necesidad: Necesidad; titulo: string; secundaria: boolean; cancelar: () => void; hecho: () => void
}) {
  const [estado, fijarEstado] = useState('')
  const enLinea = useConexionReal()
  const puedeSinConexion = cuenta.permisos.includes('sync:usar')
  const cierre = estado === 'resuelta' || estado === 'cancelada'
  return <Formulario titulo="Cambiar estado de la necesidad" accion="Confirmar estado"
      variante={secundaria ? 'pagina' : 'tarjeta'} contexto={secundaria ? titulo : undefined}
      disabled={!enLinea && !puedeSinConexion} submitDisabled={!estado} cancelar={cancelar} campos={[]}
      enviar={async (datos) => {
        const motivo = campo(datos, 'motivo')
        if (cierre && motivo.length < 3) throw new Error('Escribe el motivo del cierre.')
        const cuerpo = { estado, ...(cierre && { motivo }) }
        const encolar = (aviso?: string) => cola.agregar(cuenta.cuenta_id, {
          entidad: 'necesidad', tipo: 'cambiar_estado', registro_id: id, datos: cuerpo,
          base_actualizado_en: new Date(necesidad.fecha_actualizacion).toISOString(),
        }, aviso)
        if (!navigator.onLine) {
          await encolar()
        } else {
          try {
            await api(`${ruta}/estado`, token, 'POST', cuerpo)
          } catch (error) {
            // Sin respuesta del servidor: el cambio pasa a la cola. Si el primer envío llegó, la sincronización compara
            // versiones y el servidor conserva una sola.
            if (!puedeSinConexion || !esFalloDeConexion(error)) throw error
            await encolar('No se pudo confirmar el cambio con el servidor. Quedó pendiente en esta pestaña y se sincronizará solo.')
          }
        }
        hecho()
      }}>
      {!secundaria && <p className="text-tarjeta text-ink wrap-anywhere">{titulo}</p>}
      <p className="inline-flex flex-wrap items-center gap-x-1.5 text-ayuda text-muted">Estado actual:
        <span className="inline-flex items-center gap-1.5 text-ink"><Punto clase={ESTADOS[necesidad.estado].punto} />{ESTADOS[necesidad.estado].nombre}</span>
      </p>
      <Elegir name="estado" legend="Nuevo estado" variante="lista" required value={estado} onChange={fijarEstado}
        options={TRANSICIONES[necesidad.estado].map((value) => ({ value, label: ESTADOS[value].nombre, punto: ESTADOS[value].punto }))} />
      {cierre && <TextareaField label="Motivo del cierre" name="motivo" required minLength={3} maxLength={500} rows={3}
        placeholder="Ej.: Se entregó la caja el 27 de noviembre." hint="Obligatorio al resolver o cancelar." />}
    </Formulario>
}

function DetalleNecesidad({ base, token, cuenta, id, reciente, cola, revision, cambio, adultoActivo, gestion, fijarGestion, secundaria }: OperacionProps & {
  id: string; reciente?: Necesidad; cola: ColaOperaciones; revision: number; cambio: () => void; adultoActivo?: boolean
  gestion?: Gestion; fijarGestion: (gestion?: Gestion) => void; secundaria: boolean
}) {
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
  const cerrar = () => fijarGestion(undefined)
  const titulo = `${necesidad.tipo_necesidad_nombre} · ${necesidad.necesidad_nombre}`
  // En pantalla completa el formulario reemplaza al detalle (Figma); dentro del expediente se muestra debajo de la ficha.
  const soloFormulario = secundaria && puedeEditar && !!gestion
  return <>
    {!soloFormulario && <>
      <header className="flex items-center gap-4">
        <BaldosaTipo nombre={necesidad.tipo_necesidad_nombre} tamano={56} />
        <div className="grid min-w-0 gap-1">
          <h2 className="text-seccion text-ink wrap-anywhere">{titulo}</h2>
          <EstadoPrioridad necesidad={{ estado: necesidad.estado, prioridad: necesidad.prioridad }} />
        </div>
      </header>
      {necesidad.descripcion && <BloqueTexto titulo="Descripción" texto={necesidad.descripcion} />}
      {necesidad.motivo_resolucion && <BloqueTexto titulo="Motivo de resolución" texto={necesidad.motivo_resolucion} />}
      <Panel aria-label="Datos de la necesidad">
        <FilaDato icono="elderly" etiqueta="Adulto mayor" valor={necesidad.envejeciente_nombre} />
        <FilaDato icono="person" etiqueta="Responsable" valor={necesidad.responsable ?? 'Sin asignar'} />
        <FilaDato icono="event" etiqueta="Registrada" valor={fechaHora(necesidad.fecha_necesidad)} />
        {necesidad.cantidad !== null && <FilaDato icono="medication" etiqueta="Cantidad" valor={`${necesidad.cantidad} ${necesidad.unidad_medida ?? ''}`.trim()} />}
        <FilaDato icono="swap_horiz" etiqueta="Recurrencia" valor={necesidad.es_recurrente ? 'Recurrente' : 'No se repite'} />
        {necesidad.fecha_resolucion && <FilaDato icono="check_circle" tono="verde" etiqueta="Fecha de resolución" valor={fechaHora(necesidad.fecha_resolucion)} />}
        {necesidad.indicacion_medica_id && <FilaDato icono="assignment" etiqueta="Indicación médica" valor="Vinculada al expediente" />}
      </Panel>
      {necesidad.envejeciente_estado !== 'activo' &&
        <Aviso tipo="info">Los cambios requieren un expediente activo.</Aviso>}
      {puedeEditar && !gestion && <div className="flex flex-col gap-3 md:max-w-md">
        <Button fullWidth disabled={!enLinea && !puedeSinConexion} onClick={() => fijarGestion('estado')}>Cambiar estado</Button>
        <Button variant="outline" fullWidth disabled={!enLinea} onClick={() => fijarGestion('prioridad')}>Editar prioridad y responsable</Button>
      </div>}
    </>}
    {puedeEditar && gestion === 'prioridad' && <EditarNecesidad base={base} token={token} ruta={ruta} necesidad={necesidad} titulo={titulo}
      secundaria={secundaria} cancelar={cerrar} guardada={() => { cerrar(); cambio() }} />}
    {puedeEditar && gestion === 'estado' && <CambiarEstado token={token} cuenta={cuenta} cola={cola} id={id} ruta={ruta} necesidad={necesidad}
      titulo={titulo} secundaria={secundaria} cancelar={cerrar} hecho={() => { cerrar(); cambio() }} />}
    {!soloFormulario && <HistorialNecesidad ruta={ruta} token={token} revision={revision} />}
  </>
}

function TarjetaNecesidad({ necesidad, abrir }: { necesidad: Necesidad; abrir: (id: string) => void }) {
  return (
    <button type="button" aria-label={`Ver necesidad: ${necesidad.necesidad_nombre}, ${necesidad.envejeciente_nombre}`}
      onClick={() => abrir(necesidad.envejeciente_necesidad_id)}
      className="flex h-full min-h-[76px] w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-blue-100/40 md:rounded-2xl">
      <BaldosaTipo nombre={necesidad.tipo_necesidad_nombre} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-tarjeta text-ink wrap-anywhere">{necesidad.tipo_necesidad_nombre} · {necesidad.necesidad_nombre}</span>
        <span className="text-ayuda text-muted wrap-anywhere">{necesidad.envejeciente_nombre} · {necesidad.responsable ?? 'Sin responsable'}</span>
        <EstadoPrioridad necesidad={necesidad} />
      </span>
      <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
    </button>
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
    <SelectField label="Responsable (opcional)" name="responsable" value={responsable?.usuario_id ?? ''}
      onChange={(event) => fijar(opciones.find((item) => item.usuario_id === event.currentTarget.value))}
      options={[{ value: '', label: 'Sin asignar' }, ...opciones.map((item) => ({ value: item.usuario_id, label: item.nombre }))]} />
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </div>
}

function Indicaciones({ base, token, adulto }: Pick<OperacionProps, 'base' | 'token'> & { adulto: string }) {
  const [indicacion, fijar] = useState<Indicacion>()
  const consulta = usePagina<Indicacion>(`${base}/envejecientes/${idRuta(adulto)}/indicaciones`, token)
  const disponibles = consulta.datos?.data ?? []
  const opciones = indicacion && !disponibles.some((item) => item.indicacion_medica_id === indicacion.indicacion_medica_id)
    ? [indicacion, ...disponibles] : disponibles
  return <div className="grid grid-cols-1 gap-2">
    <Estado consulta={consulta} />
    <SelectField label="Indicación médica (opcional)" name="indicacion" value={indicacion?.indicacion_medica_id ?? ''}
      onChange={(event) => fijar(opciones.find((item) => item.indicacion_medica_id === event.currentTarget.value))}
      options={[{ value: '', label: 'Sin indicación vinculada' }, ...opciones.map((item) => ({
        value: item.indicacion_medica_id, label: `${item.titulo} · ${ESTADO_INDICACION[item.estado]}`,
      }))]} />
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </div>
}

function EditarNecesidad({ base, token, ruta, necesidad, titulo, secundaria, cancelar, guardada }: Pick<OperacionProps, 'base' | 'token'> & {
  ruta: string; necesidad: Necesidad; titulo: string; secundaria: boolean; cancelar: () => void; guardada: () => void
}) {
  const enLinea = useConexionReal()
  const prioridades = useDatos<Prioridad[]>('/catalogos/prioridades', token)
  const responsable = necesidad.usuario_responsable_id ? {
    usuario_id: necesidad.usuario_responsable_id,
    nombre: necesidad.responsable ?? 'Responsable actual',
  } : undefined
  return <Formulario titulo="Prioridad y responsable" campos={[]} accion="Guardar cambios" cancelar={cancelar}
    variante={secundaria ? 'pagina' : 'tarjeta'} contexto={secundaria ? titulo : undefined}
    disabled={!enLinea} submitDisabled={!prioridades.datos?.length}
    enviar={async (datos) => {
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
    {!secundaria && <p className="text-tarjeta text-ink wrap-anywhere">{titulo}</p>}
    <p className="-mt-3 text-cuerpo text-ink wrap-anywhere">{necesidad.envejeciente_nombre}</p>
    <Estado consulta={prioridades} vacio={prioridades.datos?.length === 0 ? 'No hay prioridades disponibles.' : undefined} />
    {!!prioridades.datos?.length && <Elegir name="prioridad" legend="Prioridad" variante="fila" required defaultValue={String(necesidad.prioridad_id)}
      options={opcionesPrioridad(prioridades.datos)} />}
    <Responsables base={base} token={token} adulto={necesidad.envejeciente_id} inicial={responsable} />
  </Formulario>
}

function RegistrarNecesidad({ base, token, cuenta, cola, adultoId, cancelar, registrada, adultos, tipos, items, prioridades, secundaria }: OperacionProps & {
  cola: ColaOperaciones; adultoId?: string; cancelar: () => void; registrada: (nueva?: Necesidad) => void; secundaria: boolean
  adultos: ReturnType<typeof usePagina<AdultoNombre>>
  tipos: ReturnType<typeof useDatos<TipoNecesidad[]>>
  items: ReturnType<typeof useDatos<ItemNecesidad[]>>
  prioridades: ReturnType<typeof useDatos<Prioridad[]>>
}) {
  const [adulto, fijarAdulto] = useState<AdultoNombre>()
  const [tipo, fijarTipo] = useState('')
  const [necesidad, fijarNecesidad] = useState('')
  const [prioridad, fijarPrioridad] = useState('')
  const [cantidad, fijarCantidad] = useState('')
  const [unidadSeleccionada, fijarUnidad] = useState('')
  const [recurrente, fijarRecurrente] = useState(false)
  const idRecurrente = useId()
  const enLinea = useConexionReal()
  const necesidades = items.datos?.filter((item) => String(item.tipo_necesidad_id) === tipo)
  const opcionesAdulto = adultos.datos?.data ?? []
  const adultosVisibles = adulto && !opcionesAdulto.some((item) => item.envejeciente_id === adulto.envejeciente_id)
    ? [adulto, ...opcionesAdulto] : opcionesAdulto
  const id = adultoId ?? adulto?.envejeciente_id
  return <Formulario titulo="Registrar necesidad" campos={[]} accion="Registrar necesidad" cancelar={cancelar}
    variante={secundaria ? 'pagina' : 'tarjeta'}
    disabled={!enLinea && !cuenta.permisos.includes('sync:usar')}
    submitDisabled={!id || !necesidad || !prioridad}
    enviar={async (datos) => {
      if (!id) return
      const descripcion = campo(datos, 'descripcion')
      if (descripcion.length < 5) throw new Error('Describe la necesidad en al menos 5 caracteres.')
      const unidad = unidadSeleccionada === 'otra' ? campo(datos, 'otra_unidad') : unidadSeleccionada
      const numero = Number(cantidad)
      const responsable = campo(datos, 'responsable')
      const indicacion = campo(datos, 'indicacion')
      const cuerpo = {
        necesidad_id: Number(necesidad),
        prioridad_id: Number(prioridad),
        descripcion,
        ...(cantidad && { cantidad: numero, unidad_medida: unidad }),
        ...(responsable && { usuario_responsable_id: responsable }),
        ...(indicacion && { indicacion_medica_id: indicacion }),
        ...(recurrente && { es_recurrente: true }),
      }
      if (cantidad && !(numero > 0 && numero <= 10000)) throw new Error('Indica una cantidad mayor que 0 y de hasta 10 000.')
      if (cantidad && !unidad) throw new Error('Indica la unidad de medida.')
      if (!cantidad && unidadSeleccionada) throw new Error('Indica la cantidad o quita la unidad.')
      if (!navigator.onLine) {
        await cola.agregar(cuenta.cuenta_id, {
          entidad: 'necesidad', tipo: 'registrar', registro_id: crypto.randomUUID(),
          datos: { ...cuerpo, envejeciente_id: id },
        })
        registrada()
      } else {
        const nueva = await api<Necesidad>(`${base}/envejecientes/${idRuta(id)}/necesidades`, token, 'POST', cuerpo).catch((error: unknown) => {
          if (error instanceof ApiError && error.code === 'CONNECTION_UNAVAILABLE') {
            throw new Error('No se pudo confirmar el registro. Revisa tu conexión y comprueba si aparece en el listado antes de volver a enviarlo.')
          }
          throw error
        })
        registrada(nueva)
      }
    }}>
    {!adultoId && <>
      <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'Sin expedientes activos disponibles.' : undefined} />
      {adultos.datos && <>
        <SelectField label="Adulto mayor" required placeholder="Selecciona el expediente"
          value={adulto?.envejeciente_id ?? ''} onChange={(event) => fijarAdulto(adultosVisibles.find((item) => item.envejeciente_id === event.currentTarget.value))}
          options={adultosVisibles.map((item) => ({ value: item.envejeciente_id, label: `${item.nombres} ${item.apellidos}` }))} />
        <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />
      </>}
    </>}
    <Estado consulta={tipos} vacio={tipos.datos?.length === 0 ? 'El catálogo de categorías no tiene opciones.' : undefined} />
    {!!tipos.datos?.length && <Elegir name="tipo" legend="Categoría" variante="tarjetas" required value={tipo}
      onChange={(valor) => { fijarTipo(valor); fijarNecesidad('') }}
      options={tipos.datos.map((item) => ({ value: String(item.tipo_necesidad_id), label: item.nombre, ...visualTipo(item.nombre) }))} />}
    {tipo && <Estado consulta={items} vacio={necesidades?.length === 0 ? 'Esta categoría no tiene necesidades disponibles.' : undefined} />}
    {tipo && necesidades && <SelectField label="Necesidad" required placeholder="Selecciona la necesidad" value={necesidad}
      onChange={(event) => fijarNecesidad(event.currentTarget.value)}
      options={necesidades.map((item) => ({ value: String(item.necesidad_id), label: item.nombre }))} />}
    <Estado consulta={prioridades} vacio={prioridades.datos?.length === 0 ? 'No hay prioridades disponibles.' : undefined} />
    {!!prioridades.datos?.length && <Elegir name="prioridad" legend="Prioridad" variante="fila" required value={prioridad} onChange={fijarPrioridad}
      options={opcionesPrioridad(prioridades.datos)} />}
    <TextareaField label="Descripción" name="descripcion" required minLength={5} maxLength={500} rows={3}
      abreviaturas procesarAbreviaturas={false} placeholder="Ej.: Penicilina de 500 mg, 10 días" hint="Puedes usar abreviaturas." />
    <div className="grid grid-cols-2 items-start gap-x-3 gap-y-5">
      <TextField label="Cantidad (opcional)" type="number" value={cantidad} step="any" inputMode="decimal" placeholder="1"
        onChange={(event) => {
          const valor = event.currentTarget.value
          fijarCantidad(valor)
          if (!valor) fijarUnidad('')
        }} />
      <SelectField label="Unidad" required={!!cantidad} placeholder="Unidad" value={unidadSeleccionada}
        options={[...UNIDADES.map((value) => ({ value, label: value })), { value: 'otra', label: 'Otra unidad' }]}
        onChange={(event) => fijarUnidad(event.currentTarget.value)} />
      {cantidad && unidadSeleccionada === 'otra' && <div className="col-span-2">
        <TextField label="Otra unidad de medida" name="otra_unidad" required maxLength={64} />
      </div>}
    </div>
    {id && <Responsables key={`responsables-${id}`} base={base} token={token} adulto={id} />}
    {id && cuenta.permisos.includes('indicaciones:ver') && <Indicaciones key={`indicaciones-${id}`} base={base} token={token} adulto={id} />}
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-surface-2 bg-surface px-4 py-3">
      <div className="min-w-0">
        <label htmlFor={idRecurrente} className="block text-cuerpo font-semibold text-ink">Es recurrente</label>
        <p className="text-ayuda text-muted">Se repite cada cierto tiempo.</p>
      </div>
      <div className="flex flex-none items-center gap-2">
        <span aria-hidden className="text-ayuda text-ink-2">{recurrente ? 'Sí' : 'No'}</span>
        <Switch id={idRecurrente} checked={recurrente} onChange={fijarRecurrente} />
      </div>
    </div>
  </Formulario>
}

function ListaNecesidades({ base, token, adultoId, abrir, revision }: Pick<OperacionProps, 'base' | 'token'> & {
  adultoId?: string; abrir: (necesidad: Necesidad) => void; revision: number
}) {
  const [estado, fijarEstado] = useState('activas')
  const [prioridad, fijarPrioridad] = useState('')
  const [tipo, fijarTipo] = useState('')
  const [orden, fijarOrden] = useState('prioridad')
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
  const necesidades = consulta.datos?.data ?? []

  return <section className="grid grid-cols-1 gap-4" aria-label="Listado de necesidades">
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Estado de la necesidad">
      {FILTROS_ESTADO.map((filtro) => <Chip key={filtro.valor || 'todas'} active={estado === filtro.valor}
        onClick={() => fijarEstado(filtro.valor)}>{filtro.etiqueta}</Chip>)}
    </div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:max-w-3xl">
      <div className="col-span-2 md:col-span-1">
        <SelectField label="Tipo de necesidad" value={tipo} onChange={(event) => fijarTipo(event.currentTarget.value)}
          options={[{ value: '', label: 'Todos los tipos' }, ...(tipos.datos ?? []).map((item) => ({ value: String(item.tipo_necesidad_id), label: item.nombre }))]} />
      </div>
      <SelectField label="Prioridad" value={prioridad} onChange={(event) => fijarPrioridad(event.currentTarget.value)}
        options={[{ value: '', label: 'Todas' }, ...(prioridades.datos ?? []).map((item) => ({ value: String(item.prioridad_id), label: item.nombre }))]} />
      <SelectField label="Orden" value={orden} onChange={(event) => fijarOrden(event.currentTarget.value)} options={ORDENES} />
    </div>
    <Estado consulta={consulta} vacio={consulta.datos?.data.length === 0 ? 'Sin necesidades que coincidan con los filtros.' : undefined} />
    {!!necesidades.length && <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-seccion text-ink wrap-anywhere">{ORDENES.find((item) => item.value === orden)?.titulo}</h2>
        <span className="flex-none text-seccion text-muted" aria-label={`${consulta.datos?.meta.total ?? necesidades.length} en total`}>{consulta.datos?.meta.total ?? necesidades.length}</span>
      </div>
      <ul className="grid grid-cols-1 overflow-hidden rounded-2xl border border-surface-2 bg-surface md:gap-3 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:grid-cols-2 lg:grid-cols-3" aria-label="Necesidades">
        {necesidades.map((necesidad) => <li key={necesidad.envejeciente_necesidad_id}
          className="min-w-0 border-b border-surface-2 last:border-b-0 md:rounded-2xl md:border md:bg-surface md:last:border-b">
          <TarjetaNecesidad necesidad={necesidad} abrir={() => abrir(necesidad)} />
        </li>)}
      </ul>
    </>}
    {consulta.datos && <Paginador pagina={consulta.pagina} total={consulta.datos.meta.totalPages} cambiar={consulta.cambiar} />}
  </section>
}

export function Necesidades({ adultoId, adultoActivo, alCambiar, cola, ...props }: OperacionProps & ExpedienteNecesidad & { cola: ColaOperaciones }) {
  const { base, token, cuenta } = props
  const [detalle, abrirDetalle] = useState<Necesidad>()
  const [registrar, mostrarRegistro] = useState(false)
  const [gestion, fijarGestion] = useState<Gestion>()
  const [revisionLocal, actualizar] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const revision = revisionLocal + cola.revision
  const enLinea = useConexionReal()
  // Como módulo de la cuenta, el detalle y los formularios son pantallas secundarias (barra con «volver»); dentro de la
  // pestaña del expediente se quedan en la propia pestaña, porque la barra secundaria ya la usa el expediente.
  const secundaria = !adultoId
  const abrir = (necesidad?: Necesidad) => { fijarGestion(undefined); abrirDetalle(necesidad) }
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
  const cambio = () => {
    actualizar((n) => n + 1)
    alCambiar?.()
  }
  const vista = detalle ? (gestion ? 'gestion' : 'detalle') : registrar ? 'registro' : 'lista'
  usePantallaSecundaria(secundaria && vista !== 'lista' ? {
    titulo: vista === 'registro' ? 'Registrar necesidad' : gestion === 'estado' ? 'Cambiar estado' : gestion === 'prioridad' ? 'Prioridad y responsable' : 'Necesidad',
    volver: () => {
      if (vista === 'registro') mostrarRegistro(false)
      else if (gestion) fijarGestion(undefined)
      else abrir(undefined)
    },
  } : null)
  const vistaAnterior = useRef(vista)
  useEffect(() => {
    if (vista === vistaAnterior.current) return
    vistaAnterior.current = vista
    if (secundaria) window.scrollTo({ top: 0 })
    const destino = vista === 'lista' ? lista.current : panel.current
    destino?.focus({ preventScroll: true })
    destino?.scrollIntoView({ block: 'nearest' })
  }, [vista, secundaria])

  const encabezado: ReactNode = (pendientes.length > 0 || mensaje) && <Aviso tipo="info" icono="cloud_sync" role="none">
    <div className="grid grid-cols-1 gap-2">
      <p role="status" className="font-semibold">{pendientes.length} necesidad(es) pendiente(s) de sincronización. {mensaje}</p>
      {pendientes.length > 0 && <>
        <p className="text-ayuda wrap-anywhere">Las capturas se conservan mientras esta pestaña siga abierta.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!enLinea} onClick={() => cola.reintentar(cuenta.cuenta_id, 'necesidad')}>Reintentar sincronización</Button>
          {pendientes.some((captura) => captura.rechazada) && <Button size="sm" variant="outline" onClick={() => cola.quitarRechazadas(cuenta.cuenta_id, 'necesidad')}>Descartar capturas rechazadas</Button>}
        </div>
      </>}
    </div>
  </Aviso>

  return <section className="grid grid-cols-1 gap-4">
    {encabezado}
    <div ref={lista} tabIndex={-1} hidden={vista !== 'lista'} className="space-y-4 outline-none">
      {puedeRegistrar && <Button disabled={!enLinea && !puedeRegistrarOffline} onClick={() => mostrarRegistro(true)}>
        Registrar necesidad
      </Button>}
      {puedeRegistrar && !enLinea && !puedeRegistrarOffline &&
        <p className="text-sm text-ink-2 wrap-anywhere">Conéctate para consultar expedientes y catálogos antes de registrar sin conexión.</p>}
      <ListaNecesidades base={base} token={token} adultoId={adultoId} abrir={abrir} revision={revision} />
    </div>
    {vista !== 'lista' && <div ref={panel} tabIndex={-1} className="grid w-full min-w-0 max-w-2xl grid-cols-1 gap-4 outline-none">
      {registrar && puedeRegistrar && <RegistrarNecesidad {...props} cola={cola} adultoId={adultoId} secundaria={secundaria}
        adultos={adultos} tipos={tipos} items={items} prioridades={prioridades}
        cancelar={() => mostrarRegistro(false)} registrada={(nueva) => {
          mostrarRegistro(false)
          cambio()
          abrir(nueva)
        }} />}
      {detalle && <>
        {!secundaria && <div><Button variant="outline" size="sm" onClick={() => abrir(undefined)}>Volver a necesidades</Button></div>}
        <DetalleNecesidad {...props} id={detalle.envejeciente_necesidad_id} reciente={detalle} cola={cola}
          adultoActivo={adultoActivo} revision={revision} cambio={cambio} gestion={gestion} fijarGestion={fijarGestion} secundaria={secundaria} />
      </>}
    </div>}
  </section>
}
