import { tr } from '@/i18n/traducir'
/* Avisos temporales de resultado, compartidos por la PWA conectada y la demostración. © 2026 Equipo CuidaRed – INTEC. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EVENTO_TOAST, type OpcionesAviso, type ToastTone } from '@/domain/avisos'
import { Aviso, type TipoAviso } from './Aviso'
import { Icono } from './Icono'

export type AccionToast = { etiqueta: string; alHacer: () => void }
type Toast = { id: number; text: string; tone: ToastTone; accion?: AccionToast; anunciar?: boolean }
type Empujar = (text: string, tone?: ToastTone, accion?: AccionToast, opciones?: OpcionesAviso) => void
const ToastCtx = createContext<Empujar>(() => {})
export const useToast = () => useContext(ToastCtx)
const TIPOS: Record<ToastTone, TipoAviso> = { ok: 'exito', error: 'error', info: 'info', warning: 'advertencia' }

function AvisoTemporal({ aviso, cerrar }: { aviso: Toast; cerrar: (id: number) => void }) {
  const restante = useRef(Math.min(12000, Math.max(aviso.tone === 'error' ? 8000 : 5500, aviso.text.length * 50, aviso.accion ? 8000 : 0)))
  const [puntero, setPuntero] = useState(false)
  const [foco, setFoco] = useState(false)
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const actualizar = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', actualizar)
    return () => document.removeEventListener('visibilitychange', actualizar)
  }, [])
  useEffect(() => {
    if (puntero || foco || !visible) return
    const inicio = performance.now()
    const timer = window.setTimeout(() => cerrar(aviso.id), restante.current)
    return () => { window.clearTimeout(timer); restante.current = Math.max(0, restante.current - (performance.now() - inicio)) }
  }, [aviso.id, cerrar, puntero, foco, visible])
  return <div className="pointer-events-auto motion-safe:animate-up" data-tono={aviso.tone}
    role={aviso.anunciar === false ? undefined : aviso.tone === 'error' ? 'alert' : 'status'} aria-atomic="true"
    onPointerEnter={() => setPuntero(true)} onPointerLeave={() => setPuntero(false)}
    onFocusCapture={() => setFoco(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFoco(false) }}>
    <Aviso tipo={TIPOS[aviso.tone]} role="none" className="items-center gap-2 py-2 ps-3 pe-1 shadow-1">
      <div className="flex min-w-0 items-center gap-2">
        <p className="min-w-0 flex-1 text-sm font-semibold leading-relaxed wrap-anywhere">{tr(aviso.text)}</p>
        {aviso.accion && <button type="button" className="min-h-12 rounded-md px-2 text-sm font-semibold underline underline-offset-2"
          onClick={() => { aviso.accion?.alHacer(); cerrar(aviso.id) }}>{tr(aviso.accion.etiqueta)}</button>}
        <button type="button" aria-label={tr("Cerrar aviso")} className="grid size-12 flex-none place-items-center rounded-md hover:bg-navy/5" onClick={() => cerrar(aviso.id)}>
          <Icono nombre="close" tamano={20} />
        </button>
      </div>
    </Aviso>
  </div>
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const siguiente = useRef(0)
  const cerrar = useCallback((id: number) => setItems((actuales) => actuales.filter((aviso) => aviso.id !== id)), [])
  const push = useCallback<Empujar>((text, tone = 'ok', accion, opciones) => {
    if (!text.trim()) return
    const nuevo = { id: ++siguiente.current, text: text.trim(), tone, accion, ...opciones }
    setItems((actuales) => [...actuales.filter((aviso) => aviso.text !== nuevo.text || aviso.tone !== tone), nuevo].slice(-3))
  }, [])
  useEffect(() => {
    const recibir = (event: Event) => {
      const aviso = (event as CustomEvent<{ text: string; tone: ToastTone } & OpcionesAviso>).detail
      if (typeof aviso?.text === 'string' && Object.hasOwn(TIPOS, aviso.tone)) push(aviso.text, aviso.tone, undefined, { anunciar: aviso.anunciar })
    }
    window.addEventListener(EVENTO_TOAST, recibir)
    return () => window.removeEventListener(EVENTO_TOAST, recibir)
  }, [push])
  return <ToastCtx.Provider value={push}>
    {tr(children)}
    {items.length > 0 && createPortal(<aside aria-label={tr("Avisos de la aplicación")}
      className="no-print pointer-events-none fixed top-[calc(var(--safe-top)+12px)] left-1/2 z-[80] flex w-[min(calc(100vw-24px),460px)] -translate-x-1/2 flex-col gap-2 md:top-6 md:right-6 md:left-auto md:translate-x-0">
      {items.map((aviso) => <AvisoTemporal key={aviso.id} aviso={aviso} cerrar={cerrar} />)}
    </aside>, document.body)}
  </ToastCtx.Provider>
}
