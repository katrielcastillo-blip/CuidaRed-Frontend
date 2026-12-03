/* Diálogo centrado con foco y fondo inerte nativos. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Aviso, Button, Icono } from '@/components/ui'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import type { CuentaMe } from './client'
import { ROL_TEXTO, TIPO_TEXTO } from './cuentas-datos'
import { AnimacionInvitacion } from './animacion-invitacion'

export function ModalInvitacion({ invitacion, total, ocupada, error, cerrar, resolver }: {
  invitacion: CuentaMe; total: number; ocupada: boolean; error?: string
  cerrar: () => void; resolver: (aceptar: boolean) => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useId(), descripcion = useId()
  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    const anterior = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    elemento.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      elemento.close()
      document.body.style.overflow = overflow
      if (anterior?.isConnected) anterior.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(<dialog ref={dialogo} aria-labelledby={titulo} aria-describedby={descripcion} aria-modal="true"
    data-testid="invitaciones-pendientes" className="modal-invitacion rounded-lg border border-line-soft bg-surface text-ink shadow-2 motion-safe:animate-pop"
    onCancel={event => { event.preventDefault(); if (!ocupada) cerrar() }}>
    <div className="relative grid min-w-0 gap-4 px-5 pt-5 pb-6 sm:px-7 sm:pb-7">
      <button type="button" onClick={cerrar} disabled={ocupada} aria-label={tr('Cerrar invitación')}
        className="absolute top-2 right-2 z-10 grid size-12 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-50">
        <Icono nombre="close" tamano={24} />
      </button>
      <AnimacionInvitacion />
      <header className="grid min-w-0 gap-2 text-center">
        <h2 id={titulo} className="text-xl font-bold text-navy"><Texto>Invitación a una cuenta</Texto></h2>
        <p id={descripcion} className="text-base leading-relaxed wrap-anywhere"><Texto>Te invitaron a </Texto><strong translate="no">{invitacion.nombre}</strong><Texto> con el rol de </Texto><strong>{tr(ROL_TEXTO[invitacion.rol])}</strong>.</p>
      </header>
      <dl className="grid grid-cols-2 gap-3 rounded-md border border-line-soft bg-bg p-3 text-center text-sm">
        <div className="min-w-0"><dt className="text-muted"><Texto>Tipo de cuenta</Texto></dt><dd className="mt-1 font-semibold wrap-anywhere">{tr(TIPO_TEXTO[invitacion.tipo])}</dd></div>
        <div className="min-w-0"><dt className="text-muted"><Texto>Tu rol</Texto></dt><dd className="mt-1 font-semibold wrap-anywhere">{tr(ROL_TEXTO[invitacion.rol])}</dd></div>
      </dl>
      <p className="text-center text-sm leading-relaxed text-ink-2"><Texto>Tu acceso actual se conserva. Este rol se aplicará únicamente a esta cuenta.</Texto></p>
      {error && <Aviso tipo="error">{tr(error)}</Aviso>}
      <div className="grid grid-cols-2 gap-3">
        <Button size="sm" loading={ocupada} disabled={ocupada} onClick={() => resolver(true)}><Texto>Aceptar</Texto></Button>
        <Button size="sm" variant="outline" disabled={ocupada} onClick={() => resolver(false)}><Texto>Rechazar</Texto></Button>
      </div>
      {total > 1 && <p className="text-center text-sm text-muted">{tr(`Invitaciones pendientes: ${total}`)}</p>}
    </div>
  </dialog>, document.body)
}
