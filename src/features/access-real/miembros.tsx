import { formatoFecha } from '@/i18n/formatos'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * miembros.tsx — Lista, invitación en tres pasos, perfil y cambio de rol de los miembros de la cuenta activa
 * (RF-09, RF-11, CR-162). Figma «Módulo · Miembros»: la lista y las pantallas principales viven en el marco de la
 * sección; el perfil, «Agregar miembro» y «Cambiar rol» son pantallas secundarias (volver + título).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Avatar,Aviso,Badge,Button,Checkbox,Chip,EmptyState,Icono,INPUT,Sheet,Spinner,StepBar,TextField } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { cn } from '@/lib/cn'
import { createContext,useCallback,useContext,useEffect,useId,useRef,useState,type FormEvent,type KeyboardEvent as EventoTecla,type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Navigate,useLocation,useNavigate,useSearchParams } from 'react-router-dom'
import type { PaginatedResponse } from '../../lib/api-contract'
import { obtenerSuscripcion } from './api/cuentas'
import {
cambiarRolMiembro,
desactivarMiembro,
invitarMiembro,
listarMiembros,
obtenerMiembro,
reactivarMiembro,
reenviarInvitacion,
type EstadoMembresia,
type FiltroMiembros,
type Miembro,
} from './api/miembros'
import { api,type CuentaMe,type CurrentUser,type RolCuenta } from './client'
import { puedeGestionarMiembros,ROL_TEXTO,rolesDelTipo,TIPO_TEXTO } from './cuentas-datos'
import { mensajeDeError } from './errores'
import { Estado,Paginador,useConexionReal,usePagina } from './operacion/controles'
import { FilaDato,Panel,TituloBloque } from './operacion/expediente-ui'
import { BarraSecundaria,BarraSuperior,CabeceraEscritorio,EnlaceVolver } from './operacion/marco/barras'
import { usePantallaSecundaria } from './operacion/marco/pantalla-secundaria'
import type { AdultoNombre } from './operacion/visitas'

const POR_PAGINA = 10
const POR_PAGINA_BUSQUEDA = 100
const ESTADO_TEXTO: Record<EstadoMembresia, string> = { pendiente: 'Invitado', activa: 'Activo', inactiva: 'Inactivo' }
const ESTADO_PUNTO: Record<EstadoMembresia, string> = { pendiente: 'bg-warning', activa: 'bg-success-700', inactiva: 'bg-muted' }
const OPCIONES_ESTADO = [
  { value: 'todos', label: 'Todos' },
  { value: 'activa', label: 'Activos' },
  { value: 'pendiente', label: 'Invitados' },
  { value: 'inactiva', label: 'Inactivos' },
] satisfies Array<{ value: EstadoMembresia | 'todos'; label: string }>
const ROL_PLURAL: Record<RolCuenta, string> = {
  administrador: 'Administradores', coordinador: 'Coordinadores', cuidador: 'Cuidadores', familiar: 'Familiares', voluntario: 'Voluntarios',
}
/** Qué puede hacer cada rol (Figma «Agregar · rol» y «Cambiar rol»). */
const ROL_DESCRIPCION: Record<RolCuenta, string> = {
  administrador: 'Gestiona miembros, la organización y su suscripción.',
  coordinador: 'Supervisa el seguimiento: registra perfiles, asigna cuidadores y tareas y atiende alertas.',
  cuidador: 'Registra visitas, necesidades e indicaciones de los adultos que tiene asignados.',
  familiar: 'Consulta visitas y necesidades de los adultos para los que recibió permiso. No modifica registros.',
  voluntario: 'Registra que la visita ocurrió y deja una observación. No ve información médica.',
}
const ORDENES = {
  nombre: { label: 'Nombre (A-Z)', sort: undefined },
  nombreDesc: { label: 'Nombre (Z-A)', sort: ['-nombres', '-apellidos'] },
  recientes: { label: 'Más recientes', sort: ['-fecha_inicio', 'nombres', 'apellidos'] },
  antiguos: { label: 'Más antiguos', sort: ['fecha_inicio', 'nombres', 'apellidos'] },
}
const PASOS = ['Datos personales', 'Rol', 'Acceso']

type Filtros = { rol: RolCuenta | 'todos'; estado: EstadoMembresia | 'todos'; orden: keyof typeof ORDENES }
type Accion = 'rol' | 'desactivar' | 'reactivar' | 'reenviar'
type VistaMiembros = 'lista' | 'invitar' | 'detalle' | 'soporte'
type Errores = Record<string, string | undefined>
type Plan = { limite: number | null; uso: number }

const FILTROS_INICIALES: Filtros = { rol: 'todos', estado: 'todos', orden: 'nombre' }
const INVITACION_VACIA = { correo: '', cedula: '', nombres: '', apellidos: '', rol: '' as RolCuenta | '' }
const nombreDe = (m: Miembro) => (m.usuario.nombres + ' ' + m.usuario.apellidos).trim()
const correoValido = (correo: string) => correo.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)
const paraBuscar = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const fechaLarga = (valor: string | null) => valor
  ? formatoFecha( { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(valor))
  : 'Sin fecha registrada'
const diaMes = (valor: string) => formatoFecha( { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(valor)).replace('.', '')

/* ───────────── Marco ─────────────
 * Dentro del portal (`/operacion/:cuenta/miembros`) el portal solo pone el menú lateral y la barra inferior: aquí se
 * dibuja la barra superior (lista) o la barra secundaria (resto) con las piezas del marco. En `/cuenta/miembros`, fuera
 * del portal, la lista también es una pantalla secundaria que vuelve a Mi cuenta.
 */
const MarcoIntegrado = createContext(false)
export function MiembrosEnPanel(props: Parameters<typeof PantallaMiembros>[0]) {
  return <MarcoIntegrado.Provider value><PantallaMiembros {...props} /></MarcoIntegrado.Provider>
}

type DatosMarco = { cuenta?: CuentaMe; nombreUsuario: string; rutaLista: string; rutaVolver: string }
const ContextoMarco = createContext<DatosMarco>({ nombreUsuario: '', rutaLista: '/cuenta/miembros', rutaVolver: '/cuenta' })

function Marco({ principal = false, titulo, volver, children }: { principal?: boolean; titulo: string; volver?: () => void; children: ReactNode }) {
  const integrado = useContext(MarcoIntegrado)
  const { cuenta, nombreUsuario, rutaLista, rutaVolver } = useContext(ContextoMarco)
  const enPortal = useLocation().pathname.startsWith('/operacion/') && !!cuenta
  const enLinea = useConexionReal()
  const contenido = useRef<HTMLElement>(null)
  const destino = principal ? rutaVolver : rutaLista
  const raiz = cuenta ? '/operacion/' + encodeURIComponent(cuenta.cuenta_id) : ''
  const cabecera = { raiz, enLinea, mostrarAvisos: false, pendientes: 0, nombreUsuario }
  // En el portal, una pantalla secundaria oculta la barra inferior y la ayuda flotante.
  usePantallaSecundaria(enPortal && !principal && volver ? { titulo, volver } : null)

  useEffect(() => {
    window.scrollTo(0, 0)
    contenido.current?.focus({ preventScroll: true })
  }, [titulo])

  if (integrado) return <section ref={contenido} id="contenido-miembros" tabIndex={-1} className="grid min-w-0 gap-5 focus:outline-none" aria-label={tr(titulo)}>{children}</section>
  const barras = enPortal && principal ? <>
    <BarraSuperior titulo={cuenta!.nombre} {...cabecera} />
    <CabeceraEscritorio titulo={tr("Miembros de la cuenta")} {...cabecera} />
  </> : enPortal ? <>
    <BarraSecundaria titulo={titulo} destino={destino} accion={volver} />
    <CabeceraEscritorio titulo={titulo} {...cabecera} volver={<EnlaceVolver destino={destino} accion={volver} />} />
  </> : <>
    <BarraSecundaria titulo={titulo} destino={destino} accion={volver} />
    <header className="hidden bg-navy shadow-1 md:block">
      <div className="mx-auto flex min-h-[var(--appbar-h)] max-w-[calc(var(--content-max)+var(--gutter)*2)] items-center gap-3 px-[var(--gutter)]">
        <EnlaceVolver destino={destino} accion={volver} />
        <h1 className="min-w-0 flex-1 truncate text-tarjeta text-white">{titulo}</h1>
      </div>
    </header>
  </>

  return (
    <div className={cn(!enPortal && 'min-h-dvh bg-bg text-ink')}>
      {barras}
      <main ref={contenido} id="contenido-miembros" tabIndex={-1}
        className="mx-auto grid w-full max-w-[calc(var(--content-max)+var(--gutter)*2)] grid-cols-1 gap-5 px-[var(--gutter)] pb-[max(32px,calc(var(--safe-bottom)+24px))] pt-5 focus:outline-none sm:pt-6">
        {children}
      </main>
    </div>
  )
}

/** Confirmación centrada (Figma «Desactivar» y «Cancelar invitación»): modal con foco atrapado, Esc y clic en el fondo. */
function Confirmacion({ titulo, alCerrar, acciones, children }: { titulo: string; alCerrar: () => void; acciones: ReactNode; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const cerrar = useRef(alCerrar)
  const id = useId()
  useEffect(() => {
    cerrar.current = alCerrar
  })
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        cerrar.current()
        return
      }
      if (evento.key !== 'Tab') return
      const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input,select,textarea') ?? [])]
      if (items.length === 0) return
      const primero = items[0]!
      const ultimo = items[items.length - 1]!
      const activo = document.activeElement
      const fuera = !panel.current?.contains(activo)
      if (evento.shiftKey && (activo === primero || activo === panel.current || fuera)) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && (activo === ultimo || fuera)) {
        evento.preventDefault()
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/45 p-6 animate-fade" onMouseDown={(evento) => evento.target === evento.currentTarget && alCerrar()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        className="flex max-h-[88dvh] w-full max-w-[380px] flex-col gap-3 overflow-y-auto rounded-lg bg-surface p-6 shadow-2 outline-none animate-pop">
        <h2 id={id} className="text-seccion text-ink wrap-anywhere">{titulo}</h2>
        {children}
        <div className="mt-2 grid gap-3 [&>*]:w-full">{acciones}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Elección de rol en tarjetas con su descripción (Figma «Agregar · rol» y «Cambiar rol»). */
function TarjetasRol({ id, name, label, roles, value, onChange, actual, error, disabled }: {
  id?: string; name: string; label: string; roles: RolCuenta[]; value: RolCuenta | ''; onChange: (rol: RolCuenta) => void; actual?: RolCuenta; error?: string; disabled?: boolean
}) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <fieldset id={fid} disabled={disabled} aria-describedby={error ? fid + '-err' : undefined} aria-invalid={!!error || undefined} className="m-0 grid min-w-0 gap-2 border-0 p-0 md:grid-cols-2">
      <legend className="mb-2 text-cuerpo font-semibold text-ink wrap-anywhere md:col-span-2">{label}<span aria-hidden> *</span><span className="sr-only">{tr(" (obligatorio)")}</span></legend>
      {roles.map((rol) => {
        const esActual = rol === actual
        return (
          <label key={rol} className={cn(
            'relative flex cursor-pointer items-start gap-3 rounded-xl border-2 border-surface-2 bg-surface px-4 py-3 transition',
            'has-[:checked]:border-blue-principal has-[:checked]:bg-blue-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-blue',
            'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55',
          )}>
            <input type="radio" name={name} value={rol} checked={value === rol} disabled={esActual} onChange={() => onChange(rol)}
              className="peer absolute inset-0 m-0 size-full cursor-[inherit] opacity-0" />
            <Icono nombre="radio_button_unchecked" tamano={24} className="mt-0.5 flex-none text-muted peer-checked:hidden" />
            <Icono nombre="check_circle" tamano={24} className="mt-0.5 hidden flex-none text-blue-principal peer-checked:block" />
            <span className="grid min-w-0 gap-0.5">
              <span className="text-cuerpo font-bold text-ink wrap-anywhere">{ROL_TEXTO[rol]}{esActual && <span className="font-normal text-muted">{tr(" · Rol actual")}</span>}</span>
              <span className="text-ayuda text-muted wrap-anywhere">{ROL_DESCRIPCION[rol]}</span>
            </span>
          </label>
        )
      })}
      {error && <p id={fid + '-err'} role="alert" className="flex items-start gap-1.5 text-ayuda text-danger md:col-span-2"><Icono nombre="error" tamano={20} className="flex-none" /><span>{error}</span></p>}
    </fieldset>
  )
}

/** «Coordinador · ● Activo»: rol y estado de la membresía (el estado lleva punto y texto, nunca solo color). */
function LineaEstado({ miembro }: { miembro: Miembro }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-ayuda text-ink">
      <span>{ROL_TEXTO[miembro.rol]}</span>
      <span aria-hidden className="text-muted">·</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn('size-2 rounded-full', ESTADO_PUNTO[miembro.estado])} />{ESTADO_TEXTO[miembro.estado]}</span>
    </span>
  )
}

/** Estado en la hoja «Filtros»: píldoras (R5) con letra de 14 px, en grupo de opción única. */
function OpcionesEstado({ value, onChange }: { value: Filtros['estado']; onChange: (valor: Filtros['estado']) => void }) {
  const alTecla = (evento: EventoTecla<HTMLButtonElement>, indice: number) => {
    const delta = evento.key === 'ArrowRight' || evento.key === 'ArrowDown' ? 1 : evento.key === 'ArrowLeft' || evento.key === 'ArrowUp' ? -1 : 0
    if (!delta) return
    evento.preventDefault()
    const siguiente = (indice + delta + OPCIONES_ESTADO.length) % OPCIONES_ESTADO.length
    onChange(OPCIONES_ESTADO[siguiente]!.value)
    evento.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[siguiente]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={tr("Estado")} className="grid gap-2">
      <span className="text-ayuda font-semibold text-ink">{tr("Estado")}</span>
      <div className="flex flex-wrap gap-2">
        {OPCIONES_ESTADO.map((opcion, indice) => (
          <button key={opcion.value} type="button" role="radio" aria-checked={value === opcion.value} onClick={() => onChange(opcion.value)} onKeyDown={(evento) => alTecla(evento, indice)}
            className={cn('min-h-11 rounded-full border px-4 text-ayuda font-semibold', value === opcion.value ? 'border-navy bg-navy text-white' : 'border-line bg-surface text-ink-2')}>
            {tr(opcion.label)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Por contrato el servidor pagina y filtra por rol/estado; la búsqueda textual recorre el conjunto filtrado. */
async function buscarMiembros(token: string, cuentaId: string, filtro: FiltroMiembros, termino: string, vigente: () => boolean) {
  const primera = await listarMiembros(token, cuentaId, { ...filtro, page: 1, limit: POR_PAGINA_BUSQUEDA })
  const filas = [...primera.data]
  for (let pagina = 2; pagina <= primera.meta.totalPages && vigente(); pagina++) {
    const siguiente = await listarMiembros(token, cuentaId, { ...filtro, page: pagina, limit: POR_PAGINA_BUSQUEDA })
    filas.push(...siguiente.data)
  }
  const palabras = paraBuscar(termino).split(/\s+/)
  return filas.filter((miembro) => {
    const texto = paraBuscar(nombreDe(miembro) + ' ' + miembro.usuario.correo)
    return palabras.every((palabra) => texto.includes(palabra))
  })
}

export function PantallaMiembros({ token, cuenta, usuarioId, volver = '/cuenta' }: { token: string; cuenta: CuentaMe | undefined; usuarioId: string; volver?: string }) {
  const navigate = useNavigate()
  if (!cuenta || !puedeGestionarMiembros(cuenta)) {
    return (
      <ContextoMarco value={{ nombreUsuario: '', rutaLista: volver, rutaVolver: volver }}>
        <Marco titulo={tr("Miembros")} volver={() => navigate(volver)}>
          <div className="grid max-w-form grid-cols-1 gap-5">
            <Aviso tipo="advertencia">
              {cuenta && !cuenta.acceso_operativo
                ? 'La cuenta no tiene acceso operativo. Puedes revisar su vigencia desde Mi cuenta.'
                : cuenta
                  ? 'No tienes permiso para gestionar miembros en ' + cuenta.nombre + '.'
                  : 'Selecciona una cuenta con permiso para gestionar miembros.'}
            </Aviso>
          </div>
        </Marco>
      </ContextoMarco>
    )
  }
  return <GestionMiembros key={cuenta.cuenta_id} token={token} cuenta={cuenta} usuarioId={usuarioId} rutaVolver={volver} />
}

function GestionMiembros({ token, cuenta, usuarioId, rutaVolver }: { token: string; cuenta: CuentaMe; usuarioId: string; rutaVolver: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const membresiaId = params.get('miembro')
  const soporte = params.get('vista') === 'soporte' && cuenta.tipo === 'organizacion' && cuenta.rol === 'administrador'
  const vista: VistaMiembros = params.get('vista') === 'invitar' ? 'invitar' : soporte ? 'soporte' : membresiaId ? 'detalle' : 'lista'
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES)
  const [borrador, setBorrador] = useState<Filtros>(FILTROS_INICIALES)
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [texto, setTexto] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const [recarga, setRecarga] = useState(0)
  const [resultado, setResultado] = useState<{ clave: string; datos?: PaginatedResponse<Miembro>; error?: string }>()
  const [aviso, setAviso] = useState('')
  const [plan, setPlan] = useState<Plan>()
  const [nombreUsuario, setNombreUsuario] = useState('')
  const { rol, estado, orden } = filtros
  const clave = [cuenta.cuenta_id, rol, estado, orden, pagina, busqueda, recarga].join('|')
  const datos = resultado?.clave === clave ? resultado.datos : undefined
  const error = resultado?.clave === clave ? resultado.error : undefined
  const cargando = !datos && !error
  const meta = datos?.meta
  const roles = rolesDelTipo(cuenta.tipo)
  const opcionesRol: Array<{ value: Filtros['rol']; label: string }> = [{ value: 'todos', label: 'Todos' }, ...roles.map((r) => ({ value: r, label: ROL_PLURAL[r] }))]
  const filtrosActivos = estado !== 'todos' || orden !== 'nombre'
  const hayFiltros = rol !== 'todos' || filtrosActivos || !!busqueda
  const enPortal = pathname.startsWith('/operacion/')
  const rutaLista = enPortal ? '/operacion/' + encodeURIComponent(cuenta.cuenta_id) + '/miembros' : '/cuenta/miembros'

  useEffect(() => {
    if (vista !== 'lista') return
    let vigente = true
    const filtro = { rol: rol === 'todos' ? undefined : rol, estado: estado === 'todos' ? undefined : estado, sort: ORDENES[orden].sort }
    const cargar = async (): Promise<PaginatedResponse<Miembro>> => {
      if (!busqueda) return listarMiembros(token, cuenta.cuenta_id, { ...filtro, page: pagina, limit: POR_PAGINA })
      const filas = await buscarMiembros(token, cuenta.cuenta_id, filtro, busqueda, () => vigente)
      return {
        data: filas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA),
        meta: { page: pagina, limit: POR_PAGINA, total: filas.length, totalPages: Math.ceil(filas.length / POR_PAGINA) },
      }
    }
    void cargar().then(
      (respuesta) => { if (vigente) setResultado({ clave, datos: respuesta }) },
      (issue) => { if (vigente) setResultado({ clave, error: mensajeDeError(issue) }) },
    )
    return () => { vigente = false }
  }, [token, cuenta.cuenta_id, vista, rol, estado, orden, pagina, busqueda, clave])

  // «Usuarios del plan»: límite y uso salen de la suscripción de la cuenta. Si no se puede consultar, la tarjeta no se muestra.
  useEffect(() => {
    let vigente = true
    void obtenerSuscripcion(token, cuenta.cuenta_id).then(
      (suscripcion) => {
        const limite = suscripcion.limites?.usuarios
        const uso = suscripcion.uso?.usuarios
        if (vigente && typeof uso === 'number' && (limite === null || typeof limite === 'number')) setPlan({ limite, uso })
      },
      () => {},
    )
    return () => { vigente = false }
  }, [token, cuenta.cuenta_id, recarga])

  // El avatar de la barra superior lleva las iniciales de quien entró; el portal no pasa su nombre a esta pantalla.
  useEffect(() => {
    if (!enPortal) return
    let vigente = true
    void api<CurrentUser>('/me', token).then(
      (actual) => { if (vigente) setNombreUsuario((actual.profile.nombres + ' ' + actual.profile.apellidos).trim()) },
      () => {},
    )
    return () => { vigente = false }
  }, [enPortal, token])

  const mostrar = (id?: string) => {

    setParams(id ? { miembro: id } : { vista: 'invitar' })
  }
  const volver = () => setParams({}, { replace: true })
  const alGuardar = (mensaje: string) => {
    avisar(mensaje)
    setRecarga((valor) => valor + 1)
    volver()
  }
  const aplicarFiltros = (nuevos: Filtros) => {
    setFiltros(nuevos)
    setPagina(1)

    setFiltrosAbiertos(false)
  }
  const cerrarFiltros = useCallback(() => setFiltrosAbiertos(false), [])
  const limpiar = () => {
    setTexto('')
    setBusqueda('')
    aplicarFiltros(FILTROS_INICIALES)
  }

  if (vista === 'soporte') return <Navigate to={`/operacion/${encodeURIComponent(cuenta.cuenta_id)}/soporte?${params}`} replace />
  const contexto: DatosMarco = { cuenta, nombreUsuario, rutaLista, rutaVolver }
  if (vista === 'invitar') return <ContextoMarco value={contexto}><InvitarMiembro token={token} cuenta={cuenta} volver={volver} alGuardar={alGuardar} /></ContextoMarco>
  if (vista === 'detalle' && membresiaId) return <ContextoMarco value={contexto}><PerfilMiembro key={membresiaId} token={token} cuenta={cuenta} usuarioId={usuarioId} membresiaId={membresiaId} volver={volver} alGuardar={alGuardar} solicitarEliminacion={cuenta.tipo === 'organizacion' && cuenta.rol === 'administrador' ? () => navigate(`/operacion/${encodeURIComponent(cuenta.cuenta_id)}/soporte?miembro=${encodeURIComponent(membresiaId)}`) : undefined} /></ContextoMarco>

  return (
    <ContextoMarco value={contexto}>
      <Marco principal titulo={tr("Miembros de la cuenta")}>
        <div data-testid="pantalla-miembros" className="grid min-w-0 grid-cols-1 gap-4">
          <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 grid-cols-1 gap-1">
              <h2 className="text-pantalla text-ink wrap-anywhere">{tr("Miembros")}</h2>
              <p className="text-cuerpo text-muted wrap-anywhere">{TIPO_TEXTO[cuenta.tipo]} · {cuenta.nombre}</p>
            </div>
            <Button size="sm" fullWidth={false} onClick={() => mostrar()}>{tr("Agregar miembro")}</Button>
          </header>
          {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

          {plan && (
            <section aria-label={tr("Usuarios del plan")} className="grid gap-3 rounded-2xl bg-surface p-4 shadow-1 md:max-w-xl">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-tarjeta text-ink">{tr("Usuarios del plan")}</h3>
                <p className="text-tarjeta font-bold text-ink">{plan.limite === null ? plan.uso + ' · sin límite' : plan.uso + ' de ' + plan.limite}</p>
              </div>
              {plan.limite !== null && plan.limite > 0 && (
                <div role="progressbar" aria-label={tr("Usuarios del plan en uso")} aria-valuemin={0} aria-valuemax={plan.limite} aria-valuenow={Math.min(plan.uso, plan.limite)} className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className={cn('h-full rounded-full', plan.uso >= plan.limite ? 'bg-warning' : 'bg-teal')} style={{ width: Math.min(100, (plan.uso / plan.limite) * 100) + '%' }} />
                </div>
              )}
              <p className="text-ayuda text-muted">{tr("Los voluntarios no cuentan para este límite.")}</p>
            </section>
          )}

          <form role="search" className="flex items-center gap-3 md:max-w-xl" onSubmit={(evento) => {
            evento.preventDefault()
            setBusqueda(texto.trim())
            setPagina(1)
            setAviso('')
          }}>
            <div className="relative min-w-0 flex-1">
              <label htmlFor="buscar-miembros" className="sr-only">{tr("Buscar miembros por nombre o correo")}</label>
              <Icono nombre="search" tamano={24} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input id="buscar-miembros" type="search" enterKeyHint="search" className={cn(INPUT, 'rounded-pill ps-12')} value={texto} placeholder={tr("Nombre o correo")} onChange={(e) => setTexto(e.target.value)} />
            </div>
            <Button variant="outline" fullWidth={false} aria-haspopup="dialog" aria-label={tr("Filtros")} title={tr("Filtros")}
              className="relative size-[52px] min-h-0 flex-none rounded-full! px-0 py-0"
              onClick={() => { setBorrador(filtros); setFiltrosAbiertos(true) }}>
              <Icono nombre="tune" tamano={24} />
              {filtrosActivos && <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full bg-blue-principal" />}
              <span className="sr-only">{filtrosActivos ? '(hay filtros aplicados)' : ''}</span>
            </Button>
          </form>
          <div role="group" aria-label={tr("Filtrar por rol")} className="-mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {opcionesRol.map((opcion) => (
              <Chip key={opcion.value} active={rol === opcion.value} onClick={() => aplicarFiltros({ ...filtros, rol: opcion.value })}>{opcion.label}</Chip>
            ))}
          </div>
          {hayFiltros && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-ayuda text-muted">{busqueda ? 'Resultados de búsqueda por «' + busqueda + '»' : 'Filtros aplicados'}</p>
              <Button size="sm" variant="ghost" onClick={limpiar}>{tr("Quitar filtros y búsqueda")}</Button>
            </div>
          )}

          <section aria-label={tr("Personas de la cuenta")} aria-busy={cargando} className="grid grid-cols-1 gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-seccion text-ink">{tr("Personas")}</h3>
              {meta && <p data-testid="total-miembros" className="text-cuerpo font-semibold text-muted" aria-label={meta.total + (meta.total === 1 ? ' persona' : ' personas')}>{meta.total}</p>}
            </div>
            {cargando && <div className="flex items-center gap-3 py-5" role="status"><Spinner /><p>{busqueda ? 'Buscando miembros…' : 'Cargando miembros…'}</p></div>}
            {error && <div className="grid gap-3"><Aviso tipo="error"><p>{error}</p></Aviso><Button variant="outline" size="sm" className="justify-self-start" onClick={() => setRecarga((n) => n + 1)}>{tr("Reintentar")}</Button></div>}
            {datos && datos.data.length === 0 && <EmptyState
              title={meta && meta.total > 0 ? 'No hay personas en esta página' : hayFiltros ? 'No hay resultados' : 'Aún no hay miembros'}
              text={hayFiltros ? 'Prueba con otra búsqueda o cambia los filtros.' : 'Puedes invitar a alguien a la cuenta.'}
              action={meta && meta.total > 0 ? <Button size="sm" variant="outline" onClick={() => setPagina(1)}>{tr("Ir a la primera página")}</Button> : undefined}
            />}
            {datos && datos.data.length > 0 && (
              <ul data-testid="lista-miembros" className="grid grid-cols-1 overflow-hidden rounded-2xl border border-surface-2 bg-surface md:grid-cols-2 md:gap-3 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent lg:grid-cols-3">
                {datos.data.map((miembro) => {
                  const nombre = nombreDe(miembro)
                  const propia = usuarioId === miembro.usuario.id
                  const detalle = miembro.estado === 'pendiente' ? 'Aún no activa su cuenta'
                    : miembro.estado === 'inactiva' && miembro.fecha_fin ? 'Baja el ' + diaMes(miembro.fecha_fin)
                      : miembro.usuario.correo
                  return (
                    <li key={miembro.membresia_id} className="min-w-0 border-b border-surface-2 last:border-b-0 md:rounded-2xl md:border md:bg-surface md:last:border-b">
                      <button type="button" onClick={() => mostrar(miembro.membresia_id)}
                        className="flex h-full min-h-[76px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-blue-100/40 md:rounded-2xl">
                        <span aria-hidden className="flex-none"><Avatar nombre={nombre} size={48} /></span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-tarjeta text-ink wrap-anywhere">{nombre}</span>
                          <LineaEstado miembro={miembro} />
                          <span className="truncate text-ayuda text-muted" title={detalle}>{detalle}</span>
                          {(miembro.es_titular || propia) && (
                            <span className="mt-1 flex flex-wrap gap-1.5">
                              {miembro.es_titular && <Badge tone="info">{tr("Titular")}</Badge>}
                              {propia && <Badge tone="info">{tr("Tú")}</Badge>}
                            </span>
                          )}
                        </span>
                        <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {meta && meta.total > 0 && <Paginador pagina={meta.page} total={meta.totalPages} cambiar={setPagina} />}
          </section>
        </div>

        <Sheet open={filtrosAbiertos} onClose={cerrarFiltros} title={tr("Filtros")} footer={
          <>
            <Button size="sm" variant="outline" onClick={limpiar}>{tr("Limpiar filtros")}</Button>
            <Button size="sm" onClick={() => aplicarFiltros(borrador)}>{tr("Aplicar filtros")}</Button>
          </>
        }>
          <OpcionesEstado value={borrador.estado} onChange={(valor) => setBorrador({ ...borrador, estado: valor })} />
          <div className="grid gap-2">
            <label htmlFor="filtro-orden" className="text-ayuda font-semibold text-ink">{tr("Ordenar por")}</label>
            <select id="filtro-orden" className={cn(INPUT, 'select-arrow min-h-12 text-ayuda')} value={borrador.orden} onChange={(e) => setBorrador({ ...borrador, orden: e.target.value as Filtros['orden'] })}>
              {Object.entries(ORDENES).map(([value, opcion]) => <option key={value} value={value}>{tr(opcion.label)}</option>)}
            </select>
          </div>
        </Sheet>
      </Marco>
    </ContextoMarco>
  )
}

/** Agregar miembro en tres pasos (Figma «Agregar»): datos personales, rol y acceso. El código llega a la persona por correo. */
function InvitarMiembro({ token, cuenta, volver, alGuardar }: { token: string; cuenta: CuentaMe; volver: () => void; alGuardar: (mensaje: string) => void }) {
  const [paso, setPaso] = useState(1)
  const [invitacion, setInvitacion] = useState(INVITACION_VACIA)
  const [errores, setErrores] = useState<Errores>({})
  const [error, setError] = useState('')
  const [invitando, setInvitando] = useState(false)
  const formulario = useRef<HTMLFormElement>(null)
  const encabezado = useRef<HTMLHeadingElement>(null)
  const primera = useRef(true)
  const roles = rolesDelTipo(cuenta.tipo)

  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    window.scrollTo(0, 0)
    encabezado.current?.focus({ preventScroll: true })
  }, [paso])
  const [adultosIds, setAdultosIds] = useState<string[]>([])
  const familiarOrganizacion = cuenta.tipo === 'organizacion' && invitacion.rol === 'familiar'
  const adultos = usePagina<AdultoNombre>(familiarOrganizacion ? `/cuentas/${cuenta.cuenta_id}/envejecientes` : null, token, 0, { filters: { estado: 'activo' } })

  const cambiar = (campo: keyof typeof INVITACION_VACIA, valor: string) => {
    setInvitacion((actual) => ({ ...actual, [campo]: valor }))
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }))
  }
  const correo = invitacion.correo.trim().toLowerCase()
  const irAtras = () => {
    if (invitando) return
    setError('')
    if (paso > 1) setPaso(paso - 1)
    else volver()
  }
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (invitando) return
    setError('')
    if (paso === 1) {
      const validos: Errores = {
        nombres: invitacion.nombres.trim() ? undefined : 'Escribe el nombre.',
        apellidos: invitacion.apellidos.trim() ? undefined : 'Escribe el apellido.',
        correo: correoValido(correo) ? undefined : 'Escribe un correo válido, por ejemplo nombre@correo.com.',
        cedula: /^\d{11}$/.test(invitacion.cedula) ? undefined : 'La cédula debe tener exactamente 11 dígitos.',
      }
      setErrores(validos)
      const invalido = Object.keys(validos).find((campo) => validos[campo])
      if (invalido) formulario.current?.querySelector<HTMLElement>('#invitar-' + invalido)?.focus()
      else setPaso(2)
      return
    }
    if (paso === 2) {
      if (!invitacion.rol) {
        setErrores({ rol: 'Elige el rol que tendrá en la cuenta.' })
        formulario.current?.querySelector<HTMLElement>('input[name="rol"]')?.focus()
      } else if (familiarOrganizacion && !adultosIds.length) {
        setErrores({ adultos: 'Selecciona al menos un adulto para esta persona familiar.' })
        formulario.current?.querySelector<HTMLElement>('#invitar-adultos')?.focus()
      } else setPaso(3)
      return
    }
    if (!invitacion.rol) return
    setInvitando(true)
    try {
      const creado = await invitarMiembro(token, cuenta.cuenta_id, {
        correo, cedula: invitacion.cedula, nombres: invitacion.nombres.trim(), apellidos: invitacion.apellidos.trim(), rol: invitacion.rol,
        ...(familiarOrganizacion && { adultos_ids: adultosIds }),
      })
      alGuardar('Invitación enviada a ' + correo + '. ' + (creado.usuario_existente
        ? 'Verá la invitación al iniciar sesión.'
        : 'Recibirá un código por correo para activar su cuenta.'))
    } catch (issue) {
      setError(mensajeDeError(issue, 'invitar'))
    } finally {
      setInvitando(false)
    }
  }

  return (
    <Marco titulo={tr("Agregar miembro")} volver={irAtras}>
      <section className="grid w-full max-w-3xl grid-cols-1 gap-5" aria-label={tr("Agregar miembro")}>
        <div className="grid grid-cols-1 gap-2">
          <p className="text-ayuda text-muted wrap-anywhere" aria-live="polite">{tr("Paso ")}{paso}{tr(" de 3 · ")}{PASOS[paso - 1]}</p>
          <StepBar step={paso} total={3} />
        </div>
        <form ref={formulario} className="grid grid-cols-1 gap-5" onSubmit={(e) => void enviar(e)} noValidate>
          {paso === 1 && <>
            <h2 ref={encabezado} tabIndex={-1} className="text-seccion text-ink outline-none">{tr("Datos de la persona")}</h2>
            <div className="grid grid-cols-1 items-start gap-x-5 gap-y-5 md:grid-cols-2">
            <TextField id="invitar-nombres" label={tr("Nombre")} required maxLength={100} autoComplete="off" placeholder={tr("Ej.: Laura")} value={invitacion.nombres} error={errores.nombres} onChange={(e) => cambiar('nombres', e.target.value)} />
            <TextField id="invitar-apellidos" label={tr("Apellido")} required maxLength={100} autoComplete="off" placeholder={tr("Ej.: Núñez")} value={invitacion.apellidos} error={errores.apellidos} onChange={(e) => cambiar('apellidos', e.target.value)} />
            <TextField id="invitar-correo" label={tr("Correo electrónico")} required type="email" maxLength={254} autoComplete="off" placeholder={tr("nombre@correo.com")} value={invitacion.correo} error={errores.correo} hint={tr("Puedes invitar a un correo que ya usa CuidaRed. Verá la invitación al iniciar sesión.")} onChange={(e) => cambiar('correo', e.target.value)} />
            <TextField id="invitar-cedula" label={tr("Cédula")} required inputMode="numeric" autoComplete="off" placeholder="00000000000" value={invitacion.cedula} error={errores.cedula} hint={tr("11 dígitos, sin guiones. Si la persona ya tiene perfil, debe coincidir con el registro.")} onChange={(e) => cambiar('cedula', e.target.value.replace(/\D/g, '').slice(0, 11))} />
            </div>
          </>}
          {paso === 2 && <>
            <h2 ref={encabezado} tabIndex={-1} className="text-seccion text-ink outline-none">{tr("¿Qué rol tendrá?")}</h2>
            <TarjetasRol id="invitar-rol" name="rol" label={tr("Rol en la cuenta")} roles={roles} value={invitacion.rol} error={errores.rol} onChange={(rol) => cambiar('rol', rol)} />
            {familiarOrganizacion && <fieldset id="invitar-adultos" tabIndex={-1} className="grid gap-3 rounded-md border border-line-soft p-4">
              <legend className="px-1 font-semibold"><Texto>Adultos autorizados para este familiar</Texto></legend>
              <p className="text-sm text-muted"><Texto>El acceso se activa cuando acepte la invitación. Solo podrá consultar a estas personas y registrar sus necesidades o solicitar una visita.</Texto></p>
              <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'No hay adultos activos disponibles.' : undefined} />
              {adultos.datos?.data.map(adulto => <Checkbox key={adulto.envejeciente_id} label={`${adulto.nombres} ${adulto.apellidos}`} checked={adultosIds.includes(adulto.envejeciente_id)} onChange={e => {
                setAdultosIds(ids => e.target.checked ? [...ids, adulto.envejeciente_id].slice(0, 50) : ids.filter(id => id !== adulto.envejeciente_id)); setErrores(actual => ({ ...actual, adultos: undefined }))
              }} />)}
              {adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}
              {errores.adultos && <p role="alert" className="text-sm text-danger">{tr(errores.adultos)}</p>}
            </fieldset>}

          </>}
          {paso === 3 && invitacion.rol && <>
            <h2 ref={encabezado} tabIndex={-1} className="text-seccion text-ink outline-none">{tr("¿Cómo obtendrá su contraseña?")}</h2><p className="text-ayuda text-muted">{tr('Puedes invitar a un correo que ya usa CuidaRed. Verá la invitación al iniciar sesión.')}</p>
            <div className="flex items-start gap-3 rounded-xl border-2 border-blue-principal bg-blue-100 px-4 py-3">
              <Icono nombre="check_circle" tamano={24} className="mt-0.5 flex-none text-blue-principal" />
              <p className="grid gap-0.5">
                <span className="text-cuerpo font-bold text-ink">{tr("Enviar invitación (recomendado)")}</span>
                <span className="text-ayuda text-muted">{tr("Recibe un código de activación y elige su propia contraseña. Así solo la persona la conoce.")}</span>
              </p>
            </div>
            <section aria-label={tr("Resumen de la invitación")} className="grid grid-cols-1 gap-3">
              <TituloBloque>{tr("Resumen")}</TituloBloque>
              <Panel className="py-0">
                <FilaDato icono="person" etiqueta={tr("Persona")} valor={invitacion.nombres.trim() + ' ' + invitacion.apellidos.trim()} />
                <FilaDato icono="mail" etiqueta={tr("Correo electrónico")} valor={correo} />
                <FilaDato icono="badge" etiqueta={tr("Rol")} valor={ROL_TEXTO[invitacion.rol]} />
              </Panel>
            </section>
            <Aviso tipo="info">
              {tr("Si ya tiene perfil, verá la invitación al iniciar sesión. Si es una persona nueva, recibirá un código por correo para activar su acceso. Su cuenta queda como Invitado hasta que la active.")}</Aviso>
            {error && <Aviso tipo="error">{error}</Aviso>}
          </>}
          <Button type="submit" size="sm" loading={invitando} className="w-full md:w-auto md:justify-self-end">{paso < 3 ? 'Continuar' : 'Agregar miembro'}</Button>
        </form>
      </section>
    </Marco>
  )
}

function PerfilMiembro({ token, cuenta, usuarioId, membresiaId, volver, alGuardar, solicitarEliminacion }: {
  token: string; cuenta: CuentaMe; usuarioId: string; membresiaId: string; volver: () => void; alGuardar: (mensaje: string) => void; solicitarEliminacion?: () => void
}) {
  const [resultado, setResultado] = useState<{ intento: number; miembro?: Miembro; error?: string }>()
  const [intento, setIntento] = useState(0)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [pantallaRol, setPantallaRol] = useState(false)
  const [hoja, setHoja] = useState(false)
  const [rolNuevo, setRolNuevo] = useState<RolCuenta | ''>('')
  const [errorAccion, setErrorAccion] = useState('')
  const [errorRol, setErrorRol] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const miembro = resultado?.intento === intento ? resultado.miembro : undefined
  const error = resultado?.intento === intento ? resultado.error : undefined
  const nombre = miembro ? nombreDe(miembro) : ''
  const editable = miembro && miembro.usuario.id !== usuarioId && !miembro.es_titular

  useEffect(() => {
    let vigente = true
    if (!/^[1-9]\d{0,18}$/.test(membresiaId)) return
    void obtenerMiembro(token, cuenta.cuenta_id, membresiaId).then(
      (datos) => { if (vigente) setResultado({ intento, miembro: datos }) },
      (issue) => { if (vigente) setResultado({ intento, error: mensajeDeError(issue) }) },
    )
    return () => { vigente = false }
  }, [token, cuenta.cuenta_id, membresiaId, intento])

  const cerrarHoja = useCallback(() => setHoja(false), [])
  const cerrarAccion = useCallback(() => {
    if (!trabajando) setAccion(null)
  }, [trabajando])
  const abrirAccion = (siguiente: Accion) => {
    setErrorAccion('')
    setErrorRol('')
    setRolNuevo('')
    setHoja(false)
    if (siguiente === 'rol') setPantallaRol(true)
    else setAccion(siguiente)
  }
  const cerrarRol = () => {
    if (trabajando) return
    setPantallaRol(false)
    setErrorAccion('')
    setErrorRol('')
  }
  const confirmar = async (evento?: FormEvent) => {
    evento?.preventDefault()
    const activa = pantallaRol ? 'rol' : accion
    if (!miembro || !editable || !activa || trabajando) return
    if (activa === 'rol' && !rolNuevo) {
      setErrorRol('Elige el nuevo rol.')
      return
    }
    setTrabajando(true)
    setErrorAccion('')
    try {
      if (activa === 'rol' && rolNuevo) {
        await cambiarRolMiembro(token, cuenta.cuenta_id, miembro.membresia_id, rolNuevo)
        alGuardar('Se cambió el rol de ' + nombre + ' a ' + ROL_TEXTO[rolNuevo] + '.')
      } else if (activa === 'desactivar') {
        await desactivarMiembro(token, cuenta.cuenta_id, miembro.membresia_id)
        alGuardar(miembro.estado === 'pendiente' ? 'Se canceló la invitación a ' + nombre + '.' : nombre + ' ya no tiene acceso a la cuenta.')
      } else if (activa === 'reactivar') {
        await reactivarMiembro(token, cuenta.cuenta_id, miembro.membresia_id)
        alGuardar(nombre + ' volvió a tener acceso a la cuenta.')
      } else if (activa === 'reenviar') {
        const { resultado } = await reenviarInvitacion(token, cuenta.cuenta_id, miembro.membresia_id)
        alGuardar(resultado === 'enviada'
          ? 'Se reenvió el código de invitación a ' + nombre + '.'
          : nombre + ' puede iniciar sesión y aceptar la invitación en Mi cuenta.')
      }
    } catch (issue) {
      setErrorAccion(mensajeDeError(issue, activa === 'reenviar' ? 'invitar' : undefined))
    } finally {
      setTrabajando(false)
    }
  }

  const pendiente = miembro?.estado === 'pendiente'
  const idValido = /^[1-9]\d{0,18}$/.test(membresiaId)
  const errorVisible = idValido ? error : 'Esta dirección de miembro no es válida.'
  const alVolver = () => { if (!trabajando) volver() }

  if (miembro && pantallaRol) {
    return (
      <Marco titulo={tr("Cambiar rol")} volver={cerrarRol}>
        <form className="grid w-full max-w-3xl grid-cols-1 gap-5" onSubmit={(e) => void confirmar(e)} noValidate>
          <div className="grid gap-1">
            <h2 className="text-seccion text-ink wrap-anywhere">{nombre}</h2>
            <p className="text-ayuda text-muted">{tr("Rol actual: ")}{ROL_TEXTO[miembro.rol]}</p>
          </div>
          <TarjetasRol name="rol-nuevo" label={tr("Nuevo rol")} roles={rolesDelTipo(cuenta.tipo)} value={rolNuevo} actual={miembro.rol} disabled={trabajando}
            error={errorRol} onChange={(rol) => { setRolNuevo(rol); setErrorRol(''); setErrorAccion('') }} />
          <Aviso tipo="info">{tr("Sus asignaciones se revisan según el nuevo rol. El historial se conserva.")}</Aviso>
          {errorAccion && <Aviso tipo="error">{errorAccion}</Aviso>}
          <div className="flex gap-3 md:justify-end">
            <Button type="submit" size="sm" fullWidth={false} className="min-w-0 flex-1 md:flex-none" loading={trabajando}>{tr("Guardar rol")}</Button>
            <Button variant="outline" size="sm" fullWidth={false} className="min-w-0 flex-1 md:flex-none" disabled={trabajando} onClick={cerrarRol}>{tr("Cancelar")}</Button>
          </div>
        </form>
      </Marco>
    )
  }

  const titulos: Record<Exclude<Accion, 'rol'>, string> = { reactivar: 'Reactivar miembro', reenviar: 'Reenviar invitación', desactivar: pendiente ? 'Cancelar invitación' : 'Desactivar miembro' }
  const textoConfirmar: Record<Exclude<Accion, 'rol'>, string> = { reactivar: 'Reactivar', reenviar: 'Reenviar código', desactivar: pendiente ? 'Cancelar invitación' : 'Desactivar' }

  return (
    <Marco titulo={tr("Miembro")} volver={alVolver}>
      {errorVisible && <div className="grid gap-3"><Aviso tipo="error"><p>{errorVisible}</p></Aviso>{idValido && <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setIntento((n) => n + 1)}>{tr("Reintentar")}</Button>}</div>}
      {!miembro && !errorVisible && <div className="flex items-center gap-3 py-5" role="status"><Spinner /><p>{tr("Cargando perfil…")}</p></div>}
      {miembro && (
        <article className="grid min-w-0 max-w-4xl grid-cols-1 gap-5">
          <header className="flex items-start gap-4">
            <span aria-hidden className="flex-none"><Avatar nombre={nombre} size={72} /></span>
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
              <h2 className="text-seccion text-ink wrap-anywhere">{nombre}</h2>
              <p className="text-ayuda text-muted wrap-anywhere">{miembro.usuario.correo}</p>
              <LineaEstado miembro={miembro} />
              {(miembro.es_titular || miembro.usuario.id === usuarioId) && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {miembro.es_titular && <Badge tone="info">{tr("Titular")}</Badge>}
                  {miembro.usuario.id === usuarioId && <Badge tone="info">{tr("Tú")}</Badge>}
                </div>
              )}
            </div>
          </header>

          {editable && (
            <div className="flex flex-wrap items-stretch gap-3" role="group" aria-label={tr("Acciones del miembro")}>
              {miembro.estado === 'activa' && <Button size="sm" fullWidth={false} className="min-w-0 flex-1 md:flex-none" onClick={() => abrirAccion('rol')}>{tr("Cambiar rol")}</Button>}
              {pendiente && <Button size="sm" fullWidth={false} className="min-w-0 flex-1 md:flex-none" onClick={() => abrirAccion('reenviar')}>{tr("Reenviar invitación")}</Button>}
              {miembro.estado === 'inactiva' && <Button size="sm" fullWidth={false} className="min-w-0 flex-1 md:flex-none" onClick={() => abrirAccion('reactivar')}>{tr("Reactivar miembro")}</Button>}
              {miembro.estado === 'inactiva' && solicitarEliminacion && <Button size="sm" variant="outline" onClick={solicitarEliminacion}>{tr("Solicitar eliminación a soporte")}</Button>}
              {miembro.estado !== 'inactiva' && (
                <Button variant="outline" size="sm" aria-label={tr("Más acciones")} aria-haspopup="dialog" fullWidth={false} className="size-12 flex-none px-0" onClick={() => setHoja(true)}>
                  <Icono nombre="more_vert" tamano={24} /><span className="sr-only">{tr("Más acciones")}</span>
                </Button>
              )}
            </div>
          )}
          {miembro.es_titular && <Aviso tipo="info">{tr("Para cambiar el acceso de la persona titular, primero transfiere la titularidad de la cuenta.")}</Aviso>}

          <section aria-label={tr("Información")} className="grid grid-cols-1 gap-3">
            <TituloBloque>{tr("Información")}</TituloBloque>
            <Panel className="py-0 md:grid md:grid-cols-2 md:divide-y-0 md:gap-x-8">
              <FilaDato icono="call" etiqueta={tr("Teléfono")} valor={miembro.usuario.telefono || 'Sin teléfono registrado'} />
              <FilaDato icono="calendar_month" etiqueta={tr("Miembro desde")} valor={fechaLarga(miembro.fecha_inicio)} />
              {miembro.estado === 'inactiva' && miembro.fecha_fin && <FilaDato icono="calendar_month" etiqueta={tr("Sin acceso desde")} valor={fechaLarga(miembro.fecha_fin)} />}
              {miembro.cuidador?.tipo_cuidado && <FilaDato icono="volunteer_activism" tono="verde" etiqueta={tr("Tipo de cuidado")} valor={miembro.cuidador.tipo_cuidado} />}
            </Panel>
          </section>
        </article>
      )}

      <Sheet open={hoja} onClose={cerrarHoja} title={tr("Más acciones")}>
        {miembro?.estado === 'activa' && (
          <section aria-label={tr("Gestionar miembro")} className="grid grid-cols-1 gap-2">
            <h3 className="text-ayuda font-semibold text-muted">{tr("Gestionar miembro")}</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => abrirAccion('rol')} className="flex min-h-24 w-24 min-w-0 flex-col items-center gap-2 rounded-xl p-1 text-center hover:bg-blue-100/50">
                <span aria-hidden className="grid size-[52px] flex-none place-items-center rounded-md bg-blue-100 text-blue-principal"><Icono nombre="badge" tamano={26} /></span>
                <span className="text-ayuda font-semibold text-ink wrap-anywhere">{tr("Cambiar rol")}</span>
              </button>
            </div>
          </section>
        )}
        <Button variant="danger-soft" size="sm" fullWidth onClick={() => abrirAccion('desactivar')}>{pendiente ? 'Cancelar invitación' : 'Desactivar miembro'}</Button>
      </Sheet>

      {miembro && accion && accion !== 'rol' && (
        <Confirmacion titulo={titulos[accion]} alCerrar={cerrarAccion} acciones={
          <>
            <Button size="sm" variant={accion === 'desactivar' ? 'danger-soft' : 'primary'} loading={trabajando} onClick={() => void confirmar()}>{textoConfirmar[accion]}</Button>
            <Button size="sm" variant="outline" disabled={trabajando} onClick={cerrarAccion}>{accion === 'reenviar' || pendiente ? 'Volver' : 'Cancelar'}</Button>
          </>
        }>
          {accion === 'desactivar' && (pendiente
            ? <>
              <p className="text-cuerpo text-ink">{nombre}{tr(" no podrá activar su cuenta con el código que le enviaste.")}</p>
              <p className="text-ayuda text-muted">{tr("Se cancelará la invitación enviada a ")}{miembro.usuario.correo}{tr(". Si cambias de opinión, puedes volver a invitar a esta persona.")}</p>
            </>
            : <>
              <p className="text-cuerpo text-ink">{nombre}{tr(" perderá el acceso a ")}{cuenta.nombre}.</p>
              <p className="text-ayuda text-muted">{tr("Su historial (membresía, visitas, necesidades, auditoría) se conserva. Puedes reactivarlo cuando quieras.")}</p>
            </>)}
          {accion === 'reactivar' && <p className="text-cuerpo text-ink">{nombre}{tr(" volverá a tener acceso a ")}{cuenta.nombre}{tr(" como ")}{ROL_TEXTO[miembro.rol]}.</p>}
          {accion === 'reenviar' && <p className="text-cuerpo text-ink">{tr("Si el perfil todavía está por activar, se enviará un código nuevo a ")}{miembro.usuario.correo}.</p>}
          {errorAccion && <Aviso tipo="error">{errorAccion}</Aviso>}
        </Confirmacion>
      )}
    </Marco>
  )
}
