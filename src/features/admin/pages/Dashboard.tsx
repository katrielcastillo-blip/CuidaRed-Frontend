import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Dashboard.tsx — Inicio del Administrador: visión general de la cuenta (indicadores, alertas activas por urgencia,
 * seguimiento RF-05, tareas de agenda pendientes (Tarea_agenda), uso del plan (Plan.Limite_Envejecientes /
 * Limite_Usuarios; el voluntario ocasional no cuenta), miembros por rol, estadísticas) y accesos a los módulos
 * administrativos (alertas, reportes y estadísticas, solicitudes de visita, miembros, roles y permisos, configurar la
 * organización, plan y suscripción, auditoría). Cada acceso solo aparece si el rol tiene el permiso (puede()).
 * Módulo: admin (SRS §13.1 "Panel de gestión y supervisión" · §8.2.2.1.18 Operabilidad · RF-04 · RF-05 · RF-09).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  BellRing,
  CalendarCheck,
  CreditCard,
  CalendarClock,
  ChartColumn,
  ChevronRight,
  ClipboardCheck,
  HandHeart,
  KeyRound,
  PersonStanding,
  ScrollText,
  Settings,
  ShieldAlert,
  TrendingUp,
  Users,
  type LucideIcon,
} from '@/components/icons'
import { Avatar, Badge, RIESGO_VISUAL } from '@/components/ui'
import { nombreCompleto, ROL_LABEL, useSession, useUser } from '@/domain/auth'
import { fechaCorta, fechaLarga, hhmmA12, todayISO } from '@/domain/dates'
import { puede, type Accion } from '@/domain/permisos'
import { tipoDeCuenta } from '@/domain/planes'
import type { SeveridadAlerta } from '@/domain/types'
import { cn } from '@/lib/cn'
import { Page, useShell } from '@/layouts/AppShell'
import { BarraUso } from '../components/BarraUso'
import { hace, nombreCorto } from '../lib/datos'
import { ESTADO_SUSCRIPCION, precioPlan } from '../lib/plan'
import { rolesDeTipo } from '../lib/permisos'
import { useResumen, type AlertaReciente } from '../lib/resumen'

const SEVERIDAD: Record<SeveridadAlerta, { label: string; chip: string; borde: string; visual: (typeof RIESGO_VISUAL)['alto'] }> = {
  alta: { label: 'Alta', chip: 'bg-danger-100 text-danger', borde: 'border-l-danger', visual: RIESGO_VISUAL.alto },
  media: { label: 'Media', chip: 'bg-warning-100 text-warning-700', borde: 'border-l-warning', visual: RIESGO_VISUAL.medio },
  baja: { label: 'Baja', chip: 'bg-teal-100 text-success-700', borde: 'border-l-success-700', visual: RIESGO_VISUAL.bajo },
}

const TITULO_SECCION = 'text-xl font-bold text-ink'
const VER_TODO = 'inline-flex items-center gap-1 min-h-12 px-1 text-sm font-bold text-navy hover:underline'

export default function Dashboard() {
  const user = useUser()
  const { org } = useSession()
  const { base } = useShell()
  const r = useResumen()
  const tipo = tipoDeCuenta(org)
  const roles = rolesDeTipo(tipo)
  const veMiembros = puede(user, 'usuarios:gestionar')
  const con = (accion: Accion, ruta: string) => (puede(user, accion) ? `${base}/${ruta}` : undefined)

  const visitasMes = r.visitasPorMes.at(-1)?.total ?? 0

  return (
    <Page title={tr("Panel de administración")} wide>
      <header className="flex flex-col gap-0.5">
        <h2 className="text-2xl font-bold text-ink"><Texto>{"Hola, "}</Texto>{user.nombre}</h2>
        <p className="text-sm text-muted first-letter:uppercase">{tr(fechaLarga())}</p>
      </header>

      {/* ───── KPIs ───── */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" aria-label={tr("Indicadores de la organización")}>
        <Link
          to={`${base}/alertas`}
          className="col-span-2 md:col-span-3 lg:col-span-1 lg:row-span-2 flex flex-col justify-between gap-4 p-5 rounded-md border border-danger bg-[#f3d3cf] text-ink transition-shadow hover:shadow-2"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-xl font-bold"><Texto>{"Alertas sin atender"}</Texto></span>
            <BellRing size={24} className="text-danger flex-none" aria-hidden />
          </span>
          <span className="text-5xl font-bold leading-none">{tr(r.alertasSinAtender)}</span>
          <span className="flex flex-wrap gap-2" aria-label={tr("Por nivel de urgencia")}>
            {(Object.keys(SEVERIDAD) as SeveridadAlerta[]).map((s) => {
              const v = SEVERIDAD[s]
              return (
                <span key={s} className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-bold bg-white/80', v.visual.color)}>
                  <v.visual.Icono size={12} strokeWidth={3} aria-hidden />
                  <span className="text-ink">
                    {tr(v.label)}: {tr(r.porUrgencia[s])}
                  </span>
                </span>
              )
            })}
          </span>
        </Link>

        <Kpi
          to={con('adultos:ver', 'adultos')}
          icono={PersonStanding}
          label={tr("Adultos activos")}
          valor={r.adultosActivos}
          extra={
            r.tendenciaAdultos !== null && (
              <span className="inline-flex items-center gap-0.5 px-2 rounded-pill bg-teal-100 text-success-700 text-[11px] font-bold leading-4" title={tr("Altas de los últimos 30 días")}>
                <TrendingUp size={12} aria-hidden />+{tr(r.tendenciaAdultos)}%
              </span>
            )
          }
        />
        <Kpi
          to={con('alertas:ver', 'alertas')}
          icono={ShieldAlert}
          label={tr("Casos prioritarios abiertos")}
          valor={r.prioritariosAbiertos}
          alerta={r.prioritariosAbiertos > 0}
          nota="Riesgo alto o medicamentos pendientes"
        />
        <Kpi
          to={con('resumen:ver', 'resumen')}
          icono={CalendarClock}
          label={tr(`Más de ${r.umbralDias} días sin visita`)}
          valor={r.sinVisita.length}
          alerta={r.sinVisita.length > 0}
          nota="Seguimiento familiar (RF-05)"
        />
        <Kpi
          to={con('resumen:ver', 'resumen')}
          icono={HandHeart}
          label={tr("Necesidades pendientes")}
          valor={r.necesidadesPendientes}
          nota={`${r.necesidadesEnProceso} en proceso`}
        />
        <Kpi
          to={con('usuarios:gestionar', 'miembros')}
          icono={Users}
          label={tr("Miembros activos")}
          valor={r.usuariosActivos}
          nota={r.invitados > 0 ? `${r.invitados} invitación(es) pendiente(s)` : `${r.usuariosPorRol.cuidador} cuidadores · sin invitaciones pendientes`}
        />
        <Kpi to={con('reportes:ver', 'reportes')} icono={CalendarCheck} label={tr("Visitas este mes")} valor={visitasMes} nota="Sin contar canceladas" />
      </section>

      {/* ───── Módulos administrativos (cada acceso exige su permiso) ───── */}
      <section className="flex flex-col gap-3" aria-labelledby="h-accesos">
        <div className="flex items-center justify-between gap-3">
          <h2 id="h-accesos" className={TITULO_SECCION}><Texto>{"Administración"}</Texto></h2>
          <Link to={`${base}/mas`} className={VER_TODO}><Texto>{"Más opciones "}</Texto><ChevronRight size={16} aria-hidden />
          </Link>
        </div>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {puede(user, 'alertas:ver') && <Acceso to={`${base}/alertas`} icono={BellRing} titulo={tr("Alertas")} />}
          {puede(user, 'reportes:ver') && <Acceso to={`${base}/reportes`} icono={ChartColumn} titulo={tr("Reportes y estadísticas")} />}
          {puede(user, 'visitas:autorizar') && <Acceso to={`${base}/solicitudes`} icono={ClipboardCheck} titulo={tr("Solicitudes de visita")} />}
          {veMiembros && <Acceso to={`${base}/miembros`} icono={Users} titulo={tr("Miembros")} />}
          {veMiembros && <Acceso to={`${base}/roles`} icono={KeyRound} titulo={tr("Roles y permisos")} />}
          {puede(user, 'organizacion:configurar') && (
            <Acceso to={`${base}/configuracion`} icono={Settings} titulo={tr(tipo === 'familia' ? 'Configurar cuenta' : 'Configurar organización')} />
          )}
          {puede(user, 'cuenta:suscripcion') && <Acceso to={`${base}/suscripcion`} icono={CreditCard} titulo={tr("Plan y suscripción")} />}
          {puede(user, 'auditoria:ver') && <Acceso to={`${base}/auditoria`} icono={ScrollText} titulo={tr("Auditoría")} />}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8 lg:items-start">
        <div className="flex flex-col gap-6 min-w-0">
          {/* Alertas por atender */}
          <section className="flex flex-col gap-3" aria-labelledby="h-alertas">
            <div className="flex items-center justify-between gap-3">
              <h2 id="h-alertas" className={TITULO_SECCION}><Texto>{"Alertas por atender"}</Texto></h2>
              <Link to={`${base}/alertas`} className={VER_TODO}><Texto>{"Ver todas "}</Texto><ChevronRight size={16} aria-hidden />
              </Link>
            </div>
            {r.alertasRecientes.length === 0 ? (
              <p className="p-4 rounded-md bg-surface shadow-1 text-muted"><Texto>{"No hay alertas pendientes. ¡Buen trabajo!"}</Texto></p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
                {r.alertasRecientes.map((x) => (
                  <li key={x.alerta.id} className="flex min-w-0">
                    <AlertaCard x={x} to={`${base}/alertas/${x.alerta.id}`} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Agenda: tareas pendientes */}
          {puede(user, 'agenda:ver') && <AgendaPendiente r={r} base={base} />}

          {/* Seguimiento RF-05 */}
          <section className="flex flex-col gap-3" aria-labelledby="h-sinvisita">
            <div className="flex items-center justify-between gap-3">
              <h2 id="h-sinvisita" className={TITULO_SECCION}><Texto>{"Sin visita hace más de "}</Texto>{tr(r.umbralDias)}<Texto>{" días"}</Texto></h2>
              <Link to={`${base}/configuracion`} className={VER_TODO}><Texto>{"Cambiar umbral"}</Texto></Link>
            </div>
            {r.sinVisita.length === 0 ? (
              <p className="p-4 rounded-md bg-surface shadow-1 text-muted"><Texto>{"Todos los adultos activos recibieron visita dentro del período configurado."}</Texto></p>
            ) : (
              <ul className="flex flex-col rounded-md bg-surface shadow-1 divide-y divide-line-soft">
                {r.sinVisita.slice(0, 6).map(({ adulto, dias }) => (
                  <li key={adulto.id}>
                    <Link to={`${base}/adultos/${adulto.id}`} className="flex items-center gap-3 min-h-14 px-4 py-2 hover:bg-blue-100/60">
                      <Avatar nombre={nombreCompleto(adulto)} src={adulto.foto} size={40} />
                      <span className="flex-1 min-w-0 font-semibold truncate">{tr(nombreCompleto(adulto))}</span>
                      <span className="flex-none px-2.5 py-1 rounded-pill bg-warning-100 text-warning-700 text-xs font-bold">{tr(dias)}<Texto>{" días"}</Texto></span>
                      <ChevronRight size={18} className="text-blue flex-none" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6 min-w-0">
          {/* Plan y uso de los límites */}
          {puede(user, 'cuenta:suscripcion') && <UsoDelPlan r={r} to={`${base}/suscripcion`} />}

          {/* Miembros por rol (según sus membresías en la cuenta) */}
          <section className="flex flex-col gap-3" aria-labelledby="h-roles">
            <div className="flex items-center justify-between gap-3">
              <h2 id="h-roles" className={TITULO_SECCION}><Texto>{"Miembros activos por rol"}</Texto></h2>
              {veMiembros && (
                <Link to={`${base}/miembros`} className={VER_TODO}><Texto>{"Gestionar "}</Texto><ChevronRight size={16} aria-hidden />
                </Link>
              )}
            </div>
            <ul className="grid grid-cols-2 gap-3">
              {roles.map((rol) => {
                const fila = 'flex items-center justify-between gap-2 min-h-14 px-4 py-2 rounded-md bg-surface shadow-1'
                const contenido = (
                  <>
                    <span className="text-sm font-semibold text-ink-2">{tr(ROL_LABEL[rol])}</span>
                    <span className="text-2xl font-bold text-ink">{tr(r.usuariosPorRol[rol])}</span>
                  </>
                )
                return (
                  <li key={rol}>
                    {veMiembros ? (
                      <Link to={`${base}/miembros?rol=${rol}`} className={cn(fila, 'hover:shadow-2 transition-shadow')}>
                        {tr(contenido)}
                      </Link>
                    ) : (
                      <div className={fila}>{tr(contenido)}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Estadísticas */}
          <section className="flex flex-col gap-3" aria-labelledby="h-estadisticas">
            <div className="flex items-center justify-between gap-3">
              <h2 id="h-estadisticas" className={TITULO_SECCION}><Texto>{"Estadísticas"}</Texto></h2>
              <Link to={`${base}/reportes`} className={VER_TODO}><Texto>{"Ver reportes "}</Texto><ChevronRight size={16} aria-hidden />
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
              <VisitasPorMes r={r} />
              <TiposNecesidad r={r} />
            </div>
          </section>
        </div>
      </div>
    </Page>
  )
}

const PRIORIDAD_TAREA = { alta: 'bg-danger-100 text-danger', media: 'bg-warning-100 text-warning-700', baja: 'bg-teal-100 text-success-700' } as const

function AgendaPendiente({ r, base }: { r: ReturnType<typeof useResumen>; base: string }) {
  const hoy = todayISO()
  const n = r.tareasAtrasadas
  return (
    <section className="flex flex-col gap-3" aria-labelledby="h-agenda">
      <div className="flex items-center justify-between gap-3">
        <h2 id="h-agenda" className={TITULO_SECCION}><Texto>{"Agenda pendiente "}</Texto><span className="text-base font-semibold text-muted">· {tr(r.tareasPendientes.length)}</span>
        </h2>
        <Link to={`${base}/agenda`} className={VER_TODO}><Texto>{"Ver agenda "}</Texto><ChevronRight size={16} aria-hidden />
        </Link>
      </div>
      {n > 0 && (
        <p className="px-4 py-2 rounded-md bg-warning-100 text-sm font-semibold text-warning-700">
          {tr(n === 1 ? '1 tarea atrasada' : `${n} tareas atrasadas`)}<Texto>{" (fecha programada vencida)."}</Texto></p>
      )}
      {r.tareasPendientes.length === 0 ? (
        <p className="p-4 rounded-md bg-surface shadow-1 text-muted"><Texto>{"No hay tareas pendientes en la agenda."}</Texto></p>
      ) : (
        <ul className="flex flex-col rounded-md bg-surface shadow-1 divide-y divide-line-soft">
          {r.tareasPendientes.slice(0, 5).map(({ tarea, adulto }) => {
            const atrasada = tarea.fechaProgramada < hoy
            return (
              <li key={tarea.id}>
                <Link to={`${base}/agenda/${tarea.id}`} className="flex items-center gap-3 min-h-14 px-4 py-2 hover:bg-blue-100/60">
                  <span className={cn('flex-none w-16 text-center text-xs font-bold leading-tight', atrasada ? 'text-danger' : 'text-navy')}>
                    {tr(tarea.fechaProgramada === hoy ? 'Hoy' : fechaCorta(`${tarea.fechaProgramada}T12:00:00`).slice(0, 5))}
                    <span className="block font-semibold text-muted">{tr(hhmmA12(tarea.horaProgramada))}</span>
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="font-semibold truncate">{tr(tarea.titulo)}</span>
                    <span className="text-xs text-muted truncate">
                      {tr(adulto ? nombreCompleto(adulto) : 'Adulto no disponible')}
                      {tr(tarea.estado === 'en_curso' ? ' · en curso' : '')}
                    </span>
                  </span>
                  <span className={cn('flex-none px-2.5 py-1 rounded-pill text-[10px] font-bold uppercase', PRIORIDAD_TAREA[tarea.prioridad])}>{tr(tarea.prioridad)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function UsoDelPlan({ r, to }: { r: ReturnType<typeof useResumen>; to: string }) {
  const { org } = useSession()
  const { plan, limites } = r.uso
  const estado = org ? ESTADO_SUSCRIPCION[org.suscripcionEstado] : null
  return (
    <section className="flex flex-col gap-3" aria-labelledby="h-uso-plan">
      <div className="flex items-center justify-between gap-3">
        <h2 id="h-uso-plan" className={TITULO_SECCION}><Texto>{"Uso del plan"}</Texto></h2>
        <Link to={to} className={VER_TODO}><Texto>{"Ver plan "}</Texto><ChevronRight size={16} aria-hidden />
        </Link>
      </div>
      <div className="flex flex-col gap-4 p-4 rounded-md bg-surface shadow-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-col">
            <strong className="text-lg text-ink">{plan ? `Plan ${plan.nombre}` : 'Sin plan'}</strong>
            {plan && <span className="text-sm text-muted">{tr(precioPlan(plan))}</span>}
          </span>
          {estado && <Badge tone={estado.tono}>{tr(estado.texto)}</Badge>}
        </div>
        <BarraUso etiqueta={tr("Adultos mayores activos")} usado={r.uso.envejecientes} limite={limites.envejecientes} excede={r.uso.excedeEnvejecientes} />
        <BarraUso etiqueta={tr("Usuarios")} usado={r.uso.usuarios} limite={limites.usuarios} excede={r.uso.excedeUsuarios} />
        <p className="text-xs text-muted">
          {tr(r.uso.voluntarios === 1 ? '1 voluntario ocasional (sin plan propio) no cuenta' : `${r.uso.voluntarios} voluntarios ocasionales (sin plan propio) no cuentan`)}<Texto>{" para el límite de usuarios."}</Texto></p>
        {(r.uso.excedeEnvejecientes || r.uso.excedeUsuarios) && (
          <p className="text-sm font-semibold text-danger"><Texto>{"Se superan los límites del plan: considera cambiar a un plan con más capacidad."}</Texto></p>
        )}
      </div>
    </section>
  )
}

function Kpi({
  to,
  icono: Icono,
  label,
  valor,
  nota,
  extra,
  alerta,
}: {
  /** Sin destino (el rol no tiene el permiso del módulo): la tarjeta es solo informativa. */
  to?: string
  icono: LucideIcon
  label: string
  valor: number
  nota?: string
  extra?: ReactNode
  alerta?: boolean
}) {
  const clase = 'flex flex-col gap-1 min-w-0 p-4 rounded-md bg-surface shadow-1'
  const contenido = (
    <>
      <span className="flex items-center justify-between gap-2 min-h-6">
        <Icono size={24} className={cn('flex-none', alerta ? 'text-danger' : 'text-navy')} aria-hidden />
        {tr(extra)}
      </span>
      <span className="mt-1 text-sm text-muted leading-snug">{tr(label)}</span>
      <span className={cn('text-[1.75rem] font-bold leading-tight', alerta ? 'text-danger' : 'text-ink')}>{tr(valor)}</span>
      {nota && <span className="text-xs text-muted leading-snug">{nota}</span>}
    </>
  )
  return to ? (
    <Link to={to} className={cn(clase, 'transition-shadow hover:shadow-2')}>
      {tr(contenido)}
    </Link>
  ) : (
    <div className={clase}>{tr(contenido)}</div>
  )
}

function Acceso({ to, icono: Icono, titulo }: { to: string; icono: LucideIcon; titulo: string }) {
  return (
    <li className="flex">
      <Link
        to={to}
        className="flex-1 flex items-center gap-3 min-h-14 px-3 py-2 rounded-md border border-line-soft bg-bg text-ink font-semibold text-sm leading-tight transition hover:border-navy hover:shadow-1 lg:flex-col lg:items-start lg:py-3"
      >
        <span className="grid place-items-center size-10 flex-none rounded-md bg-blue-100 border border-blue text-navy">
          <Icono size={20} aria-hidden />
        </span>
        <span className="min-w-0">{tr(titulo)}</span>
      </Link>
    </li>
  )
}

function AlertaCard({ x, to }: { x: AlertaReciente; to: string }) {
  const sev = SEVERIDAD[x.alerta.severidad]
  return (
    <Link to={to} className={cn('flex-1 flex flex-col gap-3 min-w-0 p-4 pl-5 rounded-md border-l-4 bg-surface shadow-1 transition-shadow hover:shadow-2', sev.borde)}>
      <div className="flex items-start gap-3">
        <Avatar nombre={nombreCompleto(x.adulto)} src={x.adulto.foto} size={48} />
        <div className="flex-1 min-w-0 flex flex-col justify-center min-h-12 leading-tight">
          <strong className="text-base font-bold truncate">{tr(nombreCorto(x.adulto))}</strong>
          <span className="text-sm text-muted">{tr(x.alerta.titulo)}</span>
        </div>
        <time className="flex-none text-xs text-muted" dateTime={x.alerta.creadaEn}>
          {tr(hace(x.alerta.creadaEn))}
        </time>
      </div>
      <p className="text-base leading-normal text-ink line-clamp-3">{x.alerta.descripcion}</p>
      <div className="flex flex-wrap gap-2">
        <span className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-pill text-[10px] font-bold uppercase tracking-[0.02em] leading-3', sev.chip)}>
          <sev.visual.Icono size={11} strokeWidth={3} aria-hidden />
          <span>
            <span className="sr-only"><Texto>{"Urgencia "}</Texto></span>
            {tr(sev.label)}
          </span>
        </span>
        <span className="inline-flex items-center px-2.5 py-1 rounded-pill bg-blue-100 text-navy text-[10px] font-bold uppercase tracking-[0.02em] leading-3">
          {tr(x.alerta.categoria)}
        </span>
        {x.alerta.estado === 'en_atencion' && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-pill bg-surface-2 text-ink-2 text-[10px] font-bold uppercase tracking-[0.02em] leading-3"><Texto>{"En atención"}</Texto></span>
        )}
      </div>
    </Link>
  )
}

function VisitasPorMes({ r }: { r: ReturnType<typeof useResumen> }) {
  const max = Math.max(0, ...r.visitasPorMes.map((m) => m.total))
  const total = r.visitasPorMes.reduce((a, m) => a + m.total, 0)
  const iMax = max > 0 ? r.visitasPorMes.findIndex((m) => m.total === max) : -1
  return (
    <div className="flex flex-col gap-3 min-w-0 p-4 rounded-md bg-surface shadow-1 [--chart-h:112px] lg:[--chart-h:148px]">
      <h3 className="text-base font-bold text-ink"><Texto>{"Visitas por mes"}</Texto></h3>
      {total === 0 && <p className="text-sm text-muted"><Texto>{"Aún no hay visitas registradas en los últimos 6 meses."}</Texto></p>}
      <div className="grid grid-cols-6 gap-2" role="img" aria-label={tr(`Visitas por mes: ${r.visitasPorMes.map((m) => `${m.etiqueta} ${m.total}`).join(', ')}`)}>
        {r.visitasPorMes.map((m, i) => (
          <div key={m.clave} className="flex flex-col gap-1 min-w-0" title={tr(`${m.etiqueta}: ${m.total} visitas`)}>
            <span className={cn('h-4 text-center text-xs leading-4', i === iMax ? 'text-navy font-extrabold' : 'text-muted font-semibold')}>{tr(m.total)}</span>
            <span className="flex items-end h-[var(--chart-h)]">
              <span
                className={cn('block w-full rounded-t border border-b-0 transition-[height] duration-300', i === iMax ? 'bg-[#0b5fae] border-[#0b5fae]' : 'bg-[#d8e6fb] border-[#b6cdee]')}
                style={{ height: `max(4px, calc(var(--chart-h) * ${max ? m.total / max : 0}))` }}
              />
            </span>
            <span className="text-center text-xs text-muted">{tr(m.etiqueta)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TiposNecesidad({ r }: { r: ReturnType<typeof useResumen> }) {
  return (
    <div className="flex flex-col gap-3 min-w-0 p-4 rounded-md bg-surface shadow-1">
      <h3 className="text-base font-bold text-ink"><Texto>{"Tipos de necesidades"}</Texto></h3>
      {r.tiposNecesidad.length === 0 ? (
        <p className="text-sm text-muted"><Texto>{"Aún no hay necesidades registradas."}</Texto></p>
      ) : (
        <>
          <div
            className="flex gap-0.5 h-4 rounded-lg overflow-hidden bg-surface-2"
            role="img"
            aria-label={tr(`Tipos de necesidades: ${r.tiposNecesidad.map((t) => `${t.etiqueta} ${t.pct}%`).join(', ')}`)}
          >
            {r.tiposNecesidad.map((t) => (
              <span key={t.tipo} className="basis-0 min-w-1" style={{ flexGrow: t.total, background: t.color }} />
            ))}
          </div>
          <ul className="flex flex-col gap-1">
            {r.tiposNecesidad.map((t) => (
              <li key={t.tipo} className="flex items-center justify-between gap-3 min-h-6 text-sm text-ink">
                <span className="inline-flex items-center gap-2">
                  <i className="inline-block size-3 rounded-[3px] flex-none" style={{ background: t.color }} aria-hidden />
                  {tr(t.etiqueta)}
                </span>
                <span className="text-xs font-bold text-muted">
                  {tr(t.total)} · {tr(t.pct)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
