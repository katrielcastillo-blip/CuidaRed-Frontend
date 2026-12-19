import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Piezas.tsx — Piezas compartidas por los formularios públicos y de cuenta: avisos, acciones, casilla de
 * aceptación de términos y lista en vivo de requisitos de contraseña.
 * Módulo: auth (SRS §8.2.2.3.5 b: política de contraseñas robustas · Ley 172-13: consentimiento).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Aviso as AvisoKit, ButtonLink, Checkbox, Icono, RequisitosContrasena, type RequisitoContrasenaDatos, type TipoAviso } from '@/components/ui'
import { REGLAS_PASSWORD } from '@/domain/seguridad'

/* ───────────── Avisos ───────────── */
type TonoAviso = 'error' | 'info' | 'warning' | 'offline' | 'exito'

const TIPO_AVISO: Record<TonoAviso, TipoAviso> = { error: 'error', info: 'info', warning: 'advertencia', offline: 'advertencia', exito: 'exito' }

/** Recuadro de aviso con icono (error, información, éxito, advertencia o sin conexión). Usa el `Aviso` del kit (Figma). */
export function Aviso({ tono = 'info', icono, children, className }: { tono?: TonoAviso; icono?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <AvisoKit tipo={TIPO_AVISO[tono]} icono={icono ?? (tono === 'offline' ? 'wifi_off' : undefined)} className={className}>
      {tr(children)}
    </AvisoKit>
  )
}

/** Botones al pie del formulario (abajo del todo en móvil, como en el Figma). */
export function Acciones({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex flex-col gap-3.5 pt-6 [&>a]:text-[clamp(16px,4.67vw,20px)] [&>button]:text-[clamp(16px,4.67vw,20px)]">{tr(children)}</div>
}

/** Párrafo introductorio centrado. */
export function Lead({ children }: { children: ReactNode }) {
  return <p className="text-pretty text-center leading-normal text-ink-2">{tr(children)}</p>
}

/** Regreso de las pantallas públicas sin barra del portal (R1): solo la flecha, de 48 px, con su texto accesible. */
export function BotonVolver({ to, etiqueta, state, className }: { to: string; etiqueta: string; state?: unknown; className?: string }) {
  return (
    <Link
      to={to}
      state={state}
      aria-label={tr(etiqueta)}
      title={tr(etiqueta)}
      className={'grid size-12 flex-none place-items-center rounded-sm text-navy hover:bg-blue-100 focus-visible:outline-blue' + (className ? ' ' + className : '')}
    >
      <Icono nombre="arrow_back" />
    </Link>
  )
}

/** Enlace de texto subrayado con área táctil de 48 px. */
export const ENLACE = 'inline-flex min-h-12 items-center font-semibold text-blue-principal underline underline-offset-[3px] hover:text-navy'

/** Título de cada paso de un formulario público (Figma: 20/28 semibold). Recibe el foco al cambiar de paso si se le pasa `ref`. */
export const TITULO_PASO = 'text-seccion font-semibold text-ink outline-none'

/** "¿Ya tienes una cuenta? Iniciar sesión" (Figma: pregunta gris y enlace de texto debajo). */
export function YaTienesCuenta() {
  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-cuerpo text-muted"><Texto>{"¿Ya tienes una cuenta?"}</Texto></p>
      <ButtonLink to="/inicio" variant="ghost"><Texto>{"Iniciar sesión"}</Texto></ButtonLink>
    </div>
  )
}

/** Casilla obligatoria de aceptación de Términos y Política de Privacidad (consentimiento informado). */
export function CasillaLegal({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Checkbox
        checked={checked}
        aria-invalid={!!error || undefined}
        onChange={(e) => onChange(e.target.checked)}
        className="leading-snug"
        label={
          <><Texto>{"He leído y acepto los "}</Texto><Link to="/terminos"><Texto>{"Términos y Condiciones"}</Texto></Link><Texto>{" y la "}</Texto><Link to="/privacidad"><Texto>{"Política de Privacidad"}</Texto></Link><Texto>{" de CuidaRed."}</Texto></>
        }
      />
      {error && <Aviso tono="error">{tr(error)}</Aviso>}
    </div>
  )
}

/**
 * Requisitos de la contraseña con en vivo (círculo gris pendiente, check verde cumplido) (política de contraseñas robustas). Incluye, si se pasa
 * `confirmar`, la comprobación de que ambas contraseñas coinciden.
 */
export function RequisitosPassword({ password, confirmar, id, compacto = false }: { password: string; confirmar?: string; id?: string; compacto?: boolean }) {
  const reglas: RequisitoContrasenaDatos[] = REGLAS_PASSWORD.map((r) => ({ id: r.id, texto: compacto ? (r.id === 'simbolo' ? 'Un símbolo (! @ # $)' : r.id === 'mayus' ? 'Una mayúscula' : r.id === 'minus' ? 'Una minúscula' : r.texto) : r.texto, cumplido: r.ok(password) }))
  if (confirmar !== undefined) reglas.push({ id: 'coinciden', texto: compacto ? 'Contraseñas iguales' : 'Ambas contraseñas coinciden', cumplido: !!confirmar && confirmar === password })
  return <RequisitosContrasena id={id} requisitos={reglas} />
}
