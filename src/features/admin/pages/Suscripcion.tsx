import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Suscripcion.tsx — «Plan y suscripción» de la cuenta (permiso cuenta:suscripcion; Admin en Organización y
 * Coordinador en Familia). Reglas de Negocio V2 §Plan y §Ciclo de vida de una suscripción:
 *  - Estado actual: prueba gratuita (días restantes, límites y funciones de la prueba), activa (plan, precio, vigencia
 *    y uso de límites con usoDelPlan) o vencida (sin acceso operativo hasta contratar).
 *  - Planes compatibles con el tipo de cuenta, con su resumen y funcionalidades. Solo la persona titular ve el botón
 *    de contratar o pagar; el pago es simulado (sin cobros ni datos de tarjeta reales).
 *  - Historial de pagos de la cuenta con su estado; la persona titular confirma o anula los pagos «por confirmar».
 * Módulo: admin (CU-13 · modelo de datos V3.0 · CR-187).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useMemo, useState } from 'react'
import { BadgeCheck, Check, CircleCheck, CircleX, CreditCard, Gift, Layers, Receipt, ShieldAlert, X } from '@/components/icons'
import { Badge, Button, Sheet, useToast } from '@/components/ui'
import { cambiarEstadoPago } from '@/domain/api'
import { useSession, useUser } from '@/domain/auth'
import { useEnLinea } from '@/domain/conectividad'
import { fechaCorta, todayISO } from '@/domain/dates'
import { DIAS_PRUEBA_GRATUITA, ETIQUETA_FUNCIONALIDAD, planesCompatibles, TIPO_CUENTA_LABEL } from '@/domain/planes'
import { nombreUsuario, usoDelPlan } from '@/domain/relaciones'
import { useDB } from '@/domain/store'
import type { EstadoSuscripcion, Funcionalidad, Organizacion, Pago } from '@/domain/types'
import { usePlanCuenta } from '@/domain/usePlan'
import { Caja } from '@/components/plan/Caja'
import { ContratarPlan } from '@/components/plan/ContratarPlan'
import { useTitular } from '@/components/plan/useTitular'
import { Page } from '@/layouts/AppShell'
import { cn } from '@/lib/cn'
import { BarraUso } from '../components/BarraUso'
import { ESTADO_PAGO, ESTADO_SUSCRIPCION, formatoMonto, PERIODICIDAD, precioPlan, vigenciaDelPago } from '../lib/plan'

const TARJETA = 'flex flex-col gap-4 p-5 rounded-md bg-surface shadow-1 min-w-0'
const TITULO = 'flex items-center gap-2 text-lg font-bold text-ink'

export default function Suscripcion() {
  const { org } = useSession()
  const enLinea = useEnLinea()
  const { esTitular, puedeContratar } = useTitular()
  return (
    <Page title={tr("Suscripción y plan")} back wide>
      <Caja>
        <strong><Texto>{"Pago simulado:"}</Texto></strong><Texto>{" en esta versión no se cobra dinero ni se piden datos de tarjeta. Un pago aprobado deja la suscripción activa con el plan elegido."}</Texto></Caja>
      {!enLinea && <Caja tono="offline"><Texto>{"Sin conexión. Contratar un plan y confirmar pagos necesitan internet; podrás hacerlo cuando vuelva la conexión."}</Texto></Caja>}
      {org && <Contenido org={org} esTitular={esTitular} puedeContratar={puedeContratar} />}
    </Page>
  )
}

function Contenido({ org, esTitular, puedeContratar }: { org: Organizacion; esTitular: boolean; puedeContratar: boolean }) {
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <EstadoCuenta org={org} />
        <PlanesCuenta org={org} esTitular={esTitular} puedeContratar={puedeContratar} />
      </div>
      <HistorialPagos org={org} puedeContratar={puedeContratar} />
    </>
  )
}

/* ───────────── Estado de la suscripción: prueba, activa o vencida ───────────── */

function EstadoCuenta({ org }: { org: Organizacion }) {
  const { enPrueba, accesoOperativo } = usePlanCuenta()
  // Una prueba cuya fecha pasó (o una cuenta sin pago) no tiene acceso operativo: se presenta como vencida.
  const estado: EstadoSuscripcion = accesoOperativo ? org.suscripcionEstado : org.suscripcionEstado === 'cancelada' ? 'cancelada' : 'vencida'
  const vista = ESTADO_SUSCRIPCION[estado]
  return (
    <section className={TARJETA} aria-labelledby="h-estado" data-testid="estado-suscripcion">
      <div className="flex items-center justify-between gap-3">
        <h2 id="h-estado" className={TITULO}>
          <BadgeCheck size={22} className="text-navy" aria-hidden /><Texto>{" Estado de la suscripción"}</Texto></h2>
        <Badge tone={vista.tono}>{tr(vista.texto)}</Badge>
      </div>
      {enPrueba ? <EstadoPrueba org={org} /> : estado === 'activa' ? <EstadoActiva org={org} /> : <EstadoSinAcceso org={org} estado={estado} />}
    </section>
  )
}

/** Prueba gratuita (7 días, una sola vez, sin método de pago): días restantes, límites y funciones de la prueba. */
function EstadoPrueba({ org }: { org: Organizacion }) {
  const { tipo, diasRestantesPrueba: dias, pruebaPorTerminar, funcionalidades, limites } = usePlanCuenta()
  const catalogos = useDB((s) => s.catalogos)
  const adultos = useDB((s) => s.adultos)
  const usuarios = useDB((s) => s.usuarios)
  const membresias = useDB((s) => s.membresias)
  const uso = useMemo(() => usoDelPlan({ adultos, usuarios, catalogos, membresias }, org), [adultos, usuarios, catalogos, membresias, org])
  // Funciones que ofrecen los planes de este tipo de cuenta y la prueba no incluye.
  const noIncluidas = useMemo(() => {
    const deLosPlanes = new Set(planesCompatibles(catalogos, org).flatMap((p) => p.funcionalidades))
    return [...deLosPlanes].filter((f) => !funcionalidades.includes(f))
  }, [catalogos, org, funcionalidades])
  const pct = Math.min(100, Math.round(((DIAS_PRUEBA_GRATUITA - dias) / DIAS_PRUEBA_GRATUITA) * 100))

  return (
    <>
      <div className={cn('flex items-start gap-3 p-4 rounded-md', pruebaPorTerminar ? 'bg-warning-100' : 'bg-blue-100')}>
        <Gift size={22} className="flex-none mt-0.5 text-navy" aria-hidden />
        <div className="flex-1 min-w-0 flex flex-col gap-2 text-sm">
          <strong className="text-base text-ink"><Texto>{"Prueba gratuita de "}</Texto>{tr(DIAS_PRUEBA_GRATUITA)}<Texto>{" días"}</Texto></strong>
          <span className="text-ink-2"><Texto>{"Del "}</Texto>{tr(org.fechaInicioPrueba ? fechaCorta(org.fechaInicioPrueba) : '—')}<Texto>{" al "}</Texto>{tr(org.fechaFinPrueba ? fechaCorta(org.fechaFinPrueba) : '—')}<Texto>{" · se usa una sola vez y no pide método de pago."}</Texto></span>
          <span className={cn('font-bold', pruebaPorTerminar ? 'text-warning-700' : 'text-navy')}>
            {tr(dias === 0 ? 'La prueba termina hoy.' : `Quedan ${dias} día${dias === 1 ? '' : 's'} de prueba.`)}
          </span>
          <div
            className="h-2 rounded-pill bg-white overflow-hidden"
            role="progressbar"
            aria-label={tr("Días de prueba usados")}
            aria-valuemin={0}
            aria-valuemax={DIAS_PRUEBA_GRATUITA}
            aria-valuenow={DIAS_PRUEBA_GRATUITA - dias}
          >
            <div className={cn('h-full rounded-pill', pruebaPorTerminar ? 'bg-warning' : 'bg-navy')} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold uppercase tracking-wide text-muted"><Texto>{"Límites de la prueba"}</Texto></h3>
        <BarraUso etiqueta={tr("Adultos mayores activos")} usado={uso.envejecientes} limite={limites.envejecientes} excede={uso.excedeEnvejecientes} />
        <BarraUso etiqueta={tr("Usuarios (activos e invitados)")} usado={uso.usuarios} limite={limites.usuarios} excede={uso.excedeUsuarios} />
        {tipo === 'familia' && <BarraUso etiqueta={tr("Familiares")} usado={uso.familiares} limite={limites.familiares} excede={uso.excedeFamiliares} />}
      </div>

      <ListaFuncionalidades titulo={tr("Funciones de la prueba")} items={funcionalidades} />
      {noIncluidas.length > 0 && <ListaFuncionalidades titulo={tr("No incluidas en la prueba")} items={noIncluidas} incluidas={false} />}
    </>
  )
}

/** Suscripción activa: plan, precio, vigencia y uso de los límites (usoDelPlan). */
function EstadoActiva({ org }: { org: Organizacion }) {
  const { plan, tipo, funcionalidades } = usePlanCuenta()
  const catalogos = useDB((s) => s.catalogos)
  const adultos = useDB((s) => s.adultos)
  const usuarios = useDB((s) => s.usuarios)
  const membresias = useDB((s) => s.membresias)
  const pagos = useDB((s) => s.pagos)
  const uso = useMemo(() => usoDelPlan({ adultos, usuarios, catalogos, membresias }, org), [adultos, usuarios, catalogos, membresias, org])
  // La vigencia depende de la periodicidad del plan y del último pago confirmado de ese plan.
  const vigencia = useMemo(() => {
    const ultimo = pagos
      .filter((p) => p.orgId === org.id && p.estado === 'confirmado' && p.planId === org.planId)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
    return ultimo && plan ? vigenciaDelPago(ultimo, plan) : undefined
  }, [pagos, org.id, org.planId, plan])
  const cubierta = !!vigencia && vigencia >= todayISO()
  const categoria = catalogos.categoriasPlan.find((c) => c.id === plan?.categoriaId)?.nombre ?? '—'

  if (!plan) return <p className="text-sm text-danger"><Texto>{"La cuenta no tiene un plan válido. Elige uno de la lista de planes."}</Texto></p>
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="flex items-center gap-2 text-3xl font-bold text-navy">
          <Layers size={26} aria-hidden /> {plan.nombre}
        </span>
        <span className="text-base font-semibold text-ink">{tr(precioPlan(plan))}</span>
      </div>
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <Dato etiqueta={tr("Categoría")} valor={categoria} />
        <Dato etiqueta={tr("Periodicidad")} valor={PERIODICIDAD[plan.periodicidad]} />
        <Dato etiqueta={tr("Precio contratado")} valor={org.planPrecio === 0 ? 'Gratis' : formatoMonto(org.planPrecio)} />
        <Dato etiqueta={tr("Vigencia")} valor={vigencia ? `Hasta el ${fechaCorta(vigencia)}` : `${plan.duracionDias} días por pago`} />
      </dl>
      {vigencia && !cubierta && (
        <Caja tono="warning"><Texto>{"El último pago cubrió hasta el "}</Texto>{tr(fechaCorta(vigencia))}<Texto>{". Renueva el plan para extender la vigencia."}</Texto></Caja>
      )}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold uppercase tracking-wide text-muted"><Texto>{"Uso del plan"}</Texto></h3>
        <BarraUso etiqueta={tr("Adultos mayores activos")} usado={uso.envejecientes} limite={plan.limiteEnvejecientes} excede={uso.excedeEnvejecientes} />
        <BarraUso etiqueta={tr("Usuarios (activos e invitados)")} usado={uso.usuarios} limite={plan.limiteUsuarios} excede={uso.excedeUsuarios} />
        {tipo === 'familia' && <BarraUso etiqueta={tr("Familiares")} usado={uso.familiares} limite={plan.limiteFamiliares ?? null} excede={uso.excedeFamiliares} />}
      </div>
      {(uso.excedeEnvejecientes || uso.excedeUsuarios || uso.excedeFamiliares) && (
        <Caja tono="warning"><Texto>{"La cuenta supera los límites del plan "}</Texto>{plan.nombre}<Texto>{". Puedes seguir trabajando, pero te recomendamos cambiar a un plan con más capacidad."}</Texto></Caja>
      )}
      <ListaFuncionalidades titulo={tr("Funciones incluidas")} items={funcionalidades} />
    </>
  )
}

/** Cuenta sin acceso operativo (prueba terminada o suscripción vencida) o cancelada. */
function EstadoSinAcceso({ org, estado }: { org: Organizacion; estado: EstadoSuscripcion }) {
  const pruebaTerminada = org.pruebaGratuita && org.suscripcionEstado === 'prueba'
  return (
    <div className="flex items-start gap-3 p-4 rounded-md bg-warning-100">
      <ShieldAlert size={22} className="flex-none mt-0.5 text-warning-700" aria-hidden />
      <div className="flex flex-col gap-1 text-sm">
        <strong className="text-base text-ink">{tr(estado === 'cancelada' ? 'La suscripción está cancelada' : pruebaTerminada ? 'La prueba gratuita terminó' : 'La suscripción venció')}</strong>
        <span className="text-ink-2"><Texto>{"La cuenta no tiene acceso operativo hasta que se contrate un plan. Los datos se conservan y vuelven a estar disponibles al contratar."}</Texto></span>
      </div>
    </div>
  )
}

function ListaFuncionalidades({ titulo, items, incluidas = true }: { titulo: string; items: Funcionalidad[]; incluidas?: boolean }) {
  if (items.length === 0) return null
  const Icono = incluidas ? Check : X
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{tr(titulo)}</h3>
      <ul className={cn('grid grid-cols-1 gap-x-3 gap-y-1 text-sm sm:grid-cols-2', incluidas ? 'text-ink-2' : 'text-muted')}>
        {items.map((f) => (
          <li key={f} className="flex items-start gap-1.5">
            <Icono size={16} className={cn('flex-none mt-0.5', incluidas ? 'text-success-700' : 'text-muted')} aria-hidden />
            <span>{tr(ETIQUETA_FUNCIONALIDAD[f])}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className="text-xs font-bold uppercase tracking-wide text-muted">{tr(etiqueta)}</dt>
      <dd className="font-semibold text-ink wrap-anywhere">{tr(valor)}</dd>
    </div>
  )
}

/* ───────────── Planes de la cuenta y pago simulado ───────────── */

function PlanesCuenta({ org, esTitular, puedeContratar }: { org: Organizacion; esTitular: boolean; puedeContratar: boolean }) {
  const { tipo, enPrueba, accesoOperativo } = usePlanCuenta()
  const usuarios = useDB((s) => s.usuarios)
  const activa = org.suscripcionEstado === 'activa'
  return (
    <section className={TARJETA} aria-labelledby="h-planes" data-testid="planes-cuenta">
      <div className="flex flex-col gap-1">
        <h2 id="h-planes" className={TITULO}>
          <CreditCard size={22} className="text-navy" aria-hidden /><Texto>{" Planes de la cuenta "}</Texto>{tr(TIPO_CUENTA_LABEL[tipo])}
        </h2>
        <p className="text-sm text-muted">
          {tr(activa
            ? 'Renueva tu plan o cámbiate a otro. El pago aprobado reemplaza al plan actual.'
            : enPrueba
              ? 'Elige un plan antes de que termine la prueba para no perder el acceso.'
              : 'Contrata un plan para recuperar el acceso a la cuenta.')}
        </p>
      </div>
      {!esTitular && (
        <Caja><Texto>{"Solo la persona titular puede contratar o pagar un plan"}</Texto>{org.usuarioTitularId && <>: <strong>{tr(nombreUsuario(usuarios, org.usuarioTitularId))}</strong></>}.
        </Caja>
      )}
      {!accesoOperativo && puedeContratar && <Caja tono="warning"><Texto>{"Sin plan activo no se puede operar la cuenta. Elige uno para continuar."}</Texto></Caja>}
      <ContratarPlan puedeContratar={puedeContratar} />
    </section>
  )
}

/* ───────────── Historial de pagos ───────────── */

function HistorialPagos({ org, puedeContratar }: { org: Organizacion; puedeContratar: boolean }) {
  const user = useUser()
  const toast = useToast()
  const enLinea = useEnLinea()
  const pagos = useDB((s) => s.pagos)
  const catalogos = useDB((s) => s.catalogos)
  const usuarios = useDB((s) => s.usuarios)
  const [accion, setAccion] = useState<{ pago: Pago; estado: 'confirmado' | 'anulado' } | null>(null)

  const lista = useMemo(() => pagos.filter((p) => p.orgId === org.id).sort((a, b) => b.fecha.localeCompare(a.fecha)), [pagos, org.id])
  const metodo = (id: string) => catalogos.metodosPago.find((m) => m.id === id)?.nombre ?? id
  const nombrePlan = (id: string) => catalogos.planes.find((p) => p.id === id)?.nombre ?? id
  const totalConfirmado = lista.filter((p) => p.estado === 'confirmado').reduce((a, p) => a + p.monto, 0)
  const cerrar = () => setAccion(null)

  const aplicar = () => {
    if (!accion) return
    const r = cambiarEstadoPago(user, accion.pago.id, accion.estado)
    setAccion(null)
    if (!r.ok) return toast(r.error, 'error')
    toast(accion.estado === 'confirmado' ? 'Pago confirmado. La suscripción queda activa.' : 'Pago anulado')
  }

  return (
    <section className={TARJETA} aria-labelledby="h-pagos" data-testid="historial-pagos">
      <div className="flex flex-col gap-0.5">
        <h2 id="h-pagos" className={TITULO}>
          <Receipt size={22} className="text-navy" aria-hidden /><Texto>{" Historial de pagos"}</Texto></h2>
        <span className="text-sm text-muted">
          {tr(lista.length)}<Texto>{" pago"}</Texto>{tr(lista.length === 1 ? '' : 's')}<Texto>{" · confirmados: "}</Texto>{tr(formatoMonto(totalConfirmado))}
        </span>
      </div>

      {lista.length === 0 ? (
        <p className="text-sm text-muted"><Texto>{"Aún no hay pagos registrados."}</Texto></p>
      ) : (
        <>
          {/* Escritorio: tabla */}
          <div className="relative hidden md:block overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <caption className="sr-only"><Texto>{"Pagos de la cuenta"}</Texto></caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted border-b border-line-soft">
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Fecha"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right"><Texto>{"Monto"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Método"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Plan"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Pagado por"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Referencia"}</Texto></th>
                  <th scope="col" className="py-2 pr-3 font-bold"><Texto>{"Estado"}</Texto></th>
                  <th scope="col" className="py-2 font-bold">
                    <span className="sr-only"><Texto>{"Acciones"}</Texto></span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {lista.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{tr(fechaCorta(p.fecha))}</td>
                    <td className="py-2 pr-3 text-right font-bold whitespace-nowrap">{tr(formatoMonto(p.monto))}</td>
                    <td className="py-2 pr-3">{tr(metodo(p.metodoPagoId))}</td>
                    <td className="py-2 pr-3">{tr(nombrePlan(p.planId))}</td>
                    <td className="py-2 pr-3">{tr(nombreUsuario(usuarios, p.usuarioId))}</td>
                    <td className="py-2 pr-3 text-muted">{tr(p.referencia || '—')}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={ESTADO_PAGO[p.estado].tono}>{tr(ESTADO_PAGO[p.estado].texto)}</Badge>
                    </td>
                    <td className="py-2">
                      {p.estado === 'registrado' && puedeContratar && <AccionesPago vertical pago={p} deshabilitado={!enLinea} onAccion={(estado) => setAccion({ pago: p, estado })} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Móvil: tarjetas */}
          <ul className="flex flex-col gap-3 md:hidden">
            {lista.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 p-4 rounded-md border border-line-soft bg-bg">
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-lg">{tr(formatoMonto(p.monto))}</strong>
                  <Badge tone={ESTADO_PAGO[p.estado].tono}>{tr(ESTADO_PAGO[p.estado].texto)}</Badge>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <Dato etiqueta={tr("Fecha")} valor={fechaCorta(p.fecha)} />
                  <Dato etiqueta={tr("Método")} valor={metodo(p.metodoPagoId)} />
                  <Dato etiqueta={tr("Plan")} valor={nombrePlan(p.planId)} />
                  <Dato etiqueta={tr("Referencia")} valor={p.referencia || '—'} />
                  <div className="col-span-2">
                    <Dato etiqueta={tr("Pagado por")} valor={nombreUsuario(usuarios, p.usuarioId)} />
                  </div>
                </dl>
                {p.estado === 'registrado' && puedeContratar && <AccionesPago pago={p} deshabilitado={!enLinea} onAccion={(estado) => setAccion({ pago: p, estado })} />}
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet
        open={!!accion}
        onClose={cerrar}
        title={tr(accion?.estado === 'confirmado' ? 'Confirmar pago' : 'Anular pago')}
        footer={
          <>
            <Button variant="light" onClick={cerrar}><Texto>{"Cancelar"}</Texto></Button>
            <Button variant={accion?.estado === 'anulado' ? 'danger' : 'primary'} onClick={aplicar} disabled={!enLinea}>
              {tr(accion?.estado === 'confirmado' ? 'Confirmar' : 'Anular')}
            </Button>
          </>
        }
      >
        {accion && (
          <p>
            {tr(accion.estado === 'confirmado'
              ? `Confirmas el pago de ${formatoMonto(accion.pago.monto)} del ${fechaCorta(accion.pago.fecha)}. La suscripción quedará activa con el plan ${nombrePlan(accion.pago.planId)}.`
              : `El pago de ${formatoMonto(accion.pago.monto)} del ${fechaCorta(accion.pago.fecha)} quedará anulado. Se conserva en el historial.`)}
          </p>
        )}
      </Sheet>
    </section>
  )
}

function AccionesPago({
  pago,
  deshabilitado,
  onAccion,
  vertical,
}: {
  pago: Pago
  deshabilitado: boolean
  onAccion: (e: 'confirmado' | 'anulado') => void
  /** En la tabla de escritorio los botones se apilan para no desbordar la columna. */
  vertical?: boolean
}) {
  return (
    <div className={cn('flex gap-2', vertical ? 'flex-col items-stretch' : '[&>*]:flex-1')} role="group" aria-label={tr(`Acciones del pago de ${formatoMonto(pago.monto)}`)}>
      <Button size="sm" variant="light" icon={<CircleCheck size={18} aria-hidden />} disabled={deshabilitado} onClick={() => onAccion('confirmado')}><Texto>{"Confirmar"}</Texto></Button>
      <Button size="sm" variant="danger-soft" icon={<CircleX size={18} aria-hidden />} disabled={deshabilitado} onClick={() => onAccion('anulado')}><Texto>{"Anular"}</Texto></Button>
    </div>
  )
}
