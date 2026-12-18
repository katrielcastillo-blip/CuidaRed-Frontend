import { localeActual,usePreferencias } from '@/i18n/preferencias'
import { tr } from '@/i18n/traducir'
/*
 * reportes.tsx — Reportes estadísticos conectados (RF-08 · CU-12): cuatro tipos, rango de fechas y filtros del
 * contrato, indicadores, gráficos de Chart.js con su tabla de datos, detalle, exportación a CSV (del servidor), PDF y
 * Excel (en el navegador, tras registrar la exportación) y análisis avanzado del plan «reportes_avanzados».
 * Módulo: access-real (ID07).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 * Dos niveles, como el Figma «Reportes»: la portada elige el período y el tipo de reporte («¿Qué quieres ver?») y cada
 * reporte (o el análisis avanzado) es una pantalla secundaria con sus indicadores, gráficos y descargas.
 *
 * Sin la funcionalidad `dashboard_metricas` no se consulta nada: se explica el bloqueo. El CSV lo entrega el servidor
 * (auditado); para PDF y Excel primero se cargan los generadores, después se registra la exportación y solo si el servidor
 * la acepta se genera el archivo. Así, si el código del generador no carga (p. ej. tras publicar una versión nueva de la
 * app), no queda registrada una exportación por cada intento.
 */
import { Aviso,Button,Chip,EmptyState,Icono,RiesgoBadge,SelectField,TextField,type NombreIcono } from '@/components/ui'
import { fechaCorta,fechaHora } from '@/domain/dates'
import { PanelGrafico } from '@/features/gestion/components/reportes/PanelGrafico'
import type { ContextoExportacion,ImagenGrafico } from '@/features/gestion/components/reportes/tipos'
import { useImagenesGraficos } from '@/features/gestion/components/reportes/useImagenesGraficos'
import { descargarBlob,type AnalisisAvanzado,type Kpi,type TablaReporte } from '@/features/gestion/lib/reportes-comun'
import { cn } from '@/lib/cn'
import { useEffect,useMemo,useState,type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
descargarCsv,
filtrosDeRespuesta,
registrarExportacion,
RUTA_DE_TIPO,
rutaAnalisisAvanzado,
rutaReporte,
type AnalisisAvanzadoApi,
type ExportacionApi,
type FiltrosReporte,
type FormatoRegistrado,
type OpcionesReporte,
type ReporteApi,
type TipoReporte,
} from '../api/reportes'
import { useMensajeAccion } from '../avisos-acciones'
import { idRuta,useConexionReal,useDatos } from './controles'
import { EstadoConsulta } from './estado-consulta'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { mensajeReporte } from './reportes-errores'
import {
avanzadoSinVisitas,
construirAvanzado,
construirReporte,
contextoDeExportacion,
describirFiltros,
errorRango,
filtrosDeSeleccion,
hayFiltros,
hoyRD,
incluyeFuncionalidad,
nombreDeArchivo,
opcionesUbicacion,
RANGOS,
reporteAvanzado,
SELECCION_INICIAL,
SIN_DATOS,
TEXTO_RIESGO,
TIPOS_REPORTE,
tiposDisponibles,
type Rango,
type SeleccionFiltros,
} from './reportes-modelo'
import type { OperacionProps } from './visitas'

/* ───────────── Aspecto por tipo de reporte (Figma «Reportes») ───────────── */
type Tono = 'azul' | 'verde' | 'ambar' | 'rojo'
const TONO: Record<Tono, string> = {
  azul: 'bg-blue-100 text-navy',
  verde: 'bg-teal-100 text-success-700',
  ambar: 'bg-warning-100 text-warning-700',
  rojo: 'bg-danger-100 text-danger',
}
const ASPECTO_TIPO: Record<TipoReporte, { icono: NombreIcono; tono: Tono; resumen: string }> = {
  adultos: { icono: 'elderly', tono: 'azul', resumen: 'Altas del período en cualquier estado del expediente.' },
  visitas: { icono: 'calendar_month', tono: 'verde', resumen: 'Visitas completadas, incluidas las institucionales.' },
  necesidades: { icono: 'volunteer_activism', tono: 'ambar', resumen: 'Agrupadas por categoría y con su estado actual.' },
  casos_prioritarios: { icono: 'notifications_active', tono: 'rojo', resumen: 'Riesgo alto, medicamentos pendientes y necesidades prioritarias.' },
}
/** Ícono y color de un indicador según lo que mide (el servidor no los envía). */
function aspectoKpi(tipo: TipoReporte, kpi: Kpi): { icono: NombreIcono; tono: Tono } {
  const base = ASPECTO_TIPO[tipo]
  const etiqueta = kpi.etiqueta.toLowerCase()
  if (kpi.peligro) return { icono: 'warning', tono: 'rojo' }
  if (/resuelt|riesgo bajo/.test(etiqueta)) return { icono: 'check_circle', tono: 'verde' }
  if (/pendiente|proceso|activas|abiertos?\b/.test(etiqueta)) return { icono: 'schedule', tono: 'ambar' }
  if (/riesgo medio/.test(etiqueta)) return { icono: 'diamond', tono: 'ambar' }
  if (/promedio|porcentaje/.test(etiqueta)) return { icono: 'monitoring', tono: 'azul' }
  return { icono: base.icono, tono: base.tono }
}

const FILAS_POR_TRAMO = 100
/** El navegador no pudo preparar o armar el archivo (el mensaje ya es para la persona). */
class FalloGeneracion extends Error {}
type Mensaje = { error: boolean; texto: string }
type Vista = TipoReporte | 'avanzado'
interface TipoNecesidad { tipo_necesidad_id: number; nombre: string }
type Generador = (contexto: ContextoExportacion, archivo: string) => Promise<number>
type Ejecutar = (clave: string, tarea: () => Promise<string>) => void

const nombreFormato = (formato: FormatoRegistrado) => (formato === 'pdf' ? 'PDF' : 'archivo de Excel')

/**
 * Carga todo el código que arma el archivo (el generador y las bibliotecas que este importa al ejecutarse) antes de
 * registrar la exportación. Si falla, no se registró nada y se puede reintentar sin duplicar el registro de auditoría.
 */
async function cargarGenerador(formato: FormatoRegistrado): Promise<Generador> {
  try {
    if (formato === 'pdf') {
      const [modulo] = await Promise.all([import('@/features/gestion/components/reportes/exportarPdf'), import('jspdf'), import('jspdf-autotable')])
      return modulo.exportarPdf
    }
    const [modulo] = await Promise.all([import('@/features/gestion/components/reportes/exportarExcel'), import('write-excel-file/browser')])
    return modulo.exportarExcel
  } catch {
    throw new FalloGeneracion(`No se pudo preparar el ${nombreFormato(formato)} y no se registró ninguna exportación. Revisa tu conexión o recarga la página e intenta de nuevo.`)
  }
}

/** Genera el archivo con la exportación ya registrada. */
async function generarArchivo(generar: Generador, formato: FormatoRegistrado, contexto: ContextoExportacion, archivo: string) {
  try {
    await generar(contexto, archivo)
  } catch {
    throw new FalloGeneracion(`El registro de la exportación se guardó, pero no se pudo generar el ${nombreFormato(formato)}. Intenta de nuevo.`)
  }
}

/**
 * Fecha de hoy en Santo Domingo. Se vuelve a calcular al volver a la pestaña y cada minuto, para que «Este mes», «Este
 * año» y el máximo de «Hasta» incluyan el día nuevo si la pantalla quedó abierta pasada la medianoche.
 */
function useHoyRD() {
  const [hoy, setHoy] = useState(hoyRD)
  useEffect(() => {
    const revisar = () => setHoy(hoyRD())
    const reloj = window.setInterval(revisar, 60_000)
    window.addEventListener('focus', revisar)
    document.addEventListener('visibilitychange', revisar)
    return () => {
      window.clearInterval(reloj)
      window.removeEventListener('focus', revisar)
      document.removeEventListener('visibilitychange', revisar)
    }
  }, [])
  return hoy
}

/** «Últimos 3 meses · 01/10/2026 – 11/12/2026»: el período elegido con las fechas que realmente se consultan. */
function textoPeriodo(seleccion: SeleccionFiltros, filtros: FiltrosReporte | null): string {
  const nombre = seleccion.rango === 'personalizado' ? 'Personalizado' : (RANGOS.find((r) => r.value === seleccion.rango)?.label ?? '')
  const fechas = !filtros ? ''
    : filtros.desde && filtros.hasta ? `${fechaCorta(filtros.desde)} – ${fechaCorta(filtros.hasta)}`
      : filtros.desde ? `Desde ${fechaCorta(filtros.desde)}` : filtros.hasta ? `Hasta ${fechaCorta(filtros.hasta)}` : ''
  return fechas ? `${nombre} · ${fechas}` : nombre
}

/* ───────────── Piezas ───────────── */
/** Tabla con desplazamiento propio; muestra las filas por tramos para no pintar miles de filas de una vez. */
function TablaDatos({ tabla, etiqueta, raiz, id }: { tabla: TablaReporte; etiqueta: string; raiz?: string; id: string }) {
  const [visibles, setVisibles] = useState(FILAS_POR_TRAMO)
  const { columnas, filas } = tabla
  const mostradas = filas.slice(0, visibles)
  return <section className="grid grid-cols-1 min-w-0 gap-3" aria-labelledby={id}>
    <h3 id={id} className="text-seccion text-ink">{tabla.titulo} <span className="text-ayuda font-normal text-muted">({filas.length.toLocaleString('es-DO')})</span></h3>
    {filas.length === 0 ? <p role="status" className="rounded-2xl bg-surface p-4 text-ayuda text-ink-2 shadow-1">{tr("Sin filas para mostrar.")}</p>
      : <div className="relative overflow-x-auto rounded-2xl bg-surface shadow-1" tabIndex={0} role="region" aria-label={`${etiqueta}: desplázate horizontalmente si no ves todas las columnas`}>
        <table className="w-full text-sm">
          <thead className="bg-surface-2/60 text-left text-xs uppercase tracking-wide text-ink-2">
            <tr>{columnas.map((c) => <th key={c.etiqueta} scope="col" className={cn('whitespace-nowrap px-3 py-3', c.tipo === 'numero' && 'text-right')}>{c.etiqueta}</th>)}</tr>
          </thead>
          <tbody>
            {mostradas.map((fila) => <tr key={fila.id} className="border-t border-surface-2">
              {fila.celdas.map((valor, i) => {
                const columna = columnas[i]
                if (i === 0) {
                  return <th key={i} scope="row" className="min-w-40 px-3 py-1 text-left font-semibold">
                    {fila.adultoId && raiz
                      ? <Link to={`${raiz}/envejecientes?adulto=${idRuta(fila.adultoId)}`} className="inline-flex min-h-12 items-center text-navy hover:underline">{valor}</Link>
                      : valor}
                  </th>
                }
                return <td key={i} className={cn('px-3 py-2', columna?.tipo === 'numero' ? 'whitespace-nowrap text-right tabular-nums' : 'min-w-28')}>
                  {columna?.tipo === 'riesgo' && fila.riesgo ? <RiesgoBadge riesgo={fila.riesgo} />
                    : typeof valor === 'number' ? valor.toLocaleString(localeActual()) : valor}
                </td>
              })}
            </tr>)}
          </tbody>
        </table>
      </div>}
    {filas.length > visibles && <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" onClick={() => setVisibles((n) => n + FILAS_POR_TRAMO)}>{tr("Mostrar ")}{Math.min(FILAS_POR_TRAMO, filas.length - visibles)}{tr(" filas más")}</Button>
      <span className="text-ayuda text-ink-2">{tr("Se muestran ")}{visibles.toLocaleString('es-DO')}{tr(" de ")}{filas.length.toLocaleString('es-DO')}{tr(". El PDF y el Excel incluyen todas.")}</span>
    </div>}
    {tabla.nota && <div role="note"><Aviso tipo="advertencia" role="none">{tabla.nota}</Aviso></div>}
  </section>
}

function Bloqueo({ titulo, texto, cuenta, raiz, id }: { titulo: string; texto: string; cuenta: OperacionProps['cuenta']; raiz: string; id: string }) {
  const prueba = cuenta.estado_suscripcion === 'prueba'
  return <section className="grid grid-cols-1 gap-3 rounded-2xl bg-surface p-4 shadow-1" aria-labelledby={id} data-testid="bloqueo-plan">
    <div className="flex items-center gap-3">
      <span className={cn('grid size-10 flex-none place-items-center rounded-md', TONO.ambar)} aria-hidden><Icono nombre="lock" /></span>
      <h2 id={id} className="text-tarjeta text-ink wrap-anywhere">{titulo}</h2>
    </div>
    <p className="text-cuerpo text-muted wrap-anywhere">{texto}{prueba ? ' Tu cuenta está en prueba gratuita y esta funcionalidad no forma parte de ella.' : ''}</p>
    {cuenta.permisos.includes('cuenta:suscripcion') && <div><Link to={`${raiz}/suscripcion`} className="inline-flex min-h-12 items-center font-semibold text-navy underline underline-offset-2">{tr("Ver la suscripción de la cuenta")}</Link></div>}
  </section>
}

/** Fila de la lista «Descargar el reporte» (Figma): toda la fila es el botón y el círculo de la derecha es el ícono de descarga. */
function FilaDescarga({ icono, tono, titulo, descripcion, etiqueta, deshabilitada, cargando, bloqueada, descritoPor, alPulsar }: {
  icono: NombreIcono; tono: Tono; titulo: string; descripcion: string; etiqueta: string
  deshabilitada: boolean; cargando: boolean; bloqueada?: boolean; descritoPor?: string; alPulsar: () => void
}) {
  return <button type="button" aria-label={etiqueta} aria-describedby={descritoPor} aria-busy={cargando || undefined} disabled={deshabilitada || cargando} onClick={alPulsar}
    className="flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-blue-100/40 disabled:opacity-55 disabled:cursor-not-allowed">
    <span className={cn('grid size-10 flex-none place-items-center rounded-md', TONO[tono])} aria-hidden><Icono nombre={icono} /></span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-cuerpo font-bold text-ink">{titulo}</span>
      <span className="text-ayuda text-muted wrap-anywhere">{descripcion}</span>
    </span>
    <span className="grid size-12 flex-none place-items-center rounded-full bg-blue-100 text-navy" aria-hidden>
      {cargando ? <span className="size-5 animate-spin rounded-full border-[3px] border-current border-r-transparent" />
        : <Icono nombre={bloqueada ? 'lock' : 'download'} />}
    </span>
  </button>
}

function Descargas({ titulo, filas, mensaje, aviso }: {
  titulo: string
  filas: Array<Parameters<typeof FilaDescarga>[0] & { id: string }>
  mensaje: Mensaje | undefined
  aviso?: ReactNode
}) {
  return <section className="grid grid-cols-1 gap-3 md:max-w-xl" aria-labelledby="descargas-reporte">
    <h2 id="descargas-reporte" className="text-seccion text-ink">{titulo}</h2>
    <div className="divide-y divide-surface-2 overflow-hidden rounded-2xl bg-surface shadow-1" role="group" aria-label={tr("Exportar el reporte")}>
      {filas.map(({ id, ...fila }) => <FilaDescarga key={id} {...fila} />)}
    </div>
    {aviso}
    {mensaje && <Aviso tipo={mensaje.error ? 'error' : 'exito'}>{mensaje.texto}</Aviso>}
  </section>
}

/** Período en chips y, plegado, el resto de filtros del contrato (municipio, sector, riesgo y categoría de necesidad). */
function PanelFiltros({ seleccion, set, restablecer, hoy, opciones, errorFechas, categorias, plano }: {
  seleccion: SeleccionFiltros
  set: <K extends keyof SeleccionFiltros>(campo: K, valor: SeleccionFiltros[K]) => void
  restablecer: () => void
  hoy: string
  opciones: ReturnType<typeof opcionesUbicacion>
  errorFechas: string | undefined
  /** Solo en el reporte de necesidades. */
  categorias?: TipoNecesidad[]
  /** Dentro de una pantalla de reporte: sin el plegable «Más filtros». */
  plano?: boolean
}) {
  const selectores = <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
    <SelectField label={tr("Municipio")} value={seleccion.municipio} onChange={(event) => set('municipio', event.currentTarget.value)}
      options={[{ value: '', label: 'Todos' }, ...opciones.municipios]} />
    <SelectField label={tr("Sector")} value={seleccion.zona} onChange={(event) => set('zona', event.currentTarget.value)}
      options={[{ value: '', label: 'Todos' }, ...opciones.sectores]} />
    <SelectField label={tr("Riesgo")} value={seleccion.riesgo} onChange={(event) => set('riesgo', event.currentTarget.value as SeleccionFiltros['riesgo'])}
      options={[{ value: '', label: 'Todos' }, ...Object.entries(TEXTO_RIESGO).map(([value, label]) => ({ value, label }))]} />
    {categorias && <SelectField label={tr("Categoría de necesidad")} value={seleccion.categoria} onChange={(event) => set('categoria', event.currentTarget.value)}
      options={[{ value: '', label: 'Todas' }, ...categorias.map((c) => ({ value: String(c.tipo_necesidad_id), label: c.nombre }))]} />}
  </div>
  return <div className="grid grid-cols-1 gap-3" role="group" aria-label={tr("Filtros del reporte")}>
    <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Período")}>
      {RANGOS.map((r) => <Chip key={r.value} active={seleccion.rango === r.value} onClick={() => set('rango', r.value as Rango)}>
        {r.value === 'personalizado' ? 'Personalizado' : r.label}
      </Chip>)}
    </div>
    {seleccion.rango === 'personalizado' && <div className="grid max-w-md grid-cols-2 gap-3">
      <TextField label={tr("Desde")} type="date" max={seleccion.hasta || hoy} value={seleccion.desde} onChange={(event) => set('desde', event.currentTarget.value)} />
      <TextField label={tr("Hasta")} type="date" min={seleccion.desde || undefined} max={hoy} value={seleccion.hasta} onChange={(event) => set('hasta', event.currentTarget.value)} error={errorFechas} />
    </div>}
    {errorFechas && <p role="status" className="text-ayuda text-ink-2">{tr("Corrige el período para consultar y exportar reportes.")}</p>}
    {plano ? selectores : <details className="group rounded-2xl bg-surface shadow-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-cuerpo font-semibold text-navy [&::-webkit-details-marker]:hidden">
        <Icono nombre="tune" tamano={20} />{tr("Más filtros")}<Icono nombre="keyboard_arrow_down" className="ml-auto transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4 pt-1">{selectores}</div>
    </details>}
    {hayFiltros(seleccion) && <div><Button variant="ghost" size="sm" onClick={restablecer}>{tr("Quitar filtros")}</Button></div>}
  </div>
}

/* ───────────── Análisis avanzado ───────────── */
function SeccionAvanzada({ base, token, cuenta, filtros, revision, enLinea, ocupado, ejecutar, opciones, mensaje }: {
  base: string; token: string; cuenta: OperacionProps['cuenta']; revision: number; enLinea: boolean
  filtros: FiltrosReporte; ocupado: string | null
  ejecutar: Ejecutar
  opciones: ReturnType<typeof opcionesUbicacion>
  mensaje: Mensaje | undefined
}) {
  usePreferencias()
  const locale = localeActual()
  const consulta = useDatos<AnalisisAvanzadoApi>(rutaAnalisisAvanzado(base, filtros), token, revision)
  const datos = consulta.datos
  const analisis = useMemo<AnalisisAvanzado | undefined>(() => (datos ? construirAvanzado(datos, locale) : undefined), [datos, locale])
  const graficos = useMemo(() => (analisis && datos && !datos.vacio ? [analisis.zonas, analisis.tendencias].filter((a) => !a.vacio).map((a) => a.grafico) : []), [analisis, datos])
  const { asegurar } = useImagenesGraficos(graficos)
  const nombresFiltro = { municipio: opciones.municipios.find((o) => o.value === datos?.filtros.municipio_cod)?.label }
  const exportar = (formato: FormatoRegistrado) => ejecutar(`avanzado-${formato}`, async () => {
    if (!datos || !analisis) return ''
    const generar = await cargarGenerador(formato)
    const exportacion = await registrarExportacion(token, base, 'analisis_avanzado', formato, filtrosDeRespuesta(datos.filtros))
    const imagenes: Record<string, ImagenGrafico> = formato === 'pdf' ? await asegurar() : {}
    // Sin datos, el archivo explica que no hay datos con esos filtros, igual que el reporte básico.
    const contexto = contextoDeExportacion({ exportacion, reporte: reporteAvanzado(datos.vacio), filtros: describirFiltros(datos.filtros, null, nombresFiltro), tipoCuenta: cuenta.tipo, imagenes, avanzado: analisis, soloAvanzado: true })
    await generarArchivo(generar, formato, contexto, nombreDeArchivo('analisis-avanzado', hoyRD(), formato))
    return `Análisis avanzado descargado en formato ${formato === 'pdf' ? 'PDF' : 'Excel'}.`
  })
  const listo = !!datos && enLinea && ocupado === null
  return <>
    <p className="max-w-prose text-cuerpo text-muted wrap-anywhere">{tr("Comparativo por sector y por municipio, y tendencias mensuales de los adultos mayores que cumplen los filtros de ubicación y riesgo.")}</p>
    <EstadoConsulta consulta={consulta} />
    {datos && analisis && (datos.vacio
      ? <EmptyState icono="monitoring" title={tr("No hay datos para el análisis avanzado con los filtros seleccionados.")} text="Prueba con otro período o quita algún filtro." />
      : <>
        {avanzadoSinVisitas(datos) && <div role="note" data-testid="aviso-sin-visitas"><Aviso tipo="info" role="none">
          {tr("Las visitas no se muestran porque Visitas no está disponible para tu rol o para este tipo de cuenta.")}</Aviso></div>}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          {!analisis.zonas.vacio && <PanelGrafico g={analisis.zonas.grafico} enLinea={enLinea} />}
          {!analisis.tendencias.vacio && <PanelGrafico g={analisis.tendencias.grafico} enLinea={enLinea} />}
        </div>
        {!analisis.zonas.vacio && <TablaDatos tabla={analisis.zonas.tabla} etiqueta={tr("Comparativo por sector")} id="tabla-sectores" />}
        {analisis.municipios && !analisis.municipios.vacio && <TablaDatos tabla={analisis.municipios.tabla} etiqueta={tr("Comparativo por municipio")} id="tabla-municipios" />}
        {!analisis.tendencias.vacio && <TablaDatos tabla={analisis.tendencias.tabla} etiqueta={tr("Tendencias mensuales")} id="tabla-tendencias" />}
      </>)}
    <Descargas titulo={tr("Descargar el análisis")} mensaje={mensaje}
      aviso={!enLinea && <p role="status" className="text-ayuda text-muted">{tr("Sin conexión: las exportaciones necesitan Internet para quedar registradas en la auditoría.")}</p>}
      filas={[
        { id: 'pdf', icono: 'picture_as_pdf', tono: 'rojo', titulo: 'PDF', descripcion: 'Para imprimir o compartir', etiqueta: 'Análisis en PDF', deshabilitada: !listo, cargando: ocupado === 'avanzado-pdf', alPulsar: () => exportar('pdf') },
        { id: 'xlsx', icono: 'table_view', tono: 'verde', titulo: 'Excel', descripcion: 'Para trabajar los datos', etiqueta: 'Análisis en Excel', deshabilitada: !listo, cargando: ocupado === 'avanzado-xlsx', alPulsar: () => exportar('xlsx') },
      ]} />
  </>
}

/* ───────────── Pantalla de un reporte ───────────── */
function PantallaReporte({ tipo, base, token, cuenta, planAvanzado, raiz, filtros, seleccion, filtrosPanel, revision, actualizar, enLinea, ocupado, ejecutar, mensaje, opciones, ubicaciones }: {
  tipo: TipoReporte; base: string; token: string; cuenta: OperacionProps['cuenta']; planAvanzado: boolean; raiz: string
  filtros: FiltrosReporte | null; seleccion: SeleccionFiltros; revision: number; actualizar: () => void; enLinea: boolean
  ocupado: string | null; ejecutar: Ejecutar; mensaje: Mensaje | undefined
  opciones: ReturnType<typeof opcionesUbicacion>
  ubicaciones: { error?: true; datos?: unknown; fallo?: unknown; sinConexion?: boolean; reintentar: () => void }
  /** Plegable con los filtros (se arma en la portada para compartir el mismo estado). */
  filtrosPanel: (categorias?: TipoNecesidad[]) => ReactNode
}) {
  usePreferencias()
  const locale = localeActual()
  const consulta = useDatos<ReporteApi>(filtros && rutaReporte(base, tipo, filtros), token, revision)
  const categorias = useDatos<TipoNecesidad[]>(tipo === 'necesidades' ? '/catalogos/tipos-necesidad' : null, token)
  const datos = consulta.datos
  const reporte = useMemo(() => (datos ? construirReporte(datos, locale) : undefined), [datos, locale])
  const graficos = useMemo(() => (reporte && !reporte.vacio ? reporte.graficos : []), [reporte])
  const { asegurar } = useImagenesGraficos(graficos)
  const nombresFiltro = {
    municipio: opciones.municipios.find((o) => o.value === datos?.filtros.municipio_cod)?.label,
    categoria: categorias.datos?.find((c) => c.tipo_necesidad_id === datos?.filtros.tipo_necesidad_id)?.nombre,
  }
  const filtrosTexto = datos ? describirFiltros(datos.filtros, datos.campo_fecha, nombresFiltro) : []
  const def = TIPOS_REPORTE.find((t) => t.value === tipo)!

  const descargar = () => ejecutar('csv', async () => {
    if (!datos) return ''
    const { blob, nombre } = await descargarCsv(token, base, tipo, filtrosDeRespuesta(datos.filtros))
    descargarBlob(nombre ?? nombreDeArchivo(RUTA_DE_TIPO[tipo], hoyRD(), 'csv'), blob)
    return 'Reporte descargado en formato CSV. La descarga quedó registrada en la auditoría.'
  })
  const exportar = (formato: FormatoRegistrado) => ejecutar(formato, async () => {
    if (!datos || !reporte) return ''
    // El generador se carga antes del registro: si no carga, no queda una exportación registrada sin archivo.
    const generar = await cargarGenerador(formato)
    // Después se registra la exportación: si el servidor la rechaza (permiso, plan o cuenta vencida) no se genera nada.
    const exportacion: ExportacionApi = await registrarExportacion(token, base, tipo, formato, filtrosDeRespuesta(datos.filtros))
    const imagenes: Record<string, ImagenGrafico> = formato === 'pdf' ? await asegurar() : {}
    const contexto = contextoDeExportacion({ exportacion, reporte, filtros: filtrosTexto, tipoCuenta: cuenta.tipo, imagenes })
    await generarArchivo(generar, formato, contexto, nombreDeArchivo(RUTA_DE_TIPO[tipo], hoyRD(), formato))
    return `Reporte descargado en formato ${formato === 'pdf' ? 'PDF' : 'Excel'}.`
  })
  const listo = !!datos && enLinea && ocupado === null

  return <section className="grid grid-cols-1 min-w-0 gap-5" aria-label={def.label}>
    <div className="grid grid-cols-1 gap-1">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-cuerpo text-muted wrap-anywhere"><Icono nombre="calendar_month" tamano={20} className="flex-none" />{textoPeriodo(seleccion, filtros)}</p>
        <Button variant="outline" size="sm" className="flex-none" icon={<Icono nombre="sync" tamano={20} />} onClick={actualizar}>{tr("Actualizar")}</Button>
      </div>
      {datos && <p className="text-ayuda text-muted wrap-anywhere">{filtrosTexto.join(' · ')}{tr(" · Datos generados el ")}<time dateTime={datos.generado_en}>{fechaHora(datos.generado_en)}</time></p>}
    </div>
    <details className="group rounded-2xl bg-surface shadow-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-cuerpo font-semibold text-navy [&::-webkit-details-marker]:hidden">
        <Icono nombre="tune" tamano={20} />{tr("Período y filtros")}<Icono nombre="keyboard_arrow_down" className="ml-auto transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4 pt-1">{filtrosPanel(tipo === 'necesidades' ? (categorias.datos ?? []) : undefined)}</div>
    </details>
    {ubicaciones.error && <EstadoConsulta consulta={ubicaciones} />}
    {tipo === 'visitas' && (seleccion.municipio || seleccion.zona || seleccion.riesgo) &&
      <p className="text-ayuda text-ink-2 wrap-anywhere">{tr("Las visitas institucionales sin expediente se incluyen al filtrar solo por período.")}</p>}

    {filtros && <EstadoConsulta consulta={consulta} />}
    {datos && reporte && <div className="grid grid-cols-1 min-w-0 gap-5" aria-live="polite">
      <p className="max-w-prose text-ayuda text-ink-2 wrap-anywhere">{reporte.descripcion}</p>
      {!reporte.vacio && <>
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3 lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]" data-testid="indicadores-reporte">
          {reporte.kpis.map((kpi) => {
            const { icono, tono } = aspectoKpi(tipo, kpi)
            const largo = typeof kpi.valor === 'string' && kpi.valor.length > 6
            return <article key={kpi.etiqueta} className="flex min-w-0 flex-col gap-1 rounded-2xl bg-surface p-3 shadow-1 sm:p-4">
              <span className={cn('mb-1 grid size-9 flex-none place-items-center rounded-[10px]', TONO[tono])} aria-hidden><Icono nombre={icono} tamano={22} /></span>
              <p className={cn('order-2 wrap-anywhere leading-tight font-bold', largo ? 'text-tarjeta' : 'text-pantalla', kpi.peligro ? 'text-danger' : 'text-ink')}>
                {typeof kpi.valor === 'number' ? kpi.valor.toLocaleString('es-DO') : kpi.valor}
              </p>
              <h3 className="order-3 text-xs font-normal leading-tight text-muted wrap-anywhere sm:text-ayuda">{kpi.etiqueta}</h3>
              {kpi.nota && <p className="order-4 text-xs text-muted wrap-anywhere">{kpi.nota}</p>}
            </article>
          })}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          {reporte.graficos.map((g) => <PanelGrafico key={`${tipo}-${g.id}`} g={g} enLinea={enLinea} />)}
        </div>
      </>}
      {reporte.vacio && <EmptyState icono="search" title={SIN_DATOS} text="Prueba con otro período o quita algún filtro." />}

      <Descargas titulo={tr("Descargar el reporte")} mensaje={mensaje}
        aviso={<>
          {!enLinea && <p role="status" className="text-ayuda text-muted">{tr("Sin conexión: las exportaciones necesitan Internet para quedar registradas en la auditoría.")}</p>}
          {!planAvanzado && <p id="aviso-excel" role="note" className="flex items-start gap-2 text-ayuda text-ink-2">
            <Icono nombre="lock" tamano={18} className="mt-0.5 flex-none text-warning-700" /><span><b className="text-ink">{tr("Exportar a Excel:")}</b>{tr(" no está incluido en el plan de tu cuenta.")}</span>
          </p>}
        </>}
        filas={[
          { id: 'pdf', icono: 'picture_as_pdf', tono: 'rojo', titulo: 'PDF', descripcion: 'Para imprimir o compartir', etiqueta: 'Exportar PDF', deshabilitada: !listo, cargando: ocupado === 'pdf', alPulsar: () => exportar('pdf') },
          { id: 'xlsx', icono: 'table_view', tono: 'verde', titulo: 'Excel', descripcion: planAvanzado ? 'Para trabajar los datos' : 'No incluido en tu plan', etiqueta: 'Exportar Excel', deshabilitada: !listo || !planAvanzado, cargando: ocupado === 'xlsx',
            bloqueada: !planAvanzado, descritoPor: planAvanzado ? undefined : 'aviso-excel', alPulsar: () => exportar('xlsx') },
          { id: 'csv', icono: 'format_list_numbered', tono: 'azul', titulo: 'CSV', descripcion: 'Para abrir en una hoja de cálculo', etiqueta: 'Descargar CSV', deshabilitada: !listo, cargando: ocupado === 'csv', alPulsar: descargar },
        ]} />

      {!reporte.vacio && <TablaDatos key={`${tipo}-${datos.generado_en}`} tabla={reporte.tabla} etiqueta={reporte.tabla.titulo} raiz={raiz} id="tabla-reporte" />}
    </div>}
  </section>
}

/* ───────────── Portada ───────────── */
function FilaReporte({ icono, tono, titulo, descripcion, bloqueado, alElegir }: { icono: NombreIcono; tono: Tono; titulo: string; descripcion: string; bloqueado?: boolean; alElegir: () => void }) {
  return <li className="min-w-0">
    <button type="button" onClick={alElegir} className="flex min-h-[76px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-blue-100/40">
      <span className={cn('grid size-10 flex-none place-items-center rounded-md', TONO[tono])} aria-hidden><Icono nombre={bloqueado ? 'lock' : icono} /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-cuerpo font-bold text-ink wrap-anywhere">{titulo}</span>
        <span className="text-ayuda text-muted wrap-anywhere">{descripcion}</span>
      </span>
      <Icono nombre="chevron_right" className="flex-none text-muted" />
    </button>
  </li>
}

const LISTA = 'grid grid-cols-1 divide-y divide-surface-2 overflow-hidden rounded-2xl bg-surface shadow-1 md:max-w-2xl'

function ReportesActivos({ base, token, cuenta, planAvanzado }: OperacionProps & { planAvanzado: boolean }) {
  usePreferencias()
  const raiz = `/operacion/${idRuta(cuenta.cuenta_id)}`
  const disponibles = tiposDisponibles(cuenta)
  const [elegida, setElegida] = useState<Vista | null>(null)
  const vista = elegida && (elegida === 'avanzado' || disponibles.includes(elegida)) ? elegida : null
  const hoy = useHoyRD()
  const [seleccion, setSeleccion] = useState<SeleccionFiltros>(SELECCION_INICIAL)
  const [revision, setRevision] = useState(0)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [mensaje, setMensaje] = useMensajeAccion<Mensaje>()
  const enLinea = useConexionReal()
  const set = <K extends keyof SeleccionFiltros>(campo: K, valor: SeleccionFiltros[K]) => setSeleccion((anterior) => ({ ...anterior, [campo]: valor }))
  const errorFechas = errorRango(seleccion.rango, seleccion.desde, seleccion.hasta)
  const filtros = useMemo(() => filtrosDeSeleccion({ ...seleccion, categoria: vista === 'necesidades' ? seleccion.categoria : '' }, hoy), [seleccion, hoy, vista])
  const ubicaciones = useDatos<OpcionesReporte>(`${base}/reportes/opciones`, token, revision)
  const opciones = opcionesUbicacion(ubicaciones.datos)

  const abrir = (siguiente: Vista | null) => {
    setMensaje(undefined)
    setElegida(siguiente)
    window.scrollTo({ top: 0 })
  }
  usePantallaSecundaria(vista ? { titulo: vista === 'avanzado' ? 'Análisis avanzado' : TIPOS_REPORTE.find((t) => t.value === vista)!.label, volver: () => abrir(null) } : null)

  const ejecutar: Ejecutar = (clave, tarea) => {
    if (ocupado !== null) return
    setOcupado(clave)
    setMensaje(undefined)
    void tarea().then(
      (texto) => { if (texto) setMensaje({ error: false, texto }) },
      (error: unknown) => setMensaje({ error: true, texto: error instanceof FalloGeneracion ? error.message : mensajeReporte(error, 'exportar') }),
    ).finally(() => setOcupado(null))
  }
  const panel = (plano: boolean) => (categorias?: TipoNecesidad[]) =>
    <PanelFiltros seleccion={seleccion} set={set} restablecer={() => setSeleccion(SELECCION_INICIAL)} hoy={hoy} opciones={opciones} errorFechas={errorFechas} categorias={categorias} plano={plano} />
  const actualizar = () => setRevision((n) => n + 1)

  if (vista && vista !== 'avanzado') {
    return <PantallaReporte tipo={vista} base={base} token={token} cuenta={cuenta} planAvanzado={planAvanzado} raiz={raiz} filtros={filtros} seleccion={seleccion}
      filtrosPanel={panel(true)} revision={revision} actualizar={actualizar} enLinea={enLinea} ocupado={ocupado} ejecutar={ejecutar} mensaje={mensaje}
      opciones={opciones} ubicaciones={ubicaciones} />
  }
  if (vista === 'avanzado') {
    return <section className="grid grid-cols-1 min-w-0 gap-5" aria-label={tr("Análisis avanzado")} data-testid="analisis-avanzado">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-cuerpo text-muted wrap-anywhere"><Icono nombre="calendar_month" tamano={20} className="flex-none" />{textoPeriodo(seleccion, filtros)}</p>
        {planAvanzado && <Button variant="outline" size="sm" icon={<Icono nombre="sync" tamano={20} />} onClick={actualizar}>{tr("Actualizar")}</Button>}
      </div>
      <details className="group rounded-2xl bg-surface shadow-1">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-cuerpo font-semibold text-navy [&::-webkit-details-marker]:hidden">
          <Icono nombre="tune" tamano={20} />{tr("Período y filtros")}<Icono nombre="keyboard_arrow_down" className="ml-auto transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-4 pb-4 pt-1">{panel(true)()}</div>
      </details>
      {ubicaciones.error && <EstadoConsulta consulta={ubicaciones} />}
      {filtros && (planAvanzado
        ? <SeccionAvanzada base={base} token={token} cuenta={cuenta} filtros={filtros} revision={revision} enLinea={enLinea} ocupado={ocupado} ejecutar={ejecutar} opciones={opciones} mensaje={mensaje} />
        : <Bloqueo id="avanzado-bloqueado" titulo={tr("Comparativo por sector y tendencias no incluidos en tu plan")} cuenta={cuenta} raiz={raiz}
          texto="El análisis avanzado compara los sectores y los municipios lado a lado y muestra la evolución mensual de visitas, necesidades y alertas." />)}
    </section>
  }

  return <section className="grid grid-cols-1 gap-5" aria-label={tr("Reportes y estadísticas")}>
    <p className="max-w-prose text-ayuda text-muted wrap-anywhere">{tr("Consulta indicadores y gráficos de los adultos mayores de la cuenta, con filtros por período, ubicación y riesgo. Los reportes no incluyen cédula, teléfono ni dirección.")}</p>
    <section className="grid grid-cols-1 gap-3" aria-labelledby="periodo-reporte">
      <h2 id="periodo-reporte" className="text-tarjeta text-ink">{tr("Período")}</h2>
      {panel(false)()}
      {ubicaciones.error && <EstadoConsulta consulta={ubicaciones} />}
    </section>

    <section className="grid grid-cols-1 gap-3" aria-labelledby="tipo-reporte">
      <h2 id="tipo-reporte" className="text-tarjeta text-ink">{tr("¿Qué quieres ver?")}</h2>
      <ul className={LISTA} aria-label={tr("Tipos de reporte")}>
        {TIPOS_REPORTE.filter((t) => disponibles.includes(t.value)).map((t) => <FilaReporte key={t.value} icono={ASPECTO_TIPO[t.value].icono} tono={ASPECTO_TIPO[t.value].tono}
          titulo={t.label} descripcion={ASPECTO_TIPO[t.value].resumen} alElegir={() => abrir(t.value)} />)}
      </ul>
    </section>

    <section className="grid grid-cols-1 gap-3" aria-labelledby="titulo-avanzado">
      <h2 id="titulo-avanzado" className="text-tarjeta text-ink">{tr("Análisis avanzado")}</h2>
      <ul className={LISTA} aria-label={tr("Análisis avanzado")}>
        <FilaReporte icono="monitoring" tono={planAvanzado ? 'azul' : 'ambar'} titulo={tr("Comparativo y tendencias")} bloqueado={!planAvanzado}
          descripcion={planAvanzado ? 'Sectores y municipios lado a lado, y evolución mensual.' : 'No incluido en el plan de tu cuenta.'} alElegir={() => abrir('avanzado')} />
      </ul>
    </section>
  </section>
}

export function Reportes(props: OperacionProps) {
  const { cuenta } = props
  const raiz = `/operacion/${idRuta(cuenta.cuenta_id)}`
  if (tiposDisponibles(cuenta).length === 0) {
    return <Aviso tipo="error">{tr("Tu rol no tiene reportes disponibles en esta cuenta.")}</Aviso>
  }
  // Sin `dashboard_metricas` no se llama a la API: se explica el bloqueo con el plan de la cuenta.
  if (!incluyeFuncionalidad(cuenta, 'dashboard_metricas')) {
    return <Bloqueo id="reportes-bloqueados" titulo={tr("Los reportes estadísticos no están incluidos en tu plan")} cuenta={cuenta} raiz={raiz}
      texto="Los reportes con indicadores, gráficos y exportaciones forman parte de los planes con métricas." />
  }
  return <ReportesActivos {...props} planAvanzado={incluyeFuncionalidad(cuenta, 'reportes_avanzados')} />
}
