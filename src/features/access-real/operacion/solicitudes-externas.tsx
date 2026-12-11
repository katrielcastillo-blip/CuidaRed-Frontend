/*
 * solicitudes-externas.tsx — Revisión de solicitudes públicas por la organización (Figma «Solicitudes», «Autorizar solicitud»
 * y «Rechazar solicitud»). Exporta también la tarjeta de solicitud que comparte la bandeja interna.
 * Módulo: access-real. © 2026 Equipo CuidaRed – INTEC.
 */
import { useState, type ReactNode } from 'react'
import { Aviso, Badge, Button, Chip, Icono, SelectField } from '@/components/ui'
import { cn } from '@/lib/cn'
import { api } from '../client'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, usePagina } from './controles'
import { VentanaVisita } from './calendario-visitas'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { fechaBreve, horaCorta, leerVentana } from './visitas-fechas'
import { avisoPerfilCuidador, responsablesVisita } from './visitas-responsables'
import type { AdultoNombre, Candidato } from './visitas'

export interface Solicitud {
  solicitud_visita_id: string
  estado: 'pendiente' | 'autorizada' | 'rechazada' | 'realizada' | 'cancelada'
  visitante: { nombres: string; apellidos: string; telefono?: string; correo?: string | null }
  persona_a_visitar: string | null
  tipo_visita?: 'personal' | 'institucional'
  entidad_visitante?: string | null
  tipo_entidad?: string | null
  cantidad_visitantes?: number
  aporte_previsto?: string | null
  fecha_propuesta: string
  hora_propuesta: string
  motivo: string
  motivo_rechazo?: string | null
  observacion_visitante?: string | null
  visita_id?: string | null
}

const estados = [
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'autorizada', label: 'Autorizadas' },
  { value: 'realizada', label: 'Realizadas' },
  { value: 'rechazada', label: 'Rechazadas' },
  { value: 'cancelada', label: 'Canceladas' },
]

const ESTADO_SOLICITUD: Record<Solicitud['estado'], { texto: string; punto: string }> = {
  pendiente: { texto: 'Pendiente', punto: 'bg-warning' },
  autorizada: { texto: 'Autorizada', punto: 'bg-blue-principal' },
  realizada: { texto: 'Realizada', punto: 'bg-success-700' },
  rechazada: { texto: 'Rechazada', punto: 'bg-danger' },
  cancelada: { texto: 'Cancelada', punto: 'bg-muted' },
}

const nombreVisitante = (item: Solicitud) => `${item.visitante.nombres} ${item.visitante.apellidos}`
const institucional = (item: Solicitud) => item.tipo_visita === 'institucional'
/** A quién o a qué grupo se quiere visitar: el adulto o, en una visita institucional, la entidad. */
const tituloSolicitud = (item: Solicitud) => institucional(item)
  ? item.entidad_visitante ?? 'Visita institucional'
  : item.persona_a_visitar ?? 'Persona sin indicar'
/** «Solicita · Ramón Pérez · Iglesia San Pablo». */
const solicitante = (item: Solicitud) => `Solicita · ${nombreVisitante(item)}`

/** Tarjeta de solicitud del Figma: persona o entidad, estado con punto y texto, solicitante, fecha y hora, motivo y acciones. */
export function TarjetaSolicitud({ item, acciones }: { item: Solicitud; acciones?: ReactNode }) {
  const estado = ESTADO_SOLICITUD[item.estado]
  const esInstitucional = institucional(item)
  return <article className="grid min-w-0 grid-cols-1 content-start gap-3 rounded-2xl bg-surface p-4 shadow-1">
    <header className="flex items-start justify-between gap-3">
      <h3 className="min-w-0 text-tarjeta text-ink wrap-anywhere">{tituloSolicitud(item)}</h3>
      <span className="inline-flex flex-none items-center gap-1.5 text-ayuda text-ink">
        <span aria-hidden className={cn('size-2 rounded-full', estado.punto)} />{estado.texto}
      </span>
    </header>
    <p className="flex items-start gap-2 text-ayuda text-muted">
      <Icono nombre="person" tamano={20} className="mt-px flex-none" />
      <span className="min-w-0 wrap-anywhere">{solicitante(item)}{esInstitucional && item.entidad_visitante ? ` · ${item.entidad_visitante}` : ''}</span>
    </p>
    <p className="flex items-start gap-2 text-ayuda text-muted">
      <Icono nombre="calendar_month" tamano={20} className="mt-px flex-none" />
      <span className="min-w-0 wrap-anywhere">{fechaBreve(item.fecha_propuesta)} · {horaCorta(item.hora_propuesta)}</span>
    </p>
    <p className="text-cuerpo text-ink wrap-anywhere">{item.motivo}</p>
    <div className="grid grid-cols-1 gap-1 text-ayuda text-muted">
      <p className="wrap-anywhere">{item.cantidad_visitantes ?? 1} visitante(s)</p>
      {item.aporte_previsto && <p className="wrap-anywhere"><strong className="font-semibold text-ink-2">Aporte previsto</strong> · {item.aporte_previsto}</p>}
      {(item.visitante.telefono || item.visitante.correo) && <p className="wrap-anywhere">Contacto · {item.visitante.telefono}{item.visitante.correo && ` · ${item.visitante.correo}`}</p>}
      {item.motivo_rechazo && <p className="wrap-anywhere"><strong className="font-semibold text-ink-2">Motivo del rechazo</strong> · {item.motivo_rechazo}</p>}
    </div>
    {item.observacion_visitante && <div className="grid gap-1 rounded-md bg-teal-100 p-3">
      <span><Badge tone="success">Observación del visitante</Badge></span>
      <p className="whitespace-pre-line text-cuerpo text-ink wrap-anywhere">{item.observacion_visitante}</p>
    </div>}
    {acciones}
  </article>
}

/** Rechazar / Autorizar (Figma): dos botones iguales, el secundario a la izquierda. */
export const AccionesSolicitud = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3">{children}</div>

/** Elementos comunes de la pantalla de revisión: a quién se refiere y quién la pide. */
export const ContextoSolicitud = ({ item }: { item: Solicitud }) => <>
  <span>{tituloSolicitud(item)}</span>
  <span className="mt-2 block text-ayuda font-normal text-muted">{solicitante(item)}{institucional(item) && item.entidad_visitante ? ` · ${item.entidad_visitante}` : ''}</span>
</>

function Autorizar({ base, token, item, volver, listo }: {
  base: string; token: string; item: Solicitud; volver: () => void; listo: (id: string) => void
}) {
  const esInstitucional = institucional(item)
  const adultos = usePagina<AdultoNombre>(esInstitucional ? null : base + '/envejecientes', token, 0, { filters: { estado: 'activo' } })
  const candidatos = usePagina<Candidato>(base + '/candidatos/visita', token)
  const { disponibles, faltanPerfiles } = responsablesVisita(candidatos.datos?.data)
  const [adulto, setAdulto] = useState<AdultoNombre>()
  const [responsable, setResponsable] = useState<Candidato>()
  const enLinea = useConexionReal()
  return <Formulario variante="pagina" titulo="Autorizar solicitud" contexto={<ContextoSolicitud item={item} />} campos={[]}
    disabled={!enLinea} submitDisabled={(!esInstitucional && !adulto) || !responsable} accion="Autorizar y programar" cancelar={volver} exito=""
    enviar={async (datos) => {
      if ((!esInstitucional && !adulto) || !responsable) return
      const visita = await api<{ visita_id: string }>(base + '/solicitudes-visita/' + idRuta(item.solicitud_visita_id) + '/autorizar', token, 'POST', {
        ...(!esInstitucional && adulto ? { envejeciente_id: adulto.envejeciente_id } : {}), participante_id: responsable.usuario_id, ...leerVentana(datos),
      })
      listo(visita.visita_id)
    }}>
    <p className="text-ayuda text-muted wrap-anywhere">{item.visitante.nombres} {item.visitante.apellidos}{esInstitucional ? <> representa a <strong>{item.entidad_visitante}</strong>.</> : <> solicita visitar a <strong>{item.persona_a_visitar}</strong>.</>} {item.cantidad_visitantes ?? 1} visitante(s).{item.aporte_previsto && <> Aporte previsto · {item.aporte_previsto}</>}</p>
    {esInstitucional && <p className="text-ayuda text-muted wrap-anywhere">Esta visita se agenda para la organización. El responsable asignado registrará la actividad.</p>}
    <VentanaVisita base={base} token={token} etiquetaFecha="Fecha autorizada" inicial={{ fecha: item.fecha_propuesta, inicio: item.hora_propuesta }} />
    {!esInstitucional && <div className="grid grid-cols-1 gap-3">
      <SelectField label="Expediente del adulto" placeholder="Selecciona el expediente" value={adulto?.envejeciente_id ?? ''}
        options={[...new Map([...(adultos.datos?.data ?? []), ...(adulto ? [adulto] : [])].map((row) => [row.envejeciente_id, row])).values()]
          .map((row) => ({ value: row.envejeciente_id, label: row.nombres + ' ' + row.apellidos }))}
        onChange={(e) => setAdulto(adultos.datos?.data.find((row) => row.envejeciente_id === e.target.value))} required />
      <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'No hay personas mayores activas en esta página.' : undefined} />
      {adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}
    </div>}
    <div className="grid grid-cols-1 gap-3">
      <SelectField label="Responsable de la visita" placeholder="Selecciona a la persona responsable" value={responsable?.usuario_id ?? ''}
        options={[...new Map([...disponibles, ...(responsable ? [responsable] : [])].map((row) => [row.usuario_id, row])).values()]
          .map((row) => ({ value: row.usuario_id, label: row.nombre }))}
        onChange={(e) => setResponsable(disponibles.find((row) => row.usuario_id === e.target.value))} required />
      <Estado consulta={candidatos} vacio={candidatos.datos && !disponibles.length ? 'No hay responsables disponibles en esta página.' : undefined} />
      {faltanPerfiles && <p className="text-ayuda text-muted wrap-anywhere">{avisoPerfilCuidador}</p>}
      {candidatos.datos && <Paginador pagina={candidatos.pagina} total={candidatos.datos.meta.totalPages} cambiar={candidatos.cambiar} />}
    </div>
  </Formulario>
}

export function SolicitudesExternas({ base, token, abrirVisita }: {
  base: string; token: string; abrirVisita: (id: string) => void
}) {
  const [filtro, setFiltro] = useState('pendiente')
  const [revision, setRevision] = useState(0)
  const [seleccion, setSeleccion] = useState<{ item: Solicitud; accion: 'autorizar' | 'rechazar' }>()
  const [aviso, setAviso] = useState('')
  const enLinea = useConexionReal()
  const ruta = base + '/solicitudes-visita'
  const listado = usePagina<Solicitud>(ruta, token, revision, { filters: { estado: filtro } })
  usePantallaSecundaria(seleccion ? { titulo: seleccion.accion === 'autorizar' ? 'Autorizar solicitud' : 'Rechazar solicitud', volver: () => setSeleccion(undefined) } : null)
  return <section aria-label="Solicitudes externas" className="grid min-w-0 grid-cols-1 gap-4">
    {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
    {seleccion ? (
      seleccion.accion === 'autorizar'
        ? <Autorizar base={base} token={token} item={seleccion.item} volver={() => setSeleccion(undefined)} listo={abrirVisita} />
        : <Formulario variante="pagina" titulo="Rechazar solicitud" contexto={<ContextoSolicitud item={seleccion.item} />} peligro
          campos={[{ name: 'motivo', label: 'Motivo del rechazo', type: 'textarea', min: 3, max: 300, placeholder: 'Ej.: El horario coincide con su cita médica.', hint: 'La persona que la pidió verá este motivo.' }]}
          disabled={!enLinea} accion="Confirmar rechazo" cancelar={() => setSeleccion(undefined)} exito="" enviar={async (datos) => {
            await api(ruta + '/' + idRuta(seleccion.item.solicitud_visita_id) + '/rechazar', token, 'POST', { motivo: campo(datos, 'motivo') })
            setSeleccion(undefined)
            setRevision((actual) => actual + 1)
            setAviso('Solicitud rechazada. El visitante puede consultar el motivo con su código.')
          }} />
    ) : <>
      <p className="text-cuerpo text-muted">Personas de fuera de la organización que piden visitar a un adulto mayor.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Estado de la solicitud">
        {estados.map((estado) => <Chip key={estado.value} active={filtro === estado.value} onClick={() => { setFiltro(estado.value); setAviso('') }}>{estado.label}</Chip>)}
      </div>
      <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'No hay solicitudes en este estado.' : undefined} />
      {!!listado.datos?.data.length && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {listado.datos.data.map((item) => <TarjetaSolicitud key={item.solicitud_visita_id} item={item}
          acciones={(item.estado === 'pendiente' || item.visita_id) && <div className="grid grid-cols-1 gap-3">
            {item.estado === 'pendiente' && <AccionesSolicitud>
              <Button variant="outline" fullWidth onClick={() => setSeleccion({ item, accion: 'rechazar' })}>Rechazar</Button>
              <Button fullWidth disabled={!enLinea} onClick={() => setSeleccion({ item, accion: 'autorizar' })}>Autorizar</Button>
            </AccionesSolicitud>}
            {item.visita_id && <Button variant="outline" onClick={() => abrirVisita(item.visita_id!)}>Abrir visita</Button>}
          </div>} />)}
      </div>}
      {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
    </>}
  </section>
}
