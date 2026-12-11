/* Bandeja interna de solicitudes existentes · ID04 (Figma «Solicitudes», «Autorizar solicitud» y «Rechazar solicitud»). © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { Aviso, Button, Chip, SelectField } from '@/components/ui'
import { api } from '../client'
import { campo, Estado, Formulario, idRuta, Paginador, useConexionReal, usePagina } from './controles'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { AccionesSolicitud, ContextoSolicitud, TarjetaSolicitud, type Solicitud } from './solicitudes-externas'
import { fechaDominicana } from './visitas-fechas'
import type { AdultoNombre, Candidato, OperacionProps } from './visitas'

const ESTADOS = { pendiente: 'Pendiente', autorizada: 'Autorizada', rechazada: 'Rechazada', realizada: 'Realizada', cancelada: 'Cancelada' }

function Autorizar({ base, token, solicitud, cerrar, guardar }: Pick<OperacionProps, 'base' | 'token'> & {
  solicitud: Solicitud; cerrar: () => void; guardar: (datos: FormData) => Promise<void>
}) {
  const institucional = solicitud.tipo_visita === 'institucional'
  const [adulto, setAdulto] = useState<AdultoNombre>()
  const [participante, setParticipante] = useState<Candidato>()
  const adultos = usePagina<AdultoNombre>(institucional ? null : `${base}/envejecientes`, token, 0, { filters: { estado: 'activo' } })
  const candidatos = usePagina<Candidato>(`${base}/candidatos/visita`, token)
  const enLinea = useConexionReal()
  const hoy = fechaDominicana()
  const opciones = adultos.datos?.data ?? []
  const visibles = adulto && !opciones.some((item) => item.envejeciente_id === adulto.envejeciente_id) ? [adulto, ...opciones] : opciones
  const personas = candidatos.datos?.data ?? []
  const disponibles = participante && !personas.some((item) => item.usuario_id === participante.usuario_id) ? [participante, ...personas] : personas
  return <Formulario variante="pagina" titulo="Autorizar solicitud" contexto={<ContextoSolicitud item={solicitud} />} accion="Autorizar y programar" cancelar={cerrar} disabled={!enLinea}
    submitDisabled={(!institucional && !adulto) || !participante} exito=""
    campos={[
      { name: 'fecha', label: 'Fecha autorizada', type: 'date', min: hoy, value: solicitud.fecha_propuesta >= hoy ? solicitud.fecha_propuesta : hoy, ancho: 'mitad' },
      { name: 'hora', label: 'Hora autorizada', type: 'time', value: solicitud.hora_propuesta.slice(0, 5), ancho: 'mitad' },
    ]} enviar={guardar}>
    <div className="grid grid-cols-1 gap-5">
      {institucional && <p className="text-ayuda text-muted wrap-anywhere">Esta visita se agenda para la organización, sin un expediente concreto. La persona responsable registrará la actividad.</p>}
      {!institucional && <div className="grid grid-cols-1 gap-3">
        <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'Sin adultos activos disponibles.' : undefined} />
        {adultos.datos && <>
          <SelectField name="envejeciente" label="Expediente del adulto" placeholder="Selecciona el expediente" required
            value={adulto?.envejeciente_id ?? ''}
            onChange={(event) => setAdulto(visibles.find((item) => item.envejeciente_id === event.currentTarget.value))}
            options={visibles.map((item) => ({ value: item.envejeciente_id, label: `${item.nombres} ${item.apellidos}` }))} />
          <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />
        </>}
      </div>}
      <div className="grid grid-cols-1 gap-3">
        <Estado consulta={candidatos} vacio={candidatos.datos?.data.length === 0 ? 'Sin personal disponible para registrar la visita.' : undefined} />
        {candidatos.datos && <>
          <SelectField name="participante" label="Responsable de la visita" placeholder="Selecciona a la persona responsable" required
            value={participante?.usuario_id ?? ''}
            onChange={(event) => setParticipante(disponibles.find((item) => item.usuario_id === event.currentTarget.value))}
            options={disponibles.map((item) => ({ value: item.usuario_id, label: item.nombre }))} />
          <Paginador pagina={candidatos.pagina} total={candidatos.datos.meta.totalPages} cambiar={candidatos.cambiar} />
        </>}
      </div>
    </div>
  </Formulario>
}

export function SolicitudesVisita({ base, token }: OperacionProps) {
  const [filtro, setFiltro] = useState('')
  const [revision, actualizar] = useState(0)
  const [gestion, setGestion] = useState<{ solicitud: Solicitud; accion: 'autorizar' | 'rechazar' }>()
  const [aviso, avisar] = useState('')
  const enLinea = useConexionReal()
  const listado = usePagina<Solicitud>(`${base}/solicitudes-visita`, token, revision, { filters: filtro ? { estado: filtro } : undefined })
  const cerrar = () => setGestion(undefined)
  usePantallaSecundaria(gestion ? { titulo: gestion.accion === 'autorizar' ? 'Autorizar solicitud' : 'Rechazar solicitud', volver: cerrar } : null)
  const resolver = async (id: string, accion: 'autorizar' | 'rechazar', datos: object) => {
    await api(`${base}/solicitudes-visita/${idRuta(id)}/${accion}`, token, 'POST', datos)
    cerrar()
    avisar(accion === 'autorizar' ? 'Solicitud autorizada y visita programada.' : 'Solicitud rechazada.')
    actualizar((n) => n + 1)
  }
  if (gestion) {
    const { solicitud, accion } = gestion
    const id = solicitud.solicitud_visita_id
    return <section className="grid min-w-0 grid-cols-1 gap-4" aria-label="Bandeja interna de solicitudes">
      {accion === 'autorizar'
        // La API rechaza `envejeciente_id` en una solicitud institucional: solo viajan el responsable y el horario.
        ? <Autorizar base={base} token={token} solicitud={solicitud} cerrar={cerrar}
          guardar={(datos) => resolver(id, 'autorizar', { ...(solicitud.tipo_visita !== 'institucional' && { envejeciente_id: campo(datos, 'envejeciente') }),
            participante_id: campo(datos, 'participante'), fecha: campo(datos, 'fecha'), hora: campo(datos, 'hora') })} />
        : <Formulario variante="pagina" titulo="Rechazar solicitud" contexto={<ContextoSolicitud item={solicitud} />} accion="Confirmar rechazo" peligro
          cancelar={cerrar} disabled={!enLinea} exito=""
          campos={[{ name: 'motivo', label: 'Motivo del rechazo', type: 'textarea', min: 3, max: 300, placeholder: 'Ej.: El horario coincide con su cita médica.', hint: 'La persona que la pidió verá este motivo.' }]}
          enviar={(datos) => resolver(id, 'rechazar', { motivo: campo(datos, 'motivo') })} />}
    </section>
  }
  return <section className="grid min-w-0 grid-cols-1 gap-4" aria-label="Bandeja interna de solicitudes">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Estado de la solicitud">
      {[{ value: '', label: 'Todos los estados' }, ...Object.entries(ESTADOS).map(([value, label]) => ({ value, label: `${label}s` }))].map((estado) =>
        <Chip key={estado.value} active={filtro === estado.value} onClick={() => { setFiltro(estado.value); avisar('') }}>{estado.label}</Chip>)}
    </div>
    {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
    <Estado consulta={listado} vacio={listado.datos?.data.length === 0 ? 'Sin solicitudes en este estado.' : undefined} />
    {!!listado.datos?.data.length && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {listado.datos.data.map((solicitud) => <TarjetaSolicitud key={solicitud.solicitud_visita_id} item={solicitud}
        acciones={solicitud.estado === 'pendiente' && <AccionesSolicitud>
          <Button fullWidth variant="outline" disabled={!enLinea} onClick={() => setGestion({ solicitud, accion: 'rechazar' })}>Rechazar</Button>
          <Button fullWidth disabled={!enLinea} onClick={() => setGestion({ solicitud, accion: 'autorizar' })}>Autorizar</Button>
        </AccionesSolicitud>} />)}
    </div>}
    {listado.datos && <Paginador pagina={listado.pagina} total={listado.datos.meta.totalPages} cambiar={listado.cambiar} />}
  </section>
}
