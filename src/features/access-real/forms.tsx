import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * forms.tsx — Formularios conectados del acceso: inicio de sesión, activación de invitación y recuperación (el perfil propio vive en perfil-cuenta.tsx).
 * Módulo: access-real (ID01), sin contraseñas locales.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Button,ButtonLink,Checkbox,Icono,PasswordField,ProgresoRegistro,TextField } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { useLogo } from '@/lib/marca'
import type { Session } from '@supabase/supabase-js'
import { useEffect,useState,type FormEvent } from 'react'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { AuthScreen } from '../auth/components/AuthScreen'
import { LogoBadge } from '../auth/components/LogoBadge'
import { Aviso,RequisitosPassword,TITULO_PASO,YaTienesCuenta } from '../auth/components/Piezas'
import {
api,
guardarSesionDelNavegador,
normalizarTelefono,
passwordError,
telefonoError,
temporaryClient,
type BrowserSession,
type CurrentUser
} from './client'
import { falloDelServicioAuth,mensajeDeAuth } from './errores'

const GENERIC_CODE = 'El código no es válido o ha vencido. Solicita uno nuevo a la persona responsable.'
const CLAVE_NO_GUARDADA = 'No se pudo guardar la contraseña. Revisa los requisitos e intenta de nuevo.'
/** Parámetro con el que `logout` vuelve a /inicio tras restablecer la contraseña con la sesión abierta. */
const AVISO_CONTRASENA = 'contrasena-actualizada'
const normalEmail = (email: string) => email.trim().toLowerCase()
const message = (error: unknown) => (error instanceof Error ? error.message : 'No se pudo completar la operación. Intenta de nuevo.')

export function AccessForm({ notice, onSession }: { notice: string; onSession: (session: BrowserSession) => void }) {
  const [client] = useState(temporaryClient)
  const location = useLocation()
  const navigate = useNavigate()
  const logo = useLogo()
  const [actualizada, setActualizada] = useState(() => (location.state as { contrasenaActualizada?: unknown } | null)?.contrasenaActualizada === true)
  useEffect(() => {
    if (!actualizada) return
    const timer = window.setTimeout(() => setActualizada(false), 6500)
    return () => window.clearTimeout(timer)
  }, [actualizada])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error: issue } = await client.auth.signInWithPassword({ email: normalEmail(email), password })
      setPassword('')
      if (issue || !data.session) {
        // Sin conexión, demasiados intentos o servicio caído no son «credenciales incorrectas».
        setError(issue ? mensajeDeAuth(issue, 'Correo o contraseña incorrectos.') : 'Correo o contraseña incorrectos.')
        return
      }
      onSession(await guardarSesionDelNavegador(data.session))
    } catch (issue) {
      setError(message(issue))
    } finally {
      setBusy(false)
    }
  }
  // Tras restablecer la contraseña con la sesión abierta, `logout` recarga /inicio con ?aviso=…: se pasa al estado del historial.
  useEffect(() => {
    const consulta = new URLSearchParams(location.search)
    if (consulta.get('aviso') !== AVISO_CONTRASENA) return
    setActualizada(true)
    consulta.delete('aviso')
    const resto = consulta.toString()
    const estado = location.state && typeof location.state === 'object' ? location.state : {}
    navigate({ pathname: location.pathname, search: resto ? `?${resto}` : '' }, { replace: true, state: { ...estado, contrasenaActualizada: true } })
  }, [location, navigate])
  return (
    <AuthScreen homeLink fitViewport>
      <div className="acceso-login flex flex-1 flex-col">
        <div className="my-auto flex flex-col gap-[var(--espacio-acceso)]">
          <header className="flex flex-col items-center gap-3 text-center">
            <img className="marca-adaptable h-auto w-[min(192px,100%)] object-contain md:w-52" src={logo} alt={tr("CuidaRed")} width={517} height={192} />
            <h1 id="titulo-acceso" className="text-2xl font-bold text-ink"><Texto>{"Iniciar sesión"}</Texto></h1>
          </header>
          <form aria-labelledby="titulo-acceso" className="flex flex-col gap-3 [--field-gap:6px] max-md:[&_input]:min-h-12" onSubmit={submit}>
            {actualizada && <Aviso tono="exito"><Texto>{"Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña."}</Texto></Aviso>}
            <TextField
              label={tr("Correo electrónico")}
              type="email"
              required
              autoComplete="username"
              placeholder={tr("ejemplo@correo.com")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <PasswordField
              label={tr("Contraseña")}
              required
              autoComplete="current-password"
              placeholder={tr("Tu contraseña")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {(error || notice) && <Aviso tono="error">{tr(error || notice)}</Aviso>}
            {new URLSearchParams(window.location.search).has('cierre') && (
              <Aviso tono="warning"><Texto>{"Se borró la sesión de este navegador, pero no se pudo confirmar su revocación en el servidor."}</Texto></Aviso>
            )}
            <div className="flex flex-col gap-1 md:gap-2">
              <Button type="submit" size="sm" fullWidth loading={busy}><Texto>{"Iniciar sesión"}</Texto></Button>
              <ButtonLink to="/recuperar" variant="ghost" className="self-center"><Texto>{"¿Olvidaste tu contraseña?"}</Texto></ButtonLink>
            </div>
          </form>
          <nav aria-label={tr("Opciones de cuenta")} className="grid grid-cols-2 gap-2 border-t border-surface-2 pt-2 md:gap-3">
            <Link to="/registro" className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-md px-1 text-sm font-semibold text-navy underline underline-offset-[3px] hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue">
              <Icono nombre="key" tamano={20} /><Texto>{"Activar cuenta"}</Texto></Link>
            <Link to="/crear-cuenta" state={location.state} className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-md px-1 text-sm font-semibold text-navy underline underline-offset-[3px] hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue">
              <Icono nombre="person_add" tamano={20} /><Texto>{"Crear cuenta"}</Texto></Link>
          </nav>
        </div>
        <nav aria-label={tr("Avisos legales")} className="flex justify-center gap-4 pt-[var(--espacio-acceso)]">
          <ButtonLink to="/terminos" variant="ghost"><Texto>{"Términos"}</Texto></ButtonLink>
          <ButtonLink to="/privacidad" variant="ghost"><Texto>{"Privacidad"}</Texto></ButtonLink>
        </nav>
      </div>
    </AuthScreen>
  )
}

export function InvitationForm({ onSession }: { onSession: (session: BrowserSession) => void }) {
  const navigate = useNavigate()
  const [client] = useState(temporaryClient)
  const [session, setSession] = useState<Session | null>(null)
  const [step, setStep] = useState(1)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [data, setData] = useState({ cedula: '', nombres: '', apellidos: '', telefono: '' })
  // El perfil de la invitación se precarga una sola vez: al volver del paso 2 al 1 no se pisa lo que la persona corrigió.
  const [prefilled, setPrefilled] = useState(false)
  const [phoneError, setPhoneError] = useState<string>()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  // Supabase rechaza repetir la misma contraseña (`same_password`): en un reintento ya no se vuelve a guardar.
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (step === 1) {
        let verifiedSession = session
        if (!verifiedSession) {
          const result = await client.auth.verifyOtp({ email: normalEmail(email), token: code, type: 'invite' })
          if (result.error || !result.data.session) {
            setError((result.error && falloDelServicioAuth(result.error)) || GENERIC_CODE)
            return
          }
          verifiedSession = result.data.session
          setSession(verifiedSession)
        }
        if (!prefilled) {
          const current = await api<CurrentUser>('/me', verifiedSession.access_token)
          setData({
            cedula: current.profile.cedula,
            nombres: current.profile.nombres,
            apellidos: current.profile.apellidos,
            telefono: current.profile.telefono ?? '',
          })
          setPrefilled(true)
        }
        setCode('')
        setStep(2)
      } else if (step === 2) {
        if (!/^\d{11}$/.test(data.cedula) || !data.nombres.trim() || !data.apellidos.trim()) {
          setError('Completa cédula de 11 dígitos, nombres y apellidos.')
          return
        }
        const problemaTelefono = telefonoError(data.telefono)
        if (problemaTelefono) {
          setPhoneError(problemaTelefono)
          document.getElementById(ID_TELEFONO)?.focus()
          return
        }
        setStep(3)
      } else {
        const problem = passwordError(password)
        if (problem || password !== confirm || !accepted) {
          setError(problem ?? 'Confirma la contraseña y acepta los términos.')
          return
        }
        if (!session) {
          setStep(1)
          return
        }
        // Primero el perfil: si el servidor lo rechaza, la contraseña sigue sin cambiar y el reintento no choca con ella.
        await api('/me', session.access_token, 'PATCH', {
          nombres: data.nombres,
          apellidos: data.apellidos,
          telefono: normalizarTelefono(data.telefono) || null,
        })
        if (!passwordSaved) {
          const changed = await client.auth.updateUser({ password })
          if (changed.error) {
            setError(mensajeDeAuth(changed.error, CLAVE_NO_GUARDADA))
            return
          }
          setPasswordSaved(true)
        }
        const { data: latest } = await client.auth.getSession()
        if (!latest.session) throw new Error('Activa nuevamente tu invitación para continuar.')
        onSession(await guardarSesionDelNavegador(latest.session))
        setPassword('')
        setConfirm('')
        avisar('Cuenta activada. Ya puedes consultar tus cuentas e invitaciones.')
        navigate('/cuenta', { replace: true })
      }
    } catch (issue) {
      setError(message(issue))
    } finally {
      setBusy(false)
    }
  }
  const TITULOS = ['Confirma tu invitación', 'Tus datos personales', 'Crea tu contraseña']
  return (
    <AuthScreen fitViewport title={tr("Activar mi cuenta")} back={step > 1 && !busy ? () => { setError(''); setStep(step - 1) } : '/inicio'}>
      <LogoBadge className="md:hidden" />
      <ProgresoRegistro paso={step} total={3} className="mt-4 md:mt-3" />
      <form className="mt-6 flex flex-col gap-6" onSubmit={submit}>
        <h2 className={TITULO_PASO}>{tr(TITULOS[step - 1])}</h2>
        {step === 1 && (
          <>
            <p className="text-cuerpo text-ink"><Texto>{"Escribe el correo y el código que recibiste en tu invitación."}</Texto></p>
            <TextField
              label={tr("Correo electrónico")}
              type="email"
              required
              disabled={!!session}
              placeholder={tr("ejemplo@correo.com")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <TextField
              label={tr("Código de invitación")}
              autoComplete="one-time-code"
              inputMode="numeric"
              disabled={!!session}
              required
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              hint={tr("Código de 6 dígitos. Caduca a los 15 minutos.")}
            />
          </>
        )}
        {step === 2 && (
          <PersonalFields
            data={data}
            setData={(value) => {
              if (value.telefono !== data.telefono) setPhoneError(undefined)
              setData(value)
            }}
            phoneError={phoneError}
            showCedula
          />
        )}
        {step === 3 && (
          <>
            <div className="grid gap-4 md:grid-cols-2 md:items-end">
            <PasswordField
              label={tr("Contraseña")}
              autoComplete="new-password"
              required
              disabled={passwordSaved}
              hint={passwordSaved ? 'Tu contraseña ya quedó guardada; solo falta terminar la activación.' : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <PasswordField
              label={tr("Confirmar contraseña")}
              autoComplete="new-password"
              required
              disabled={passwordSaved}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
            </div>
            <RequisitosPassword compacto password={password} confirmar={confirm} />
            <Checkbox
              required
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              label={
                <><Texto>{"Acepto los"}</Texto>{tr(' ')}
                  <Link target="_blank" rel="noopener" to="/terminos"><Texto>{"Términos"}</Texto></Link>{tr(' ')}<Texto>{"y la"}</Texto>{tr(' ')}
                  <Link target="_blank" rel="noopener" to="/privacidad"><Texto>{"Política de privacidad"}</Texto></Link>
                  .
                </>
              }
            />
          </>
        )}
        {error && <Aviso tono="error">{tr(error)}</Aviso>}
        <Button type="submit" loading={busy}>
          {tr(step === 3 ? 'Activar cuenta' : 'Continuar')}
        </Button>

        {step === 1 && <YaTienesCuenta />}
      </form>
    </AuthScreen>
  )
}

export { RecoveryForm,ResetForm } from './recuperacion-cuenta'

interface PersonalData {
  cedula: string
  nombres: string
  apellidos: string
  telefono: string
}
const ID_TELEFONO = 'activacion-telefono'
function PersonalFields({
  data,
  setData,
  phoneError,
  showCedula,
}: {
  data: PersonalData
  setData: (value: PersonalData) => void
  phoneError?: string
  showCedula: boolean
}) {
  return (
    <>
      {showCedula && (
        <TextField
          label={tr("Cédula")}
          inputMode="numeric"
          readOnly
          value={data.cedula}
          help={tr("Registrada al invitarte; para corregirla contacta a la persona responsable.")}
        />
      )}
      <TextField
        label={tr("Nombres")}
        required
        maxLength={100}
        autoComplete="given-name"
        value={data.nombres}
        onChange={(event) => setData({ ...data, nombres: event.target.value })}
      />
      <TextField
        label={tr("Apellidos")}
        required
        maxLength={100}
        autoComplete="family-name"
        value={data.apellidos}
        onChange={(event) => setData({ ...data, apellidos: event.target.value })}
      />
      <TextField
        id={ID_TELEFONO}
        label={tr("Teléfono (opcional)")}
        type="tel"
        maxLength={20}
        autoComplete="tel"
        placeholder="809 555 1234"
        value={data.telefono}
        error={phoneError}
        onChange={(event) => setData({ ...data, telefono: event.target.value })}
      />
    </>
  )
}
