/* Alta guiada de necesidades, medicamento y recurrencia. © 2026 Equipo CuidaRed – INTEC. */
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { avisar } from '@/domain/avisos'
import { Aviso, Button, Checkbox, SelectField, StepBar, TextField, TextareaField } from '@/components/ui'
import { api } from '../client'
import type { OpcionCatalogo } from '../api/catalogos'
import { Estado, Formulario, idRuta, Paginador, useDatos, usePagina } from './controles'
import type { ColaOperaciones } from './cola-operaciones'
import type { Necesidad, TipoNecesidad, ItemNecesidad, Prioridad } from './necesidades'
import type { AdultoNombre, OperacionProps } from './visitas'
import type { ProgramacionCuidado } from './cuidados-modelo'
import { validarProgramacion } from './cuidados-modelo'
import { ProgramarCuidado } from './cuidados-programacion'
import { subirImagenCuidado, validarImagenCuidado } from './cuidados-archivos'
import { fechaDominicana } from './visitas-fechas'

type Indicacion = { indicacion_medica_id: string; titulo: string; estado: string }
interface Props extends OperacionProps {
  cola: ColaOperaciones; adultoId?: string; cancelar: () => void; registrada: (nueva?: Necesidad) => void
  adultos: ReturnType<typeof usePagina<AdultoNombre>>
  tipos: ReturnType<typeof useDatos<TipoNecesidad[]>>
  items: ReturnType<typeof useDatos<ItemNecesidad[]>>
  prioridades: ReturnType<typeof useDatos<Prioridad[]>>
}
const PASOS = ['La necesidad', 'Datos de cuidado', 'Horario y registro']
const programaInicial = (): ProgramacionCuidado => ({ fecha_inicio: fechaDominicana(), frecuencia: 'unica', horas: [''], fin: 'ocurrencias', ocurrencias: 1 })

export function RegistroNecesidad({ base, token, cuenta, cola, adultoId, cancelar, registrada, adultos, tipos, items, prioridades }: Props) {
  const [paso, setPaso] = useState(1)
  const [adulto, setAdulto] = useState<AdultoNombre>()
  const id = adultoId ?? adulto?.envejeciente_id
  const [tipo, setTipo] = useState(''), [necesidad, setNecesidad] = useState(''), [prioridad, setPrioridad] = useState('')
  const [descripcion, setDescripcion] = useState(''), [cantidad, setCantidad] = useState(''), [unidad, setUnidad] = useState('')
  const [medicamento, setMedicamento] = useState(''), [frecuencia, setFrecuencia] = useState(''), [responsableElegido, setResponsable] = useState('')
  const [recurrente, setRecurrente] = useState(false), [programa, setPrograma] = useState<ProgramacionCuidado>(programaInicial)
  const [foto, setFoto] = useState<File>(), [errorFoto, setErrorFoto] = useState(''), [indicacion, setIndicacion] = useState<Indicacion>()
  const [guardada, setGuardada] = useState<Necesidad>()
  const idempotencia = useRef(crypto.randomUUID()), creada = useRef<Necesidad | undefined>(undefined)
  const unidades = useDatos<OpcionCatalogo[]>('/catalogos/unidades', token)
  const cuidadores = useDatos<Array<{ usuario_id: string; nombre: string }>>(id ? `${base}/cuidados/responsables/${idRuta(id)}` : null, token)
  const indicaciones = usePagina<Indicacion>(id && cuenta.permisos.includes('indicaciones:ver') ? `${base}/envejecientes/${idRuta(id)}/indicaciones` : null, token)
  const esMedicamento = tipos.datos?.find(t => String(t.tipo_necesidad_id) === tipo)?.medicamento === true
  const disponibles = items.datos?.filter(i => String(i.tipo_necesidad_id) === tipo) ?? []
  const personas = adulto && !adultos.datos?.data.some(p => p.envejeciente_id === adulto.envejeciente_id) ? [adulto, ...(adultos.datos?.data ?? [])] : adultos.datos?.data ?? []
  const indicacionesVisibles = indicacion && !indicaciones.datos?.data.some(i => i.indicacion_medica_id === indicacion.indicacion_medica_id) ? [indicacion, ...(indicaciones.datos?.data ?? [])] : indicaciones.datos?.data ?? []
  const responsable = cuidadores.datos?.some(c => c.usuario_id === responsableElegido) ? responsableElegido : cuidadores.datos?.length === 1 ? cuidadores.datos[0]!.usuario_id : ''
  const enviar = async () => {
    if (!id || !necesidad || !prioridad || descripcion.trim().length < 5) throw new Error('Completa el adulto, la necesidad, la prioridad y su descripción.')
    if (paso === 1) { setPaso(2); return }
    if ((esMedicamento || cantidad) && (!(Number(cantidad) > 0 && Number(cantidad) <= 10000) || !unidad.trim())) throw new Error('Indica una cantidad mayor que cero y su unidad de medida.')
    if (esMedicamento && (medicamento.trim().length < 2 || frecuencia.trim().length < 3 || !responsable)) throw new Error('Completa el nombre del medicamento, su frecuencia y el cuidador asignado.')
    if (paso === 2) { setPaso(3); return }
    if (esMedicamento || recurrente) { validarProgramacion(programa); if (!responsable) throw new Error('Selecciona el cuidador asignado para programar este cuidado.') }
    if (foto && !navigator.onLine) throw new Error('Conéctate para guardar la imagen de la indicación. Los datos del formulario se conservan.')
    const cuerpo = {
      idempotencia: idempotencia.current, necesidad_id: Number(necesidad), prioridad_id: Number(prioridad), descripcion: descripcion.trim(),
      ...(cantidad && { cantidad: Number(cantidad), unidad_medida: unidad.trim() }),
      ...(responsable && { usuario_responsable_id: responsable }), ...(indicacion && { indicacion_medica_id: indicacion.indicacion_medica_id }),
      es_recurrente: recurrente, ...(esMedicamento && { medicamento: { nombre: medicamento.trim(), frecuencia_uso: frecuencia.trim() } }),
      ...((esMedicamento || recurrente) && { programacion: programa }),
    }
    if (!navigator.onLine) {
      if (!cuenta.permisos.includes('sync:usar')) throw new Error('Conéctate para registrar esta necesidad.')
      await cola.agregar(cuenta.cuenta_id, { entidad: 'necesidad', tipo: 'registrar', registro_id: crypto.randomUUID(), datos: { ...cuerpo, envejeciente_id: id } })
      registrada(); return
    }
    if (!creada.current) { creada.current = await api<Necesidad>(`${base}/envejecientes/${idRuta(id)}/necesidades`, token, 'POST', cuerpo); setGuardada(creada.current) }
    if (foto) await subirImagenCuidado(base, token, 'necesidad', creada.current.envejeciente_necesidad_id, foto)
    avisar('Necesidad registrada.'); registrada(creada.current)
  }
  return <div className="grid max-w-form gap-4">
    <div className="grid gap-2"><p className="text-sm font-semibold text-muted">{tr(`Paso ${paso} de 3`)} · {tr(PASOS[paso - 1])}</p><StepBar step={paso} total={3} /></div>
    <Formulario titulo={tr('Registrar necesidad')} campos={[]} accion={paso < 3 ? tr('Continuar') : guardada ? tr('Finalizar registro') : tr('Registrar necesidad')}
      cancelar={paso > 1 && !guardada ? () => setPaso(n => n - 1) : () => guardada ? registrada(guardada) : cancelar()}
      cancelLabel={paso > 1 && !guardada ? tr('Volver al paso anterior') : guardada ? tr('Ver necesidad registrada') : tr('Cancelar')} exito="" enviar={enviar}>
      {paso === 1 && <>
        {!adultoId && <><Estado consulta={adultos} /><SelectField label={tr('Adulto mayor')} required placeholder={tr('Selecciona un adulto')} value={adulto?.envejeciente_id ?? ''} options={personas.map(p => ({ value: p.envejeciente_id, label: `${p.nombres} ${p.apellidos}`, traducir: false }))} onChange={e => { setAdulto(personas.find(p => p.envejeciente_id === e.target.value)); setIndicacion(undefined); setResponsable('') }} />{adultos.datos && <Paginador pagina={adultos.pagina} total={adultos.datos.meta.totalPages} cambiar={adultos.cambiar} />}</>}
        <Estado consulta={tipos} /><SelectField label={tr('Categoría de la necesidad')} required placeholder={tr('Selecciona la categoría')} value={tipo} options={tipos.datos?.map(t => ({ value: String(t.tipo_necesidad_id), label: t.nombre })) ?? []} onChange={e => { setTipo(e.target.value); setNecesidad('') }} />
        <Estado consulta={items} /><SelectField label={tr('Necesidad del catálogo')} required placeholder={tr('Selecciona la necesidad')} value={necesidad} options={disponibles.map(n => ({ value: String(n.necesidad_id), label: n.nombre }))} onChange={e => setNecesidad(e.target.value)} />
        <Estado consulta={prioridades} /><SelectField label={tr('Prioridad')} required placeholder={tr('Selecciona la prioridad')} value={prioridad} options={prioridades.datos?.map(p => ({ value: String(p.prioridad_id), label: p.nombre })) ?? []} onChange={e => setPrioridad(e.target.value)} />
        <TextareaField label={tr('Descripción de la necesidad')} required minLength={5} maxLength={500} rows={3} value={descripcion} onChange={e => setDescripcion(e.target.value)} />
      </>}
      {paso === 2 && <>
        {esMedicamento && <TextField label={tr('Nombre del medicamento')} required minLength={2} maxLength={120} value={medicamento} onChange={e => setMedicamento(e.target.value)} hint={tr('Escríbelo como aparece en la indicación médica.')} />}
        <div className="grid grid-cols-2 items-end gap-3"><TextField label={tr(esMedicamento ? 'Cantidad indicada' : 'Cantidad')} required={esMedicamento} type="number" inputMode="decimal" step="any" max={10000} value={cantidad} onChange={e => setCantidad(e.target.value)} />
          <TextField label={tr('Unidad de medida')} required={esMedicamento || !!cantidad} maxLength={64} list="unidades-cuidado" value={unidad} onChange={e => setUnidad(e.target.value)} /><datalist id="unidades-cuidado">{unidades.datos?.map(u => <option key={u.codigo} value={u.nombre} />)}</datalist></div>
        {esMedicamento && <TextField label={tr('Frecuencia indicada de uso')} required minLength={3} maxLength={200} value={frecuencia} onChange={e => setFrecuencia(e.target.value)} hint={tr('Transcribe la frecuencia indicada. Configura los horarios en el siguiente paso.')} />}
        <Estado consulta={cuidadores} /><SelectField label={tr('Cuidador responsable')} required={esMedicamento || recurrente} placeholder={tr('Selecciona el cuidador asignado')} value={responsable} options={[...(!esMedicamento ? [{ value: '', label: 'Sin asignar' }] : []), ...(cuidadores.datos ?? []).map(c => ({ value: c.usuario_id, label: c.nombre, traducir: false }))]} onChange={e => setResponsable(e.target.value)} hint={tr('Solo se muestran cuidadores con asignación vigente a este adulto.')} />
        {cuidadores.datos?.length === 0 && <Aviso tipo="advertencia"><Texto>Este adulto no tiene un cuidador asignado. El equipo debe asignarlo antes de programar medicamentos o cuidados recurrentes.</Texto>{cuenta.permisos.includes('adultos:asignar') && <Link className="flex min-h-12 items-center font-semibold underline" to={`/operacion/${idRuta(cuenta.cuenta_id)}/envejecientes?adulto=${idRuta(id ?? '')}`}><Texto>Abrir expediente</Texto></Link>}</Aviso>}
        {cuenta.permisos.includes('indicaciones:ver') && <details className="rounded-md border border-line-soft p-3"><summary className="flex min-h-12 cursor-pointer items-center py-2 font-semibold"><Texto>Vincular una indicación existente</Texto></summary><Estado consulta={indicaciones} /><SelectField label={tr('Indicación médica')} value={indicacion?.indicacion_medica_id ?? ''} options={[{ value: '', label: 'Sin indicación vinculada' }, ...indicacionesVisibles.map(i => ({ value: i.indicacion_medica_id, label: i.titulo, traducir: false }))]} onChange={e => setIndicacion(indicacionesVisibles.find(i => i.indicacion_medica_id === e.target.value))} />{indicaciones.datos && <Paginador pagina={indicaciones.pagina} total={indicaciones.datos.meta.totalPages} cambiar={indicaciones.cambiar} />}</details>}
        <label className="grid gap-2 text-sm font-semibold"><Texto>Foto de la indicación médica</Texto><input type="file" accept="image/jpeg,image/png,image/webp" className="min-h-12 w-full min-w-0 rounded-md border border-line bg-bg p-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-navy file:px-2 file:py-2 file:text-white" onChange={e => { const f = e.target.files?.[0]; setErrorFoto(''); try { if (f) validarImagenCuidado(f); setFoto(f) } catch (error) { setErrorFoto(error instanceof Error ? error.message : 'Imagen no válida.'); e.target.value = '' } }} /><span className="font-normal text-muted"><Texto>Opcional. Imagen JPG, PNG o WebP de hasta 5 MB.</Texto></span></label>
        {foto && <div className="flex min-w-0 items-center justify-between gap-2"><span className="min-w-0 text-sm wrap-anywhere" translate="no">{foto.name}</span><Button size="sm" variant="ghost" onClick={() => setFoto(undefined)}><Texto>Quitar imagen</Texto></Button></div>}
        {errorFoto && <Aviso tipo="error">{tr(errorFoto)}</Aviso>}
      </>}
      {paso === 3 && <>
        {guardada && <Aviso tipo="info"><Texto>La necesidad ya está registrada. Puedes reintentar adjuntar la imagen o abrir su detalle.</Texto></Aviso>}
        <Checkbox label={tr('Es recurrente')} checked={recurrente} disabled={!!guardada} onChange={e => { setRecurrente(e.target.checked); setPrograma(p => ({ fecha_inicio: p.fecha_inicio, horas: [p.horas[0] ?? ''], frecuencia: e.target.checked ? 'diaria' : 'unica', fin: e.target.checked ? 'nunca' : 'ocurrencias', ...(!e.target.checked && { ocurrencias: 1 }) })) }} />
        <fieldset disabled={!!guardada} className="grid min-w-0 gap-3">{esMedicamento || recurrente ? <ProgramarCuidado valor={programa} cambiar={setPrograma} recurrente={recurrente} /> : <p className="text-sm text-ink-2"><Texto>La necesidad aparecerá en los pendientes del adulto. Activa la recurrencia si necesita atención en horarios repetidos.</Texto></p>}</fieldset>
      </>}
    </Formulario>
  </div>
}
