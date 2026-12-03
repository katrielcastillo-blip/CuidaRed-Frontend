import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * MasPage.tsx — "Más opciones" del coordinador (HU-08): Alertas (CU-09/CU-10), Resumen de seguimiento (RF-07),
 * Reportes y estadísticas (RF-08), Agenda de cuidado (Tarea_agenda · Evidencias), Solicitudes de visita (V2),
 * Conexión y sincronización (RF-10 · CU-14), Ayuda en línea, Acerca de CuidaRed, avisos legales (SRS §18.3),
 * Mi perfil y Cerrar sesión. Cada entrada se muestra según puede() (RF-09): en una cuenta Familia, donde el
 * Coordinador gestiona la cuenta, se suman Miembros, Suscripción y plan y Configuración de la cuenta.
 * Módulo: coordinador.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BellRing,
  CalendarCheck,
  ChartColumn,
  ChevronRight,
  CircleHelp,
  CreditCard,
  FileText,
  Info,
  ListOrdered,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserRound,
  UserRoundPlus,
  Users,
} from '@/components/icons'
import type { LucideIcon } from '@/components/icons'
import { useToast } from '@/components/ui'
import { logout } from '@/domain/auth'
import { puede } from '@/domain/permisos'
import { pendientesDelUsuario, usePendientes } from '@/domain/sync'
import { Page, useShell } from '@/layouts/AppShell'
import { useAgenda } from '@/features/agenda/lib/agenda'
import { esAlertaAbierta, useOrgData } from './lib/datos'
import { useSolicitudes } from './solicitudes/lib/solicitudes'

interface Opcion {
  to: string
  icon: LucideIcon
  titulo: string
  texto: string
  extra?: ReactNode
}

export function MasPage() {
  const { base, perfilPath } = useShell()
  const navigate = useNavigate()
  const toast = useToast()
  const { user, alertas } = useOrgData()
  const pendientesSync = usePendientes().length
  const abiertas = useMemo(() => alertas.filter(esAlertaAbierta).length, [alertas])
  const { pendientes: solicitudesPendientes } = useSolicitudes()
  const { evidencias } = useAgenda()
  const porValidar = useMemo(() => evidencias.filter((e) => e.estadoValidacion === 'pendiente').length, [evidencias])

  const salir = () => {
    const sinSincronizar = pendientesDelUsuario().length
    logout()
    if (sinSincronizar)
      toast(`Tienes ${sinSincronizar} registro(s) sin sincronizar guardados en este dispositivo. Se enviarán cuando vuelvas a iniciar sesión con conexión.`, 'info')
    navigate('/inicio', { replace: true })
  }

  const seguimiento: Opcion[] = [
    ...(puede(user, 'alertas:ver')
      ? [
          {
            to: `${base}/alertas`,
            icon: BellRing,
            titulo: 'Alertas',
            texto: 'Revisa y atiende los casos que requieren seguimiento.',
            extra: abiertas > 0 ? <Contador n={abiertas} etiqueta={tr(`${abiertas} alertas sin atender`)} /> : null,
          },
        ]
      : []),
    ...(puede(user, 'resumen:ver')
      ? [{ to: `${base}/resumen`, icon: ListOrdered, titulo: 'Resumen de seguimiento', texto: 'Casos activos ordenados por prioridad, estado o última visita.' }]
      : []),
    ...(puede(user, 'reportes:ver')
      ? [{ to: `${base}/reportes`, icon: ChartColumn, titulo: 'Reportes y estadísticas', texto: 'Adultos registrados, visitas, necesidades frecuentes y casos prioritarios.' }]
      : []),
    ...(puede(user, 'agenda:ver')
      ? [
          {
            to: `${base}/agenda`,
            icon: CalendarCheck,
            titulo: 'Agenda de cuidado',
            texto: 'Tareas asignadas a los cuidadores y evidencias por validar.',
            extra: porValidar > 0 ? <Contador n={porValidar} etiqueta={tr(`${porValidar} evidencias por validar`)} tono="warning" /> : null,
          },
        ]
      : []),
    ...(puede(user, 'visitas:autorizar')
      ? [
          {
            to: `${base}/solicitudes`,
            icon: UserRoundPlus,
            titulo: 'Solicitudes de visita',
            texto: 'Personas externas que piden visitar a un adulto mayor: autoriza o rechaza.',
            extra:
              solicitudesPendientes.length > 0 ? (
                <Contador n={solicitudesPendientes.length} etiqueta={tr(`${solicitudesPendientes.length} solicitudes por autorizar`)} tono="warning" />
              ) : null,
          },
        ]
      : []),
  ]

  // Administración de la cuenta: en Familia no hay Administrador y el Coordinador la gestiona (permisos por tipo de cuenta).
  const cuenta: Opcion[] = [
    ...(puede(user, 'usuarios:gestionar')
      ? [{ to: `${base}/miembros`, icon: Users, titulo: 'Miembros', texto: 'Personas con acceso a la cuenta: agrégalas, cambia su rol o desactívalas.' }]
      : []),
    ...(puede(user, 'cuenta:suscripcion')
      ? [{ to: `${base}/suscripcion`, icon: CreditCard, titulo: 'Suscripción y plan', texto: 'Plan contratado, uso de la cuenta y pagos.' }]
      : []),
    ...(puede(user, 'organizacion:configurar')
      ? [{ to: `${base}/configuracion`, icon: Settings, titulo: 'Configuración de la cuenta', texto: 'Datos de la cuenta y parámetros de seguimiento.' }]
      : []),
  ]

  const sistema: Opcion[] = [
    ...(puede(user, 'sync:usar')
      ? [
          {
            to: `${base}/sincronizacion`,
            icon: RefreshCw,
            titulo: 'Conexión y sincronización',
            texto: 'Estado de la conexión y registros guardados en este dispositivo.',
            extra:
              pendientesSync > 0 ? <Contador n={pendientesSync} etiqueta={tr(`${pendientesSync} registros pendientes de sincronización`)} tono="warning" /> : null,
          },
        ]
      : []),
    { to: perfilPath, icon: UserRound, titulo: 'Mi perfil', texto: 'Consulta y edita los datos de tu cuenta.' },
    { to: `${base}/ayuda`, icon: CircleHelp, titulo: 'Ayuda', texto: 'Guía rápida de uso para tu rol.' },
    { to: `${base}/acerca`, icon: Info, titulo: 'Acerca de CuidaRed', texto: 'Versión, equipo y créditos del proyecto (INTEC).' },
  ]

  const legal: Opcion[] = [
    { to: '/terminos', icon: FileText, titulo: 'Términos de uso', texto: 'Condiciones de uso de la plataforma.' },
    { to: '/privacidad', icon: ShieldCheck, titulo: 'Privacidad', texto: 'Cómo se protegen los datos personales.' },
  ]

  return (
    <Page title={tr("Más")} wide>
      <Grupo id="mas-seguimiento" titulo={tr("Seguimiento")} opciones={seguimiento} />
      <Grupo id="mas-administracion" titulo={tr("Administración de la cuenta")} opciones={cuenta} />
      <Grupo id="mas-cuenta" titulo={tr("Cuenta y sistema")} opciones={sistema} />
      <Grupo id="mas-legal" titulo={tr("Información legal")} opciones={legal} />

      <button
        type="button"
        onClick={salir}
        className="flex items-center gap-3 min-h-16 px-4 py-3 rounded-sm md:rounded-md bg-danger-100 border border-danger text-left text-danger transition hover:bg-[#f6dcd5]"
      >
        <LogOut size={22} className="flex-none" aria-hidden />
        <span className="flex flex-col flex-1 min-w-0">
          <span className="text-base font-bold"><Texto>{"Cerrar sesión"}</Texto></span>
          <span className="hidden md:block text-sm text-ink-2"><Texto>{"Sal de CuidaRed en este dispositivo."}</Texto></span>
        </span>
      </button>
    </Page>
  )
}

function Grupo({ id, titulo, opciones }: { id: string; titulo: string; opciones: Opcion[] }) {
  if (opciones.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="px-1 text-sm font-bold uppercase tracking-wide text-muted">
        {tr(titulo)}
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {opciones.map((o) => (
          <li key={o.to} className="flex min-w-0">
            <Link
              to={o.to}
              className="flex flex-1 items-center gap-3 min-w-0 min-h-16 px-4 py-3 rounded-sm md:rounded-md md:gap-4 md:p-5 bg-bg md:bg-surface border border-line md:border-line-soft text-ink transition hover:bg-blue-100 hover:shadow-1"
            >
              <span className="grid place-items-center flex-none size-7 text-navy md:size-12 md:rounded-md md:bg-blue-100 md:border md:border-blue">
                <o.icon size={22} aria-hidden />
              </span>
              <span className="flex flex-col flex-1 min-w-0 gap-0.5">
                <span className="text-base font-semibold md:text-lg md:font-bold">{tr(o.titulo)}</span>
                <span className="hidden md:block text-sm leading-snug text-muted">{tr(o.texto)}</span>
              </span>
              {tr(o.extra)}
              <ChevronRight size={24} className="flex-none text-[#1f6fd0]" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Contador({ n, etiqueta, tono = 'danger' }: { n: number; etiqueta: string; tono?: 'danger' | 'warning' }) {
  return (
    <span
      className={`flex-none inline-grid place-items-center min-w-6 h-6 px-2 rounded-pill text-xs font-bold text-white ${tono === 'danger' ? 'bg-danger' : 'bg-warning-700'}`}
      aria-label={tr(etiqueta)}
    >
      {tr(n > 99 ? '99+' : n)}
    </span>
  )
}
