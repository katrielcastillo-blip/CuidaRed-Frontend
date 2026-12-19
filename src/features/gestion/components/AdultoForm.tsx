import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * AdultoForm.tsx — Formulario de perfil del adulto mayor en tres pasos (Registrar CU-02 · Editar CU-03).
 *   Paso 1 · Identificación: nombres, apellidos, cédula, teléfono, fecha de nacimiento y sexo (Envejeciente).
 *   Paso 2 · Ubicación y contacto: provincia → municipio (Municipio_Cod), sector o barrio y dirección
 *            (Env_Direccion), y el contacto de emergencia principal (Contacto_emergencia: nombres, apellidos,
 *            parentesco, teléfono). Los demás contactos se gestionan en el perfil.
 *   Paso 3 · Condición y riesgo: autonomía, condición general, nivel de riesgo social + motivo (Env_Riesgo)
 *            y consentimiento informado.
 * RF-01 · RF-06 (≤ 5 campos de texto libre por pantalla, listas, casillas y píldoras, objetivos de 48 px,
 * un solo desplazamiento por paso a 360×640). Valida cada campo al salir de él, por paso y al guardar, muestra
 * el mensaje junto a cada campo, lleva el foco al primer error (también en grupos de casillas y píldoras) y
 * conserva lo escrito (useBorradorCompleto), avisando cuando recupera un borrador.
 * Módulo: gestión (administrador y coordinador).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { WifiOff } from '@/components/icons'
import { AvisoBorrador, Button, Checkbox, CheckboxGroup, ChoicePills, HelpTip, SelectField, StepBar, TextField, useToast } from '@/components/ui'
import { DATOS_ADULTO_VACIOS, PARENTESCOS, validarAdulto, type DatosAdulto, type Resultado } from '@/domain/api'
import { useUser } from '@/domain/auth'
import { AUTONOMIAS, CONDICIONES } from '@/domain/catalogos'
import { useEnLinea } from '@/domain/conectividad'
import { todayISO } from '@/domain/dates'
import { useDB } from '@/domain/store'
import type { Adulto } from '@/domain/types'
import { useBorradorCompleto } from '@/lib/useBorrador'
import { maskCedula, maskTelefono, opcionesParentesco } from '../lib/formato'
import { sectoresEnUso } from '../lib/ubicacion'
import { NotaInfo } from './Piezas'
import { RiesgoSelector } from './RiesgoSelector'

type Campo = keyof DatosAdulto
type Errores = Partial<Record<string, string | undefined>>
type Paso = 1 | 2 | 3

const PASOS: Record<Paso, Campo[]> = {
  1: ['nombre', 'apellido', 'cedula', 'telefono', 'fechaNacimiento', 'sexo'],
  2: ['provinciaCod', 'municipioCod', 'zona', 'direccion', 'contactoNombres', 'contactoApellidos', 'contactoParentesco', 'contactoTelefono'],
  3: ['autonomia', 'condiciones', 'notaCondicion', 'riesgo', 'motivoRiesgo', 'consentimiento'],
}
/** Grupos de controles (casillas) que no marcan aria-invalid: se enfocan por su id. */
const ID_GRUPO: Partial<Record<Campo, string>> = { condiciones: 'adulto-condiciones' }
const TITULOS: Record<Paso, string> = { 1: 'Identificación', 2: 'Ubicación y contacto', 3: 'Condición y riesgo' }
const TOTAL = 3
const pasoDe = (c: string): Paso => (PASOS[1].includes(c as Campo) ? 1 : PASOS[2].includes(c as Campo) ? 2 : 3)

const AYUDA_RIESGO = (
  <>
    <b><Texto>{"Bajo:"}</Texto></b><Texto>{" situación estable y con red de apoyo. "}</Texto><b><Texto>{"Medio:"}</Texto></b><Texto>{" vulnerabilidad moderada (vive solo/a, ingresos inestables o salud que requiere seguimiento). "}</Texto><b><Texto>{"Alto:"}</Texto></b><Texto>{" vulnerabilidad alta (dependencia, sin apoyo familiar, vivienda precaria); genera automáticamente una alerta de caso prioritario. Puedes recalcularlo después con la "}</Texto><b><Texto>{"Evaluación de riesgo"}</Texto></b><Texto>{" del perfil."}</Texto></>
)

const AYUDA_CONSENTIMIENTO =
  'Ley 172-13 de protección de datos personales: antes de registrar a una persona hay que informarle para qué se usarán sus datos y obtener su autorización (o la de su representante si no puede darla). Solo se guardan los datos necesarios para el seguimiento.'

export function AdultoForm({
  claveBorrador,
  inicial = DATOS_ADULTO_VACIOS,
  idActual,
  titulo,
  intro,
  enviarTexto,
  onGuardar,
  onExito,
  onCancel,
}: {
  claveBorrador: string
  inicial?: DatosAdulto
  /** Adulto que se edita (se excluye de la comprobación de cédula duplicada). */
  idActual?: string
  titulo: string
  intro?: string
  enviarTexto: string
  onGuardar: (d: DatosAdulto) => Resultado<Adulto>
  onExito: (a: Adulto, offline?: boolean) => void
  onCancel: () => void
}) {
  const user = useUser()
  const toast = useToast()
  const enLinea = useEnLinea()
  const adultos = useDB((s) => s.adultos)
  const catalogos = useDB((s) => s.catalogos)
  const borrador = useBorradorCompleto<DatosAdulto>(claveBorrador, inicial)
  const { valor: d, setValor: setD, descartar } = borrador
  const [paso, setPaso] = useState<Paso>(1)
  const [intentado, setIntentado] = useState<Record<Paso, boolean>>({ 1: false, 2: false, 3: false })
  // Campos de los que ya se salió (validación al salir, sin esperar a «Siguiente»).
  const [tocados, setTocados] = useState<Partial<Record<Campo, boolean>>>({})
  const [servidor, setServidor] = useState<Errores>({})
  const [guardando, setGuardando] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const listaSectores = useId()

  const municipios = useMemo(() => catalogos.municipios.filter((m) => m.provinciaCod === d.provinciaCod), [catalogos.municipios, d.provinciaCod])
  // Sugerencias de sector: los ya registrados en el municipio elegido (o en toda la organización).
  const sectores = useMemo(() => {
    const propios = adultos.filter((a) => a.orgId === user.orgId)
    const delMunicipio = sectoresEnUso(propios, d.municipioCod || undefined)
    return delMunicipio.length > 0 ? delMunicipio : sectoresEnUso(propios)
  }, [adultos, user.orgId, d.municipioCod])
  const locales = useMemo(() => validarAdulto(d, adultos, idActual, user.orgId, catalogos.municipios) as Errores, [d, adultos, idActual, user.orgId, catalogos.municipios])

  const err = (c: Campo) => servidor[c] ?? (intentado[pasoDe(c)] || tocados[c] ? locales[c] : undefined)
  const tocar = (c: Campo) => setTocados((t) => (t[c] ? t : { ...t, [c]: true }))
  const hayErrorEn = (p: Paso) => PASOS[p].some((c) => locales[c])

  const set = <K extends Campo>(campo: K, valor: DatosAdulto[K]) => {
    setD((x) => ({ ...x, [campo]: valor }))
    if (servidor[campo]) setServidor((s) => ({ ...s, [campo]: undefined }))
  }

  const cambiarProvincia = (provinciaCod: string) => {
    const deProvincia = catalogos.municipios.filter((m) => m.provinciaCod === provinciaCod)
    setD((x) => ({
      ...x,
      provinciaCod,
      // Si la provincia tiene un solo municipio (p. ej. Distrito Nacional) se selecciona solo.
      municipioCod: deProvincia.some((m) => m.cod === x.municipioCod) ? x.municipioCod : deProvincia.length === 1 ? deProvincia[0]!.cod : '',
    }))
    setServidor((s) => ({ ...s, provinciaCod: undefined, municipioCod: undefined }))
  }

  /** Foco en el primer control con error según el orden de la pantalla (incluye grupos de casillas por su id). */
  const enfocarError = (campos: readonly string[] = []) =>
    requestAnimationFrame(() => {
      const raiz = formRef.current
      if (!raiz) return
      const candidatos = [...raiz.querySelectorAll<HTMLElement>('[aria-invalid="true"]')]
      for (const c of campos) {
        const id = ID_GRUPO[c as Campo]
        const grupo = id ? raiz.querySelector<HTMLElement>(`#${id}`) : null
        if (grupo) candidatos.push(grupo)
      }
      candidatos.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      const primero = candidatos[0]
      const destino = primero?.matches('fieldset') ? (primero.querySelector<HTMLElement>('input, button') ?? primero) : primero
      destino?.focus({ preventScroll: false })
    })

  const irA = (p: Paso) => {
    setPaso(p)
    requestAnimationFrame(() => window.scrollTo({ top: 0 }))
  }

  const avanzar = () => {
    setIntentado((x) => ({ ...x, [paso]: true }))
    if (hayErrorEn(paso)) {
      enfocarError(PASOS[paso].filter((c) => locales[c]))
      return
    }
    irA((paso + 1) as Paso)
  }

  const guardar = (ev: FormEvent) => {
    ev.preventDefault()
    if (paso < TOTAL) {
      avanzar()
      return
    }
    setIntentado({ 1: true, 2: true, 3: true })
    const conError = ([1, 2, 3] as Paso[]).find((p) => hayErrorEn(p))
    if (conError) {
      if (conError !== paso) setPaso(conError)
      enfocarError(PASOS[conError].filter((c) => locales[c]))
      return
    }
    setGuardando(true)
    const r = onGuardar(d)
    setGuardando(false)
    if (!r.ok) {
      setServidor(r.errores ?? {})
      toast(r.error, 'error')
      const conErrores = Object.keys(r.errores ?? {}).filter((c) => r.errores?.[c])
      if (conErrores[0]) setPaso(pasoDe(conErrores[0]))
      enfocarError(conErrores)
      return
    }
    descartar()
    onExito(r.valor, r.offline)
  }

  /** «Descartar» del aviso de borrador: vuelve a los valores iniciales y a la primera pantalla, sin errores. */
  const descartarBorrador = () => {
    borrador.reiniciar()
    setIntentado({ 1: false, 2: false, 3: false })
    setTocados({})
    setServidor({})
    irA(1)
  }

  const cancelar = () => {
    descartar()
    onCancel()
  }

  const tel = (campo: 'telefono' | 'contactoTelefono', label: string, opcional = false) => (
    <TextField
      label={tr(label)}
      required={!opcional}
      type="tel"
      inputMode="numeric"
      autoComplete="off"
      placeholder="809 000 0000"
      value={d[campo]}
      onChange={(e) => set(campo, maskTelefono(e.target.value))}
      onBlur={() => tocar(campo)}
      error={tr(err(campo))}
      hint={tr(opcional ? 'Opcional' : undefined)}
    />
  )

  return (
    <form ref={formRef} className="flex flex-col gap-4 w-full max-w-form mx-auto" onSubmit={guardar} noValidate>
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-ink">{tr(titulo)}</h2>
        {intro && paso === 1 && <p className="text-sm text-ink-2">{tr(intro)}</p>}
        <p className="flex items-center justify-between gap-3 text-sm font-semibold text-navy" aria-live="polite">
          <span><Texto>{"Paso "}</Texto>{tr(paso)}<Texto>{" de "}</Texto>{tr(TOTAL)} · {tr(TITULOS[paso])}
          </span>
          <span className="text-muted font-normal"><Texto>{"* Obligatorio"}</Texto></span>
        </p>
        <StepBar step={paso} total={TOTAL} />
      </div>

      <AvisoBorrador formulario={{ borradorRecuperado: borrador.recuperado, descartarBorrador, cerrarAvisoBorrador: borrador.cerrarAviso }} />

      {paso === 1 && (
        <fieldset className="grid grid-cols-2 gap-x-3 gap-y-4 border-0 p-0 m-0 min-w-0">
          <legend className="sr-only"><Texto>{"Identificación"}</Texto></legend>
          <TextField label={tr("Nombres")} required autoComplete="off" value={d.nombre} onChange={(e) => set('nombre', e.target.value)} onBlur={() => tocar('nombre')} error={tr(err('nombre'))} maxLength={60} />
          <TextField label={tr("Apellidos")} required autoComplete="off" value={d.apellido} onChange={(e) => set('apellido', e.target.value)} onBlur={() => tocar('apellido')} error={tr(err('apellido'))} maxLength={60} />
          <TextField
            label={tr("Cédula")}
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="000-0000000-0"
            value={d.cedula}
            onChange={(e) => set('cedula', maskCedula(e.target.value))}
            onBlur={() => tocar('cedula')} error={tr(err('cedula'))}
          />
          {tr(tel('telefono', 'Teléfono', true))}
          <div className="col-span-2 sm:col-span-1">
            <TextField
              label={tr("Fecha de nacimiento")}
              required
              type="date"
              max={todayISO()}
              min="1900-01-01"
              value={d.fechaNacimiento}
              onChange={(e) => set('fechaNacimiento', e.target.value)}
              onBlur={() => tocar('fechaNacimiento')} error={tr(err('fechaNacimiento'))}
              help="CuidaRed acompaña a personas de 60 años o más (Ley 352-98). Toca el campo para abrir el calendario."
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <ChoicePills
              id="adulto-sexo"
              label={tr("Sexo")}
              required
              value={d.sexo}
              onChange={(s) => set('sexo', s)}
              error={tr(err('sexo'))}
              options={[
                { value: 'Femenino', label: 'Femenino' },
                { value: 'Masculino', label: 'Masculino' },
              ]}
            />
          </div>
        </fieldset>
      )}

      {paso === 2 && (
        <>
          <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3 border-0 p-0 m-0 min-w-0">
            <legend className="text-base font-bold text-navy mb-2"><Texto>{"Ubicación"}</Texto></legend>
            <SelectField
              label={tr("Provincia")}
              required
              placeholder={tr("Seleccionar")}
              value={d.provinciaCod}
              onChange={(e) => cambiarProvincia(e.target.value)}
              onBlur={() => tocar('provinciaCod')} error={tr(err('provinciaCod'))}
              options={catalogos.provincias.map((p) => ({ value: p.cod, label: p.nombre }))}
            />
            <SelectField
              label={tr("Municipio")}
              required
              placeholder={tr(d.provinciaCod ? 'Seleccionar' : 'Elige la provincia')}
              disabled={!d.provinciaCod}
              value={d.municipioCod}
              onChange={(e) => set('municipioCod', e.target.value)}
              onBlur={() => tocar('municipioCod')} error={tr(err('municipioCod'))}
              options={municipios.map((m) => ({ value: m.cod, label: m.nombre }))}
            />
            <div className="col-span-2">
              <TextField
                label={tr("Sector o barrio")}
                required
                autoComplete="off"
                list={listaSectores}
                placeholder={tr("Ej.: Renacimiento")}
                value={d.zona}
                onChange={(e) => set('zona', e.target.value)}
                onBlur={() => tocar('zona')} error={tr(err('zona'))}
                maxLength={60}
                help="Se usa para organizar las visitas y filtrar los reportes por sector. Al escribir verás los sectores ya registrados: elige uno para no duplicarlos con otra escritura."
              />
              <datalist id={listaSectores}>
                {sectores.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div className="col-span-2">
              <TextField
                label={tr("Dirección")}
                autoComplete="off"
                placeholder={tr("Calle, número y referencias")}
                value={d.direccion}
                onChange={(e) => set('direccion', e.target.value)}
                onBlur={() => tocar('direccion')} error={tr(err('direccion'))}
                hint={tr("Opcional · ayuda al voluntario a llegar")}
                maxLength={150}
              />
            </div>
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3 border-0 p-0 m-0 min-w-0">
            <legend className="flex items-center gap-1 text-base font-bold text-navy mb-2"><Texto>{"Contacto de emergencia principal"}</Texto><HelpTip label={tr("Ayuda: contacto de emergencia")}><Texto>{"Persona a quien llamar si el adulto mayor necesita ayuda. Desde el perfil puedes agregar más contactos y elegir cuál es el principal."}</Texto></HelpTip>
            </legend>
            <TextField label={tr("Nombres")} required autoComplete="off" value={d.contactoNombres} onChange={(e) => set('contactoNombres', e.target.value)} onBlur={() => tocar('contactoNombres')} error={tr(err('contactoNombres'))} maxLength={60} />
            <TextField label={tr("Apellidos")} required autoComplete="off" value={d.contactoApellidos} onChange={(e) => set('contactoApellidos', e.target.value)} onBlur={() => tocar('contactoApellidos')} error={tr(err('contactoApellidos'))} maxLength={60} />
            <SelectField
              label={tr("Parentesco")}
              required
              placeholder={tr("Seleccionar")}
              value={d.contactoParentesco}
              onChange={(e) => set('contactoParentesco', e.target.value)}
              onBlur={() => tocar('contactoParentesco')} error={tr(err('contactoParentesco'))}
              options={opcionesParentesco(PARENTESCOS, d.contactoParentesco)}
            />
            {tr(tel('contactoTelefono', 'Teléfono'))}
          </fieldset>
        </>
      )}

      {paso === 3 && (
        <fieldset className="flex flex-col gap-3 border-0 p-0 m-0 min-w-0">
          <legend className="sr-only"><Texto>{"Condición y riesgo"}</Texto></legend>
          <SelectField
            label={tr("Grado de autonomía")}
            required
            placeholder={tr("Seleccionar")}
            value={d.autonomia}
            onChange={(e) => set('autonomia', e.target.value as DatosAdulto['autonomia'])}
            onBlur={() => tocar('autonomia')} error={tr(err('autonomia'))}
            options={AUTONOMIAS}
            help="Capacidad para realizar solo/a las actividades de la vida diaria: comer, asearse, vestirse y desplazarse."
          />
          <div className="[&_fieldset>div.grid]:grid-cols-2">
            <CheckboxGroup
              id="adulto-condiciones"
              label={tr("Condición general")}
              options={CONDICIONES}
              value={d.condiciones}
              onChange={(v) => set('condiciones', v)}
              error={tr(err('condiciones'))}
              help="Marca solo las situaciones que apliquen. Son categorías generales, no diagnósticos: no registres información clínica detallada (Ley 42-01)."
            />
          </div>
          <RiesgoSelector value={d.riesgo} onChange={(r) => set('riesgo', r)} error={tr(err('riesgo'))} help={AYUDA_RIESGO} />
          <TextField
            label={tr("Motivo del nivel de riesgo")}
            autoComplete="off"
            placeholder={tr("Ej.: Vive sola y no tiene ingresos fijos")}
            value={d.motivoRiesgo}
            onChange={(e) => set('motivoRiesgo', e.target.value)}
            onBlur={() => tocar('motivoRiesgo')} error={tr(err('motivoRiesgo'))}
            maxLength={200}
            hint={tr(idActual ? 'Opcional · se guarda en el historial solo si cambias el nivel' : 'Opcional')}
            help="Queda en el historial de riesgos del perfil, con la fecha y tu nombre. Explica en pocas palabras por qué asignas este nivel."
          />
          <fieldset className="flex flex-col gap-1 border-0 p-0 m-0 min-w-0" aria-describedby={err('consentimiento') ? 'consent-err' : undefined}>
            <legend className="flex items-center gap-1 text-base font-semibold text-ink"><Texto>{"Consentimiento informado"}</Texto><span aria-hidden> *</span>
              <span className="sr-only"><Texto>{" (obligatorio)"}</Texto></span>
              <HelpTip label={tr("Ayuda: consentimiento informado")}>{tr(AYUDA_CONSENTIMIENTO)}</HelpTip>
            </legend>
            <Checkbox
              label={tr("Se informó y se obtuvo la autorización para registrar y usar estos datos.")}
              checked={d.consentimiento}
              aria-invalid={err('consentimiento') ? true : undefined}
              onChange={(e) => {
                set('consentimiento', e.target.checked)
                tocar('consentimiento')
              }}
            />
            {err('consentimiento') && (
              <p className="text-danger text-sm" role="alert" id="consent-err">
                {tr(err('consentimiento'))}
              </p>
            )}
            <ChoicePills
              label={tr("Otorgado por")}
              value={d.consentimientoPor}
              onChange={(v) => set('consentimientoPor', v)}
              options={[
                { value: 'adulto', label: 'Adulto mayor' },
                { value: 'representante', label: 'Representante' },
              ]}
            />
          </fieldset>
        </fieldset>
      )}

      {!enLinea && (
        <NotaInfo tono="aviso">
          <span className="inline-flex items-center gap-1 font-semibold">
            <WifiOff size={16} aria-hidden /><Texto>{" Sin conexión."}</Texto></span>{tr(' ')}<Texto>{"Registrar o editar perfiles necesita internet. Lo que escribiste se conserva en este dispositivo: podrás guardarlo al recuperar la conexión."}</Texto></NotaInfo>
      )}

      <div className="grid grid-cols-2 gap-3">
        {paso === 1 ? (
          <Button variant="light" onClick={cancelar}><Texto>{"Cancelar"}</Texto></Button>
        ) : (
          <Button variant="light" onClick={() => irA((paso - 1) as Paso)}><Texto>{"Atrás"}</Texto></Button>
        )}
        {paso < TOTAL ? (
          <Button type="submit"><Texto>{"Siguiente"}</Texto></Button>
        ) : (
          <Button type="submit" disabled={!enLinea} loading={guardando} title={tr(enLinea ? undefined : 'Necesitas conexión a internet para guardar')}>
            {tr(enviarTexto)}
          </Button>
        )}
      </div>
    </form>
  )
}
