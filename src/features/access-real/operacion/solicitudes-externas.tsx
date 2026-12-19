import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * solicitudes-externas.tsx — Revisión de solicitudes públicas por la organización (Figma «Solicitudes», «Autorizar solicitud»
 * y «Rechazar solicitud»). Exporta también la tarjeta de solicitud que comparte la bandeja interna.
 * Módulo: access-real. © 2026 Equipo CuidaRed – INTEC.
 */
import { Badge,Button,Chip,Icono,SelectField } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { cn } from '@/lib/cn'
import { useState,type ReactNode } from 'react'
import { api } from '../client'
import { VentanaVisita } from './calendario-visitas'
import { campo,Estado,Formulario,idRuta,Paginador,useConexionReal,usePagina } from './controles'
import type { AdultoNombre,Candidato } from './visitas'
import { fechaBreve,horaCorta,leerVentana } from './visitas-fechas'
import { avisoPerfilCuidador,responsablesVisita } from './visitas-responsables'

export interface Solicitud {
  familiar_autenticado?: boolean
  adulto_solicitado?: AdultoNombre | null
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
  hora_fin_propuesta?:string|null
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

/**
 * Tarjeta de solicitud (estructura base R4): persona o entidad, estado con punto y texto, solicitante, fecha y hora, motivo.
 * Con `abrir` toda la tarjeta es el enlace a la visita (título + flecha, sin botón aparte); `acciones` solo trae las que
 * resuelven la solicitud (Rechazar / Autorizar).
 */
export function TarjetaSolicitud({ item, acciones, abrir }: { item: Solicitud; acciones?: ReactNode; abrir?: () => void }) {
  const estado = ESTADO_SOLICITUD[item.estado]
  const esInstitucional = institucional(item)
  return <article className={cn('relative grid min-w-0 grid-cols-1 content-start gap-3 rounded-2xl bg-surface p-4 shadow-1', abrir && 'hover:bg-blue-100/40')}>
    <header className="flex items-start justify-between gap-3">
      <h3 className="min-w-0 text-tarjeta text-ink wrap-anywhere">{abrir
        ? <button type="button" onClick={abrir} aria-label={`${tr('Abrir visita de')} ${tituloSolicitud(item)}`} className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-3 focus-visible:after:outline-blue">{tituloSolicitud(item)}</button>
        : tituloSolicitud(item)}</h3>
      <span className="inline-flex flex-none items-center gap-1.5 text-ayuda text-ink">
        <span aria-hidden className={cn('size-2 rounded-full', estado.punto)} />{estado.texto}
        {abrir && <Icono nombre="chevron_right" tamano={24} className="flex-none text-muted" />}
      </span>
    </header>
    <p className="flex items-start gap-2 text-ayuda text-muted">
      <Icono nombre="person" tamano={20} className="mt-px flex-none" />
      <span className="min-w-0 wrap-anywhere">{solicitante(item)}{esInstitucional && item.entidad_visitante ? ` · ${item.entidad_visitante}` : ''}</span>
    </p>
    <p className="flex items-start gap-2 text-ayuda text-muted">
      <Icono nombre="calendar_month" tamano={20} className="mt-px flex-none" />
      <span className="min-w-0 wrap-anywhere">{fechaBreve(item.fecha_propuesta)} · {horaCorta(item.hora_propuesta)}{item.hora_fin_propuesta && ` – ${horaCorta(item.hora_fin_propuesta)}`}</span>
    </p>
    <p className="text-cuerpo text-ink wrap-anywhere">{item.motivo}</p>
    <div className="grid grid-cols-1 gap-1 text-ayuda text-muted">
      <p className="wrap-anywhere">{item.cantidad_visitantes ?? 1}{tr(" visitante(s)")}</p>
      {item.aporte_previsto && <p className="wrap-anywhere"><strong className="font-semibold text-ink-2">{tr("Aporte previsto")}</strong> · {item.aporte_previsto}</p>}
      {(item.visitante.telefono || item.visitante.correo) && <p className="wrap-anywhere">{tr("Contacto · ")}{item.visitante.telefono}{item.visitante.correo && ` · ${item.visitante.correo}`}</p>}
      {item.motivo_rechazo && <p className="wrap-anywhere"><strong className="font-semibold text-ink-2">{tr("Motivo del rechazo")}</strong> · {item.motivo_rechazo}</p>}
    </div>
    {item.observacion_visitante && <div className="grid gap-1 rounded-md bg-teal-100 p-3">
      <span><Badge tone="success">{tr("Observación del visitante")}</Badge></span>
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

function Autorizar({ base, token, usuarioId, item, volver, listo }: {
  base: string; token: string; usuarioId: string; item: Solicitud; volver: () => void; listo: (id: string) => void
}) {
  const esInstitucional = institucional(item)
  const adultos = usePagina<AdultoNombre>(esInstitucional ? null : base + '/envejecientes', token, 0, { filters: { estado: 'activo' } })
  const candidatos = usePagina<Candidato>(base + '/candidatos/visita', token)
  const { disponibles, faltanPerfiles } = responsablesVisita(candidatos.datos?.data)
  const [adulto, setAdulto] = useState<AdultoNombre | undefined>(item.adulto_solicitado ?? undefined)
  const yo={usuario_id:usuarioId,nombre:'Yo coordino la visita'}
  // Todo participante que devuelve el backend (cuidador con perfil, voluntario o coordinador); solo se excluye a quien ya figura como «Yo».
  const opcionesResponsable=[yo,...disponibles.filter(p=>p.usuario_id!==usuarioId)]
  const [responsable, setResponsable] = useState<Pick<Candidato,'usuario_id'|'nombre'>>(yo)
  const enLinea = useConexionReal()
  return <Formulario variante="pagina" titulo={tr("Autorizar solicitud")} contexto={<ContextoSolicitud item={item} />} campos={[]}
    disabled={!enLinea} submitDisabled={(!esInstitucional && !adulto) || !responsable} accion="Autorizar y programar" cancelar={volver} exito=""
    enviar={async (datos) => {
      if ((!esInstitucional && !adulto) || !responsable) return
      const visita = await api<{ visita_id: string }>(base + '/solicitudes-visita/' + idRuta(item.solicitud_visita_id) + '/autorizar', token, 'POST', {
        ...(!esInstitucional && adulto ? { envejeciente_id: adulto.envejeciente_id } : {}), participante_id: responsable.usuario_id, ...leerVentana(datos),
      })
      avisar('Solicitud autorizada y visita programada. El aviso al visitante quedó preparado para su envío.')
      listo(visita.visita_id)
    }}>
    <p className="text-sm text-ink-2">{item.visitante.nombres} {item.visitante.apellidos}{esInstitucional ? <><Texto>{" representa a "}</Texto><strong>{tr(item.entidad_visitante)}</strong>.</> : <><Texto>{" solicita visitar a "}</Texto><strong>{tr(item.persona_a_visitar)}</strong>.</>}</p>
    <p className="text-sm text-ink-2">{tr(item.cantidad_visitantes ?? 1)}<Texto>{" visitante(s). "}</Texto>{item.aporte_previsto && <><Texto>{"Aporte previsto · "}</Texto>{tr(item.aporte_previsto)}</>}</p>
    {esInstitucional && <p className="text-sm text-ink-2"><Texto>{"Esta visita se agenda para la organización sin un expediente concreto. El responsable asignado registrará la actividad."}</Texto></p>}
    {item.familiar_autenticado && <p className="rounded-md bg-blue-100 p-3 text-sm text-ink-2"><Texto>El familiar solicitó visitar al adulto que tiene autorizado. El horario puede ajustarse según la disponibilidad.</Texto></p>}
    {!esInstitucional && <><SelectField disabled={!!item.adulto_solicitado} label={tr("Persona mayor de la organización")} placeholder={tr("Selecciona una persona")} value={adulto?.envejeciente_id ?? ''}
      options={[...new Map([...(adultos.datos?.data ?? []), ...(adulto ? [adulto] : [])].map((row) => [row.envejeciente_id, row])).values()]
        .map((row) => ({ value: row.envejeciente_id, label: row.nombres + ' ' + row.apellidos, traducir: false }))}
      onChange={(e) => setAdulto(adultos.datos?.data.find((row) => row.envejeciente_id === e.target.value))} required />
    <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'No hay personas mayores activas en esta página.' : undefined} />
    {adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}</>}
    <SelectField label={tr("Responsable de la organización")} placeholder={tr("Selecciona una persona")} value={responsable?.usuario_id ?? ''}
      options={[...new Map([...opcionesResponsable, ...(responsable ? [responsable] : [])].map((row) => [row.usuario_id, row])).values()]
        .map((row) => ({ value: row.usuario_id, label: row.nombre, traducir: false }))}
      onChange={(e) => {const elegida=opcionesResponsable.find((row) => row.usuario_id === e.target.value);if(elegida)setResponsable(elegida)}} required />
    <Estado consulta={candidatos} />
    {faltanPerfiles && <p className="text-sm text-ink-2">{tr(avisoPerfilCuidador)}</p>}
    {candidatos.datos && <Paginador pagina={candidatos.pagina} total={candidatos.datos.meta.totalPages} cambiar={candidatos.cambiar} />}
    <VentanaVisita base={base} token={token} inicial={{ fecha: item.fecha_propuesta, inicio: item.hora_propuesta,fin:item.hora_fin_propuesta }} />
    {!item.hora_fin_propuesta && <p className="text-sm text-muted"><Texto>{"Esta solicitud anterior no incluía hora de fin. Confirma ese dato con el visitante."}</Texto></p>}
  </Formulario>
}

export function SolicitudesExternas({ base, token,usuarioId, inicial='pendiente', abrirVisita }: {
  base: string; token: string; usuarioId:string;inicial?:string; abrirVisita: (id: string) => void
}) {
  const [filtro, setFiltro] = useState(inicial)
  const [revision, setRevision] = useState(0)
  const [seleccion, setSeleccion] = useState<{ item: Solicitud; accion: 'autorizar' | 'rechazar' }>()

  const enLinea = useConexionReal()
  const ruta = base + '/solicitudes-visita'
  const listado = usePagina<Solicitud>(ruta, token, revision, { filters: { estado: filtro } })
  return <section aria-labelledby="solicitudes-externas" className="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]">
    {/* R1/R2: la pestaña «Solicitudes» y la barra del marco ya dan el contexto y el regreso; el encabezado queda solo para lectores. */}
    <h2 id="solicitudes-externas" className="sr-only"><Texto>{"Solicitudes externas"}</Texto></h2>

    {seleccion ? (
      seleccion.accion === 'autorizar'
        ? <Autorizar base={base} token={token} usuarioId={usuarioId} item={seleccion.item} volver={() => setSeleccion(undefined)} listo={abrirVisita} />
        : <Formulario titulo={tr("Rechazar solicitud")} tamanoAccion="sm" campos={[{ name: 'motivo', label: 'Motivo que verá el visitante', type: 'textarea', min: 3, max: 300 }]}
          disabled={!enLinea} accion="Rechazar solicitud" cancelar={() => setSeleccion(undefined)} exito="" enviar={async (datos) => {
            await api(ruta + '/' + idRuta(seleccion.item.solicitud_visita_id) + '/rechazar', token, 'POST', { motivo: campo(datos, 'motivo') })
            setSeleccion(undefined)
            setRevision((actual) => actual + 1)
            avisar('Solicitud rechazada. El motivo se conserva en el historial y el aviso al visitante quedó preparado para su envío.')
          }} />
    ) : <>
      <p className="text-cuerpo text-muted">{tr("Personas de fuera de la organización que piden visitar a un adulto mayor.")}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Estado de la solicitud")}>
        {estados.map((estado) => <Chip key={estado.value} active={filtro === estado.value} onClick={() => { setFiltro(estado.value) }}>{estado.label}</Chip>)}
      </div>
      <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'No hay solicitudes en este estado.' : undefined} />
      {!!listado.datos?.data.length && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {listado.datos.data.map((item) => <TarjetaSolicitud key={item.solicitud_visita_id} item={item}
          abrir={item.visita_id ? () => abrirVisita(item.visita_id!) : undefined}
          acciones={item.estado === 'pendiente' && <AccionesSolicitud>
            <Button variant="outline" fullWidth onClick={() => setSeleccion({ item, accion: 'rechazar' })}>{tr("Rechazar")}</Button>
            <Button fullWidth disabled={!enLinea} onClick={() => setSeleccion({ item, accion: 'autorizar' })}>{tr("Autorizar")}</Button>
          </AccionesSolicitud>} />)}
      </div>}
      {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
    </>}
  </section>
}
