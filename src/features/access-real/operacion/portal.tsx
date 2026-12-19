import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * portal.tsx — Navegación operativa por cuenta, con autorización consultada al servidor.
 * El marco (barras, menú, ayuda flotante, notificaciones y conexión) vive en ./marco; aquí se decide qué pantalla
 * es principal (barra superior + barra inferior + ayuda) y cuál secundaria (volver + título).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { cn } from '@/lib/cn'
import { useCallback,useEffect,useRef,useState,type ReactNode } from 'react'
import { useLocation,useNavigate,useParams } from 'react-router-dom'
import { logout,type CuentaMe } from '../client'
import { datosCuentaAparte,puedeConsultarSuscripcion,recibeAvisosDeAlertas,ROL_TEXTO } from '../cuentas-datos'
import { EVENTO_CAMBIO_CUENTA } from '../eventos-cuenta'
import { MiembrosEnPanel } from '../miembros'
import { PantallaSoporte as SoporteOrganizacion } from '../soporte'
import { Agenda } from './agenda-cuidados'
import { Alertas } from './alertas'
import { AuditoriaCuenta } from './auditoria'
import type { ColaOperaciones } from './cola-operaciones'
import { Estado,idRuta,useConexionReal,useDatos,usePagina } from './controles'
import type { PendientesCuidados } from './cuidados-modelo'
import { Envejecientes } from './envejecientes'
import { GestionCuenta } from './gestion-cuenta'
import { Inicio } from './inicio'
import { AyudaFlotante } from './marco/ayuda'
import { BarraSecundaria,BarraSuperior,CabeceraEscritorio,EnlaceVolver,type DatosCabecera } from './marco/barras'
import { PantallaConexion } from './marco/conexion'
import { BarraInferior,HojaMas,MenuLateral } from './marco/menu'
import { esPantallaMarco,idsPestanas,mas,PANTALLAS_MARCO,repartirModulos,secciones } from './marco/modulos'
import { PantallaNotificaciones } from './marco/notificaciones'
import { ContextoPantallaSecundaria,ContextoTituloEnBarra,type PantallaSecundaria } from './marco/pantalla-secundaria'
import { PantallaAccesibilidad,PantallaAprende,PantallaIdioma,PantallaInstalar,PantallaPreguntas,PantallaSoporte,PantallaTema } from './marco/pantallas-ayuda'
import { Necesidades } from './necesidades'
import { Reportes } from './reportes'
import { ResumenCasos } from './resumen-casos'
import { SolicitudesVisita } from './solicitudes-visita'
import { SuscripcionCuenta } from './suscripcion'
import { Visitas } from './visitas'
import { VisitasFamiliar } from './visitas-familiar'

/** Contexto cada 30 s; panel cada dos minutos o al volver tras 30 s. */
const CADA_CONTEXTO = 30_000
const CADA_PANEL = 120_000
const PANEL_AL_VOLVER = 30_000
export function Portal({ token, usuarioId, nombreUsuario = '', cola, invitaciones }: { token: string; usuarioId: string; nombreUsuario?: string; cola: ColaOperaciones; invitaciones?: ReactNode }) {
  const { cuentaId, seccion = 'cuenta' } = useParams()
  const { key: navegacion, search } = useLocation()
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  const [revisionPendientes, setRevisionPendientes] = useState(0)
  // El límite del servidor es por IP (120 por minuto), compartido por quienes trabajan en la misma red: el panel se
  // refresca con menos frecuencia que el contexto (ver CADA_PANEL).
  const [revisionPanel, setRevisionPanel] = useState(0)
  // Clave de la ubicación en la que se abrió la hoja «Más»: al navegar (también con Atrás del navegador o de Android) se cierra.
  const [masLocal, setMasLocal] = useState<string | null>(null)
  if (masLocal !== null && masLocal !== navegacion) setMasLocal(null)
  // Subvista de un módulo (detalle o formulario) que pide Barra secundaria: ver marco/pantalla-secundaria.tsx.
  const [subvista, fijarSubvista] = useState<PantallaSecundaria | null>(null)
  const actualizarContexto = useCallback(() => setRevision((n) => n + 1), [])
  const actualizarTodo = useCallback(() => {
    setRevision((n) => n + 1)
    setRevisionPanel((n) => n + 1)
  }, [])
  const enLinea = useConexionReal()
  const contenido = useRef<HTMLElement>(null)
  const masRef = useRef<HTMLButtonElement>(null)
  const base = cuentaId && /^[1-9][0-9]{0,18}$/.test(cuentaId) ? `/cuentas/${idRuta(cuentaId)}` : null
  const raiz = `/operacion/${idRuta(cuentaId ?? '')}`
  const contexto = useDatos<CuentaMe>(base ? `${base}/contexto` : null, token, revision)
  useEffect(() => {
    let ultimo = 0
    let ultimoPanel = Date.now()
    const refrescar = (alVolver: boolean) => {
      if (document.visibilityState !== 'visible') return
      const ahora = Date.now()
      // `focus` y `visibilitychange` llegan juntos al volver a la app: una sola consulta.
      if (alVolver && ahora - ultimo < 2_000) return
      ultimo = ahora
      setRevision((n) => n + 1)
      // Margen de 1 s: el intervalo no es exacto y el panel no debe saltarse una vuelta.
      if (ahora - ultimoPanel >= (alVolver ? PANEL_AL_VOLVER : CADA_PANEL - 1_000)) {
        ultimoPanel = ahora
        setRevisionPanel((n) => n + 1)
      }
    }
    const periodico = () => refrescar(false)
    const alVolver = () => refrescar(true)
    const timer = window.setInterval(periodico, CADA_CONTEXTO)
    window.addEventListener('focus', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', alVolver)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [])
  const seccionAnterior = useRef(seccion)
  useEffect(() => {
    window.scrollTo(0, 0)
    // La hoja «Más» (ruta /mas) toma el foco al abrir y lo devuelve al botón Más al cerrar.
    const deLaHoja = seccion === 'mas' || seccionAnterior.current === 'mas'
    seccionAnterior.current = seccion
    if (!deLaHoja) contenido.current?.focus({ preventScroll: true })
  }, [cuentaId, seccion])
  const cuenta = contexto.datos
  useEffect(() => {
    const refrescar = (event: Event) => { if ((event as CustomEvent<{ cuentaId: string }>).detail?.cuentaId === cuentaId) setRevisionPendientes(n => n + 1) }
    window.addEventListener(EVENTO_CAMBIO_CUENTA, refrescar)
    return () => window.removeEventListener(EVENTO_CAMBIO_CUENTA, refrescar)
  }, [cuentaId])
  const mostrarCuidados = !!cuenta?.acceso_operativo && cuenta.permisos.includes('agenda:ver')
  const cuidados = useDatos<PendientesCuidados>(base && mostrarCuidados ? `${base}/cuidados/pendientes` : null, token, revision + revisionPendientes)
  const visible = secciones.filter((modulo) =>
    (!modulo.soloOrganizacion || cuenta?.tipo === 'organizacion') &&
    (!modulo.permiso || (cuenta?.acceso_operativo === true && cuenta.permisos.includes(modulo.permiso))))
  // La campana solo se muestra a quien recibe avisos de alertas (ver `recibeAvisosDeAlertas`); el resto tendría un contador siempre en cero.
  const recibeAvisos = !!cuenta && recibeAvisosDeAlertas(cuenta) && visible.some((modulo) => modulo.id === 'alertas')
  const avisosAnteriores = seccion === 'alertas' && new URLSearchParams(search).get('bandeja') === 'avisos' && recibeAvisos
  const pantalla = avisosAnteriores ? 'notificaciones' : esPantallaMarco(seccion) && (seccion !== 'notificaciones' || recibeAvisos) ? seccion : undefined
  const actual: { id: string; titulo: string } | undefined = pantalla ? { id: pantalla, titulo: PANTALLAS_MARCO[pantalla] }
    : [...visible, mas].find((modulo) => modulo.id === seccion)
  const suscripcion = seccion === 'suscripcion' && puedeConsultarSuscripcion(cuenta)
  // «Datos de cuenta»: pantalla secundaria (como la suscripción) para quien tiene panel de gestión pero no puede abrir Configuración.
  const datosCuenta = seccion === 'datos-cuenta' && !!cuenta && datosCuentaAparte(cuenta)
  const mostrarAvisos = recibeAvisos && actual?.id !== 'miembros'
  const avisos = usePagina<unknown>(base && mostrarAvisos ? `${base}/notificaciones-alerta` : null, token, revision + revisionPendientes,
    { limit: 1, filters: { estado: 'no_leida' } })
  const pendientes = avisos.datos?.meta.total ?? 0
  const props = cuenta && base ? { base, token, cuenta, usuarioId } : undefined

  // Pantallas principales: pestañas de la barra inferior (y «Más»). El resto es secundaria: volver + título.
  const { pestanas, adicionales } = cuenta ? repartirModulos(cuenta.rol, visible) : { pestanas: [], adicionales: [] }
  const idsPrincipales = cuenta ? idsPestanas(cuenta.rol) : ['cuenta']
  const principal = !subvista && !pantalla && !suscripcion && (seccion === 'mas' || (!!actual && idsPrincipales.includes(actual.id)))
  const vista = actual?.id === 'mas' ? 'cuenta' : actual?.id
  const masAbierto = !!cuenta && (seccion === 'mas' || masLocal === navegacion)
  const cerrarMas = useCallback(() => {
    setMasLocal(null)
    if (seccion === 'mas') navigate(`${raiz}/cuenta`, { replace: true })
    requestAnimationFrame(() => masRef.current?.focus())
  }, [navigate, raiz, seccion])

  const nombreCuenta = cuenta?.nombre ?? 'Cuenta de CuidaRed'
  const titulo = principal ? nombreCuenta
    : subvista ? subvista.titulo
    : suscripcion ? 'Suscripción y pagos'
    : datosCuenta ? 'Datos de la cuenta'
      : actual?.id === 'configuracion' && cuenta?.tipo === 'organizacion' ? 'Configurar organización'
        : actual?.titulo ?? 'Cuenta de CuidaRed'
  // Pantalla principal: la barra muestra la cuenta y, debajo, la persona con su rol («Edgardo Santos · Administrador»).
  const subtitulo = principal && cuenta ? [nombreUsuario.trim(), tr(ROL_TEXTO[cuenta.rol])].filter(Boolean).join(' · ') : undefined
  const cuidadosPendientes = cuidados.datos?.total ?? 0
  const datosCabecera: DatosCabecera = { raiz, enLinea, mostrarAvisos, pendientes, nombreUsuario, mostrarCuidados, cuidadosPendientes }
  // En el panel de gestión la suscripción y los datos de la cuenta ya no están en Inicio: se llega por «Más» (móvil) y el menú lateral.
  const conSuscripcion = puedeConsultarSuscripcion(cuenta) && !adicionales.some((modulo) => modulo.id === 'suscripcion')
  const conDatosCuenta = !!cuenta && datosCuentaAparte(cuenta)
  // «Plan y pago» es un acceso permanente (menú lateral y hoja «Más»), también en una cuenta sin acceso operativo o con el plan
  // vencido, donde Inicio es el único módulo y, sin esto, la suscripción solo se alcanzaría por el aviso de Inicio.
  const hayMas = adicionales.length > 0 || seccion === 'mas' || conSuscripcion || conDatosCuenta
  const barraInferior = cuenta && principal ? <BarraInferior raiz={raiz} pestanas={pestanas} hayMas={hayMas}
    masActivo={adicionales.some((modulo) => modulo.id === seccion)} masAbierto={masAbierto} alAbrirMas={() => setMasLocal(navegacion)} masRef={masRef} /> : null
  const complementos = cuenta && principal && <>
    {tr(barraInferior)}
    <HojaMas abierta={masAbierto} cerrar={cerrarMas} raiz={raiz} modulos={adicionales.length ? adicionales : visible.filter((modulo) => modulo.id !== 'cuenta')}
      conSuscripcion={conSuscripcion} conDatosCuenta={conDatosCuenta} alElegir={() => setMasLocal(null)}
      rol={cuenta.rol} esOrganizacion={cuenta.tipo === 'organizacion'} alCerrarSesion={() => { void logout({ access_token: token }) }} />
  </>

  // En las pantallas secundarias la barra ya muestra el título: los módulos dejan su encabezado solo para lectores (TituloPantalla).
  return <ContextoPantallaSecundaria value={fijarSubvista}><ContextoTituloEnBarra value={!principal}><div className={cn('min-h-dvh bg-bg', cuenta && 'md:grid md:grid-cols-[80px_minmax(0,1fr)] lg:grid-cols-[var(--sidebar-w)_minmax(0,1fr)]')}>
    <a href="#contenido-operativo" className="sr-only z-50 rounded-md bg-surface p-3 text-navy focus:not-sr-only focus:fixed focus:left-2 focus:top-2"><Texto>{"Saltar al contenido"}</Texto></a>
    {cuenta && <MenuLateral raiz={raiz} cuenta={cuenta} modulos={visible} nombreUsuario={nombreUsuario} conSuscripcion={puedeConsultarSuscripcion(cuenta)} conDatosCuenta={conDatosCuenta} />}
    <div className={cn('min-w-0', principal ? 'pb-[calc(var(--bottomnav-h)+var(--safe-bottom)+88px)] md:pb-24' : 'pb-[calc(var(--safe-bottom)+96px)] md:pb-24')}>
      {principal ? <BarraSuperior titulo={tr(titulo)} subtitulo={subtitulo} {...datosCabecera} /> : <BarraSecundaria titulo={tr(titulo)} destino={subvista?.ruta ?? `${raiz}/cuenta`} historial={!!pantalla && !subvista} accion={subvista?.accion} etiquetaVolver={subvista?.etiquetaVolver} />}
      <CabeceraEscritorio titulo={tr(titulo)} subtitulo={subtitulo} {...datosCabecera}
        volver={principal ? undefined : <EnlaceVolver destino={subvista?.ruta ?? `${raiz}/${pantalla === 'preguntas' ? 'aprende' : 'cuenta'}`} historial={!!pantalla && pantalla !== 'preguntas' && !subvista} accion={subvista?.accion} etiqueta={subvista?.etiquetaVolver} />} />
      <main ref={contenido} id="contenido-operativo" tabIndex={-1} className="mx-auto grid w-full max-w-[calc(var(--content-max)+var(--gutter)*2)] gap-5 px-[var(--gutter)] py-5 focus:outline-none sm:py-6">
        {!base ? <p role="alert"><Texto>{"No se encontró la cuenta."}</Texto></p> : !cuenta && <Estado consulta={contexto} />}
        {props && <div key={props.cuenta.cuenta_id} className="grid min-w-0 grid-cols-1 gap-5">

          {!actual && !suscripcion && !datosCuenta && <p role="alert" className="rounded-md border border-line-soft bg-surface p-4"><Texto>{"No tienes acceso a este módulo de la cuenta."}</Texto></p>}
          {vista === 'cuenta' && <>{invitaciones}<Inicio {...props} cuidadosPendientes={mostrarCuidados ? cuidadosPendientes : 0} raiz={raiz} visible={visible} nombreUsuario={nombreUsuario} revision={revisionPanel} actualizar={actualizarTodo} /></>}
          {vista === 'miembros' && <MiembrosEnPanel token={token} cuenta={props.cuenta} usuarioId={usuarioId} volver={`${raiz}/cuenta`} />}
          {vista === 'configuracion' && <GestionCuenta {...props} vista="configuracion" actualizar={() => setRevision((n) => n + 1)} />}
          {vista === 'envejecientes' && <Envejecientes {...props} cola={cola} />}
          {vista === 'visitas' && (props.cuenta.rol === 'familiar' && props.cuenta.tipo === 'organizacion' ? <VisitasFamiliar {...props} /> : <Visitas {...props} cola={cola} />)}
          {vista === 'agenda' && <Agenda {...props} cola={cola} />}
          {vista === 'necesidades' && <Necesidades {...props} cola={cola} />}
          {vista === 'alertas' && <Alertas key={navegacion} {...props} alLeerAviso={() => setRevision((n) => n + 1)} />}
          {vista === 'resumen' && <ResumenCasos {...props} />}
          {vista === 'reportes' && <Reportes {...props} />}
          {vista === 'solicitudes-visita' && <SolicitudesVisita {...props} />}
          {vista === 'auditoria' && <AuditoriaCuenta {...props} />}
          {datosCuenta && <GestionCuenta {...props} vista="datos" actualizar={() => setRevision((n) => n + 1)} />}
          {suscripcion && <SuscripcionCuenta {...props} actualizarContexto={actualizarContexto} />}
          {pantalla === 'notificaciones' && <PantallaNotificaciones base={props.base} token={token} raiz={raiz} revision={revision} alCambiar={() => setRevision((n) => n + 1)} />}
          {pantalla === 'conexion' && <PantallaConexion cola={cola} cuentaId={props.cuenta.cuenta_id} enLinea={enLinea} />}
          {pantalla === 'aprende' && <PantallaAprende />}
          {pantalla === 'preguntas' && <PantallaPreguntas />}
          {pantalla === 'idioma' && <PantallaIdioma />}
          {pantalla === 'tema' && <PantallaTema />}
          {pantalla === 'accesibilidad' && <PantallaAccesibilidad />}
          {pantalla === 'instalar' && <PantallaInstalar />}
          {pantalla === 'soporte' && (props.cuenta.tipo === 'organizacion' && props.cuenta.rol === 'administrador'
            ? <SoporteOrganizacion token={token} cuenta={props.cuenta} />
            : <PantallaSoporte cuenta={props.cuenta.nombre} volver={() => navigate(`${raiz}/cuenta`)} />)}
        </div>}
      </main>
    </div>
    {cuenta && <AyudaFlotante key={`${usuarioId}:${cuenta.cuenta_id}:${cuenta.rol}:${cuenta.permisos.join('|')}`} raiz={raiz} asistente={{ cuenta, token }} sinBarraInferior={!principal} />}
    {tr(complementos)}
  </div></ContextoTituloEnBarra></ContextoPantallaSecundaria>
}
