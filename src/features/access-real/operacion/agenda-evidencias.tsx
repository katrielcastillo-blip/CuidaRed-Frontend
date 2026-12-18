import { tr } from '@/i18n/traducir'
/*
 * Evidencias de las tareas de la agenda · RF-16, RS-013 (Figma «Por validar», «Detalle de tarea» y «Rechazar evidencia»).
 * Tarjeta de evidencia con vista previa, estado, observación y las acciones Rechazar y Validar; hoja para rechazar con motivo;
 * y la pestaña «Por validar», que reúne las evidencias pendientes de las tareas abiertas. Subir archivos (cuidador) sigue en
 * `visitas-evidencias.tsx`, que comparte con las visitas la reducción de fotos y la subida firmada.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Aviso,Button,EmptyState,Icono,Sheet,TextareaField } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useState,type FormEvent } from 'react'
import { ApiError } from '../client'
import { mensajeDeError } from '../errores'
import { momentoEvidencia } from './agenda-fechas'
import { Estado,Paginador,useConexionReal,useDatos } from './controles'

export interface Evidencia {
  evidencia_id: string
  nombre_archivo: string | null
  tipo_mime?: string | null
  estado_validacion?: string
  motivo_rechazo?: string | null
  observacion?: string | null
  fecha_registro?: string | null
  registrada_por_nombre?: string | null
  es_historica?: boolean
  url_descarga: string | null
}

/** Datos de la tarea que necesitan las tarjetas (el listado y el detalle los traen). */
export interface TareaEvidencia {
  tarea_id: string
  titulo: string
  envejeciente_nombre: string
  cuidador_nombre: string
  evidencias: { pendientes?: number }
}

export type Validar = (evidenciaId: string, aceptar: boolean, motivo?: string) => Promise<void>

const mensaje = (error: unknown) => error instanceof ApiError ? mensajeDeError(error) : error instanceof Error ? error.message : 'No se pudo completar la operación.'

/** Vista previa del archivo: la foto si es una imagen que se puede abrir; si no, un recuadro con el ícono del Figma. */
function VistaPrevia({ evidencia }: { evidencia: Evidencia }) {
  const [fallo, setFallo] = useState(false)
  const imagen = !!evidencia.url_descarga && !!evidencia.tipo_mime?.startsWith('image/') && !fallo
  const pdf = evidencia.tipo_mime === 'application/pdf'
  // Una columna de ancho fijo (minmax(0, 1fr)): un nombre de archivo largo se recorta con «…» en vez de ensanchar el recuadro.
  return <div className="grid h-40 grid-cols-1 place-items-center overflow-hidden rounded-md bg-surface-2 text-ink-2">
    {imagen
      ? <img src={evidencia.url_descarga ?? undefined} alt="Vista previa de la evidencia" loading="lazy" onError={() => setFallo(true)} className="size-full object-cover" />
      : <span className="flex max-w-full min-w-0 flex-col items-center gap-1 px-3 text-center">
        <Icono nombre={pdf ? 'picture_as_pdf' : 'image'} tamano={40} className="text-muted" />
        {evidencia.nombre_archivo && <span className="max-w-full truncate text-ayuda text-muted">{evidencia.nombre_archivo}</span>}
      </span>}
  </div>
}

const ESTADO_EVIDENCIA: Record<string, { texto: string; punto: string }> = {
  pendiente: { texto: 'Evidencia por validar', punto: 'bg-warning' },
  validada: { texto: 'Evidencia validada', punto: 'bg-teal' },
  rechazada: { texto: 'Evidencia rechazada', punto: 'bg-danger' },
}

/** Hoja «Rechazar evidencia»: el motivo (5 a 200 caracteres) viaja a quien la subió. */
export function HojaRechazo({ tarea, abierta, cerrar, rechazar }: {
  tarea: Pick<TareaEvidencia, 'titulo' | 'cuidador_nombre'>
  abierta: boolean
  cerrar: () => void
  rechazar: (motivo: string) => Promise<void>
}) {
  const enLinea = useConexionReal()
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const primerNombre = tarea.cuidador_nombre.split(' ')[0]
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (enviando) return
    const texto = motivo.trim()
    if (texto.length < 5) return setError('Describe el motivo con al menos 5 caracteres.')
    setEnviando(true)
    setError('')
    try {
      await rechazar(texto)
      setMotivo('')
      cerrar()
    } catch (fallo) {
      setError(mensaje(fallo))
    } finally {
      setEnviando(false)
    }
  }
  return <Sheet open={abierta} onClose={cerrar} title={tr("Rechazar evidencia")}>
    <form onSubmit={(evento) => void enviar(evento)} className="grid grid-cols-1 gap-5" aria-busy={enviando}>
      <p className="-mt-2 text-ayuda text-muted wrap-anywhere">{tarea.titulo}{tarea.cuidador_nombre && ` · ${tarea.cuidador_nombre}`}</p>
      <TextareaField label={tr("Motivo del rechazo")} required minLength={5} maxLength={200} value={motivo} disabled={enviando}
        onChange={(evento) => setMotivo(evento.currentTarget.value)} placeholder={tr("Ej.: La foto no se ve clara, vuelve a tomarla.")}
        hint={`${primerNombre ? `${primerNombre} recibirá` : 'Quien la subió recibirá'} un aviso para subirla de nuevo.`} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Button type="submit" variant="danger-soft" fullWidth loading={enviando} disabled={!enLinea}>{tr("Rechazar evidencia")}</Button>
    </form>
  </Sheet>
}

/**
 * Tarjeta de una evidencia (Figma «Por validar» y «Detalle de tarea»). Con `validar`, quien tiene el permiso ve Rechazar
 * y Validar mientras la evidencia está pendiente. `encabezado` añade el título de la tarea y su contexto (pestaña «Por validar»).
 */
export function TarjetaEvidencia({ evidencia, tarea, validar, encabezado }: {
  evidencia: Evidencia
  tarea: Pick<TareaEvidencia, 'titulo' | 'cuidador_nombre'>
  validar?: Validar
  encabezado?: { titulo: string; abrir: () => void; contexto: string }
}) {
  const enLinea = useConexionReal()
  const [rechazando, setRechazando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const estado = ESTADO_EVIDENCIA[evidencia.estado_validacion ?? '']
  const puedeValidar = !!validar && !evidencia.es_historica && evidencia.estado_validacion === 'pendiente'
  const aceptar = async () => {
    if (!validar || ocupado) return
    setOcupado(true)
    setError('')
    try {
      await validar(evidencia.evidencia_id, true)
    } catch (fallo) {
      setError(mensaje(fallo))
    } finally {
      setOcupado(false)
    }
  }
  return <article className="grid grid-cols-1 content-start gap-3 rounded-2xl bg-surface p-4 shadow-1">
    {encabezado && <div className="grid grid-cols-1 gap-1">
      {/* El título abre la tarea: 10 px de relleno arriba y abajo dan al botón 44 px de alto o más (objetivo táctil) y los
          márgenes negativos los compensan, así el texto conserva su lugar del Figma con una o varias líneas. */}
      <h3 className="text-tarjeta text-ink wrap-anywhere">
        <button type="button" onClick={encabezado.abrir} className="-my-2.5 block w-full py-2.5 text-left underline-offset-4 hover:underline">{encabezado.titulo}</button>
      </h3>
      <p className="text-ayuda text-muted wrap-anywhere">{encabezado.contexto}</p>
    </div>}
    <VistaPrevia evidencia={evidencia} />
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ayuda text-ink-2">
      {estado && <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn('size-2 flex-none rounded-full', estado.punto)} />{estado.texto}</span>}
      {!encabezado && evidencia.fecha_registro && <span className="text-muted">· {momentoEvidencia(evidencia.fecha_registro)}</span>}
    </p>
    {evidencia.observacion && <p className="text-cuerpo text-ink whitespace-pre-line wrap-anywhere">«{evidencia.observacion}»</p>}
    {evidencia.motivo_rechazo && <p className="text-ayuda text-danger wrap-anywhere">{tr("Motivo de rechazo: ")}{evidencia.motivo_rechazo}</p>}
    {evidencia.url_descarga
      ? <a href={evidencia.url_descarga} rel="noreferrer" target="_blank" className="inline-flex min-h-12 items-center gap-2 self-start text-ayuda font-semibold text-navy underline underline-offset-4">
        {tr("Abrir archivo privado ")}<Icono nombre="open_in_new" tamano={16} />
      </a>
      : <p className="text-ayuda text-muted wrap-anywhere">{evidencia.es_historica ? 'Archivo histórico disponible para consulta de sus datos.' : 'El archivo no está disponible para abrir.'}</p>}
    {error && <Aviso tipo="error">{error}</Aviso>}
    {puedeValidar && <div className="grid grid-cols-2 gap-3">
      <Button variant="outline" disabled={!enLinea || ocupado} onClick={() => setRechazando(true)}>{tr("Rechazar")}</Button>
      <Button loading={ocupado} disabled={!enLinea} onClick={() => void aceptar()}>{tr("Validar")}</Button>
    </div>}
    {puedeValidar && validar && <HojaRechazo tarea={tarea} abierta={rechazando} cerrar={() => setRechazando(false)} rechazar={(motivo) => validar(evidencia.evidencia_id, false, motivo)} />}
  </article>
}

/** Evidencias de una tarea (solo lectura o con Validar/Rechazar). */
export function ListaEvidencias({ ruta, token, tarea, revision, validar }: {
  ruta: string
  token: string
  tarea: TareaEvidencia
  revision: number
  validar?: Validar
}) {
  const consulta = useDatos<Evidencia[]>(`${ruta}/evidencias`, token, revision)
  return <section className="grid grid-cols-1 gap-3" aria-label={tr("Evidencias privadas")}>
    <h3 className="text-seccion text-ink">{tr("Evidencia")}</h3>
    <Estado consulta={consulta} vacio={consulta.datos?.length === 0 ? 'Aún no hay evidencias adjuntas.' : undefined} />
    {!!consulta.datos?.length && <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {consulta.datos.map((evidencia) => <li key={evidencia.evidencia_id} className="min-w-0">
        <TarjetaEvidencia evidencia={evidencia} tarea={tarea} validar={validar} />
      </li>)}
    </ul>}
  </section>
}

const POR_PAGINA = 10

/** Las evidencias pendientes de una tarea: una tarjeta por archivo, con el contexto de la tarea. */
function PendientesDeTarea({ tarea, ruta, token, revision, validar, abrir }: {
  tarea: TareaEvidencia
  ruta: string
  token: string
  revision: number
  validar: Validar
  abrir: () => void
}) {
  const consulta = useDatos<Evidencia[]>(`${ruta}/evidencias`, token, revision)
  const pendientes = consulta.datos?.filter((evidencia) => evidencia.estado_validacion === 'pendiente' && !evidencia.es_historica) ?? []
  if (consulta.datos === undefined) return <li className="min-w-0"><Estado consulta={consulta} /></li>
  return <>
    {pendientes.map((evidencia) => <li key={evidencia.evidencia_id} className="min-w-0">
      <TarjetaEvidencia evidencia={evidencia} tarea={tarea} validar={validar} encabezado={{
        titulo: tarea.titulo, abrir,
        contexto: [tarea.envejeciente_nombre, tarea.cuidador_nombre, evidencia.fecha_registro && momentoEvidencia(evidencia.fecha_registro).replace(/^./, (letra) => letra.toLowerCase())]
          .filter(Boolean).join(' · '),
      }} />
    </li>)}
  </>
}

/** Pestaña «Por validar»: evidencias pendientes de las tareas abiertas (la agenda del servidor no filtra por evidencia). */
export function PorValidar({ tareas, rutaTarea, token, revision, validar, abrir }: {
  tareas: TareaEvidencia[]
  rutaTarea: (id: string) => string
  token: string
  revision: number
  validar: Validar
  abrir: (id: string) => void
}) {
  const [pagina, setPagina] = useState(1)
  const total = Math.max(1, Math.ceil(tareas.length / POR_PAGINA))
  const actual = Math.min(pagina, total)
  if (tareas.length === 0) {
    return <EmptyState icono="check_circle" title={tr("No hay evidencias por validar")} text="Cuando el cuidador suba una evidencia, aparecerá aquí para que la valides o la rechaces." />
  }
  return <section className="grid grid-cols-1 gap-4" aria-label={tr("Evidencias por validar")}>
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {tareas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA).map((tarea) => <PendientesDeTarea key={tarea.tarea_id} tarea={tarea}
        ruta={rutaTarea(tarea.tarea_id)} token={token} revision={revision} validar={validar} abrir={() => abrir(tarea.tarea_id)} />)}
    </ul>
    <Paginador pagina={actual} total={total} cambiar={setPagina} />
  </section>
}
