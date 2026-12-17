/* Detalle accesible de un pendiente sin perder filtros ni posición de la agenda. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button, Icono } from '@/components/ui'
import { tr } from '@/i18n/traducir'

export function PanelSeguimiento({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const tituloId = useId()
  useEffect(() => {
    const dialogo = ref.current!, anterior = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    dialogo.showModal(); document.body.style.overflow = 'hidden'
    return () => { dialogo.close(); document.body.style.overflow = overflow; if (anterior?.isConnected) anterior.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={ref} aria-labelledby={tituloId} onCancel={e => { e.preventDefault(); cerrar() }}
    onClick={e => { if (e.target !== e.currentTarget) return; const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cerrar() }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-card border border-line-soft bg-surface p-4 text-ink shadow-2 backdrop:bg-navy/45 sm:p-6">
    <header className="mb-4 flex items-center justify-between gap-3"><h2 id={tituloId} className="text-xl font-bold">{tr(titulo)}</h2>
      <Button variant="ghost" size="sm" aria-label={tr('Cerrar detalle')} onClick={cerrar}><Icono nombre="close" /></Button></header>
    <div className="grid min-w-0 gap-4">{children}</div>
  </dialog>
}
