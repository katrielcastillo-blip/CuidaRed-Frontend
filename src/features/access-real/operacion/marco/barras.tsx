import { tr } from '@/i18n/traducir'
/*
 * barras.tsx — Barra superior (pantallas principales), barra secundaria (resto) y acciones de cabecera.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BotonVolver, Icono } from '@/components/ui'
import { iniciales } from './modulos'

const BOTON_BASE = 'relative grid size-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const BOTON_REDONDO = `${BOTON_BASE} bg-white/[.14] text-white hover:bg-white/25`
const BOTON_AVISO = `${BOTON_BASE} bg-warning-100 text-ink`

export type DatosCabecera = {
  raiz: string
  enLinea: boolean
  /** La campana solo existe para quien recibe avisos de alertas. */
  mostrarAvisos: boolean
  pendientes: number
  cuidadosPendientes?: number
  mostrarCuidados?: boolean
  nombreUsuario: string
}

export function AccionesCabecera({ raiz, enLinea, mostrarAvisos, pendientes, nombreUsuario, cuidadosPendientes = 0, mostrarCuidados }: DatosCabecera) {
  return <div className="flex flex-none items-center gap-2">
    {mostrarCuidados && <Link to={`${raiz}/agenda`} className={`${BOTON_REDONDO} hidden md:grid`} title={tr('Pendientes de cuidado')}
      aria-label={tr(cuidadosPendientes > 0 ? `Cuidados pendientes: ${cuidadosPendientes}` : 'Consultar agenda de cuidado')}>
      <Icono nombre="checklist" />
      {cuidadosPendientes > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-navy bg-danger px-1 text-[11px] font-bold leading-none text-white">{cuidadosPendientes > 99 ? '99+' : cuidadosPendientes}</span>}
    </Link>}
    <Link to={`${raiz}/conexion`} className={enLinea ? BOTON_REDONDO : BOTON_AVISO}
      aria-label={tr(`Conexión y sincronización: ${enLinea ? 'en línea' : 'sin conexión'}`)} title={tr("Conexión y sincronización")}>
      <Icono nombre={enLinea ? 'cloud_done' : 'cloud_off'} />
    </Link>
    {mostrarAvisos && <Link to={`${raiz}/notificaciones`} className={BOTON_REDONDO} title={tr("Notificaciones")}
      aria-label={tr(pendientes > 0 ? `Notificaciones, ${pendientes} sin leer` : 'Notificaciones')}>
      <Icono nombre="notifications" />
      {pendientes > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-navy bg-danger px-1 text-[11px] leading-none font-bold text-white">
        {tr(pendientes > 99 ? '99+' : pendientes)}
      </span>}
    </Link>}
    {/* Por ahora «Mi perfil» es la pantalla existente de la cuenta de la persona (/cuenta). */}
    <Link to="/cuenta" aria-label={tr("Mi cuenta")} title={tr("Mi perfil")}
      className="grid size-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
      <span aria-hidden className="grid size-10 place-items-center rounded-full bg-blue-100 text-ayuda font-semibold text-navy">{tr(iniciales(nombreUsuario))}</span>
    </Link>
    <span role="status" className="sr-only">{tr(enLinea ? '' : 'Sin conexión')}</span>
  </div>
}

/**
 * Control de regreso de la barra secundaria (regla R1): solo la flecha, de 48 px, con nombre accesible («Volver» o, si la
 * pantalla lo indica, «Volver a Visitas»). Vuelve a Inicio o, en las pantallas que se abren desde cualquier parte, a la
 * pantalla anterior.
 */
export function EnlaceVolver({ destino, historial, accion, etiqueta = 'Volver' }: { destino: string; historial?: boolean; accion?: () => void; etiqueta?: string }) {
  const navigate = useNavigate()
  const { key } = useLocation()
  const volver = (event: MouseEvent<HTMLElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (accion) {
      event.preventDefault()
      accion()
      return
    }
    if (!historial || key === 'default') return
    event.preventDefault()
    navigate(-1)
  }
  return <BotonVolver to={destino} onClick={volver} etiqueta={etiqueta} />
}

const TITULO = 'min-w-0 flex-1 truncate text-tarjeta text-white'

/**
 * Título de la barra de una pantalla principal: nombre de la cuenta y, debajo, la persona con su rol
 * («Edgardo Santos · Administrador»). En las secundarias es solo el título de la pantalla.
 */
function TituloBarra({ titulo, subtitulo }: { titulo: string; subtitulo?: string }) {
  if (!subtitulo) return <h1 className={TITULO}>{tr(titulo)}</h1>
  return <div className="grid min-w-0 flex-1 leading-tight">
    <h1 className="truncate text-tarjeta text-white">{tr(titulo)}</h1>
    <p className="truncate text-ayuda text-blue-100">{tr(subtitulo)}</p>
  </div>
}

/** Móvil, pantallas principales: nombre de la cuenta, persona y rol, y acciones. */
export function BarraSuperior({ titulo, subtitulo, ...datos }: DatosCabecera & { titulo: string; subtitulo?: string }) {
  return <header className="bg-navy pt-[var(--safe-top)] shadow-1 md:hidden">
    <div className="flex min-h-16 items-center gap-2 ps-4 pe-2">
      <TituloBarra titulo={titulo} subtitulo={subtitulo} />
      <AccionesCabecera {...datos} />
    </div>
  </header>
}

/** Móvil, pantallas secundarias: volver y título, sin barra inferior. */
export function BarraSecundaria({ titulo, destino, historial, accion, etiquetaVolver }: { titulo: string; destino: string; historial?: boolean; accion?: () => void; etiquetaVolver?: string }) {
  return <header className="bg-grad-encabezado pt-[var(--safe-top)] shadow-1 md:hidden">
    <div className="flex min-h-16 items-center gap-1 ps-2 pe-4">
      <EnlaceVolver destino={destino} historial={historial} accion={accion} etiqueta={etiquetaVolver} />
      <h1 className={TITULO}>{tr(titulo)}</h1>
    </div>
  </header>
}

/** Tablet y escritorio: una sola cabecera de contenido con las acciones de la barra superior. */
export function CabeceraEscritorio({ titulo, subtitulo, volver, ...datos }: DatosCabecera & { titulo: string; subtitulo?: string; volver?: ReactNode }) {
  return <header className="hidden bg-navy shadow-1 md:block">
    <div className="mx-auto flex min-h-[var(--appbar-h)] max-w-[calc(var(--content-max)+var(--gutter)*2)] items-center gap-3 px-[var(--gutter)]">
      {tr(volver)}
      <TituloBarra titulo={titulo} subtitulo={subtitulo} />
      <AccionesCabecera {...datos} />
    </div>
  </header>
}
