import { localeActual } from '@/i18n/preferencias'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * resumen-casos.tsx — Resumen de casos conectado: indicadores de la cuenta y lista de casos activos con prioridad,
 * estado de atención, filtros, orden y paginación del servidor (CR-162).
 * Módulo: access-real (ID07, RF-07 · CU-11).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Badge,Button,EmptyState,HelpTip,Icono,RiesgoBadge,SearchInput,SelectField,TarjetaKpi,type NombreIcono,type TonoKpi } from '@/components/ui'
import { fechaCorta } from '@/domain/dates'
import { useEffect,useState } from 'react'
import { Link } from 'react-router-dom'
import type { CasoResumen,IndicadoresResumen,OpcionesReporte } from '../api/reportes'
import { ROL_TEXTO } from '../cuentas-datos'
import { idRuta,Paginador,useDatos,usePagina } from './controles'
import { EstadoConsulta } from './estado-consulta'
import { opcionesUbicacion,textoRiesgo } from './reportes-modelo'
import {
BUSQUEDA_MAX,
consultaResumen,
CRITERIOS_ORDEN,
ESTADO_ATENCION_TEXTO,
ESTADO_ATENCION_TONO,
ESTADOS_ATENCION,
FILTROS_RESUMEN_INICIALES,
hayFiltrosResumen,
PRIORIDAD_TEXTO,
PRIORIDAD_TONO,
sentidoDeOrden,
terminoDeBusqueda,
textoMotivo,
textoSeguimiento,
type CriterioOrden,
type FiltrosResumen,
} from './resumen-datos'
import type { OperacionProps } from './visitas'

/** Valor que se actualiza `ms` milisegundos después de que deja de cambiar (la búsqueda no consulta con cada letra). */
function useRetardado(valor: string, ms: number) {
  const [retardado, setRetardado] = useState(valor)
  useEffect(() => {
    const temporizador = window.setTimeout(() => setRetardado(valor), ms)
    return () => window.clearTimeout(temporizador)
  }, [valor, ms])
  return retardado
}

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString(localeActual())} ${n === 1 ? uno : varios}`

function Indicador({ etiqueta, valor, icono, tono, peligro }: { etiqueta: string; valor: number; icono: NombreIcono; tono: TonoKpi; peligro?: boolean }) {
  return <TarjetaKpi variante="panel" tono={peligro && valor > 0 ? 'rojo' : tono} icono={icono} etiqueta={etiqueta}
    valor={<span className={peligro && valor > 0 ? 'text-danger' : undefined}>{valor.toLocaleString('es-DO')}</span>} />
}

const TARJETA_DATO = 'grid grid-cols-1 gap-1 rounded-2xl bg-surface p-4 shadow-1'

function Indicadores({ datos }: { datos: IndicadoresResumen }) {
  const alertas = datos.alertas_abiertas
  return <section className="grid grid-cols-1 gap-3" aria-labelledby="indicadores-resumen">
    <div>
      <h2 id="indicadores-resumen" className="text-seccion text-ink">{tr("Indicadores de la cuenta")}</h2>
      <p className="text-ayuda text-muted wrap-anywhere">{tr("Cubren todos los casos activos al ")}{fechaCorta(datos.fecha_calculo)}{tr("; no cambian con los filtros de la lista.")}</p>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Indicador etiqueta={tr("Casos activos")} valor={datos.casos_activos} icono="assignment" tono="azul" />
      <Indicador etiqueta={tr("Prioridad alta")} valor={datos.por_prioridad.alta} icono="warning" tono="rojo" peligro />
      <Indicador etiqueta={tr("Prioridad media")} valor={datos.por_prioridad.media} icono="diamond" tono="ambar" />
      <Indicador etiqueta={tr("Prioridad baja")} valor={datos.por_prioridad.baja} icono="check_circle" tono="verde" />
      {datos.umbral_dias_sin_visita !== null && <Indicador etiqueta={`Más de ${datos.umbral_dias_sin_visita} días sin visita`} valor={datos.seguimiento_vencido} icono="schedule" tono="ambar" peligro />}
      <Indicador etiqueta={tr("Sin personal asignado")} valor={datos.sin_personal_asignado} icono="person_add" tono="ambar" peligro />
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className={TARJETA_DATO} data-testid="indicador-adultos-prioritarios">
        <span className="text-ayuda font-semibold text-ink-2">{tr("Adultos prioritarios")}</span>
        <strong className="text-pantalla text-danger">{datos.adultos_prioritarios.toLocaleString('es-DO')}</strong>
        <span className="text-ayuda text-muted">{tr("Personas con al menos una alerta prioritaria abierta (riesgo alto, medicamentos pendientes o necesidad prioritaria).")}</span>
      </div>
      <div className={TARJETA_DATO} data-testid="indicador-alertas-abiertas">
        <span className="text-ayuda font-semibold text-ink-2">{tr("Alertas abiertas")}</span>
        <strong className="text-pantalla text-ink">{alertas.toLocaleString('es-DO')}</strong>
        <span className="text-ayuda text-muted">
          {tr("Se cuentan una por una: dos alertas de la misma persona suman dos alertas, pero un solo adulto prioritario.")}{' '}{plural(datos.alertas_pendientes, 'pendiente', 'pendientes')} · {plural(datos.alertas_en_proceso, 'en atención', 'en atención')} · {plural(datos.alertas_prioritarias_abiertas, 'prioritaria', 'prioritarias')}.
        </span>
      </div>
      <div className={TARJETA_DATO}>
        <span className="text-ayuda font-semibold text-ink-2">{tr("Necesidades activas")}</span>
        <strong className="text-pantalla text-ink">{datos.necesidades_activas.toLocaleString('es-DO')}</strong>
        <span className="text-ayuda text-muted">{tr("Pendientes o en proceso, de ")}{plural(datos.adultos_con_necesidades_activas, 'adulto', 'adultos')}.</span>
      </div>
    </div>
  </section>
}

function TarjetaCaso({ caso, raiz }: { caso: CasoResumen; raiz: string }) {
  const { alertas, asignados, seguimiento } = caso
  const personal = [...asignados.cuidadores.map((p) => ({ ...p, rol: 'Cuidador' })), ...asignados.voluntarios.map((p) => ({ ...p, rol: 'Voluntario' }))]
  return <div className="grid h-full min-w-0 grid-cols-1 content-start gap-3 rounded-2xl bg-surface p-4 shadow-1" data-testid="caso-resumen">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-tarjeta text-ink wrap-anywhere">
          <Link to={`${raiz}/envejecientes?adulto=${idRuta(caso.envejeciente_id)}`} className="inline-flex min-h-12 items-center text-navy hover:underline">{caso.nombres} {caso.apellidos}</Link>
        </h3>
        <p className="text-ayuda text-muted wrap-anywhere">{[caso.zona, caso.municipio?.nombre].filter(Boolean).join(' · ') || 'Sin ubicación registrada'}</p>
      </div>
      <div className="flex-none">{caso.riesgo_vigente ? <RiesgoBadge riesgo={caso.riesgo_vigente} /> : <Badge>{tr(textoRiesgo(null))}</Badge>}</div>
    </div>
    <div className="flex flex-wrap gap-1.5">
      <Badge tone={PRIORIDAD_TONO[caso.prioridad]}><Texto>{"Prioridad "}</Texto>{tr(PRIORIDAD_TEXTO[caso.prioridad].toLowerCase())}</Badge>
      <Badge tone={ESTADO_ATENCION_TONO[caso.estado_atencion]}>{tr(ESTADO_ATENCION_TEXTO[caso.estado_atencion])}</Badge>
    </div>
    {caso.motivos.length > 0 && <p className="text-ayuda text-muted wrap-anywhere">{caso.motivos.map(textoMotivo).join(' · ')}</p>}
    <dl className={`grid ${seguimiento ? 'grid-cols-3' : 'grid-cols-2'} gap-2 border-t border-surface-2 pt-3 text-center`}>
      <div><dt className="text-ayuda text-muted hyphens-auto [overflow-wrap:normal]">{tr("Alertas abiertas")}</dt><dd className={alertas.abiertas > 0 ? 'text-tarjeta font-bold text-danger' : 'text-tarjeta font-bold'}>{alertas.abiertas}</dd></div>
      <div><dt className="text-ayuda text-muted hyphens-auto [overflow-wrap:normal]">{tr("Necesidades activas")}</dt><dd className="text-tarjeta font-bold wrap-anywhere">{caso.necesidades_activas}</dd></div>
      {seguimiento && <div><dt className="text-ayuda text-muted hyphens-auto [overflow-wrap:normal]">{tr("Días sin visita")}</dt><dd className={seguimiento.vencido ? 'text-tarjeta font-bold text-danger' : 'text-tarjeta font-bold'}>{seguimiento.dias_sin_visita}</dd></div>}
    </dl>
    {alertas.abiertas > 0 && <p className="text-ayuda text-ink-2 wrap-anywhere">
      {tr(plural(alertas.abiertas, 'alerta abierta', 'alertas abiertas'))}: {tr(alertas.pendientes)}<Texto>{" pendientes, "}</Texto>{tr(alertas.en_proceso)}<Texto>{" en atención, "}</Texto>{tr(alertas.prioritarias_abiertas)}<Texto>{" prioritarias."}</Texto></p>}
    {seguimiento && <p className={seguimiento.vencido ? 'text-ayuda font-semibold text-danger' : 'text-ayuda text-ink-2'}>
      {tr(textoSeguimiento(seguimiento))}{tr(seguimiento.vencido ? `. Supera el límite de ${seguimiento.umbral_dias} días.` : '')}
    </p>}
    <p className="text-ayuda text-ink-2 wrap-anywhere">
      {personal.length === 0 ? <span className="font-semibold text-warning-700"><Texto>{"Sin personal asignado"}</Texto></span>
        : <><b className="text-ink">{tr(plural(personal.length, 'persona asignada', 'personas asignadas'))}:</b> {personal.map((p) => `${p.nombres} ${p.apellidos} (${p.rol})`).join(', ')}</>}
    </p>
  </div>
}

export function ResumenCasos({ base, token, cuenta }: OperacionProps) {
  const raiz = `/operacion/${idRuta(cuenta.cuenta_id)}`
  const [revision, setRevision] = useState(0)
  const [filtros, setFiltros] = useState<FiltrosResumen>(FILTROS_RESUMEN_INICIALES)
  const [criterio, setCriterio] = useState<CriterioOrden>('prioridad')
  const [invertido, setInvertido] = useState(false)
  const set = (campo: keyof FiltrosResumen, valor: string) => setFiltros((anterior) => ({ ...anterior, [campo]: valor }))
  const busqueda = useRetardado(filtros.busqueda, 350)
  const consulta = consultaResumen({ ...filtros, busqueda }, criterio, invertido)
  const indicadores = useDatos<IndicadoresResumen>(`${base}/resumen-casos/indicadores`, token, revision)
  const lista = usePagina<CasoResumen>(`${base}/resumen-casos`, token, revision, consulta)
  const universo = useDatos<OpcionesReporte>(`${base}/resumen-casos/opciones`, token, revision)
  const opciones = opcionesUbicacion(universo.datos)
  const personal = (universo.datos?.asignados ?? []).map((p) => ({
    value: p.usuario_id, label: `${p.nombres} ${p.apellidos} · ${ROL_TEXTO[p.rol]}`, traducir: false,
  }))
  const total = lista.datos?.meta.total
  const filtrando = hayFiltrosResumen(filtros)
  const sentido = sentidoDeOrden(criterio, invertido)
  const terminoCorto = filtros.busqueda.trim().length > 0 && !terminoDeBusqueda(filtros.busqueda)
  const estados = ESTADOS_ATENCION.filter((e) => cuenta.tipo === 'organizacion' || e.value !== 'seguimiento_vencido')
  const criterios = CRITERIOS_ORDEN.filter((c) => cuenta.tipo === 'organizacion' || c.value !== 'ultima_visita')

  return <section className="grid grid-cols-1 gap-5" aria-label={tr("Resumen de casos")}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <p className="max-w-prose text-ayuda text-muted wrap-anywhere">{tr("Casos activos de la cuenta con su prioridad y su estado de atención. La prioridad combina alertas abiertas, riesgo, seguimiento y necesidades.")}</p>
      <Button variant="outline" size="sm" icon={<Icono nombre="sync" tamano={20} />} onClick={() => setRevision((n) => n + 1)}>{tr("Actualizar")}</Button>
    </div>

    {(!lista.error || !indicadores.error) && <EstadoConsulta consulta={indicadores} />}
    {indicadores.datos && <Indicadores datos={indicadores.datos} />}

    <section className="grid grid-cols-1 gap-3 rounded-2xl bg-surface p-4 shadow-1" aria-label={tr("Filtros y orden del resumen")}>
      <label className="grid grid-cols-1 gap-1.5 text-sm font-semibold text-ink">
        {tr("Buscar por nombre, sector o municipio")}<SearchInput value={filtros.busqueda} maxLength={BUSQUEDA_MAX} placeholder={tr("Nombre, sector o municipio")} aria-label={tr("Buscar por nombre, sector o municipio")}
          onChange={(event) => set('busqueda', event.currentTarget.value)} />
      </label>
      {terminoCorto && <p role="status" className="text-sm text-ink-2"><Texto>{"Escribe al menos 2 caracteres para buscar."}</Texto></p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField label={tr("Estado de atención")} value={filtros.estado} onChange={(event) => set('estado', event.currentTarget.value)}
          options={[{ value: '', label: 'Todos' }, ...estados.map((e) => ({ value: e.value, label: e.label }))]} />
        <SelectField label={tr("Prioridad")} value={filtros.prioridad} onChange={(event) => set('prioridad', event.currentTarget.value)}
          options={[{ value: '', label: 'Todas' }, ...(['alta', 'media', 'baja'] as const).map((p) => ({ value: p, label: PRIORIDAD_TEXTO[p] }))]} />
        <SelectField label={tr("Riesgo")} value={filtros.riesgo} onChange={(event) => set('riesgo', event.currentTarget.value)}
          options={[{ value: '', label: 'Todos' }, { value: 'alto', label: 'Alto' }, { value: 'medio', label: 'Medio' }, { value: 'bajo', label: 'Bajo' }, { value: 'sin_evaluacion', label: textoRiesgo(null) }]} />
        <SelectField label={tr("Municipio")} value={filtros.municipio} onChange={(event) => set('municipio', event.currentTarget.value)}
          options={[{ value: '', label: 'Todos' }, ...opciones.municipios]} />
        <SelectField label={tr("Sector")} value={filtros.zona} onChange={(event) => set('zona', event.currentTarget.value)}
          options={[{ value: '', label: 'Todos' }, ...opciones.sectores]} />
        <SelectField label={tr("Asignado a")} value={filtros.asignado} onChange={(event) => set('asignado', event.currentTarget.value)}
          options={[{ value: '', label: 'Todos' }, { value: 'sin', label: 'Sin personal asignado' }, { value: 'con', label: 'Con personal asignado' }, ...personal]} />
      </div>
      {universo.error && <EstadoConsulta consulta={universo} />}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1 sm:max-w-xs">
          <SelectField label={tr("Ordenar por")} value={criterio} onChange={(event) => { setCriterio(event.currentTarget.value as CriterioOrden); setInvertido(false) }}
            options={criterios.map((c) => ({ value: c.value, label: c.label }))}
            help={<>{estados.map((e) => <span key={e.value} className="block"><b>{tr(e.label)}:</b> {e.descripcion}</span>)}</>} />
        </div>
        <Button variant="outline" size="sm" icon={<Icono nombre="swap_horiz" tamano={20} className="rotate-90" />} onClick={() => setInvertido((valor) => !valor)}>
          {tr("Orden: ")}{sentido}<span className="sr-only">{tr(" (activar para invertir el orden)")}</span>
        </Button>
        {filtrando && <Button variant="ghost" size="sm" onClick={() => setFiltros(FILTROS_RESUMEN_INICIALES)}><Texto>{"Quitar filtros"}</Texto></Button>}
      </div>
    </section>

    {/* Reintentar vuelve a consultar los indicadores y la lista juntos. */}
    <EstadoConsulta consulta={{ ...lista, reintentar: () => setRevision((n) => n + 1) }} />
    {lista.datos && <p className="flex flex-wrap items-center gap-1 text-sm text-ink-2 wrap-anywhere" aria-live="polite">
      <span data-testid="total-casos">{tr(filtrando ? `${plural(total ?? 0, 'caso coincide', 'casos coinciden')} con los filtros` : plural(total ?? 0, 'caso activo', 'casos activos'))}<Texto>{" · ordenados por "}</Texto>{tr(CRITERIOS_ORDEN.find((c) => c.value === criterio)?.label.toLowerCase())} ({tr(sentido)})</span>
      <HelpTip label={tr("Ayuda: estados de atención")}>
        {estados.map((e) => <span key={e.value} className="block"><b>{tr(e.label)}:</b> {e.descripcion}</span>)}
      </HelpTip>
    </p>}
    {lista.datos?.data.length === 0 && (filtrando
      ? <EmptyState title={tr("Ningún caso coincide con los filtros")} text="Prueba con otra búsqueda o quita algún filtro."
        action={<Button variant="outline" size="sm" onClick={() => setFiltros(FILTROS_RESUMEN_INICIALES)}><Texto>{"Quitar filtros"}</Texto></Button>} />
      : <EmptyState title={tr("No hay casos activos")} text="Cuando haya adultos mayores activos con consentimiento vigente aparecerán aquí con su prioridad y su estado de atención." />)}
    {!!lista.datos?.data.length && <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={tr("Casos activos")}>
      {lista.datos.data.map((caso) => <li key={caso.envejeciente_id} className="min-w-0"><TarjetaCaso caso={caso} raiz={raiz} /></li>)}
    </ul>}
    {lista.datos && <Paginador pagina={lista.pagina} total={lista.datos.meta.totalPages} cambiar={lista.cambiar} />}
  </section>
}
