import { tr } from '@/i18n/traducir'
/*
 * Overlay.tsx — Capas superpuestas: Sheet (panel/diálogo), SuccessOverlay, ToastProvider/useToast.
 * Módulo: kit de componentes UI.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { X } from 'lucide-react'
import { useEffect,useRef,type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icono } from './Icono'

/* ───────────── Modal / Sheet ─────────────
 * Sheet: panel inferior en móvil, diálogo centrado en tablet/escritorio. Cierra con Esc y clic en el fondo.
 * Es modal: Tab y Mayús+Tab no salen del panel, y al cerrar el foco vuelve a donde estaba. `onClose` puede ser una
 * función nueva en cada render (se guarda en una ref): el panel solo toma el foco al abrirse.
 */
const ENFOCABLES = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const cerrar = useRef(onClose)
  useEffect(() => {
    cerrar.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cerrar.current()
        return
      }
      if (e.key !== 'Tab') return
      const panel = ref.current
      const items = [...(panel?.querySelectorAll<HTMLElement>(ENFOCABLES) ?? [])]
      if (!panel || items.length === 0) return
      const primero = items[0]!
      const ultimo = items[items.length - 1]!
      const activo = document.activeElement
      const fuera = !panel.contains(activo)
      if (e.shiftKey && (activo === primero || activo === panel || fuera)) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && (activo === ultimo || fuera)) {
        e.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/45 animate-fade md:items-center md:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={tr(title)}
        className="w-full max-h-[88vh] supports-[height:100dvh]:max-h-[88dvh] flex flex-col bg-bg rounded-t-lg shadow-2 pb-safe outline-none animate-up md:max-w-[520px] md:rounded-lg md:animate-pop"
      >
        <div className="flex flex-none items-center justify-between gap-3 px-5 pt-5 pb-2">
          <h2 className="min-w-0 break-words text-xl font-bold">{tr(title)}</h2>
          <button type="button" className="size-12 flex-none grid place-items-center rounded-full text-ink hover:bg-surface-2" onClick={onClose} aria-label={tr("Cerrar")}>
            <X size={22} />
          </button>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">{tr(children)}</div>
        {footer && <div className="flex flex-none gap-3 border-t border-surface-2 px-5 pt-4 pb-5 [&>*]:min-w-0 [&>*]:flex-1">{tr(footer)}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ───────────── SuccessOverlay ─────────────
 * Confirmación a pantalla completa (la versión breve del patrón «guardado con éxito» es el aviso de `useToast`).
 * Pantallas "Visita registrada correctamente!", "Necesidad registrada correctamente!", "Miembro eliminado…":
 * tarjeta blanca con carita sonriente sobre degradado azul. Se renderiza a pantalla completa por encima del contenido.
 */
export function SuccessOverlay({
  open,
  message,
  onDone,
  duration = 2200,
  icon,
  detail,
}: {
  open: boolean
  message: string
  onDone: () => void
  duration?: number
  icon?: ReactNode
  /** Texto secundario (p. ej. "Pendiente de sincronización"). */
  detail?: ReactNode
}) {
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => done.current(), duration)
    return () => clearTimeout(t)
  }, [open, duration])

  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-[60] grid place-items-center p-6 bg-blue/55 backdrop-blur-[2px] animate-fade cursor-pointer"
      role="status"
      aria-live="polite"
      onClick={onDone}
    >
      <div className="w-[min(100%,320px)] flex flex-col items-center gap-4 px-6 py-8 bg-white rounded-md text-navy text-center shadow-2 animate-pop">
        {icon ?? <Icono nombre="sentiment_satisfied" tamano={56} />}
        <p className="text-xl font-bold">{tr(message)}</p>
        {detail && <div className="text-sm text-ink-2">{tr(detail)}</div>}
      </div>
    </div>,
    document.body,
  )
}

export { ToastProvider,useToast,type AccionToast } from './Toast'
