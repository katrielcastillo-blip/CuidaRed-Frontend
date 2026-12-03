import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Inicio.tsx — "/inicio": inicio de sesión con correo y contraseña (CU-01 · RF-09).
 * Módulo: auth (SRS §8.2.2.3.5 b/l: credenciales validadas, mensajes genéricos, bloqueo por intentos;
 * §18.1/18.3/18.6: logotipo, aviso legal y mención al INTEC).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChevronDown, Gift, KeyRound, Lock, Siren, UserPlus, UserRound } from '@/components/icons'
import { Button, ButtonLink, PasswordField, TextField } from '@/components/ui'
import { HOME_BY_ROL, login, ROL_LABEL, useSession } from '@/domain/auth'
import { useEnLinea } from '@/domain/conectividad'
import { DIAS_PRUEBA_GRATUITA } from '@/domain/planes'
import { DEMO_PASSWORD } from '@/domain/seed'
import type { Rol } from '@/domain/types'
import { PRODUCTO } from '@/lib/proyecto'
import { AuthScreen } from '../components/AuthScreen'
import { Aviso } from '../components/Piezas'
import { emailValido } from '../lib/validar'

/**
 * DEMO — Cuentas de demostración: los 5 roles (Reglas de Negocio V2) y la cuenta Familia en prueba.
 * Esta sección y las cuentas semilla solo existen en el prototipo (DemoApp): se elimina al integrar el backend real,
 * que todavía no tiene estos módulos.
 */
const CUENTAS_DEMO: Array<{ id: string; titulo: string; detalle: string; email: string }> = [
  { id: 'admin', titulo: ROL_LABEL.admin, detalle: 'Organización', email: 'admin@cuidared.do' },
  { id: 'coordinador', titulo: ROL_LABEL.coordinador, detalle: 'Organización', email: 'coordinador@cuidared.do' },
  { id: 'cuidador', titulo: ROL_LABEL.cuidador, detalle: 'Organización y Familia', email: 'cuidador@cuidared.do' },
  { id: 'voluntario', titulo: ROL_LABEL.voluntario, detalle: 'Organización', email: 'voluntario@cuidared.do' },
  { id: 'familiar', titulo: ROL_LABEL.familiar, detalle: 'Organización y Familia', email: 'familiar@cuidared.do' },
  { id: 'familia', titulo: 'Coordinador · cuenta Familia', detalle: `Familia Méndez · prueba de ${DIAS_PRUEBA_GRATUITA} días`, email: 'familia@cuidared.do' },
]

/** Respeta la ruta de origen solo si pertenece al área del mismo rol (y no es una pantalla de perfil recién cerrada). */
function destino(rol: Rol, from?: string) {
  const home = HOME_BY_ROL[rol]
  const mismoRol = !!from && (from === home || from.startsWith(`${home}/`))
  const esPerfil = !!from && /\/perfil(\/|$)/.test(from)
  return mismoRol && !esPerfil ? from : home
}

interface Errores {
  email?: string
  password?: string
  general?: string
}

const ENLACE_PIE = 'inline-flex min-h-12 items-center px-2 text-sm text-ink-2 underline underline-offset-[3px] hover:text-navy'

export default function Inicio() {
  const { user } = useSession()
  const enLinea = useEnLinea()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [cargando, setCargando] = useState(false)

  // Con sesión (o recién iniciada) se resuelve en el render: sin carreras con el guard del router.
  if (user) return <Navigate to={destino(user.rol, from)} replace />

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    const nuevos: Errores = {}
    if (!email.trim()) nuevos.email = 'Escribe tu correo electrónico.'
    else if (!emailValido(email)) nuevos.email = 'Escribe un correo válido (ej. nombre@correo.com).'
    if (!password) nuevos.password = 'Escribe tu contraseña.'
    if (nuevos.email || nuevos.password) return setErrores(nuevos)

    setCargando(true)
    try {
      const res = await login(email, password)
      if (!res.ok) setErrores({ general: res.error })
    } catch {
      setErrores({ general: 'No pudimos iniciar sesión. Inténtalo de nuevo en unos segundos.' })
    } finally {
      setCargando(false)
    }
  }

  const usarDemo = (correo: string) => {
    setEmail(correo)
    setPassword(DEMO_PASSWORD)
    setErrores({})
  }

  const bloqueo = errores.general?.startsWith('Demasiados intentos')

  return (
    <AuthScreen homeLink>
      <h1 className="sr-only"><Texto>{"Iniciar sesión en CuidaRed"}</Texto></h1>
      <img className="mb-7 block h-auto w-[min(279px,100%)] self-center" src="/brand/logo.png" width={279} height={104} alt={tr("CuidaRed · Seguimiento Comunitario")} />

      <form className="flex min-w-0 flex-1 flex-col gap-5" onSubmit={enviar} noValidate aria-busy={cargando || undefined}>
        {!enLinea && (
          <Aviso tono="offline"><Texto>{"Sin conexión a internet. Necesitas conexión para iniciar sesión; si ya tenías la sesión abierta, puedes seguir registrando visitas y necesidades."}</Texto></Aviso>
        )}

        <TextField
          label={tr("Correo electrónico")}
          type="email"
          inputMode="email"
          autoComplete="username"
          placeholder="ejemplo@correo.com"
          value={email}
          error={tr(errores.email)}
          onChange={(e) => {
            setEmail(e.target.value)
            setErrores((x) => ({ ...x, email: undefined, general: undefined }))
          }}
        />
        <PasswordField
          label={tr("Contraseña")}
          autoComplete="current-password"
          placeholder={tr("Tu contraseña")}
          value={password}
          error={tr(errores.password)}
          onChange={(e) => {
            setPassword(e.target.value)
            setErrores((x) => ({ ...x, password: undefined, general: undefined }))
          }}
        />

        {errores.general && (
          <Aviso tono="error" icono={bloqueo ? <Lock size={18} /> : undefined}>
            {tr(errores.general)}
            {bloqueo && <span className="mt-1 block font-normal"><Texto>{"Si olvidaste tu contraseña, puedes restablecerla con un código."}</Texto></span>}
          </Aviso>
        )}

        <div className="mt-1 flex flex-col gap-1">
          <Button type="submit" fullWidth loading={cargando} disabled={!enLinea}>
            {tr(cargando ? 'Verificando…' : 'Iniciar sesión')}
          </Button>
          <Link to="/recuperar" className="grid min-h-12 place-items-center text-ink-2 hover:text-navy hover:underline"><Texto>{"¿Olvidaste tu contraseña?"}</Texto></Link>
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-2">
          <div className="flex flex-col gap-1.5">
            <ButtonLink to="/crear-cuenta" state={location.state} variant="outline" fullWidth icon={<UserPlus size={20} aria-hidden />}><Texto>{"Crear cuenta"}</Texto></ButtonLink>
            <p className="flex items-center justify-center gap-1.5 text-center text-sm text-ink-2">
              <Gift size={15} aria-hidden className="flex-none text-blue" /><Texto>{"Familia u Organización · "}</Texto>{tr(DIAS_PRUEBA_GRATUITA)}<Texto>{" días gratis, sin tarjeta"}</Texto></p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-center text-sm text-ink-2"><Texto>{"¿Te invitaron a una cuenta de CuidaRed?"}</Texto></p>
            <ButtonLink to="/registro" variant="light" fullWidth icon={<KeyRound size={20} aria-hidden />}><Texto>{"Activar mi cuenta"}</Texto></ButtonLink>
          </div>

          {/* DEMO: se elimina al integrar el backend (ver comentario de CUENTAS_DEMO). */}
          <details className="group rounded-md border border-line-soft bg-surface shadow-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-ink-2 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <UserRound size={18} aria-hidden className="text-blue" /><Texto>{"Cuentas de demostración"}</Texto></span>
              <ChevronDown size={18} aria-hidden className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3">
              <p className="px-1 text-xs leading-snug text-muted"><Texto>{"Prototipo: toca una cuenta para rellenar el formulario. Contraseña de todas: "}</Texto><strong className="text-ink">{tr(DEMO_PASSWORD)}</strong>
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {CUENTAS_DEMO.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex min-h-12 w-full flex-col items-start justify-center rounded-sm border border-line-soft bg-bg px-3 py-1.5 text-left text-sm hover:border-blue hover:bg-blue-100"
                      onClick={() => usarDemo(c.email)}
                    >
                      <strong className="text-navy">{tr(c.titulo)}</strong>
                      <span className="text-xs text-muted">{tr(c.detalle)}</span>
                      <span className="wrap-anywhere text-ink-2">{tr(c.email)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
      </form>

      <footer className="mt-5 flex flex-col gap-1 text-center">
        <p className="flex items-start gap-2 rounded-sm bg-blue-100 px-3 py-2.5 text-left text-xs leading-snug text-navy">
          <Siren size={16} aria-hidden className="mt-px flex-none" />
          <span><Texto>{"CuidaRed apoya la coordinación comunitaria y "}</Texto><strong><Texto>{"no sustituye servicios médicos ni de emergencia"}</Texto></strong><Texto>{". En una emergencia llama al 9-1-1."}</Texto></span>
        </p>
        <nav aria-label={tr("Más información")} className="flex flex-wrap items-center justify-center">
          <Link to="/" className={ENLACE_PIE}><Texto>{"Bienvenida"}</Texto></Link>
          <span aria-hidden className="text-muted">
            ·
          </span>
          <Link to="/terminos" className={ENLACE_PIE}><Texto>{"Términos"}</Texto></Link>
          <span aria-hidden className="text-muted">
            ·
          </span>
          <Link to="/privacidad" className={ENLACE_PIE}><Texto>{"Privacidad"}</Texto></Link>
        </nav>
        <p className="text-xs leading-relaxed text-muted">
          {tr(PRODUCTO.copyright)}
          <br /><Texto>{"Proyecto académico del INTEC · Versión "}</Texto>{tr(PRODUCTO.version)}
        </p>
      </footer>
    </AuthScreen>
  )
}
