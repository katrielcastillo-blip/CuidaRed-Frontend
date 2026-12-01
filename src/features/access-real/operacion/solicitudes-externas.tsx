import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * solicitudes-externas.tsx — Revisión de solicitudes públicas por la organización.
 * Módulo: access-real. © 2026 Equipo CuidaRed – INTEC.
 */
import { avisar } from '@/domain/avisos'
import { useState } from 'react'
import { ArrowLeft, Inbox } from '@/components/icons'
import { Badge, Button, Card, SelectField } from '@/components/ui'
import { fechaCorta, hhmmA12 } from '@/domain/dates'
import { api } from '../client'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, usePagina } from './controles'
import { VentanaVisita } from './calendario-visitas'
import { leerVentana } from './visitas-fechas'
import { avisoPerfilCuidador, responsablesVisita } from './visitas-responsables'
import type { AdultoNombre, Candidato } from './visitas'

interface Solicitud {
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

function Autorizar({ base, token,usuarioId, item, volver, listo }: {
  base: string; token: string; usuarioId:string; item: Solicitud; volver: () => void; listo: (id: string) => void
}) {
  const institucional = item.tipo_visita === 'institucional'
  const adultos = usePagina<AdultoNombre>(institucional ? null : base + '/envejecientes', token, 0, { filters: { estado: 'activo' } })
  const candidatos = usePagina<Candidato>(base + '/candidatos/visita', token)
  const { disponibles, faltanPerfiles } = responsablesVisita(candidatos.datos?.data)
  const [adulto, setAdulto] = useState<AdultoNombre | undefined>(item.adulto_solicitado ?? undefined)
  const yo={usuario_id:usuarioId,nombre:'Yo coordino la visita'}
  const opcionesResponsable=[yo,...disponibles.filter(p=>p.rol==='cuidador' && p.usuario_id!==usuarioId)]
  const [responsable, setResponsable] = useState<Pick<Candidato,'usuario_id'|'nombre'>>(yo)
  const enLinea = useConexionReal()
  return <Formulario titulo={tr("Autorizar solicitud de visita")} campos={[]} tamanoAccion="sm"
    disabled={!enLinea} submitDisabled={(!institucional && !adulto) || !responsable} accion="Autorizar y agendar" cancelar={volver}
    exito="Solicitud autorizada y visita agendada." enviar={async (datos) => {
      if ((!institucional && !adulto) || !responsable) return
      const visita = await api<{ visita_id: string }>(base + '/solicitudes-visita/' + idRuta(item.solicitud_visita_id) + '/autorizar', token, 'POST', {
        ...(!institucional && adulto ? { envejeciente_id: adulto.envejeciente_id } : {}), participante_id: responsable.usuario_id, ...leerVentana(datos),
      })
      listo(visita.visita_id)
    }}>
    <p className="text-sm text-ink-2">{item.visitante.nombres} {item.visitante.apellidos}{institucional ? <><Texto>{" representa a "}</Texto><strong>{tr(item.entidad_visitante)}</strong>.</> : <><Texto>{" solicita visitar a "}</Texto><strong>{tr(item.persona_a_visitar)}</strong>.</>}</p>
    <p className="text-sm text-ink-2">{tr(item.cantidad_visitantes ?? 1)}<Texto>{" visitante(s). "}</Texto>{item.aporte_previsto && <><Texto>{"Aporte previsto · "}</Texto>{tr(item.aporte_previsto)}</>}</p>
    {institucional && <p className="text-sm text-ink-2"><Texto>{"Esta visita se agenda para la organización. El responsable asignado registrará la actividad."}</Texto></p>}
    {item.familiar_autenticado && <p className="rounded-md bg-blue-100 p-3 text-sm text-ink-2"><Texto>El familiar solicitó visitar al adulto que tiene autorizado. El horario puede ajustarse según la disponibilidad.</Texto></p>}
    {!institucional && <><SelectField disabled={!!item.adulto_solicitado} label={tr("Persona mayor de la organización")} placeholder={tr("Selecciona una persona")} value={adulto?.envejeciente_id ?? ''}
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

export function SolicitudesExternas({ base, token,usuarioId, inicial='pendiente', volver, abrirVisita }: {
  base: string; token: string; usuarioId:string;inicial?:string; volver: () => void; abrirVisita: (id: string) => void
}) {
  const [filtro, setFiltro] = useState(inicial)
  const [revision, setRevision] = useState(0)
  const [seleccion, setSeleccion] = useState<{ item: Solicitud; accion: 'autorizar' | 'rechazar' }>()

  const enLinea = useConexionReal()
  const ruta = base + '/solicitudes-visita'
  const listado = usePagina<Solicitud>(ruta, token, revision, { filters: { estado: filtro } })
  return <section aria-labelledby="solicitudes-externas" className="grid gap-4">
    <Button variant="ghost" className="justify-self-start" icon={<ArrowLeft size={18} aria-hidden />} onClick={volver}><Texto>{"Volver a visitas"}</Texto></Button>
    <h2 id="solicitudes-externas" className="flex items-center gap-2 text-xl font-bold text-navy"><Inbox size={22} aria-hidden /><Texto>{" Solicitudes externas"}</Texto></h2>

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
      <div className="max-w-xs">
        <SelectField label={tr("Estado de la solicitud")} options={estados} value={filtro} onChange={(event) => { setFiltro(event.target.value);  }} />
      </div>
      <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'No hay solicitudes en este estado.' : undefined} />
      {listado.datos?.data.map((item) => <Card key={item.solicitud_visita_id} className="grid gap-3">
        <h3 className="text-lg font-semibold">{item.visitante.nombres} {item.visitante.apellidos}</h3>
        <p className="text-sm text-ink-2">{tr(item.tipo_visita === 'institucional' ? `Visita de ${item.entidad_visitante}` : `Quiere visitar a ${item.persona_a_visitar}`)} · {tr(fechaCorta(item.fecha_propuesta))} · {tr(hhmmA12(item.hora_propuesta))}{tr(item.hora_fin_propuesta && ` – ${hhmmA12(item.hora_fin_propuesta)}`)}</p>
        <p className="text-sm text-ink-2">{tr(item.cantidad_visitantes ?? 1)}<Texto>{" visitante(s)"}</Texto></p>
        {item.aporte_previsto && <p className="text-sm text-ink-2"><strong><Texto>{"Aporte previsto"}</Texto></strong> · {tr(item.aporte_previsto)}</p>}
        {(item.visitante.telefono || item.visitante.correo) && <p className="text-sm text-ink-2"><Texto>{"Contacto · "}</Texto>{item.visitante.telefono}{item.visitante.correo && ` · ${item.visitante.correo}`}</p>}
        <p className="text-sm text-ink-2">{item.motivo}</p>
        {item.motivo_rechazo && <p className="text-sm text-ink-2">{item.motivo_rechazo}</p>}
        {item.observacion_visitante && <div><Badge tone="success"><Texto>{"Observación del visitante"}</Texto></Badge><p className="mt-1 whitespace-pre-line">{tr(item.observacion_visitante)}</p></div>}
        <div className="flex flex-wrap gap-2">
          {item.estado === 'pendiente' && <>
            <Button disabled={!enLinea} onClick={() => setSeleccion({ item, accion: 'autorizar' })}><Texto>{"Revisar y autorizar"}</Texto></Button>
            <Button variant="outline" onClick={() => setSeleccion({ item, accion: 'rechazar' })}><Texto>{"Rechazar"}</Texto></Button>
          </>}
          {item.visita_id && <Button variant="outline" onClick={() => abrirVisita(item.visita_id!)}><Texto>{"Abrir visita"}</Texto></Button>}
        </div>
      </Card>)}
      {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
    </>}
  </section>
}
