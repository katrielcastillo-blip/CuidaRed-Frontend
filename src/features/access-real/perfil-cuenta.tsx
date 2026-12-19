import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * perfil-cuenta.tsx — «Mi perfil» (/cuenta), rediseño del Figma 04 a 06: perfil en solo lectura, «Editar mis datos» y
 * «Cambiar contraseña», con las cuentas, invitaciones y el resumen de la cuenta activa que ya existían.
 * Las tres vistas viven en la misma ruta (la vista va en el estado del historial, no en la URL), así «Volver» y el botón
 * Atrás del navegador regresan a la vista anterior.
 * Módulo: access-real.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Aviso,Button,FilaLista,Icono,PasswordField,RequisitosContrasena,TextField,type NombreIcono } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { REGLAS_PASSWORD } from '@/domain/seguridad'
import { cn } from '@/lib/cn'
import { useEffect,useState,type FormEvent,type ReactNode } from 'react'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { api,normalizarTelefono,passwordError,telefonoError,temporaryClient,type CuentaMe,type CurrentUser } from './client'
import { ROL_TEXTO } from './cuentas-datos'
import { mensajeDeAuth } from './errores'
import { iniciales } from './operacion/marco/modulos'
import { PaginaSecundaria } from './operacion/marco/pagina-secundaria'

type Vista = 'ver' | 'editar' | 'contrasena'
const TITULOS: Record<Vista, string> = { ver: 'Mi perfil', editar: 'Editar mis datos', contrasena: 'Cambiar contraseña' }

const mensaje = (error: unknown) => (error instanceof Error ? error.message : 'No se pudo completar la operación. Intenta de nuevo.')
const TARJETA = 'overflow-hidden rounded-md border border-surface-2 bg-surface shadow-1'

/** 00112345678 → 001-1234567-8 (si no tiene 11 dígitos se muestra tal cual). */
const formatearCedula = (cedula: string) => (/^\d{11}$/.test(cedula) ? `${cedula.slice(0, 3)}-${cedula.slice(3, 10)}-${cedula.slice(10)}` : cedula)
/** 8095550142 → 809 555 0142. */
const formatearTelefono = (telefono: string) => (/^\d{10}$/.test(telefono) ? `${telefono.slice(0, 3)} ${telefono.slice(3, 6)} ${telefono.slice(6)}` : telefono)

/* ───────────── Cabecera: avatar, nombre, rol y cuenta ───────────── */

function CabeceraPerfil({ perfil, cuenta, children }: { perfil: CurrentUser['profile']; cuenta?: CuentaMe; children?: ReactNode }) {
  const nombre = `${perfil.nombres} ${perfil.apellidos}`.trim()
  return <div className="grid justify-items-center gap-2 text-center">
    <span aria-hidden className="grid size-24 place-items-center rounded-full border-[3px] border-blue bg-blue-100 text-pantalla text-navy">{tr(iniciales(nombre))}</span>
    <h2 className="max-w-full text-pantalla text-ink wrap-anywhere">{nombre}</h2>
    {cuenta && <>
      <span className="rounded-pill border border-navy bg-blue-100 px-3 py-1 text-etiqueta text-navy uppercase">
        {tr(ROL_TEXTO[cuenta.rol])}{tr(cuenta.es_titular ? ' · Titular' : '')}
      </span>
      <p className="max-w-full text-ayuda text-muted wrap-anywhere">{cuenta.nombre}</p>
    </>}
    {tr(children)}
  </div>
}

function FilaDato({ icono, etiqueta, valor }: { icono: NombreIcono; etiqueta: string; valor: string }) {
  return <div className="flex min-h-16 items-center gap-3 px-3 py-3">
    <span aria-hidden className="grid size-10 flex-none place-items-center rounded-md bg-blue-100 text-navy"><Icono nombre={icono} /></span>
    <div className="grid min-w-0 flex-1">
      <dt className="text-ayuda text-muted">{tr(etiqueta)}</dt>
      <dd className="text-cuerpo font-semibold text-ink wrap-anywhere">{valor}</dd>
    </div>
  </div>
}

/* ───────────── Editar mis datos ───────────── */

/** Edición de nombre, apellidos y teléfono (PATCH /me). El correo y la cédula se muestran sin poder cambiarse. */
export function FormularioPerfil({ token, perfil, alGuardar, alCancelar }: {
  token: string
  perfil: CurrentUser['profile']
  alGuardar: () => void
  alCancelar: () => void
}) {
  const [datos, setDatos] = useState({ nombres: perfil.nombres, apellidos: perfil.apellidos, telefono: perfil.telefono ?? '' })
  const [error, setError] = useState('')
  const [errorTelefono, setErrorTelefono] = useState<string>()
  const [ocupado, setOcupado] = useState(false)
  const enviar = async (event: FormEvent) => {
    event.preventDefault()
    if (ocupado) return
    // La base solo acepta `^\+?[0-9]{10,15}$`: se valida y normaliza aquí para no terminar en un 422 genérico.
    const problemaTelefono = telefonoError(datos.telefono)
    if (problemaTelefono) {
      setError('')
      setErrorTelefono(problemaTelefono)
      document.getElementById('perfil-telefono')?.focus()
      return
    }
    setOcupado(true)
    setError('')
    try {
      await api('/me', token, 'PATCH', { nombres: datos.nombres, apellidos: datos.apellidos, telefono: normalizarTelefono(datos.telefono) || null })
      alGuardar()
    } catch (issue) {
      setError(mensaje(issue))
    } finally {
      setOcupado(false)
    }
  }
  return <form className="grid gap-5" onSubmit={enviar}>
    <p className="text-cuerpo text-ink">{tr("Actualiza tu nombre y tu teléfono. El correo y la cédula no se pueden cambiar desde aquí.")}</p>
    <TextField label={tr("Correo electrónico")} type="email" readOnly value={perfil.correo} className="bg-surface-2 text-ink-2" hint={tr("Para cambiarlo, contacta a soporte.")} />
    <TextField label={tr("Cédula")} inputMode="numeric" readOnly value={formatearCedula(perfil.cedula)} className="bg-surface-2 text-ink-2"
      hint={tr("Registrada al invitarte; para corregirla contacta a la persona responsable.")} />
    <TextField label={tr("Nombres")} required maxLength={100} autoComplete="given-name" value={datos.nombres} onChange={(event) => setDatos({ ...datos, nombres: event.target.value })} />
    <TextField label={tr("Apellidos")} required maxLength={100} autoComplete="family-name" value={datos.apellidos} onChange={(event) => setDatos({ ...datos, apellidos: event.target.value })} />
    <TextField id="perfil-telefono" label={tr("Teléfono (opcional)")} type="tel" maxLength={20} autoComplete="tel" placeholder="809 555 1234" value={datos.telefono}
      error={errorTelefono} onChange={(event) => { setDatos({ ...datos, telefono: event.target.value }); setErrorTelefono(undefined) }} />
    {error && <Aviso tipo="error">{error}</Aviso>}
    <div className="grid gap-3 sm:flex">
      <Button type="submit" loading={ocupado}><Texto>{"Guardar cambios"}</Texto></Button>
      <Button variant="outline" onClick={alCancelar}><Texto>{"Cancelar"}</Texto></Button>
    </div>
  </form>
}

/* ───────────── Cambiar contraseña ───────────── */

/**
 * Pide la contraseña actual (se verifica iniciando una sesión efímera con ella) y guarda la nueva con Supabase Auth.
 * La sesión efímera se cierra al terminar: no toca la sesión del navegador ni deja contraseñas en memoria.
 * Si no recuerda la actual, el camino sigue siendo «Recuperar contraseña» (código por correo).
 */
export function FormularioContrasena({ correo, alGuardar, alCancelar }: { correo: string; alGuardar: () => void; alCancelar: () => void }) {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  // Las mismas reglas que valida `passwordError` al guardar (y que exige Supabase Auth).
  const requisitos = [
    ...REGLAS_PASSWORD.map((regla) => ({ id: regla.id, texto: regla.texto, cumplido: regla.ok(nueva) })),
    ...(confirmar ? [{ id: 'coinciden', texto: 'Ambas contraseñas coinciden', cumplido: confirmar === nueva }] : []),
  ]
  const enviar = async (event: FormEvent) => {
    event.preventDefault()
    if (ocupado) return
    const problema = passwordError(nueva) ?? (confirmar !== nueva ? 'Las contraseñas no coinciden.' : undefined) ?? (nueva === actual ? 'La nueva contraseña debe ser distinta de la actual.' : undefined)
    if (problema) {
      setError(problema)
      return
    }
    setOcupado(true)
    setError('')
    const cliente = temporaryClient()
    try {
      const { data, error: rechazo } = await cliente.auth.signInWithPassword({ email: correo, password: actual })
      if (rechazo || !data.session) {
        // Sin conexión, demasiados intentos o servicio caído no significan que la contraseña actual esté mal.
        setError(rechazo ? mensajeDeAuth(rechazo, 'La contraseña actual no es correcta.') : 'La contraseña actual no es correcta.')
        return
      }
      const cambio = await cliente.auth.updateUser({ password: nueva })
      if (cambio.error) {
        setError(mensajeDeAuth(cambio.error, 'No se pudo guardar la contraseña. Revisa los requisitos e intenta de nuevo.'))
        return
      }
      setActual('')
      setNueva('')
      setConfirmar('')
      alGuardar()
    } catch {
      setError('No se pudo cambiar la contraseña. Revisa tu conexión e intenta de nuevo.')
    } finally {
      void cliente.auth.signOut({ scope: 'local' }).catch(() => {})
      setOcupado(false)
    }
  }
  return <form className="grid gap-5" onSubmit={enviar}>
    <PasswordField label={tr("Contraseña actual")} required autoComplete="current-password" value={actual} onChange={(event) => setActual(event.target.value)} />
    <PasswordField label={tr("Nueva contraseña")} required autoComplete="new-password" value={nueva} onChange={(event) => setNueva(event.target.value)} />
    <RequisitosContrasena requisitos={requisitos} titulo={tr("Tu contraseña nueva debe tener:")} />
    <PasswordField label={tr("Confirmar nueva contraseña")} required autoComplete="new-password" value={confirmar} onChange={(event) => setConfirmar(event.target.value)} />
    {error && <Aviso tipo="error">{tr(error)}</Aviso>}
    <div className="grid gap-3 sm:flex">
      <Button type="submit" loading={ocupado}><Texto>{"Guardar contraseña"}</Texto></Button>
      <Button variant="outline" onClick={alCancelar}><Texto>{"Cancelar"}</Texto></Button>
    </div>
    <p className="text-ayuda text-ink-2"><Texto>{"¿No recuerdas la actual? "}</Texto><Link to="/recuperar" className="font-semibold text-navy underline underline-offset-[3px]"><Texto>{"Recupérala con un código por correo"}</Texto></Link>.
    </p>
  </form>
}

/* ───────────── Mi perfil ───────────── */

/**
 * Cuenta activa con la que se abrió cada entrada de Mi perfil en el historial, por su `key` (que se conserva al volver a
 * ella con Atrás o Adelante). La pantalla anterior del historial es de esa cuenta.
 */
const cuentaAlAbrir = new Map<string, string>()

export function PerfilCuenta({ token, usuario, cuenta, cargando, error, alReintentar, alGuardado, alCerrarSesion, invitaciones, cuentas, resumen }: {
  token: string
  /** Falta mientras se consulta el perfil. */
  usuario?: CurrentUser
  cuenta?: CuentaMe
  cargando: boolean
  error: string
  alReintentar: () => void
  /** Recarga el perfil tras guardar. */
  alGuardado: () => void
  alCerrarSesion: () => void
  invitaciones: ReactNode
  cuentas: ReactNode
  resumen: ReactNode
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const vistaEstado = (location.state as { vista?: unknown } | null)?.vista
  const vista: Vista = vistaEstado === 'editar' || vistaEstado === 'contrasena' ? vistaEstado : 'ver'

  const perfil = usuario?.profile
  const raiz = cuenta ? `/operacion/${encodeURIComponent(cuenta.cuenta_id)}` : undefined
  const ir = (destino: Vista) => {

    navigate('/cuenta', { state: { vista: destino } })
  }
  const volverAVer = (texto?: string) => {
    if (texto) avisar(texto)
    // La vista se abrió con un push: Atrás la quita; si se recargó directamente en ella, se reemplaza.
    if (window.history.length > 1) navigate(-1)
    else navigate('/cuenta', { replace: true })
  }
  const cuentaId = cuenta?.cuenta_id
  useEffect(() => {
    if (cuentaId && !cuentaAlAbrir.has(location.key)) cuentaAlAbrir.set(location.key, cuentaId)
  }, [cuentaId, location.key])
  const cambioDeCuenta = !!cuentaId && (cuentaAlAbrir.get(location.key) ?? cuentaId) !== cuentaId
  // En la vista principal «Volver» regresa a la pantalla desde la que se llegó (Inicio, Más…). Si aquí se eligió otra
  // cuenta, esa pantalla es de la cuenta anterior y, como la cuenta activa sigue a la URL, retroceder desharía la
  // elección: entonces abre el Inicio de la cuenta elegida.
  const volver = vista === 'ver'
    ? { destino: raiz ? `${raiz}/cuenta` : '/inicio', historial: !cambioDeCuenta }
    : { destino: '/cuenta', accion: () => volverAVer() }

  return <PaginaSecundaria titulo={tr(TITULOS[vista])} volver={volver} raizAyuda={raiz} asistente={cuenta ? { cuenta, token } : undefined}>
    {error && <Aviso tipo="error">{tr(error)}</Aviso>}
    {cargando && !error && <p role="status" className="text-ayuda text-muted"><Texto>{"Comprobando perfil…"}</Texto></p>}
    {error && <Button variant="outline" onClick={alReintentar}><Texto>{"Reintentar"}</Texto></Button>}
    {perfil && usuario && <>
      {vista !== 'ver' && <CabeceraPerfil perfil={perfil} cuenta={cuenta} />}
      {vista === 'editar' && <FormularioPerfil key={usuario.identity.id} token={token} perfil={perfil} alCancelar={() => volverAVer()}
        alGuardar={() => { alGuardado(); volverAVer('Cambios guardados.') }} />}
      {vista === 'contrasena' && <FormularioContrasena correo={usuario.identity.email} alCancelar={() => volverAVer()}
        alGuardar={() => volverAVer('Contraseña actualizada.')} />}
      {vista === 'ver' && <>

        <CabeceraPerfil perfil={perfil} cuenta={cuenta}>
          <Button variant="ghost" onClick={() => ir('editar')}><Texto>{"Editar perfil"}</Texto></Button>
        </CabeceraPerfil>
        {tr(invitaciones)}
        <section aria-labelledby="titulo-datos" className="grid gap-3">
          <h2 id="titulo-datos" className="text-seccion text-ink"><Texto>{"Información personal"}</Texto></h2>
          <dl className={cn(TARJETA, 'divide-y divide-surface-2')}>
            <FilaDato icono="mail" etiqueta={tr("Correo electrónico")} valor={perfil.correo} />
            <FilaDato icono="badge" etiqueta={tr("Cédula")} valor={formatearCedula(perfil.cedula)} />
            <FilaDato icono="call" etiqueta={tr("Teléfono")} valor={perfil.telefono ? formatearTelefono(perfil.telefono) : 'Sin registrar'} />
          </dl>
        </section>
        {tr(cuentas)}
        {tr(resumen)}
        <section aria-labelledby="titulo-seguridad" className="grid gap-3">
          <h2 id="titulo-seguridad" className="text-seccion text-ink"><Texto>{"Seguridad y privacidad"}</Texto></h2>
          <div className={cn(TARJETA, 'divide-y divide-surface-2 px-3')}>
            <FilaLista icono="lock" titulo={tr("Cambiar contraseña")} descripcion="Te pedimos la actual por seguridad" onClick={() => ir('contrasena')} />
            <FilaLista icono="receipt_long" titulo={tr("Términos de uso")} descripcion="Condiciones de uso del servicio" to="/terminos" />
            <FilaLista icono="privacy_tip" titulo={tr("Política de privacidad")} descripcion="Cómo cuidamos tus datos personales" to="/privacidad" />
          </div>
        </section>
        <Button variant="danger" className="md:justify-self-start" icon={<Icono nombre="logout" tamano={22} />} onClick={alCerrarSesion}><Texto>{"Cerrar sesión"}</Texto></Button>
      </>}
    </>}
    {!perfil && <Button variant="outline" onClick={alCerrarSesion}><Texto>{"Cerrar sesión"}</Texto></Button>}
  </PaginaSecundaria>
}
