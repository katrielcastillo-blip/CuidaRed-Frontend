import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * AuthScreen.tsx — Esqueleto de las pantallas públicas (inicio de sesión, activación, recuperación, avisos legales).
 * Módulo: auth.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 *  - Móvil: pantalla completa fiel al Figma (encabezado con degradado + hoja redondeada, 16 px de margen lateral).
 *  - ≥768 px: el diseño es solo de teléfono, así que el contenido se centra en una columna de ~520 px (encabezado
 *    incluido, dentro de la misma tarjeta) sobre el fondo de círculos.
 *  - Sin título (inicio de sesión): pantalla "plana" con los círculos del Figma detrás del formulario.
 */
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { EncabezadoPublico, Icono } from '@/components/ui'
import { cn } from '@/lib/cn'
import { Circulos } from './Circulos'
import { LogoBadge } from './LogoBadge'

type Volver = string | true | (() => void)

interface Props {
  /** Con título: encabezado con degradado + hoja (registro, recuperar…). Sin título: pantalla "plana" (login). */
  title?: string
  /** string → ruta · true → historial (o /inicio si se entró directo) · función → acción propia. */
  back?: Volver
  backLabel?: string
  /** registro: azul → navy (Figma Crear cuenta/Términos) · auth: azul → verde (Figma Recuperar contraseña). */
  gradient?: 'registro' | 'auth'
  /** Textos legales: columna más ancha. */
  wide?: boolean
  /** Acceso visible a la portada desde los recorridos de acceso y registro (al pie de la hoja). */
  homeLink?: boolean
  fitViewport?: boolean
  children: ReactNode
}

export function AuthScreen({ title, back, backLabel = 'Volver', gradient = 'registro', wide, homeLink, fitViewport, children }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const retorno = (location.state as { retornoPortada?: unknown } | null)?.retornoPortada
  const portada = typeof retorno === 'string' && /^\/(?:#[a-z][a-z0-9-]*)?$/.test(retorno) ? retorno : '/'

  const volver = () => {
    if (typeof back === 'function') return back()
    if (typeof back === 'string') return navigate(back)
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate('/inicio')
  }

  const conCabecera = title !== undefined

  return (
    <div data-auth-fit={fitViewport || undefined} className="relative isolate min-h-dvh overflow-clip bg-bg">
      <Circulos compacto={fitViewport} />
      {homeLink && fitViewport && <Link to={portada} aria-label={tr("Volver a la portada")} title={tr("Volver a la portada")} className="absolute left-2 top-[max(24px,var(--safe-top))] z-10 grid size-12 place-items-center rounded-sm text-navy hover:bg-blue-100"><Icono nombre="arrow_back" /></Link>}
      <div className={cn('relative z-[1] mx-auto flex min-h-dvh w-full flex-col md:items-center md:justify-center md:px-6', fitViewport ? 'md:py-2' : 'md:py-10')}>
        <section
          className={cn(
            'flex w-full min-w-0 flex-1 flex-col',
            'md:flex-none md:overflow-hidden md:rounded-[28px] md:bg-bg',
            fitViewport ? 'md:border md:border-surface-2 md:shadow-[0_12px_36px_rgba(12,59,110,0.12)]' : 'md:shadow-[0_28px_60px_-16px_rgba(12,59,110,0.32),0_4px_14px_rgba(12,59,110,0.1)]',
            wide ? 'md:max-w-[760px]' : fitViewport ? 'md:max-w-[456px]' : 'md:max-w-[520px]',
          )}
        >
          {conCabecera && (
            <EncabezadoPublico
              titulo={tr(title)}
              className={fitViewport ? 'md:relative md:pb-10 md:pt-2 md:[&>div]:absolute md:[&>div]:left-2 md:[&>div]:top-1 md:[&>div]:w-12 md:[&>h1]:min-h-12 md:[&>h1]:content-center md:[&>h1]:px-12 md:[&>h1]:text-seccion' : undefined}
              tono={gradient === 'auth' ? 'verde' : 'azul'}
              onVolver={back !== undefined ? volver : undefined}
              etiquetaVolver={backLabel}
            >
              {fitViewport && <LogoBadge className="absolute right-3 top-3 hidden size-8 md:block" />}
            </EncabezadoPublico>
          )}
          <div
            className={cn(
              'relative flex flex-1 flex-col',
              fitViewport ? 'px-5 md:px-8' : 'px-4 md:px-10',
              conCabecera
                ? cn('-mt-8 rounded-t-[32px] bg-bg pb-[max(32px,calc(var(--safe-bottom)+24px))] pt-6', fitViewport ? 'md:pt-4 md:pb-4 md:[&_.text-cuerpo]:text-base md:[&_.text-ayuda]:text-sm md:[&_form]:gap-3 md:[&_form]:mt-3 md:[&_form>h2]:text-lg'  : 'md:pb-10')
                : fitViewport ? 'pb-[max(20px,var(--safe-bottom))] pt-[max(64px,calc(var(--safe-top)+48px))] md:pt-6 md:pb-6' : 'pb-[max(24px,calc(var(--safe-bottom)+16px))] pt-[calc(min(100vw,100vh)/428*215)] md:pb-10 md:pt-11',
              wide && 'md:px-[clamp(40px,6vw,72px)]',
            )}
          >
            {tr(children)}
            {homeLink && !fitViewport && (
              <nav aria-label={tr("Navegación pública")} className="mt-4 flex justify-center">
                <Link
                  to={portada}
                  className="inline-flex min-h-12 items-center gap-1.5 rounded-sm px-3 text-cuerpo font-semibold text-navy underline underline-offset-[3px] hover:bg-blue-100 focus-visible:outline-blue"
                >
                  <Icono nombre="arrow_back" tamano={20} /><Texto>{" Volver a la portada"}</Texto></Link>
              </nav>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
