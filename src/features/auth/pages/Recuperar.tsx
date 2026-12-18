import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Recuperar.tsx — "/recuperar": solicita un código de un solo uso para restablecer la contraseña.
 * Responde siempre con el mismo mensaje, exista o no el correo.
 * Módulo: auth (SRS §8.2.2.3.5 b "recuperación segura de contraseñas" y l "mensajes genéricos").
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, MailCheck } from '@/components/icons'
import { Button, ButtonLink, TextField } from '@/components/ui'
import { useEnLinea } from '@/domain/conectividad'
import { AuthScreen } from '../components/AuthScreen'
import { LogoBadge } from '../components/LogoBadge'
import { Acciones, Aviso, Lead } from '../components/Piezas'
import { MENSAJE_GENERICO_RECUPERACION, solicitarRecuperacion } from '../lib/recuperacion'
import { errorEmail, normalizarEmail } from '../lib/validar'

export default function Recuperar() {
  const navigate = useNavigate()
  const enLinea = useEnLinea()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [general, setGeneral] = useState<string>()
  const [enviando, setEnviando] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)

  const enviar = async (e?: FormEvent) => {
    e?.preventDefault()
    if (enviando) return
    const err = errorEmail(email)
    setError(err)
    if (err) return
    setEnviando(true)
    try {
      const res = await solicitarRecuperacion(email)
      if (res.ok) {
        setCodigo(res.codigoDemo)
        setGeneral(undefined)
      } else setGeneral(res.error)
    } finally {
      setEnviando(false)
    }
  }

  const correo = normalizarEmail(email)

  return (
    <AuthScreen title={tr("Recuperar contraseña")} back="/inicio" gradient="auth">
      {codigo ? (
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-col items-center gap-3.5 text-center" role="status">
            <span className="grid size-[72px] place-items-center rounded-full bg-teal-100 text-teal">
              <MailCheck size={36} aria-hidden />
            </span>
            <h2 className="text-2xl text-navy"><Texto>{"Revisa tu correo"}</Texto></h2>
            <p className="text-pretty leading-normal text-ink-2">{tr(MENSAJE_GENERICO_RECUPERACION)}</p>
            <p className="wrap-anywhere text-sm font-semibold text-ink">{correo}</p>
          </div>

          <div className="rounded-md border-2 border-dashed border-blue bg-blue-100 px-4 py-3.5 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-semibold text-navy">
              <FlaskConical size={18} aria-hidden /><Texto>{" Modo demostración"}</Texto></p>
            <p className="mt-1 text-sm text-ink-2"><Texto>{"Esta versión no envía correos. Este código llegaría por correo:"}</Texto></p>
            <p className="mt-2 font-mono text-[2rem] font-bold tracking-[0.3em] text-navy" aria-label={tr(`Código: ${codigo.split('').join(' ')}`)}>
              {tr(codigo)}
            </p>
            <p className="mt-1 text-xs text-muted"><Texto>{"Solo funciona si el correo pertenece a una cuenta activa."}</Texto></p>
          </div>

          <Acciones>
            <Button fullWidth onClick={() => navigate('/restablecer', { state: { email: correo } })}><Texto>{"Ingresar el código"}</Texto></Button>
            <Button variant="light" fullWidth loading={enviando} disabled={!enLinea} onClick={() => void enviar()}><Texto>{"Enviar otro código"}</Texto></Button>
            <ButtonLink to="/inicio" variant="ghost" fullWidth><Texto>{"Volver a iniciar sesión"}</Texto></ButtonLink>
          </Acciones>
        </div>
      ) : (
        <form className="flex min-w-0 flex-1 flex-col gap-5" onSubmit={enviar} noValidate aria-busy={enviando || undefined}>
          <div className="my-auto flex flex-col gap-5 py-4 md:my-0 md:py-0">
            <LogoBadge />
            <Lead><Texto>{"Escribe el correo de tu cuenta. Te enviaremos un código de 6 dígitos para crear una contraseña nueva."}</Texto></Lead>
            {!enLinea && <Aviso tono="offline"><Texto>{"Sin conexión: necesitas internet para recuperar tu contraseña."}</Texto></Aviso>}
            <TextField
              label={tr("Correo electrónico")}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="ejemplo@correo.com"
              value={email}
              error={tr(error)}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(undefined)
                setGeneral(undefined)
              }}
            />
            {general && <Aviso tono="error">{tr(general)}</Aviso>}
          </div>
          <Acciones>
            <Button type="submit" fullWidth loading={enviando} disabled={!enLinea}><Texto>{"Enviar código"}</Texto></Button>
            <ButtonLink to="/restablecer" variant="ghost" fullWidth><Texto>{"Ya tengo un código"}</Texto></ButtonLink>
          </Acciones>
        </form>
      )}
    </AuthScreen>
  )
}
