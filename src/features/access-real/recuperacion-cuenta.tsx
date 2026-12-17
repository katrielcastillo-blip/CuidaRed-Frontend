import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/* Recuperación conectada: correo → código → contraseña, con sesión efímera. © 2026 Equipo CuidaRed – INTEC. */
import { Button,Icono,PasswordField,ProgresoRegistro,TextField } from '@/components/ui'
import { useEffect,useRef,useState,type FormEvent } from 'react'
import { Navigate,useLocation,useNavigate } from 'react-router-dom'
import { AuthScreen } from '../auth/components/AuthScreen'
import { LogoBadge } from '../auth/components/LogoBadge'
import { Aviso,RequisitosPassword,TITULO_PASO } from '../auth/components/Piezas'
import { logout,passwordError,temporaryClient,type BrowserSession } from './client'
import { falloDelServicioAuth, mensajeDeAuth } from './errores'

const GENERIC_RECOVERY = 'Si el correo pertenece a una cuenta, recibirás un código para restablecer tu contraseña.'
const ERROR_ENVIO = 'No se pudo enviar la solicitud. Espera un momento e intenta de nuevo.'
const normalizar = (correo: string) => correo.trim().toLowerCase()
const correoValido = (correo: string) => correo.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)

/** Solo el correo viaja en el historial de navegación; los códigos y las sesiones efímeras no se persisten. */
function correoDelEstado(state: unknown) {
  const correo = (state as { correoRecuperacion?: unknown } | null)?.correoRecuperacion
  return typeof correo === 'string' && correoValido(normalizar(correo)) ? normalizar(correo) : ''
}

async function solicitarCodigo(correo: string) {
  const { error } = await temporaryClient().auth.resetPasswordForEmail(correo)
  // Respuesta genérica para no revelar si una dirección está registrada.
  if (error && falloDelServicioAuth(error)) throw new Error(mensajeDeAuth(error, ERROR_ENVIO))
}

export function RecoveryForm() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [email, setEmail] = useState(() => correoDelEstado(state))
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const correo = normalizar(email)
    if (!correoValido(correo)) {
      setFieldError('Escribe un correo electrónico válido.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await solicitarCodigo(correo)
      navigate('/restablecer', { state: { correoRecuperacion: correo } })
    } catch {
      setError(ERROR_ENVIO)
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthScreen fitViewport title={tr("Recuperar contraseña")} back="/inicio" backLabel={tr("Volver al inicio de sesión")} gradient="auth">
      <LogoBadge className="md:hidden" />
      <ProgresoRegistro paso={1} total={3} className="mt-4" />
      <form className="mt-4 flex flex-col gap-4" onSubmit={submit} noValidate>
        <h2 className={TITULO_PASO}><Texto>{"¿Olvidaste tu contraseña?"}</Texto></h2>
        <p className="text-ayuda text-ink-2"><Texto>{"Escribe el correo de tu cuenta. Te enviaremos un código para crear una contraseña nueva."}</Texto></p>
        <TextField label={tr("Correo electrónico")} type="email" inputMode="email" autoComplete="email" required maxLength={254}
          placeholder={tr("ejemplo@correo.com")} value={email} error={tr(fieldError)}
          onChange={(event) => { setEmail(event.target.value); setFieldError(''); setError('') }} />
        <p className="text-ayuda text-muted"><Texto>{"Revisa también la carpeta de spam. No necesitas crear otra cuenta."}</Texto></p>
        {error && <Aviso tono="error">{tr(error)}</Aviso>}
        <Button type="submit" size="sm" fullWidth loading={busy} icon={<Icono nombre="mail" tamano={20} />}><Texto>{"Enviar código"}</Texto></Button>
      </form>
    </AuthScreen>
  )
}

export function ResetForm({ sesion = null }: { sesion?: BrowserSession | null }) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [email] = useState(() => correoDelEstado(state))
  const [code, setCode] = useState('')
  const [tokenHash] = useState(() => new URL(window.location.href).searchParams.get('token_hash'))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [codeError, setCodeError] = useState('')
  const [aviso, setAviso] = useState(GENERIC_RECOVERY)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [client] = useState(temporaryClient)
  const [verified, setVerified] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const nuevaClave = verified || !!tokenHash

  useEffect(() => {
    if (!tokenHash) return
    const url = new URL(window.location.href)
    url.searchParams.delete('token_hash')
    window.history.replaceState(window.history.state, '', url)
  }, [tokenHash])

  useEffect(() => { titulo.current?.focus() }, [nuevaClave])

  const cambiarCorreo = () => navigate('/recuperar', { state: { correoRecuperacion: email } })
  const verificarCodigo = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || resending) return
    if (!/^[0-9]{6}$/.test(code)) {
      setCodeError('Escribe los 6 dígitos del código.')
      return
    }
    setBusy(true)
    setCodeError('')
    setError('')
    try {
      const result = await client.auth.verifyOtp({ email, token: code, type: 'recovery' })
      if (result.error || !result.data.session) {
        const servicio = result.error && falloDelServicioAuth(result.error)
        if (servicio) setError(servicio)
        else setCodeError('El código no es válido o ha vencido. Solicita uno nuevo.')
        return
      }
      setVerified(true)
      setCode('')
    } catch {
      setError('No se pudo verificar el código. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }
  const reenviarCodigo = async () => {
    if (busy || resending) return
    setResending(true)
    setError('')
    try {
      await solicitarCodigo(email)
      setCode('')
      setCodeError('')
      setAviso('Si el correo pertenece a una cuenta, recibirás un nuevo código. Usa el más reciente.')
    } catch {
      setError(ERROR_ENVIO)
    } finally {
      setResending(false)
    }
  }
  const guardar = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!passwordSaved) {
      const problem = passwordError(password)
      if (problem || password !== confirm) {
        setError(problem ?? 'Las contraseñas no coinciden.')
        return
      }
    }
    setBusy(true)
    setError('')
    try {
      // Los enlaces de recuperación se verifican al guardar: no se consumen al montar la pantalla.
      if (!verified && tokenHash) {
        const result = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' })
        if (result.error || !result.data.session) {
          setError(result.error ? mensajeDeAuth(result.error, 'El enlace no es válido o ha vencido. Solicita un código nuevo.') : 'El enlace no es válido o ha vencido. Solicita un código nuevo.')
          return
        }
        setVerified(true)
      }
      if (!passwordSaved) {
        const result = await client.auth.updateUser({ password })
        if (result.error) {
          setError(mensajeDeAuth(result.error, 'No se pudo guardar la contraseña. Revisa los requisitos e intenta de nuevo.'))
          return
        }
        setPasswordSaved(true)
      }
      const closed = await client.auth.signOut({ scope: 'global' })
      if (closed.error) {
        setError('La contraseña cambió, pero no se pudo confirmar el cierre de las sesiones. Intenta de nuevo.')
        return
      }
      setPassword('')
      setConfirm('')
      if (sesion) {
        await logout(sesion, { contrasenaActualizada: true })
        return
      }
      navigate('/inicio', { replace: true, state: { contrasenaActualizada: true } })
    } catch {
      setError('No se pudo completar la recuperación. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (!email && !tokenHash) return <Navigate to="/recuperar" replace />

  return (
    <AuthScreen fitViewport title={tr("Recuperar contraseña")} back={cambiarCorreo} backLabel={tr("Volver a solicitar un código")} gradient="auth">
      <ProgresoRegistro paso={nuevaClave ? 3 : 2} total={3} />
      {!nuevaClave ? (
        <form className="mt-4 flex flex-col gap-4" onSubmit={verificarCodigo} noValidate>
          <h2 ref={titulo} tabIndex={-1} className={TITULO_PASO}><Texto>{"Revisa tu correo"}</Texto></h2>
          <p role="status" className="text-ayuda text-ink-2">{tr(aviso)}</p>
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-blue-100 px-3">
            <p className="min-w-0 text-ayuda font-semibold text-navy wrap-anywhere">{tr(email)}</p>
            <Button variant="ghost" className="flex-none px-1! text-sm!" onClick={cambiarCorreo} disabled={busy || resending}><Texto>{"Cambiar correo"}</Texto></Button>
          </div>
          <TextField label={tr("Código de verificación")} required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            placeholder="000000" value={code} error={tr(codeError)} hint={tr("Escribe los 6 dígitos del correo.")}
            onChange={(event) => { setCode(event.target.value.replace(/\D/g, '')); setCodeError(''); setError('') }} />
          {error && <Aviso tono="error">{tr(error)}</Aviso>}
          <Button type="submit" size="sm" fullWidth loading={busy} disabled={resending}><Texto>{"Verificar código"}</Texto></Button>
          <Button variant="ghost" fullWidth loading={resending} disabled={busy} onClick={() => void reenviarCodigo()}><Texto>{"Reenviar código"}</Texto></Button>
        </form>
      ) : (
        <form className="mt-4 flex flex-col gap-4" onSubmit={guardar}>
          <h2 ref={titulo} tabIndex={-1} className={TITULO_PASO}><Texto>{"Crea tu nueva contraseña"}</Texto></h2>
          <p className="text-ayuda text-ink-2"><Texto>{"Crea una contraseña nueva para tu cuenta."}</Texto></p>
          <PasswordField label={tr("Nueva contraseña")} required autoComplete="new-password" disabled={passwordSaved} value={password} onChange={(event) => setPassword(event.target.value)} />
          <PasswordField label={tr("Confirmar contraseña")} required autoComplete="new-password" disabled={passwordSaved} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          {!passwordSaved && <RequisitosPassword compacto password={password} confirmar={confirm} />}
          {error && <Aviso tono="error">{tr(error)}</Aviso>}
          <Button type="submit" size="sm" fullWidth loading={busy}>{tr(passwordSaved ? 'Confirmar cierre de sesiones' : 'Guardar nueva contraseña')}</Button>
        </form>
      )}
    </AuthScreen>
  )
}
