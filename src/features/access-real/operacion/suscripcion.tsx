import { formatoFecha,formatoNumero } from '@/i18n/formatos'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * suscripcion.tsx — Estado de la cuenta, planes compatibles y pagos de prueba.
 * Módulo: access-real · ID08, RF-20.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Aviso,Badge,Button,ButtonLink,ChoicePills,Icono,Sheet,type Tone } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { ETIQUETA_FUNCIONALIDAD } from '@/domain/planes'
import { cn } from '@/lib/cn'
import { useCallback,useEffect,useRef,useState,type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Suscripcion,UsoCuenta } from '../api/cuentas'
import { cambiarPlan,cancelarRenovacion,iniciarCheckoutSuscripcion,reanudarRenovacion,rutaSuscripcion,solicitarCotizacion,type CotizacionSuscripcion,type GestionSuscripcion,type OfertaSuscripcion,type PagoSuscripcion,type PlanCatalogoSuscripcion } from '../api/suscripcion'
import { ApiError,type CuentaMe } from '../client'
import { suscripcionTexto } from '../cuentas-datos'
import { mensajeDeError } from '../errores'
import { Estado,idRuta,Paginador,useConexionReal,useDatos,usePagina } from './controles'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'

const formatearFecha = formatoFecha({ dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })
const fecha = (valor: string) => formatearFecha.format(new Date(valor))
function monto(unidadesMenores: number, moneda: string) {
  const codigo = moneda.toUpperCase()
  const formato = formatoNumero({ style: 'currency', currency: codigo, currencyDisplay: 'code' })
  // Stripe recibe dos decimales para ISK y UGX por compatibilidad, aunque los precios se muestran sin decimales.
  const digitos = codigo === 'ISK' || codigo === 'UGX' ? 2 : (formato.resolvedOptions().maximumFractionDigits ?? 2)
  return formato.format(unidadesMenores / (10 ** digitos))
}
const periodo = (plan: Pick<OfertaSuscripcion, 'periodicidad'>) => plan.periodicidad === 'mensual' ? 'al mes' : 'al año'
const capacidad = (limite: number | null, grupo: string) => limite === null ? `${grupo} sin límite` : `Hasta ${limite} ${grupo.toLowerCase()}`
const CODIGO_AVANZADA = 'gestion_comunitaria_avanzada'
const fechaLarga = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeZone: 'America/Santo_Domingo' })
const fechaDia = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' })
const fechaFinPeriodo = formatoFecha({ dateStyle: 'long', timeZone: 'America/Santo_Domingo' })

function CuposCotizados({ limites, titulo = 'Cupos de la cotización' }: { limites: OfertaSuscripcion['limites']; titulo?: string }) {
  return <div className="grid grid-cols-1 gap-1 rounded-xl bg-surface p-3">
    <p className="text-ayuda font-semibold text-ink wrap-anywhere">{titulo}</p>
    <ul aria-label={titulo} className="grid grid-cols-1 gap-1 text-ayuda text-ink-2">
      <li>{capacidad(limites.envejecientes, 'Adultos mayores')}</li>
      <li>{capacidad(limites.usuarios, 'Integrantes del equipo')}</li>
      {limites.cuidadores !== undefined && <li>{capacidad(limites.cuidadores, 'Cuidadores')}</li>}
      <li>{capacidad(limites.familiares, 'Familiares')}</li>
    </ul>
  </div>
}

/** Renovación cancelada con el período pagado aún vigente: el titular puede reanudarla; el resto solo se informa. */
function AvisoCancelacion({ vigenciaHasta, titular, pendiente }: { vigenciaHasta: string | null; titular: boolean; pendiente: boolean }) {
  if (pendiente) return <Aviso tipo="info">{tr('Stripe confirmó la reanudación de la renovación. El estado se actualizará en unos segundos.')}</Aviso>
  const fin = vigenciaHasta ? fechaFinPeriodo.format(new Date(vigenciaHasta)) : undefined
  const texto = titular
    ? fin ? `Cancelaste la renovación. Tu plan sigue activo hasta el ${fin}. Puedes reanudar la renovación en cualquier momento antes de esa fecha; después podrás elegir un plan nuevo.`
      : 'Cancelaste la renovación. Tu plan sigue activo hasta que termine el período pagado. Puedes reanudar la renovación en cualquier momento antes de esa fecha; después podrás elegir un plan nuevo.'
    : fin ? `La persona titular canceló la renovación. El plan sigue activo hasta el ${fin}. Hasta esa fecha, la persona titular puede reanudar la renovación; después podrá elegir un plan nuevo.`
      : 'La persona titular canceló la renovación. El plan sigue activo hasta que termine el período pagado. Hasta esa fecha, la persona titular puede reanudar la renovación; después podrá elegir un plan nuevo.'
  return <Aviso tipo="info" icono="event">{tr(texto)}</Aviso>
}

function DatoSuscripcion({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return <div className="grid grid-cols-1 min-w-0 gap-0.5">
    <dt className="text-ayuda text-muted">{etiqueta}</dt>
    <dd className="wrap-anywhere text-cuerpo font-semibold text-ink">{valor}</dd>
  </div>
}

type Accion =
  | { tipo: 'checkout'; oferta: OfertaSuscripcion }
  | { tipo: 'cambio'; oferta: OfertaSuscripcion }
  | { tipo: 'cancelacion' }
  | { tipo: 'reanudacion' }
  | { tipo: 'cotizacion'; codigo: string }
type Confirmacion = { tipo: 'cambio'; oferta: OfertaSuscripcion; retomar: boolean } | { tipo: 'cancelacion' }
type AvisoPlan = { codigo: string; texto: string; error?: boolean }

const estadoPago: Record<PagoSuscripcion['estado'], { texto: string; tono: Tone }> = {
  pendiente: { texto: 'Pendiente', tono: 'warning' },
  completado: { texto: 'Completado', tono: 'success' },
  fallido: { texto: 'Fallido', tono: 'danger' },
  reembolsado: { texto: 'Reembolsado', tono: 'neutral' },
}

const estadoCotizacion: Record<Exclude<CotizacionSuscripcion['estado'], 'sin_cotizar'>, { texto: string; tono: Tone }> = {
  solicitada: { texto: 'En revisión', tono: 'warning' },
  cotizada: { texto: 'Cotización disponible', tono: 'success' },
}

const TARJETA = 'grid grid-cols-1 min-w-0 gap-3 rounded-2xl bg-surface p-4 shadow-1 sm:p-5'
const TITULO = 'text-seccion text-ink'

const CICLOS: { value: OfertaSuscripcion['periodicidad']; label: string }[] = [
  { value: 'mensual', label: 'Mensual' },
  { value: 'anual', label: 'Anual' },
]

const descripciones: Record<string, string> = {
  basico_familiar: 'Organiza el cuidado diario y coordina a quienes ayudan en casa.',
  cuidado_integral: 'Coordina a toda la familia y sigue la evolución del cuidado con alertas y métricas.',
  operacion_base: 'Centraliza las visitas, las necesidades y los avisos de tu equipo.',
  gestion_comunitaria_avanzada: 'Amplía la cobertura de tu organización y usa reportes para dar seguimiento a más casos.',
}

type OpcionesPlan = {
  gestion: GestionSuscripcion
  cotizaciones: CotizacionSuscripcion[]
  titular: boolean
  enLinea: boolean
  ocupada?: string
  avisoPlan?: AvisoPlan
  consultandoCotizaciones: boolean
  solicitar: (codigo: string) => void
  accionesOferta: (oferta: OfertaSuscripcion, destacado: boolean) => ReactNode
  /** Uso actual de la cuenta (GET /suscripcion): con él se avisa si un plan no alcanza y se sugiere el que sí. */
  uso?: UsoCuenta
  sugerido?: { codigo: string; texto: string }
}

const excede = (limites: PlanCatalogoSuscripcion['limites'], uso: UsoCuenta) =>
  (limites.envejecientes !== null && uso.envejecientes > limites.envejecientes)
  || (limites.usuarios !== null && uso.usuarios > limites.usuarios)
  || (limites.familiares !== null && uso.familiares > limites.familiares)

/** El primer plan del catálogo que cubre el uso actual, cuando otro plan ya no lo cubre; nunca se inventa una sugerencia. */
function sugerir(planes: PlanCatalogoSuscripcion[], uso?: UsoCuenta) {
  if (!uso || !planes.some((plan) => excede(plan.limites, uso))) return undefined
  const plan = planes.find((item) => !excede(item.limites, uso))
  if (!plan) return undefined
  const adultos = planes.some((item) => item.limites.envejecientes !== null && uso.envejecientes > item.limites.envejecientes)
  return { codigo: plan.codigo, texto: adultos ? `Sugerido para ${uso.envejecientes} ${uso.envejecientes === 1 ? 'adulto' : 'adultos'}` : 'Sugerido para tu uso actual' }
}

const beneficiosLegibles = {
  ...ETIQUETA_FUNCIONALIDAD,
  dashboard_metricas: 'Panel de métricas',
  historial_inmutable: 'Historial protegido contra cambios',
  reportes_avanzados: 'Análisis avanzado y exportación a Excel',
}

function TarjetaPlan({ plan, tipo, gestion, cotizaciones, titular, enLinea, ocupada, avisoPlan, consultandoCotizaciones, solicitar, accionesOferta, uso, sugerido }: OpcionesPlan & {
  plan: PlanCatalogoSuscripcion
  tipo: CuentaMe['tipo']
}) {
  const [cicloElegido, elegirCiclo] = useState<OfertaSuscripcion['periodicidad']>()
  const cotizado = plan.cotizado ?? plan.codigo === CODIGO_AVANZADA
  const variantes = CICLOS.map(({ value }) => {
    const codigo = `${plan.codigo}_${value}`
    const opciones = gestion.ofertas.filter((oferta) => oferta.codigo === codigo)
    return {
      codigo,
      periodicidad: value,
      oferta: opciones.find((oferta) => oferta.en_curso) ?? opciones.find((oferta) => oferta.publicada !== false) ?? opciones.find((oferta) => oferta.actual),
      cotizacion: cotizado ? cotizaciones.find((opcion) => opcion.codigo === codigo) : undefined,
    }
  })
  const actual = gestion.ofertas.find((oferta) => oferta.actual && variantes.some(({ codigo }) => codigo === oferta.codigo))
  const preferida = variantes.find(({ codigo }) => codigo === gestion.checkout_en_curso || codigo === gestion.cambio_en_curso?.codigo)
    ?? variantes.find((variante) => variante.periodicidad === actual?.periodicidad)
    ?? variantes.find(({ oferta, cotizacion }) => oferta || cotizacion?.estado === 'cotizada')
    ?? variantes.find(({ cotizacion }) => cotizacion?.estado === 'solicitada')
    ?? variantes[0]!
  const { oferta, cotizacion, periodicidad } = variantes.find((opcion) => opcion.periodicidad === cicloElegido) ?? preferida
  // El precio de un trámite abierto pertenece a su versión, aunque ya se haya publicado otra.
  const pagoEnCurso = oferta && gestion.checkout_en_curso === oferta.codigo
  const cambioEnCurso = oferta && gestion.cambio_en_curso?.codigo === oferta.codigo
  const estado = !pagoEnCurso && !cambioEnCurso && cotizacion && cotizacion.estado !== 'sin_cotizar'
    && (!oferta || (oferta.version ?? null) === (cotizacion.version ?? null))
    ? estadoCotizacion[cotizacion.estado] : undefined
  const precio = oferta?.importe_centavos ?? cotizacion?.importe_centavos ?? plan.precios_referencia?.[periodicidad]
  const limites = plan.limites
  const cupos = cotizado ? oferta?.limites ?? cotizacion?.limites : undefined
  const beneficios = [
    ...(!cotizado ? [capacidad(limites.envejecientes, 'Adultos mayores')] : []),
    ...(cotizado ? [] : tipo === 'familia'
      ? [
          capacidad(limites.familiares, 'Familiares'),
          capacidad(limites.cuidadores, 'Cuidadores'),
          ...(limites.usuarios === null ? [] : [capacidad(limites.usuarios, 'Miembros del equipo')]),
        ]
      : [capacidad(limites.usuarios, 'Miembros del equipo')]),
    ...plan.funcionalidades.flatMap((codigo) =>
      Object.hasOwn(beneficiosLegibles, codigo) ? [beneficiosLegibles[codigo as keyof typeof beneficiosLegibles]] : []),
  ]
  const titulo = `plan-${plan.codigo}`
  const varianteAviso = variantes.find(({ codigo }) => codigo === avisoPlan?.codigo)

  const destacada = sugerido?.codigo === plan.codigo && !actual
  const superaLimites = !!uso && !actual && excede(plan.limites, uso)

  return <article aria-labelledby={titulo} className={cn('flex h-full min-w-0 flex-col gap-4 rounded-2xl bg-surface p-4 shadow-1 sm:p-5', destacada && 'border-2 border-blue-principal')}>
    <div className="grid grid-cols-1 min-w-0 gap-1.5">
      {destacada && <p className="flex items-center gap-2 text-ayuda text-ink"><span className="size-2.5 flex-none rounded-full bg-teal" aria-hidden />{sugerido.texto}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={titulo} className="wrap-anywhere text-tarjeta font-semibold text-ink">{plan.nombre}</h3>
        {actual && <Badge tone="info">{tr("Plan actual")}</Badge>}
      </div>
      {descripciones[plan.codigo] && <p className="text-ayuda text-muted wrap-anywhere">{tr(descripciones[plan.codigo])}</p>}
    </div>
    <ChoicePills label={tr("Periodicidad")} options={CICLOS} value={periodicidad} onChange={elegirCiclo} />
    <div className="grid grid-cols-1 gap-1" aria-live="polite">
      {pagoEnCurso && <div><Badge tone="warning">{tr("Pago iniciado")}</Badge></div>}
      {cambioEnCurso && <div><Badge tone="warning">{tr("Cambio en curso")}</Badge></div>}
      {estado && <div><Badge tone={estado.tono}>{estado.texto}</Badge></div>}
      {precio === undefined
        ? <p className="text-cuerpo font-semibold text-navy wrap-anywhere">{cotizacion?.estado === 'solicitada'
          ? 'Verás el precio y los cupos cuando publiquen la cotización.'
          : cotizado ? 'Precio y cupos por cotización' : 'Tarifa pendiente de publicación'}</p>
        : <p className="wrap-anywhere"><span className="text-pantalla text-ink">{monto(precio, oferta?.moneda ?? cotizacion?.moneda ?? 'USD')}</span>{' '}<span className="text-ayuda text-muted">{periodo({ periodicidad })}</span></p>}
      {!oferta && plan.precios_referencia && <p className="text-ayuda text-muted wrap-anywhere">{tr("Precio de referencia, pendiente de publicación.")}</p>}
      {actual && actual.periodicidad !== periodicidad && <p className="text-ayuda text-muted wrap-anywhere">
        {tr("Facturación actual: ")}{actual.periodicidad}.
      </p>}
      {actual && oferta && !oferta.actual && !oferta.en_curso && actual.periodicidad === periodicidad && <p className="text-ayuda text-muted wrap-anywhere">
        {tr("Esta es una nueva oferta. Consulta las condiciones vigentes en el estado de la suscripción.")}</p>}
    </div>
    {descripciones[plan.codigo] && <p className="text-ayuda text-muted wrap-anywhere">{descripciones[plan.codigo]}</p>}
    <ul className="grid grid-cols-1 gap-2 text-ayuda text-ink">
      {beneficios.map((beneficio) => <li key={beneficio} className="flex items-start gap-2">
        <Icono nombre="check" tamano={18} className="mt-0.5 flex-none text-teal" />
        <span>{beneficio}</span>
      </li>)}
    </ul>
    {cupos && <CuposCotizados limites={cupos} titulo={oferta?.actual ? 'Cupos contratados' : pagoEnCurso ? 'Cupos del pago iniciado' : undefined} />}
    {superaLimites && <p className="flex items-center gap-2 text-ayuda text-ink wrap-anywhere"><Icono nombre="warning" tamano={20} className="flex-none text-warning-700" />{tr("Tu uso actual supera los límites de este plan.")}</p>}
    <div className="mt-auto grid gap-3">
      {oferta && accionesOferta(oferta, destacada)}
      {titular && !oferta && cotizacion?.estado === 'sin_cotizar' && <Button variant={destacada ? 'primary' : 'outline'}
        loading={ocupada === `cotizacion:${cotizacion.codigo}`} disabled={!enLinea || !!ocupada || consultandoCotizaciones}
        aria-label={`Solicitar cotización para ${plan.nombre} (${periodicidad})`}
        onClick={() => solicitar(cotizacion.codigo)}>{tr("Solicitar cotización")}</Button>}
      {avisoPlan && varianteAviso && <Aviso tipo={avisoPlan.error ? 'error' : 'info'}>
        {varianteAviso.periodicidad !== periodicidad && <strong>{varianteAviso.periodicidad === 'mensual' ? 'Mensual. ' : 'Anual. '}</strong>}
        {avisoPlan.texto}
      </Aviso>}
    </div>
  </article>
}

function PlanesCuenta({ catalogo, consultaCotizaciones, tipo, consultarPlanes, consultandoPlanes, ...opciones }: Omit<OpcionesPlan, 'cotizaciones'> & {
  catalogo: ReturnType<typeof useDatos<PlanCatalogoSuscripcion[]>>
  consultaCotizaciones: ReturnType<typeof useDatos<{ cotizaciones: CotizacionSuscripcion[] }>>
  tipo: CuentaMe['tipo']
  consultarPlanes: () => void
  consultandoPlanes: boolean
}) {
  const organizacion = tipo === 'organizacion'
  const sugerido = sugerir(catalogo.datos ?? [], opciones.uso)
  return <section aria-labelledby="planes-suscripcion" className="grid grid-cols-1 min-w-0 gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="planes-suscripcion" className={TITULO}>{organizacion ? 'Planes para organizaciones' : 'Planes para familias'}</h2>
      <Button size="sm" variant="outline" icon={<Icono nombre="sync" tamano={20} />} loading={consultandoPlanes}
        disabled={!opciones.enLinea || !!opciones.ocupada} onClick={consultarPlanes}>{tr("Actualizar planes")}</Button>
    </div>
    {organizacion && <p className="text-ayuda text-muted wrap-anywhere">{tr("Contrata Operación Base con tarifa publicada o solicita una cotización de Gestión Comunitaria Avanzada con cupos para tu organización.")}</p>}
    {!opciones.enLinea && <Aviso tipo="advertencia" icono="wifi_off">{tr("Conéctate a Internet para actualizar planes, solicitar una cotización o gestionar pagos.")}</Aviso>}
    {!opciones.titular && <p className="text-ayuda text-muted wrap-anywhere">{tr("Solo la persona titular puede gestionar la contratación.")}</p>}
    {opciones.titular && !opciones.gestion.pagos_disponibles && <Aviso tipo="advertencia">
      {tr("Los pagos de prueba no están disponibles ahora.")}</Aviso>}
    <Estado consulta={catalogo} vacio={catalogo.datos?.length === 0 ? 'No hay planes activos para esta cuenta.' : undefined} />
    {organizacion && <Estado consulta={consultaCotizaciones} />}
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {catalogo.datos?.map((plan) => <li key={plan.codigo} className="min-w-0">
        <TarjetaPlan {...opciones} sugerido={sugerido} plan={plan} tipo={tipo} cotizaciones={consultaCotizaciones.datos?.cotizaciones ?? []} />
      </li>)}
    </ul>
  </section>
}

function HistorialPagos({ ruta, token, revision }: { ruta: string; token: string; revision: number }) {
  const pagos = usePagina<PagoSuscripcion>(ruta, token, revision)
  return <section aria-labelledby="historial-pagos" className="grid grid-cols-1 min-w-0 gap-3">
    <h2 id="historial-pagos" className={TITULO}>{tr("Historial de pagos")}</h2>
    <Estado consulta={pagos} vacio={pagos.datos?.data.length === 0 ? 'Aún no hay pagos de prueba registrados.' : undefined} />
    {pagos.datos && pagos.datos.data.length > 0 && <ul className="divide-y divide-surface-2 rounded-2xl bg-surface px-4 shadow-1">
      {pagos.datos.data.map((pago) => <li key={pago.pago_id} className="grid grid-cols-1 min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <p className="wrap-anywhere text-cuerpo font-semibold text-ink">{pago.plan}</p>
          <p className="text-ayuda text-muted wrap-anywhere">
            <time dateTime={pago.fecha}>{fecha(pago.fecha)}</time> · {pago.periodicidad}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-cuerpo font-semibold text-ink wrap-anywhere">{monto(pago.importe_centavos, pago.moneda)}</p>
          {pago.importe_reembolsado_centavos > 0 && <p className="text-ayuda text-muted wrap-anywhere">{tr("Reembolso ")}{monto(pago.importe_reembolsado_centavos, pago.moneda)}</p>}
        </div>
        <div><Badge tone={estadoPago[pago.estado].tono}>{tr(estadoPago[pago.estado].texto)}</Badge></div>
      </li>)}
    </ul>}
    <Paginador pagina={pagos.pagina} total={pagos.datos?.meta.totalPages ?? 0} cambiar={pagos.cambiar} />
  </section>
}

function condicionesCambio(oferta: OfertaSuscripcion, actual?: OfertaSuscripcion) {
  if (!actual) return 'Stripe confirmará cuándo se aplica el cambio. Si el cambio es inmediato, Stripe calcula el cargo proporcional al tiempo que queda del período.'
  if (actual.periodicidad === oferta.periodicidad && oferta.importe_centavos > actual.importe_centavos) {
    return 'Stripe calcula el cargo proporcional al tiempo que queda del período. El nuevo plan se aplica cuando CuidaRed verifica el pago.'
  }
  return 'El nuevo plan se aplicará en el próximo corte. Hasta entonces conservarás el plan del período actual.'
}

/** Figma «Plan y suscripción»: tarjeta de la prueba gratuita con los días usados y el aviso de cuándo termina. */
function PruebaGratuita({ prueba }: { prueba: Suscripcion['prueba'] }) {
  const fin = new Date(prueba.fecha_fin!)
  const total = Math.max(1, Math.round((fin.getTime() - new Date(prueba.fecha_inicio!).getTime()) / 86_400_000))
  const restantes = Math.max(0, prueba.dias_restantes)
  const usados = Math.min(total, Math.max(0, total - restantes))
  const termina = restantes === 0 ? 'Termina hoy' : `Termina en ${restantes} ${restantes === 1 ? 'día' : 'días'}`
  const urgente = restantes <= 3
  return <section aria-labelledby="prueba-gratuita" className={TARJETA}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 id="prueba-gratuita" className="text-tarjeta font-semibold text-ink">{tr("Prueba gratuita")}</h2>
      <p className="flex items-center gap-2 text-ayuda text-ink"><span className={cn('size-2.5 flex-none rounded-full', urgente ? 'bg-warning' : 'bg-teal')} aria-hidden />{termina}</p>
    </div>
    <div role="progressbar" aria-label={tr("Días de prueba usados")} aria-valuemin={0} aria-valuemax={total} aria-valuenow={usados}
      className="h-2 overflow-hidden rounded-pill bg-surface-2">
      <div className={cn('h-full rounded-pill', urgente ? 'bg-warning' : 'bg-teal')} style={{ width: `${(usados / total) * 100}%` }} />
    </div>
    <p className="text-ayuda text-muted wrap-anywhere">{usados}{tr(" de ")}{total}{tr(" días usados · elige un plan antes del ")}{fechaDia.format(fin)}{tr(" para seguir usando CuidaRed.")}</p>
  </section>
}

/** Figma «Uso de la cuenta»: cada recurso con su límite del plan o de la prueba; sin límite solo se muestra la cifra. */
function UsoDeLaCuenta({ resumen, tipo }: { resumen: Suscripcion; tipo: CuentaMe['tipo'] }) {
  const { uso, limites } = resumen
  const filas = [
    { etiqueta: 'Adultos mayores', valor: uso.envejecientes, limite: limites.envejecientes },
    ...(tipo === 'organizacion' || limites.usuarios !== null ? [{ etiqueta: 'Miembros del equipo', valor: uso.usuarios, limite: limites.usuarios }] : []),
    ...(limites.familiares !== null || uso.familiares > 0 ? [{ etiqueta: 'Familiares', valor: uso.familiares, limite: limites.familiares }] : []),
  ]
  return <section aria-labelledby="uso-cuenta" className="grid grid-cols-1 min-w-0 gap-3">
    <h2 id="uso-cuenta" className={TITULO}>{tr("Uso de la cuenta")}</h2>
    <ul className="grid grid-cols-1 gap-5 rounded-2xl bg-surface p-4 shadow-1">
      {filas.map(({ etiqueta, valor, limite }) => {
        const proporcion = limite === null ? 0 : limite === 0 ? 1 : Math.min(1, valor / limite)
        const tono = limite !== null && valor > limite ? 'bg-danger' : proporcion >= 0.9 ? 'bg-warning' : 'bg-teal'
        return <li key={etiqueta} className="grid grid-cols-1 gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-cuerpo text-ink">{etiqueta}</span>
            <span className="text-cuerpo font-semibold text-ink">{limite === null ? `${valor} · sin límite` : `${valor} de ${limite}`}</span>
          </div>
          {limite !== null && <div role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={limite} aria-valuenow={Math.min(valor, limite)}
            className="h-2 overflow-hidden rounded-pill bg-surface-2">
            <div className={cn('h-full rounded-pill', tono)} style={{ width: `${proporcion * 100}%` }} />
          </div>}
        </li>
      })}
    </ul>
  </section>
}

export function SuscripcionCuenta({ base, token, cuenta, actualizarContexto }: {
  base: string; token: string; cuenta: CuentaMe; actualizarContexto: () => void
}) {
  const [parametros] = useSearchParams()
  const retorno = parametros.get('checkout')
  const enLinea = useConexionReal()
  const [revision, revisar] = useState(0)
  const [ocupada, setOcupada] = useState<string>()
  const [error, setError] = useState('')

  const [avisoPlan, setAvisoPlan] = useState<AvisoPlan>()
  const [revisionSolicitada, setRevisionSolicitada] = useState<number>()
  const [confirmacion, setConfirmacion] = useState<Confirmacion>()
  // Stripe ya reanudó la renovación, pero la consulta aún muestra la cancelación hasta que llegue la conciliación.
  const [reanudacionEnviada, setReanudacionEnviada] = useState(false)
  const enCurso = useRef(false)
  const vigente = useRef(false)
  const ruta = rutaSuscripcion(base)
  usePantallaSecundaria({ titulo: 'Plan y suscripción', volver: `/operacion/${idRuta(cuenta.cuenta_id)}/cuenta` })
  const consulta = useDatos<GestionSuscripcion>(`${ruta}/gestion`, token, revision)
  // Prueba y uso de la cuenta (Figma «Plan y suscripción»): si no llegan, la pantalla funciona igual sin esas dos tarjetas.
  const resumen = useDatos<Suscripcion>(ruta, token, revision).datos
  const catalogo = useDatos<PlanCatalogoSuscripcion[]>(`${ruta}/catalogo`, token, revision)
  const cotizaciones = useDatos<{ cotizaciones: CotizacionSuscripcion[] }>(
    cuenta.tipo === 'organizacion' ? `${ruta}/cotizaciones` : null, token, revision,
  )
  const gestion = consulta.datos
  const actualizar = useCallback(() => {
    revisar((n) => n + 1)
    actualizarContexto()
  }, [actualizarContexto])
  const cerrar = useCallback(() => {
    if (!enCurso.current) {
      setConfirmacion(undefined)
      setError('')
    }
  }, [])

  useEffect(() => {
    vigente.current = true
    return () => { vigente.current = false }
  }, [])

  useEffect(() => {
    if (!enLinea) return
    const refrescar = () => {
      if (document.visibilityState === 'visible') revisar((n) => n + 1)
    }
    document.addEventListener('visibilitychange', refrescar)
    const reloj = window.setInterval(refrescar, 30_000)
    return () => {
      document.removeEventListener('visibilitychange', refrescar)
      window.clearInterval(reloj)
    }
  }, [enLinea])

  const cambio = gestion?.cambio_en_curso
  const esperandoPago = retorno === 'retorno' && (
    !gestion?.suscripcion_stripe || gestion.estado !== 'activa' || !!gestion.checkout_en_curso || cambio?.modo === 'inmediato'
  )
  const conciliacionPendiente = esperandoPago || cambio?.modo === 'inmediato'
  const cancelacionVigente = !!gestion?.cancelacion_programada
    && (!gestion.vigencia_hasta || new Date(gestion.vigencia_hasta).getTime() > Date.now())
  const reanudacionPendiente = reanudacionEnviada && cancelacionVigente
  const sondear = conciliacionPendiente || reanudacionPendiente
  useEffect(() => {
    if (!sondear || !enLinea) return
    let consultas = 0
    const reloj = window.setInterval(() => {
      actualizar()
      if (++consultas === 6) window.clearInterval(reloj)
    }, 5_000)
    return () => window.clearInterval(reloj)
  }, [actualizar, sondear, enLinea])

  const titular = cuenta.es_titular === true && gestion?.es_titular === true
  const pagosDisponibles = titular && gestion?.sandbox === true && gestion.pagos_disponibles
  const modificar = pagosDisponibles && gestion.puede_modificar
  const modificarPlan = modificar && gestion.estado === 'activa' && gestion.acceso_operativo && !gestion.cancelacion_programada
  const consultandoGestion = consulta.revisionConsultada !== revision
  const consultandoCotizaciones = cuenta.tipo === 'organizacion' && cotizaciones.revisionConsultada !== revision
  const consultandoPlanes = consultandoGestion || catalogo.revisionConsultada !== revision || consultandoCotizaciones
  const confirmarAccion = confirmacion?.tipo === 'cambio' ? modificarPlan : modificar && !gestion.cancelacion_programada
  const actual = gestion?.ofertas.find((oferta) => oferta.actual)
  const revisando = revisionSolicitada !== undefined && (consulta.revisionConsultada ?? -1) < revisionSolicitada
  const ejecutar = async (accion: Accion) => {
    if (!enLinea || enCurso.current || consultandoGestion || (accion.tipo === 'cotizacion' && consultandoCotizaciones)) return
    enCurso.current = true
    const codigo = accion.tipo === 'cotizacion' ? accion.codigo : accion.tipo === 'checkout' || accion.tipo === 'cambio' ? accion.oferta.codigo : undefined
    const identificador = accion.tipo === 'cotizacion' ? `cotizacion:${accion.codigo}`
      : accion.tipo === 'checkout' ? accion.oferta.codigo : accion.tipo
    setOcupada(identificador)
    setError('')

    setAvisoPlan(undefined)
    let destino: string | null = null
    let mensaje = ''
    try {
      if (accion.tipo === 'checkout') {
        destino = await iniciarCheckoutSuscripcion(base, token, accion.oferta.codigo, accion.oferta.version)
      } else if (accion.tipo === 'cambio') {
        const respuesta = await cambiarPlan(base, token, accion.oferta.codigo, accion.oferta.version)
        destino = respuesta.url
        mensaje = respuesta.modo === 'proximo_corte'
          ? 'Solicitaste el cambio para el próximo corte.'
          : 'Solicitaste el cambio de plan. Consulta el estado cuando Stripe confirme el pago.'
      } else if (accion.tipo === 'cancelacion') {
        await cancelarRenovacion(base, token)
        mensaje = 'Solicitaste la cancelación de la renovación. La cuenta conserva el acceso durante el período pagado.'
        setReanudacionEnviada(false)
      } else if (accion.tipo === 'reanudacion') {
        await reanudarRenovacion(base, token)
        mensaje = tr('Reanudaste la renovación. El plan se renovará automáticamente al final del período pagado.')
        if (vigente.current) setReanudacionEnviada(true)
      } else {
        await solicitarCotizacion(base, token, accion.codigo)
        mensaje = 'Solicitud de cotización enviada. Puedes revisar su estado aquí.'
      }
      if (!vigente.current) return
      if (destino) {
        window.location.assign(destino)
      } else {
        if (accion.tipo === 'cotizacion') setAvisoPlan({ codigo: accion.codigo, texto: mensaje })
        else avisar(mensaje)
        setConfirmacion(undefined)
        actualizar()
      }
    } catch (issue) {
      if (vigente.current) {
        const ofertaActualizada = issue instanceof ApiError && issue.code === 'QUOTE_UPDATED'
        if (issue instanceof ApiError && issue.status === 409) {
          actualizar()
        }
        const texto = issue instanceof ApiError && issue.code === 'RENEWAL_RESUME_NOT_ALLOWED'
          ? tr('Ya no se puede reanudar la renovación: la cancelación no está programada o el período pagado terminó. Actualizamos el estado.')
          : issue instanceof ApiError ? mensajeDeError(issue)
          : accion.tipo === 'checkout' || accion.tipo === 'cambio' ? 'No se pudo abrir Stripe. Intenta de nuevo.'
            : 'No se pudo completar la solicitud. Intenta de nuevo.'
        if (ofertaActualizada) setConfirmacion(undefined)
        if (codigo && (accion.tipo !== 'cambio' || ofertaActualizada)) setAvisoPlan({ codigo, texto, error: true })
        else setError(texto)
      }
    } finally {
      enCurso.current = false
      if (vigente.current) setOcupada(undefined)
    }
  }

  const accionesOferta = (oferta: OfertaSuscripcion, destacado: boolean) => {
    const retomar = gestion?.checkout_en_curso === oferta.codigo
    const retomarCambio = cambio?.modo === 'inmediato' && cambio.codigo === oferta.codigo
    const contratar = pagosDisponibles && (retomar || (oferta.publicada !== false && !gestion.suscripcion_stripe && !gestion.checkout_en_curso))
    return <>
      {contratar && <Button variant={destacado ? 'primary' : 'outline'} disabled={!enLinea || !!ocupada || consultandoGestion}
        loading={ocupada === oferta.codigo}
        aria-label={retomar ? `Retomar pago de prueba de ${oferta.nombre} (${oferta.periodicidad})` : `Elegir ${oferta.nombre} (${oferta.periodicidad})`}
        onClick={() => void ejecutar({ tipo: 'checkout', oferta })}>
        {retomar ? 'Retomar pago de prueba' : 'Elegir este plan'}
      </Button>}
      {retomar && <p className="text-ayuda text-muted wrap-anywhere">{tr("Stripe muestra el importe del pago que iniciaste.")}</p>}
      {modificarPlan && !retomar && !oferta.actual && (retomarCambio || (!cambio && oferta.publicada !== false)) && <Button variant="outline"
        disabled={!enLinea || !!ocupada || consultandoGestion}
        aria-label={`${retomarCambio ? 'Retomar cambio a' : 'Cambiar a'} ${oferta.nombre} (${oferta.periodicidad})`}
        onClick={() => { setError(''); setConfirmacion({ tipo: 'cambio', oferta, retomar: retomarCambio }) }}>
        {tr(retomarCambio ? 'Retomar cambio de plan' : 'Cambiar a este plan')}
      </Button>}
    </>
  }

  const prueba = resumen?.estado === 'prueba' && resumen.prueba.fecha_inicio && resumen.prueba.fecha_fin ? resumen.prueba : undefined
  const activado = retorno === 'retorno' && !!gestion && gestion.estado === 'activa' && !esperandoPago && !!actual

  return <>
    {activado && <section aria-labelledby="plan-activado" className="grid justify-items-center gap-4 py-4 text-center">
      <span className="grid size-24 place-items-center rounded-full bg-teal-100" aria-hidden>
        <span className="grid size-10 place-items-center rounded-full bg-teal text-white"><Icono nombre="check" tamano={28} /></span>
      </span>
      <h2 id="plan-activado" className="text-seccion text-ink">{tr("¡Listo! Tu plan está activo")}</h2>
      <p className="max-w-prose text-cuerpo text-muted wrap-anywhere">
        {actual.nombre}{gestion.vigencia_hasta ? ` · vigente hasta el ${fechaLarga.format(new Date(gestion.vigencia_hasta))}` : ''}.
      </p>
      <ButtonLink to={`/operacion/${idRuta(cuenta.cuenta_id)}/cuenta`} className="w-full max-w-form">{tr("Volver al inicio")}</ButtonLink>
    </section>}

    {prueba && <PruebaGratuita prueba={prueba} />}

    <section aria-labelledby="estado-suscripcion" className={TARJETA}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="estado-suscripcion" className="text-tarjeta font-semibold text-ink">{tr("Estado de la suscripción")}</h2>
        <Badge tone="info">{tr("Stripe Sandbox")}</Badge>
      </div>
      {gestion?.pagos_disponibles && <p className="text-ayuda text-muted wrap-anywhere">{tr("Stripe procesa únicamente pagos de prueba.")}</p>}
      {retorno === 'retorno' && <Aviso tipo="info">
        {esperandoPago ? 'Volviste de Stripe. El estado y el historial se actualizan cuando CuidaRed recibe la confirmación del pago.' : 'Volviste de Stripe. Consulta los pagos confirmados en el historial.'}
      </Aviso>}
      {retorno === 'cancelado' && <Aviso tipo="info">
        {tr("Saliste de la pantalla de pago. Si el pago sigue abierto, puedes retomarlo desde la tarjeta del plan.")}</Aviso>}

      {error && !confirmacion && <Aviso tipo="error">{error}</Aviso>}
      <Estado consulta={consulta} />
      {gestion && <dl className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <DatoSuscripcion etiqueta={tr("Estado")} valor={suscripcionTexto(gestion.estado)} />
        <DatoSuscripcion etiqueta={tr("Acceso a la plataforma")} valor={gestion.acceso_operativo ? 'Operativo' : 'Limitado a la cuenta'} />
        {actual && <DatoSuscripcion etiqueta={tr("Plan contratado")} valor={`${actual.nombre} · ${monto(actual.importe_centavos, actual.moneda)} ${periodo(actual)}`} />}
        {gestion.vigencia_hasta && <DatoSuscripcion etiqueta={tr("Vigente hasta")} valor={fecha(gestion.vigencia_hasta)} />}
        {gestion.cancelacion_programada && <DatoSuscripcion etiqueta={tr("Renovación")} valor="Cancelación programada" />}
      </dl>}
      {gestion && cancelacionVigente && <AvisoCancelacion vigenciaHasta={gestion.vigencia_hasta} titular={titular} pendiente={reanudacionPendiente} />}
      {actual?.codigo.startsWith(`${CODIGO_AVANZADA}_`) && <CuposCotizados limites={actual.limites} titulo={tr("Cupos contratados")} />}
      {cambio && <Aviso tipo="info">
        {cambio.modo === 'proximo_corte' && cambio.efectivo_en
          ? `Cambio programado para el ${fecha(cambio.efectivo_en)}.`
          : 'El cambio de plan está en revisión.'}
      </Aviso>}
      {revisionSolicitada !== undefined && !consulta.error && !revisando && <p className="text-ayuda text-muted wrap-anywhere" role="status">
        {conciliacionPendiente ? 'Estado consultado. Todavía esperamos la confirmación de Stripe.' : 'Estado consultado.'}
      </p>}
      {gestion && (conciliacionPendiente || (modificar && (!gestion.cancelacion_programada || (cancelacionVigente && !reanudacionPendiente)))) && <div className="flex flex-wrap gap-2">
        {conciliacionPendiente && <Button size="sm" variant="outline" disabled={!enLinea || revisando} loading={revisando}
          onClick={() => { setRevisionSolicitada(revision + 1); actualizar() }}>
          {tr(revisando ? 'Consultando…' : 'Consultar estado del pago')}
        </Button>}
        {modificar && !gestion.cancelacion_programada && <Button size="sm" variant="outline" disabled={!enLinea || !!ocupada || consultandoGestion}
          onClick={() => { setError(''); setConfirmacion({ tipo: 'cancelacion' }) }}><Texto>{"Cancelar renovación"}</Texto></Button>}
        {modificar && cancelacionVigente && !reanudacionPendiente && <Button size="sm" icon={<Icono nombre="repeat" tamano={20} />}
          loading={ocupada === 'reanudacion'} disabled={!enLinea || !!ocupada || consultandoGestion}
          onClick={() => void ejecutar({ tipo: 'reanudacion' })}>{tr('Reanudar renovación')}</Button>}
      </div>}
    </section>

    {resumen && <UsoDeLaCuenta resumen={resumen} tipo={cuenta.tipo} />}

    {gestion && <PlanesCuenta tipo={cuenta.tipo} gestion={gestion} catalogo={catalogo} consultaCotizaciones={cotizaciones}
      titular={titular} enLinea={enLinea} ocupada={ocupada} avisoPlan={avisoPlan} accionesOferta={accionesOferta} uso={resumen?.uso}
      consultarPlanes={actualizar} consultandoPlanes={consultandoPlanes} consultandoCotizaciones={consultandoGestion || consultandoCotizaciones}
      solicitar={(codigo) => void ejecutar({ tipo: 'cotizacion', codigo })} />}
    <HistorialPagos ruta={`${ruta}/pagos`} token={token} revision={revision} />

    <Sheet open={!!confirmacion} onClose={cerrar} title={tr(confirmacion?.tipo === 'cambio' ? 'Cambiar plan de prueba' : 'Cancelar renovación')}
      footer={<>
        <Button size="sm" variant="outline" disabled={!!ocupada} onClick={cerrar}><Texto>{"Volver"}</Texto></Button>
        <Button size="sm" variant={confirmacion?.tipo === 'cancelacion' ? 'danger' : 'primary'}
          loading={!!ocupada} disabled={!enLinea || !confirmarAccion || consultandoGestion}
          onClick={() => { if (confirmacion && confirmarAccion) void ejecutar(confirmacion) }}><Texto>{"Confirmar"}</Texto></Button>
      </>}>
      {confirmacion?.tipo === 'cambio' && <>
        <p className="text-cuerpo font-semibold text-ink wrap-anywhere">{confirmacion.oferta.nombre} · {monto(confirmacion.oferta.importe_centavos, confirmacion.oferta.moneda)} {periodo(confirmacion.oferta)}</p>
        {confirmacion.oferta.codigo.startsWith(`${CODIGO_AVANZADA}_`) && <CuposCotizados limites={confirmacion.oferta.limites} />}
        <p className="text-ayuda text-muted wrap-anywhere">{confirmacion.retomar
          ? 'Se abrirá la factura de prueba en Stripe si el pago todavía necesita confirmación.'
          : condicionesCambio(confirmacion.oferta, actual)}</p>
      </>}
      {confirmacion?.tipo === 'cancelacion' && <p className="text-ayuda text-muted wrap-anywhere">{tr("La cuenta conserva el acceso hasta el final del período pagado. Después se limitará el acceso a la cuenta y a su suscripción.")}</p>}
      {error && confirmacion && <Aviso tipo="error">{error}</Aviso>}
    </Sheet>
  </>
}
