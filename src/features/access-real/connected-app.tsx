import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * connected-app.tsx — Rutas del acceso conectado (Supabase Auth + API Express), sin datos del simulador.
 * Módulo: access-real (ID01 · ID02: contexto de cuenta y rol activo CR-175, autorregistro, invitaciones y miembros).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 * Rutas: /inicio (acceso o entrada al portal), /registro (activar invitación), /recuperar, /restablecer, /cuenta (perfil, invitaciones, cuentas y
 * resumen), /cuenta/miembros (solo con `usuarios:gestionar`), /crear-cuenta, /registro-familia y /registro-organizacion
 * (autorregistro del titular).
 *
 * Consultas periódicas: el servidor limita las peticiones por IP y una oficina comparte la misma IP, así que las cuentas,
 * las invitaciones y el perfil se actualizan cada 2 minutos con la pestaña visible y al volver a ella. Dentro del portal
 * la lista de cuentas no se ve y el contexto de la cuenta ya lo consulta el portal: aquí no se repite. La renovación de
 * la sesión tiene su propio temporizador, un minuto antes de que venza.
 */
import { Button,ButtonLink,Icono,ToastProvider } from '@/components/ui'
import { PantallaEspera } from '@/components/ui/PantallaEspera'
import { useEffect,useState } from 'react'
import { BrowserRouter,Navigate,Route,Routes,useLocation,useNavigate } from 'react-router-dom'
import { AuthScreen } from '../auth/components/AuthScreen'
import { RestauracionScroll } from '../auth/components/RestauracionScroll'
import { GuiasPublicas } from '../auth/pages/GuiasPublicas'
import { Privacidad,Terminos } from '../auth/pages/Legal'
import { listarCuentas,listarInvitaciones } from './api/cuentas'
import { api,ApiError,logout,obtenerSuscripcionPush,recuperarSesionDelNavegador,configuration as validarConfiguracion,type BrowserSession,type CuentaMe,type CurrentUser } from './client'
import { guardarCuentaActiva,leerCuentaActiva,PanelCuentas } from './cuentas'
import { AccessForm,InvitationForm,RecoveryForm,ResetForm } from './forms'
import { PantallaMiembros } from './miembros'
import { useColaOperaciones } from './operacion/cola-operaciones'
import { Portal } from './operacion/portal'
import { PerfilCuenta } from './perfil-cuenta'
import { RegistroCuenta } from './registro-cuenta'
import { InvitacionesPendientes,ResumenCuenta } from './resumen-cuenta'
import { PortadaConectada,SeguimientoVisita,SolicitudVisitaPublica } from './visitas-publicas'

/** Con la pestaña visible, cada cuánto se vuelven a consultar las cuentas, las invitaciones y el perfil. */
const INTERVALO_CONSULTA = 120_000
/** Al volver a la pestaña no se repite una consulta hecha hace menos de esto. */
const ESPERA_MINIMA = 30_000
/** La sesión se renueva cuando le queda este tiempo para vencer. */
const MARGEN_RENOVACION = 60_000

/**
 * Ejecuta `tarea` cada `intervalo` con la pestaña visible y al volver a ella (foco o visibilidad), pero no antes de
 * `ESPERA_MINIMA` desde la última vez (quien llama acaba de hacer la primera). Devuelve la función que deja de vigilar.
 */
function cadaIntervaloYAlVolver(intervalo: number, tarea: () => void) {
  let ultima = Date.now()
  const quizas = () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultima < ESPERA_MINIMA) return
    ultima = Date.now()
    tarea()
  }
  const timer = window.setInterval(quizas, intervalo)
  window.addEventListener('focus', quizas)
  document.addEventListener('visibilitychange', quizas)
  return () => {
    window.clearInterval(timer)
    window.removeEventListener('focus', quizas)
    document.removeEventListener('visibilitychange', quizas)
  }
}

/** El portal de operación gestiona su propio scroll; en las demás rutas cada pantalla nueva abre desde arriba. */
const rutaDelPortal = (pathname: string) => pathname.startsWith('/operacion/')

/** Cuenta de una ruta del portal (/operacion/:cuentaId/:seccion), con el mismo formato de id que valida el portal. */
const cuentaDeLaRuta = (pathname: string) => /^\/operacion\/([1-9][0-9]{0,18})\/[^/]+$/.exec(pathname)?.[1]

/**
 * Destino al que se vuelve después de iniciar sesión (lo guarda la redirección a /inicio en el estado del historial).
 * Solo se aceptan rutas internas conocidas, con una consulta simple: nunca otro origen ni una ruta inventada.
 */
function destinoInterno(valor: unknown): string | undefined {
  if (typeof valor !== 'string' || valor.length > 300) return undefined
  const corte = valor.indexOf('?')
  const ruta = corte < 0 ? valor : valor.slice(0, corte)
  const consulta = corte < 0 ? '' : valor.slice(corte)
  const conocida = /^\/operacion\/[1-9][0-9]{0,18}\/[a-z][a-z-]{0,39}$/.test(ruta) || ruta === '/cuenta' || ruta === '/cuenta/miembros'
  return conocida && /^(\?[\w=&%.-]{0,200})?$/.test(consulta) ? valor : undefined
}

function AccessRoutes() {
  const location = useLocation()
  const { pathname, search, state } = location
  const navigate = useNavigate()
  const mostrarPortada = (state as { mostrarPortada?: unknown } | null)?.mostrarPortada === true
  const enPortal = pathname.startsWith('/operacion/')
  const cuentaDeRuta = cuentaDeLaRuta(pathname)
  const destinoGuardado = destinoInterno((location.state as { destino?: unknown } | null)?.destino)
  const enlaceAvisos = (/^\/operacion\/[1-9][0-9]{0,18}\/alertas$/.test(pathname) && search === '?bandeja=avisos')
    || /^\/operacion\/[1-9][0-9]{0,18}\/notificaciones$/.test(pathname)
  const retornoStripe = /^\/operacion\/[1-9][0-9]{0,18}\/suscripcion$/.test(pathname) && /^\?checkout=(retorno|cancelado)$/.test(search)
  const [configuration] = useState(() => {
    try {
      validarConfiguracion()
      return { disponible: true, error: '' }
    } catch (issue) {
      return { disponible: false, error: issue instanceof Error ? issue.message : 'No se pudo configurar el acceso.' }
    }
  })
  const [loading, setLoading] = useState(configuration.disponible)
  const [session, setSession] = useState<BrowserSession | null>(null)
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [error, setError] = useState(configuration.error)
  const [revision, setRevision] = useState(0)
  const [cuentaElegida, setCuentaElegida] = useState<string | null>(() => leerCuentaActiva())
  const [pagina, setPagina] = useState(1)
  const [revisionCuentas, setRevisionCuentas] = useState(0)
  const [listado, setListado] = useState<{
    usuarioId: string
    pagina: number
    resultado?: Awaited<ReturnType<typeof listarCuentas>>
    error?: true
  }>()
  const [invitaciones, setInvitaciones] = useState<{ usuarioId: string; datos?: CuentaMe[]; error?: true }>()
  const [invitacionesCerradas, setInvitacionesCerradas] = useState<{ usuarioId: string; ids: string[] }>()
  const [activaRemota, setActivaRemota] = useState<{ usuarioId: string; id: string; cuenta: CuentaMe }>()
  const perfilListo = !!session && !!user && user.identity.id === session.user.id
  const cola = useColaOperaciones(perfilListo ? session?.user.id : undefined, perfilListo ? session?.access_token : undefined)
  const tokenPush = perfilListo ? session?.access_token : undefined

  useEffect(() => {
    if (!tokenPush) return
    let vigente = true
    const verificar = async () => {
      const suscripcion = await obtenerSuscripcionPush()
      if (!suscripcion || !vigente) return
      const estado = await api<{ activa: boolean }>('/notificaciones-push/suscripciones/estado', tokenPush,
        'POST', { endpoint: suscripcion.endpoint })
      // Un segundo usuario que inicia sesión en un navegador compartido no hereda avisos del anterior.
      if (vigente && estado.activa === false) await suscripcion.unsubscribe()
    }
    void verificar().catch(() => {})
    return () => { vigente = false }
  }, [tokenPush])

  useEffect(() => {
    if (!session || !perfilListo) return
    const { user: { id: usuarioId }, access_token: token } = session
    let activo = true
    let cargando = false
    const cargar = async () => {
      if (cargando) return
      cargando = true
      await Promise.allSettled([
        listarCuentas(token, pagina).then(
          (resultado) => { if (activo) setListado({ usuarioId, pagina, resultado }) },
          () => { if (activo) setListado({ usuarioId, pagina, error: true }) },
        ),
        listarInvitaciones(token).then(
          (datos) => { if (activo) setInvitaciones({ usuarioId, datos }) },
          () => { if (activo) setInvitaciones({ usuarioId, error: true }) },
        ),
      ])
      cargando = false
    }
    void cargar()
    // En el portal la lista no se ve: basta la carga al entrar, que sirve para reconocer la cuenta de la URL.
    const dejarDeVigilar = enPortal ? undefined : cadaIntervaloYAlVolver(INTERVALO_CONSULTA, () => void cargar())
    return () => {
      activo = false
      dejarDeVigilar?.()
    }
  }, [session, perfilListo, pagina, revisionCuentas, enPortal])

  const datosCuentas = listado?.usuarioId === session?.user.id && listado?.pagina === pagina ? listado : undefined
  const cuentas = datosCuentas?.resultado?.data ?? []
  const elegidaEnLista = !!cuentaElegida && cuentas.some((c) => c.cuenta_id === cuentaElegida)
  const rutaEnLista = !!cuentaDeRuta && cuentas.some((c) => c.cuenta_id === cuentaDeRuta)
  const variasPaginas = (datosCuentas?.resultado?.meta.totalPages ?? 0) > 1

  // El contexto de la cuenta elegida solo hace falta fuera del portal (que ya lo consulta) y si no vino en la lista.
  const consultarContexto = !!session && perfilListo && !!cuentaElegida && !enPortal && !elegidaEnLista
  useEffect(() => {
    if (!session || !consultarContexto || !cuentaElegida) return
    const usuarioId = session.user.id
    const id = cuentaElegida
    let vigente = true
    const consultar = () => {
      void api<CuentaMe>(`/cuentas/${encodeURIComponent(id)}/contexto`, session.access_token).then(
        (cuenta) => { if (vigente) setActivaRemota({ usuarioId, id, cuenta }) },
        (error: unknown) => {
          if (!vigente) return
          setActivaRemota(undefined)
          if (error instanceof ApiError && error.status === 404) {
            guardarCuentaActiva(null)
            setCuentaElegida(null)
          }
        },
      )
    }
    consultar()
    const dejarDeVigilar = cadaIntervaloYAlVolver(INTERVALO_CONSULTA, consultar)
    return () => {
      vigente = false
      dejarDeVigilar()
    }
  }, [session, consultarContexto, cuentaElegida, revisionCuentas])

  // Una notificación o el retorno de Stripe abren /operacion/B/… aunque la cuenta elegida sea A: se recuerda B, si la
  // persona pertenece a ella, para que Mi perfil, Volver y la ayuda sigan en la misma cuenta.
  if (perfilListo && rutaEnLista && cuentaDeRuta !== cuentaElegida) setCuentaElegida(cuentaDeRuta!)
  useEffect(() => {
    if (cuentaElegida) guardarCuentaActiva(cuentaElegida)
  }, [cuentaElegida])
  // Si no está en la página cargada de la lista, se confirma una vez con su contexto (solo responde a membresías activas).
  const confirmarCuentaDeRuta = perfilListo && !!cuentaDeRuta && cuentaDeRuta !== cuentaElegida && !rutaEnLista && variasPaginas
  useEffect(() => {
    if (!session || !confirmarCuentaDeRuta || !cuentaDeRuta) return
    const usuarioId = session.user.id
    const id = cuentaDeRuta
    let vigente = true
    void api<CuentaMe>(`/cuentas/${encodeURIComponent(id)}/contexto`, session.access_token).then((cuenta) => {
      if (!vigente) return
      setActivaRemota({ usuarioId, id, cuenta })
      setCuentaElegida(id)
    }, () => {})
    return () => {
      vigente = false
    }
  }, [session, confirmarCuentaDeRuta, cuentaDeRuta])

  useEffect(() => {
    let active = true
    if (configuration.disponible) {
      void recuperarSesionDelNavegador().then((next) => {
        if (active) setSession(next)
      }).catch((issue: unknown) => {
        if (active) setError(issue instanceof Error ? issue.message : 'No se pudo recuperar la sesión.')
      }).finally(() => {
        if (active) setLoading(false)
      })
    }
    return () => {
      active = false
    }
  }, [configuration])

  useEffect(() => {
    if (!session) return
    let active = true
    let pending = false
    let renovando = false
    let reintento: number | undefined
    const fallo = (issue: unknown) => {
      if (!active) return
      setError(issue instanceof Error ? issue.message : 'No se pudo comprobar tu sesión.')
      if (issue instanceof ApiError && (issue.status === 401 || issue.status === 403)) {
        setUser(null)
        if (issue.status === 401 || issue.code === 'USER_INACTIVE' || issue.code === 'ACCOUNT_DISABLED') {
          setSession(null)
        }
      }
    }
    // La renovación no espera a una consulta del perfil en curso: `recuperarSesionDelNavegador` ya evita repetirse.
    const renovar = async () => {
      if (renovando) return
      renovando = true
      try {
        const next = await recuperarSesionDelNavegador()
        if (active) {
          setSession(next)
          if (!next) {
            setUser(null)
            setError('Tu sesión venció. Inicia sesión de nuevo.')
          }
        }
      } catch (issue) {
        fallo(issue)
        // Un corte de red no cierra la sesión: se reintenta pronto, sin esperar a la próxima comprobación.
        if (active && !(issue instanceof ApiError && (issue.status === 401 || issue.status === 403))) {
          window.clearTimeout(reintento)
          reintento = window.setTimeout(() => void renovar(), ESPERA_MINIMA)
        }
      } finally {
        renovando = false
      }
    }
    const refresh = async (permitirRenovar = false) => {
      if (permitirRenovar && session.expires_at * 1000 - Date.now() <= MARGEN_RENOVACION) return renovar()
      if (pending) return
      pending = true
      try {
        const result = await api<CurrentUser>('/me', session.access_token)
        if (active) {
          setUser(result)
          setError('')
        }
      } catch (issue) {
        fallo(issue)
      } finally {
        pending = false
      }
    }
    void refresh()
    // Se renueva un minuto antes de vencer aunque la pestaña quede quieta. El mínimo de 30 s acota los reintentos si el
    // reloj del dispositivo no coincide con el del servidor (como hacía la consulta cada 30 s).
    const renovacion = window.setTimeout(() => void renovar(), Math.max(session.expires_at * 1000 - Date.now() - MARGEN_RENOVACION, 30_000))
    // El perfil (sesión revocada, usuario deshabilitado) se comprueba cada 2 minutos con la pestaña visible y al volver a ella.
    const dejarDeVigilar = cadaIntervaloYAlVolver(INTERVALO_CONSULTA, () => void refresh(true))
    let lastActivity = 0
    const activity = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastActivity < 60_000) return
      lastActivity = Date.now()
      void api('/session/activity', session.access_token, 'POST').catch(() => {
        void refresh(true)
      })
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((event) => window.addEventListener(event, activity, { passive: true }))
    return () => {
      active = false
      window.clearTimeout(renovacion)
      window.clearTimeout(reintento)
      dejarDeVigilar()
      events.forEach((event) => window.removeEventListener(event, activity))
    }
  }, [session, revision])

  if (loading) return <PantallaEspera />
  if (configuration.error)
    return (
      <AuthScreen title={tr("Acceso a CuidaRed")}>
        <p role="alert">{tr(configuration.error)}</p>
      </AuthScreen>
    )

  const refrescar = () => setRevision((value) => value + 1)
  const abrirSesion = (next: BrowserSession) => {
    setError('')
    setSession(next)
  }
  const refrescarCuentas = () => setRevisionCuentas((value) => value + 1)
  const elegirCuenta = (id: string) => {
    guardarCuentaActiva(id)
    setCuentaElegida(id)
    refrescarCuentas()
  }
  const alCrearCuenta = (cuenta: CuentaMe) => elegirCuenta(cuenta.cuenta_id)
  const datosInvitaciones = invitaciones?.usuarioId === session?.user.id ? invitaciones : undefined
  const cuentaRecordada = activaRemota && activaRemota.usuarioId === session?.user.id && activaRemota.id === cuentaElegida
    ? activaRemota : undefined
  const cuentaActiva = cuentaElegida
    ? cuentas.find((c) => c.cuenta_id === cuentaElegida) ?? cuentaRecordada?.cuenta
    : cuentas[0]
  const listaCuentas = datosCuentas?.resultado ? (
    <PanelCuentas cuentas={cuentas} activa={cuentaActiva} onCambiar={elegirCuenta} pagina={pagina}
      totalPaginas={datosCuentas.resultado.meta.totalPages} onPagina={setPagina} />
  ) : (
    <section aria-label={tr("Mis cuentas")} className="mt-5">
      {datosCuentas?.error ? <p role="status"><Texto>{"No se pudieron consultar tus cuentas."}</Texto></p> : <p role="status"><Texto>{"Consultando tus cuentas…"}</Texto></p>}
      {datosCuentas?.error && <Button variant="outline" onClick={refrescarCuentas}><Texto>{"Reintentar cuentas"}</Texto></Button>}
    </section>
  )
  const panelInvitaciones = session && perfilListo ? (
    <>
      <InvitacionesPendientes key={`invitaciones:${user.identity.id}`} pendientes={datosInvitaciones?.datos ?? []} token={session.access_token} onResuelta={refrescarCuentas}
        cerradas={invitacionesCerradas?.usuarioId === user.identity.id ? invitacionesCerradas.ids : []}
        onCerrar={ids => setInvitacionesCerradas({ usuarioId: user.identity.id, ids })} />
      {datosInvitaciones?.error && <p className="text-sm text-muted"><Texto>{"No se pudieron consultar las invitaciones."}</Texto></p>}
    </>
  ) : null

  // Sin sesión, las rutas privadas vuelven a /inicio recordando a dónde iba la persona; tras iniciar sesión se retoma.
  const aInicio = <Navigate to="/inicio" replace state={{ destino: pathname + search }} />
  const inicio = session ? (
    perfilListo && (destinoGuardado || cuentaActiva) ? (
      <Navigate to={destinoGuardado ?? `/operacion/${encodeURIComponent(cuentaActiva!.cuenta_id)}/cuenta`} replace />
    ) : (
      <AuthScreen title={tr("Inicio")} back={() => navigate('/', { state: { mostrarPortada: true } })} backLabel={tr("Volver a la portada")}>
        {error && <p role="alert">{tr(error)}</p>}
        {!perfilListo && !error && <p role="status"><Texto>{"Comprobando perfil…"}</Texto></p>}
        {perfilListo && <>
          {tr(panelInvitaciones)}
          {tr(listaCuentas)}
          <ButtonLink to="/cuenta" variant="outline" size="sm" fullWidth icon={<Icono nombre="person" tamano={20} />} className="mt-3"><Texto>{"Mi cuenta"}</Texto></ButtonLink>
        </>}
        {error && <Button onClick={refrescar}><Texto>{"Reintentar"}</Texto></Button>}
        <Button variant="ghost" fullWidth icon={<Icono nombre="logout" tamano={20} />} className="mt-3" onClick={() => void logout(session)}><Texto>{"Cerrar sesión"}</Texto></Button>
      </AuthScreen>
    )
  ) : <AccessForm notice={error} onSession={abrirSesion} />

  const account = session ? (
    <PerfilCuenta
      token={session.access_token}
      usuario={perfilListo ? user : undefined}
      cuenta={cuentaActiva}
      cargando={!perfilListo && !error}
      error={tr(error)}
      alReintentar={refrescar}
      alGuardado={() => setRevision((value) => value + 1)}
      alCerrarSesion={() => void logout(session)}
      invitaciones={panelInvitaciones}
      cuentas={listaCuentas}
      resumen={cuentaActiva && <ResumenCuenta key={cuentaActiva.cuenta_id} cuenta={cuentaActiva} token={session.access_token} />}
    />
  ) : aInicio

  const miembros = session ? (
    perfilListo ? (
      <PantallaMiembros token={session.access_token} cuenta={cuentaActiva} usuarioId={user.identity.id} />
    ) : (
      <AuthScreen title={tr("Miembros")} back="/cuenta">
        {error ? <p role="alert">{tr(error)}</p> : <p role="status"><Texto>{"Comprobando perfil…"}</Texto></p>}
      </AuthScreen>
    )
  ) : aInicio

  return (
    <>
    <RestauracionScroll omitir={rutaDelPortal} />
    <Routes>
      <Route path="/inicio" element={inicio} />
      <Route path="/registro" element={session ? <Navigate to="/cuenta" replace /> : <InvitationForm onSession={abrirSesion} />} />
      <Route path="/recuperar" element={<RecoveryForm />} />
      <Route path="/restablecer" element={<ResetForm sesion={session} />} />
      <Route path="/cuenta" element={account} />
      <Route path="/cuenta/miembros" element={miembros} />
      <Route path="/operacion/:cuentaId/:seccion" element={perfilListo && session ? (
        <Portal key={session.user.id} token={session.access_token} usuarioId={session.user.id} cola={cola}
          nombreUsuario={user ? `${user.profile.nombres} ${user.profile.apellidos}` : ''} invitaciones={panelInvitaciones} />
      ) : (enlaceAvisos || retornoStripe) && !session ? <AccessForm notice={error} onSession={abrirSesion} /> : account} />
      <Route path="/" element={session && !mostrarPortada ? <Navigate to="/inicio" replace /> : <PortadaConectada />} />
      <Route path="/crear-cuenta" element={<RegistroCuenta key="crear" titulo={tr("Crear una cuenta")} session={session} onSession={abrirSesion} onCreada={alCrearCuenta} />} />
      <Route
        path="/registro-familia"
        element={<RegistroCuenta key="familia" titulo={tr("Crear cuenta familiar")} tipoInicial="familia" session={session} onSession={abrirSesion} onCreada={alCrearCuenta} />}
      />
      <Route
        path="/registro-organizacion"
        element={<RegistroCuenta key="organizacion" titulo={tr("Registrar organización")} tipoInicial="organizacion" session={session} onSession={abrirSesion} onCreada={alCrearCuenta} />}
      />
      <Route path="/solicitud-visita" element={<SeguimientoVisita />} />
      <Route path="/solicitar-visita" element={<SolicitudVisitaPublica />} />
      <Route path="/guias" element={<GuiasPublicas conSesion={!!session} />} />
      <Route path="/terminos" element={<Terminos />} />
      <Route path="/privacidad" element={<Privacidad />} />
      <Route path="*" element={<Navigate to="/inicio" replace />} />
    </Routes>
    </>
  )
}

export default function ConnectedApp() {
  return (
    <ToastProvider><BrowserRouter>
      <AccessRoutes />
    </BrowserRouter></ToastProvider>
  )
}
