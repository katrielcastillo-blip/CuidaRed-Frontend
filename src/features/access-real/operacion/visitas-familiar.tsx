/* Solicitudes futuras de familiares autorizados; conserva la revisión organizacional. © 2026 Equipo CuidaRed – INTEC. */
import { useRef, useState } from 'react'
import { Aviso, Button, ButtonLink, Icono, SelectField, TextareaField, TextField } from '@/components/ui'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { api, type CurrentUser } from '../client'
import { Estado, Formulario, Paginador, useConexionReal, useDatos, usePagina } from './controles'
import { fechaDominicana } from './visitas-fechas'
import type { AdultoNombre, OperacionProps } from './visitas'

export function VisitasFamiliar({ base, token, cuenta }: OperacionProps) {
  const adultos = usePagina<AdultoNombre>(`${base}/envejecientes`, token, 0, { filters: { estado: 'activo' } })
  const perfil = useDatos<CurrentUser>('/me', token)
  const nonce = useRef(crypto.randomUUID())
  const [adulto, setAdulto] = useState<AdultoNombre>()
  const [codigo, setCodigo] = useState('')
  const enLinea = useConexionReal()
  const retorno = `/operacion/${encodeURIComponent(cuenta.cuenta_id)}/visitas`
  const opciones = adulto && !adultos.datos?.data.some(a => a.envejeciente_id === adulto.envejeciente_id) ? [adulto, ...(adultos.datos?.data ?? [])] : adultos.datos?.data ?? []
  return <section className="mx-auto grid w-full max-w-2xl gap-4" aria-label={tr('Solicitar visita a mi familiar')}>
    <header className="grid gap-2"><h2 className="text-xl font-bold"><Texto>Visitar a mi familiar</Texto></h2><p className="text-sm text-ink-2"><Texto>Propón un horario para visitar a tu familiar. La organización revisará la disponibilidad y te informará por correo si lo aprueba, rechaza o cambia.</Texto></p></header>
    {!codigo && <aside className="grid gap-3 rounded-md border border-line-soft bg-surface p-4" aria-label={tr('Consultar una visita solicitada')}>
      <div className="grid gap-1"><h3 className="font-semibold text-navy"><Texto>¿Ya enviaste una solicitud?</Texto></h3>
        <p className="text-sm text-ink-2"><Texto>Consulta su estado y horario con tu código de seguimiento. No necesitas enviar otra solicitud.</Texto></p></div>
      <ButtonLink to="/solicitud-visita" state={{ volver: retorno }} size="sm" variant="outline" fullWidth icon={<Icono nombre="search" tamano={20} />}><Texto>Consultar mi visita</Texto></ButtonLink>
    </aside>}
    {codigo ? <div className="grid gap-4 rounded-md border border-line-soft bg-surface p-5">
      <Aviso tipo="exito"><Texto>Solicitud enviada. Guarda el código para consultar su estado.</Texto></Aviso>
      <p className="select-all text-center font-mono text-xl font-bold" translate="no">{codigo}</p>
      <ButtonLink to="/solicitud-visita" state={{ volver: retorno, codigo }} size="sm" fullWidth icon={<Icono nombre="search" tamano={20} />}><Texto>Consultar mi solicitud</Texto></ButtonLink>
      <Button variant="outline" onClick={() => { nonce.current = crypto.randomUUID(); setCodigo('') }}><Texto>Solicitar otra visita</Texto></Button>
    </div> : <>
      <Estado consulta={adultos} vacio={adultos.datos?.data.length === 0 ? 'No tienes adultos autorizados en esta organización. Solicita la asignación a su administrador.' : undefined} />
      <Estado consulta={perfil} />
      {perfil.datos && <Formulario campos={[]} titulo={tr('Proponer una visita')} accion="Enviar solicitud" exito="" disabled={!enLinea} submitDisabled={!adulto} enviar={async datos => {
        if (!adulto) throw new Error('Selecciona a tu familiar.')
        if (new Date(`${String(datos.get('fecha'))}T${String(datos.get('inicio'))}:00-04:00`).getTime() <= Date.now()) throw new Error('Propón una fecha y hora futuras.')
        if (String(datos.get('fin')) <= String(datos.get('inicio'))) throw new Error('La hora de fin debe ser posterior al inicio.')
        const respuesta = await api<{ codigo: string }>(`${base}/visitas-familiares/solicitudes`, token, 'POST', {
          envejeciente_id: adulto.envejeciente_id, idempotencia: nonce.current,
          fecha_propuesta: String(datos.get('fecha')), hora_propuesta: String(datos.get('inicio')), hora_fin_propuesta: String(datos.get('fin')),
          motivo: String(datos.get('motivo')).trim(), correo: String(datos.get('correo')).trim(), telefono: String(datos.get('telefono')).replace(/\D/g, ''), cantidad_visitantes: Number(datos.get('cantidad')),
        }); setCodigo(respuesta.codigo)
      }}>
        <p className="text-sm text-muted" translate="no">{cuenta.nombre}</p>
        <SelectField label={tr('Familiar que quieres visitar')} required value={adulto?.envejeciente_id ?? ''} placeholder={tr('Selecciona a tu familiar')} onChange={e => { nonce.current = crypto.randomUUID(); setAdulto(opciones.find(a => a.envejeciente_id === e.target.value)) }} options={opciones.map(a => ({ value: a.envejeciente_id, label: `${a.nombres} ${a.apellidos}`, traducir: false }))} />
        {adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}
        <TextField type="date" name="fecha" label={tr('Día propuesto')} min={fechaDominicana()} required />
        <div className="grid grid-cols-2 gap-3"><TextField type="time" name="inicio" label={tr('Desde')} required /><TextField type="time" name="fin" label={tr('Hasta')} required /></div>
        <TextField type="number" name="cantidad" label={tr('Personas que asistirán')} min={1} max={50} defaultValue={1} required />
        <TextField type="email" name="correo" label={tr('Correo para los avisos')} defaultValue={perfil.datos.profile.correo} required maxLength={254} />
        <TextField type="tel" name="telefono" label={tr('Teléfono de contacto')} defaultValue={perfil.datos.profile.telefono ?? ''} required maxLength={20} />
        <TextareaField name="motivo" label={tr('Motivo de la visita')} required minLength={3} maxLength={300} rows={3} />
      </Formulario>}
    </>}
  </section>
}
