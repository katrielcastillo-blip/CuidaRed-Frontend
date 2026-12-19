import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * ayuda.tsx — Ayuda, asistente privado e instalación; preguntas frecuentes dentro de Aprende.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { useInstalarApp } from '@/components/pwa'
import { Icono } from '@/components/ui'
import { useEffect,useId,useRef,useState } from 'react'
import { Link,useLocation } from 'react-router-dom'
import { Asistente } from './asistente'
import type { ContextoAsistente } from './asistente-modelo'
import { OPCION_INSTALAR,OPCIONES_AYUDA } from './datos-ayuda'
import { useCapa } from './use-capa'

const SOBRE_BARRA = 'fixed right-4 bottom-[calc(var(--bottomnav-h)+16px+var(--safe-bottom))] md:right-6 md:bottom-6'
const SIN_BARRA = 'fixed right-4 bottom-[calc(16px+var(--safe-bottom))] md:right-6 md:bottom-6'
const BOTON = 'grid size-14 place-items-center rounded-full shadow-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const OPCION = 'flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-base font-semibold text-ink hover:bg-blue-100 focus-visible:-outline-offset-2'

export function AyudaFlotante({ raiz, sinBarraInferior, asistente }: { raiz: string; sinBarraInferior?: boolean; asistente?: ContextoAsistente }) {
  const { key: ubicacion } = useLocation()
  const [abiertaEn, setAbiertaEn] = useState<string | null>(null)
  if (abiertaEn !== null && abiertaEn !== ubicacion) setAbiertaEn(null)
  const abierta = abiertaEn !== null
  const [chatAbierto, setChatAbierto] = useState(false)
  const { estado } = useInstalarApp()
  const opciones = estado === 'instalable' || estado === 'ios' ? [...OPCIONES_AYUDA, OPCION_INSTALAR] : OPCIONES_AYUDA
  const disparador = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const devolverFoco = useRef(false)
  const titulo = useId()
  const cerrar = (devolverFoco: boolean) => {
    setAbiertaEn(null)
    focoAlCerrar(devolverFoco)
  }
  const focoAlCerrar = (devolver: boolean) => { devolverFoco.current = devolver }
  useEffect(() => {
    if (!abierta && !chatAbierto && devolverFoco.current) {
      disparador.current?.focus({ preventScroll: true })
      devolverFoco.current = false
    }
  }, [abierta, chatAbierto])
  useCapa(abierta, () => cerrar(true), panel)
  return <>
    <button ref={disparador} type="button" aria-label={tr("Ayuda")} aria-haspopup="dialog" aria-expanded={abierta}
      aria-hidden={abierta || chatAbierto || undefined} tabIndex={abierta || chatAbierto ? -1 : undefined}
      onClick={() => setAbiertaEn(ubicacion)} className={`${sinBarraInferior ? SIN_BARRA : SOBRE_BARRA} ${BOTON} z-40 bg-navy text-white ring-2 ring-white hover:bg-blue-principal ${abierta || chatAbierto ? 'opacity-0 pointer-events-none' : ''}`}>
      {/* Figma «Ayuda flotante · Cerrado»: logosímbolo en negativo (blanco) sobre el círculo azul noche. */}
      <img src="/brand/logosimbolo.png" alt="" width={172} height={205} className="h-9 w-auto brightness-0 invert" />
    </button>
    {abierta && <div className="fixed inset-0 z-50 bg-navy/50 animate-fade" onMouseDown={(event) => event.target === event.currentTarget && cerrar(true)}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titulo}
        className={`${sinBarraInferior ? SIN_BARRA : SOBRE_BARRA} flex w-[304px] max-w-[calc(100%-32px)] flex-col items-end gap-3 outline-none animate-up ${sinBarraInferior ? 'max-h-[calc(100dvh-40px-var(--safe-top)-var(--safe-bottom))]' : 'max-h-[calc(100dvh-var(--bottomnav-h)-40px-var(--safe-top)-var(--safe-bottom))]'} md:max-h-[calc(100dvh-48px)]`}>
        <h2 id={titulo} className="sr-only"><Texto>{"Ayuda"}</Texto></h2>
        <ul className="grid min-h-0 w-full gap-1 overflow-y-auto overscroll-contain rounded-2xl border border-line-soft bg-surface p-2 shadow-2">
          {asistente?.cuenta.acceso_operativo && <li className="border-b border-line-soft pb-1"><button type="button" onClick={() => { cerrar(false); setChatAbierto(true) }} className={OPCION}><span className="grid size-9 flex-none place-items-center rounded-lg bg-teal-100 text-navy"><Icono nombre="smart_toy" /></span><span className="min-w-0 wrap-anywhere"><Texto>Asistente operativo</Texto></span></button></li>}
          {opciones.map((opcion) => <li key={opcion.id}>
            <Link to={`${raiz}/${opcion.id}`} onClick={() => cerrar(false)}
              className={OPCION}>
              <span className="grid size-9 flex-none place-items-center rounded-lg bg-blue-100 text-navy"><Icono nombre={opcion.icono} /></span>
              <span className="min-w-0 wrap-anywhere">{tr(opcion.nombre)}</span>
            </Link>
          </li>)}
        </ul>
        <button type="button" onClick={() => cerrar(true)} aria-label={tr("Cerrar ayuda")} className={`${BOTON} bg-surface text-navy hover:bg-blue-100`}>
          <Icono nombre="close" tamano={28} />
        </button>
      </div>
    </div>}
    {asistente?.cuenta.acceso_operativo && <Asistente contexto={asistente} raiz={raiz} abierto={chatAbierto} cerrar={() => { focoAlCerrar(true); setChatAbierto(false) }} />}
  </>
}
