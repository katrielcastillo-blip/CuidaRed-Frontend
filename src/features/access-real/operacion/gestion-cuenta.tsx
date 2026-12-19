import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * gestion-cuenta.tsx — Datos, configuración, titularidad y perfiles de cuidador conectados.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Aviso,Button,ButtonLink,Checkbox,FilaLista,Icono,SelectField,TextField,type NombreIcono } from '@/components/ui'
import { fechaCorta } from '@/domain/dates'
import { cn } from '@/lib/cn'
import { useEffect,useId,useState } from 'react'
import type { CategoriaCuenta,Municipio,Provincia } from '../api/catalogos'
import type { DetalleCuenta } from '../api/cuentas'
import { guardarCuidador,transferirTitularidad,type PerfilCuidador } from '../api/miembros'
import { api } from '../client'
import { puedeConsultarSuscripcion,ROL_TEXTO,TIPO_TEXTO } from '../cuentas-datos'
import { campo,Estado,Formulario,idRuta,Paginador,useDatos,usePagina,type Campo } from './controles'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { CATALOGOS } from './organizacion-catalogos'
import { DetalleCatalogo,ListaCatalogos,RolesPermisos } from './organizacion-equipo'
import type { Candidato,OperacionProps } from './visitas'

type CuentaDetalle = DetalleCuenta['cuenta']
type Parametro = {
  nombre: string
  valor: string
  tipo_dato: 'booleano' | 'entero' | 'decimal' | 'texto'
  descripcion: string | null
  es_propio: boolean
  valor_general: string
}

const etiquetasParametros: Record<string, string> = {
  dias_sin_visita_alerta: 'Días sin visita para alerta',
  dias_escalar_necesidad: 'Días para escalar una necesidad',
  notificar_casos_prioritarios: 'Notificar alertas',
  notificar_nuevos_voluntarios: 'Notificar nuevos voluntarios',
  contacto_institucional_nombre: 'Persona de contacto',
  contacto_institucional_telefono: 'Teléfono de la persona de contacto',
}

const TARJETA = 'rounded-2xl bg-surface shadow-1'

/** Pantalla secundaria de Configuración: la principal es `undefined`; «catalogo:<id>» es el detalle de una lista de referencia. */
type Pantalla = 'editar' | 'roles' | 'catalogos' | `catalogo:${string}`

/* ───────────── Editar datos (Figma «Editar datos de la organización») ───────────── */

function DatosContacto({ base, token, cuenta, datos, actualizar, guardado, cancelar }: OperacionProps & {
  datos: CuentaDetalle
  actualizar: () => void
  guardado: () => void
  cancelar: () => void
}) {
  const [provincia, setProvincia] = useState(datos.municipio.provincia_cod)
  const [municipio, setMunicipio] = useState(datos.municipio.municipio_cod)
  const categorias = useDatos<CategoriaCuenta[]>(`/catalogos/categorias-cuenta?tipo=${cuenta.tipo}`, token)
  const provincias = useDatos<Provincia[]>('/catalogos/provincias', token)
  const municipios = useDatos<Municipio[]>(provincia ? `/catalogos/municipios?provincia_cod=${idRuta(provincia)}&limit=100` : null, token)
  const organizacion = cuenta.tipo === 'organizacion'
  const campos: Campo[] = [
    { name: 'nombre', label: organizacion ? 'Nombre de la organización' : 'Nombre de la cuenta', value: datos.nombre, min: 2, max: 120, autoComplete: 'organization' },
    { name: 'tipo', label: 'Tipo de cuenta', value: TIPO_TEXTO[cuenta.tipo], disabled: true, hint: 'No se puede cambiar: define los roles y los planes de la cuenta.' },
    { name: 'categoria', label: 'Categoría', value: String(datos.categoria.categoria_cuenta_id), options: categorias.datos?.map((c) => ({ value: String(c.categoria_cuenta_id), label: c.nombre })) ?? [], disabled: !categorias.datos },
  ]

  return <Formulario variante="pagina" titulo={organizacion ? 'Datos de contacto institucional' : 'Datos de contacto'} campos={campos}
    accion="Guardar cambios" cancelar={cancelar} exito=""
    submitDisabled={!categorias.datos?.length || !provincias.datos?.length || !municipio || !municipios.datos?.length}
    enviar={async (formulario) => {
      await api(base, token, 'PATCH', {
        nombre: campo(formulario, 'nombre'),
        categoria_cuenta_id: Number(campo(formulario, 'categoria')),
        municipio_cod: municipio,
        direccion: campo(formulario, 'direccion') || null,
        telefono: campo(formulario, 'telefono').replace(/[\s-]/g, '') || null,
        correo: campo(formulario, 'correo') || null,
      })
      actualizar()
      guardado()
    }}>
    <div className="grid grid-cols-1 min-w-0 gap-4 sm:grid-cols-2">
      <SelectField label={tr("Provincia")} required placeholder={tr("Selecciona una provincia")} value={provincia}
        options={provincias.datos?.map((p) => ({ value: p.provincia_cod, label: p.nombre, traducir: false })) ?? []}
        onChange={(e) => { setProvincia(e.target.value); setMunicipio('') }} />
      <SelectField label={tr("Municipio")} required placeholder={tr(provincia ? 'Selecciona un municipio' : 'Elige primero una provincia')}
        disabled={!provincia || !municipios.datos} value={municipio}
        options={municipios.datos?.map((m) => ({ value: m.municipio_cod, label: m.nombre, traducir: false })) ?? []}
        onChange={(e) => setMunicipio(e.target.value)} />
    </div>
    <TextField name="direccion" label={tr("Dirección")} autoComplete="street-address" defaultValue={datos.direccion ?? ''} maxLength={150} />
    <TextField name="telefono" label={organizacion ? 'Teléfono institucional' : 'Teléfono de contacto'} type="tel" inputMode="tel" autoComplete="tel"
      defaultValue={datos.telefono ?? ''} maxLength={20} />
    <TextField name="correo" label={organizacion ? 'Correo institucional' : 'Correo de contacto'} type="email" inputMode="email" autoComplete="email"
      defaultValue={datos.correo ?? ''} maxLength={254} />
    {categorias.datos === undefined && <Estado consulta={categorias} />}
    {provincias.datos === undefined && <Estado consulta={provincias} />}
    {provincia && municipios.datos === undefined && <Estado consulta={municipios} />}
  </Formulario>
}

/* ───────────── Parámetros (Figma «Configurar organización» → Parámetros) ───────────── */

/** Interruptor de la fila de un parámetro: «Sí» o «No» al lado, nombre y descripción de la fila como nombre accesible. */
function Interruptor({ activo, alCambiar, etiquetadoPor, descritoPor }: { activo: boolean; alCambiar: (activo: boolean) => void; etiquetadoPor: string; descritoPor?: string }) {
  return <div className="flex flex-none items-center gap-2">
    <span aria-hidden className={cn('text-ayuda font-semibold', activo ? 'text-blue-principal' : 'text-muted')}>{activo ? 'Sí' : 'No'}</span>
    <button type="button" role="switch" aria-checked={activo} aria-labelledby={etiquetadoPor} aria-describedby={descritoPor}
      className="grid min-h-11 min-w-11 flex-none place-items-center" onClick={() => alCambiar(!activo)}>
      <span className={cn('relative block h-6 w-11 rounded-xl transition-colors', activo ? 'bg-navy' : 'bg-line-soft')}>
        <span className={cn('absolute left-[3px] top-[3px] size-[18px] rounded-full bg-white shadow transition-transform', activo && 'translate-x-5')} />
      </span>
    </button>
  </div>
}

/** Cifra con − y +, para los umbrales en días. El campo numérico sigue siendo editable y mide 44 px como los botones (objetivo táctil). */
function Paso({ id, etiqueta, valor, min, max, alCambiar, descritoPor }: {
  id: string; etiqueta: string; valor: string; min: number; max: number; alCambiar: (valor: string) => void; descritoPor?: string
}) {
  const actual = Number(valor)
  const mover = (delta: number) => alCambiar(String(Math.min(max, Math.max(min, (Number.isFinite(actual) ? actual : min) + delta))))
  const boton = 'grid size-11 flex-none place-items-center rounded-md bg-bg text-navy transition hover:bg-blue-100 disabled:opacity-55'
  return <div className="flex flex-none items-center gap-1">
    <button type="button" className={boton} aria-label={`Disminuir: ${etiqueta}`} disabled={Number.isFinite(actual) && actual <= min} onClick={() => mover(-1)}><Icono nombre="remove" tamano={20} /></button>
    <input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} required value={valor} aria-describedby={descritoPor}
      className="h-11 w-11 min-w-0 rounded-md bg-transparent text-center text-cuerpo font-semibold text-ink [appearance:textfield] focus:outline-none focus-visible:ring-[3px] focus-visible:ring-blue/25 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      onChange={(e) => alCambiar(e.target.value)} />
    <button type="button" className={boton} aria-label={`Aumentar: ${etiqueta}`} disabled={Number.isFinite(actual) && actual >= max} onClick={() => mover(1)}><Icono nombre="add" tamano={20} /></button>
  </div>
}

function Configuracion({ base, token, cuenta, actualizar }: Pick<OperacionProps, 'base' | 'token' | 'cuenta'> & { actualizar: () => void }) {
  const [revision, setRevision] = useState(0)
  const [borrador, setBorrador] = useState<Record<string, string | null>>({})
  const config = useDatos<Parametro[]>(`${base}/configuracion`, token, revision)
  const prefijo = useId()
  const parametros = (config.datos ?? []).filter((p) => cuenta.tipo === 'organizacion' || p.nombre !== 'dias_sin_visita_alerta')
  const principales = parametros.filter((p) => p.tipo_dato !== 'texto').sort((a, b) => Number(a.tipo_dato === 'booleano') - Number(b.tipo_dato === 'booleano'))
  const contacto = parametros.filter((p) => p.tipo_dato === 'texto')
  const valorVisible = (p: Parametro) => borrador[p.nombre] === null ? p.valor_general : borrador[p.nombre] ?? p.valor
  const cambiar = (p: Parametro, valor: string | null) => setBorrador((actual) => {
    const nuevo = { ...actual }
    if (valor === p.valor) delete nuevo[p.nombre]
    else nuevo[p.nombre] = valor
    return nuevo
  })
  const restablecer = (p: Parametro) => {
    const hay = p.es_propio || (borrador[p.nombre] !== undefined && borrador[p.nombre] !== null)
    return hay && borrador[p.nombre] !== null && <Button variant="ghost" className="justify-self-start" onClick={() => cambiar(p, p.es_propio ? null : p.valor)}>{tr("Usar valor general")}</Button>
  }

  return <section aria-labelledby="parametros-cuenta" className="grid grid-cols-1 gap-3">
    <h2 id="parametros-cuenta" className="text-seccion text-ink">{tr("Parámetros")}</h2>
    <Estado consulta={config} vacio={config.datos && parametros.length === 0 ? 'Sin parámetros disponibles.' : undefined} />
    {parametros.length > 0 && <Formulario variante="pagina" titulo={tr("Preferencias de la cuenta")} campos={[]} accion="Guardar preferencias"
      submitDisabled={!Object.keys(borrador).length || (config.error && config.datos === undefined)} exito="Preferencias guardadas."
      cancelar={Object.keys(borrador).length ? () => setBorrador({}) : undefined}
      enviar={async () => {
        const valores = Object.fromEntries(Object.entries(borrador).map(([nombre, valor]) => {
          const p = parametros.find((item) => item.nombre === nombre)
          return [nombre, valor !== null && (p?.tipo_dato === 'entero' || p?.tipo_dato === 'decimal') ? String(Number(valor)) : valor]
        }))
        await api(`${base}/configuracion`, token, 'PATCH', { valores })
        setBorrador({})
        setRevision((n) => n + 1)
        actualizar()
      }}>
      {principales.length > 0 && <ul className={cn(TARJETA, 'divide-y divide-surface-2 px-4')}>
        {principales.map((p) => {
          const etiqueta = etiquetasParametros[p.nombre] ?? p.nombre.replaceAll('_', ' ')
          const valor = valorVisible(p)
          const id = `${prefijo}-${p.nombre}`
          const descripcion = p.descripcion ? `${id}-d` : undefined
          return <li key={p.nombre} className="grid grid-cols-1 gap-1 py-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                {p.tipo_dato === 'booleano'
                  ? <span id={`${id}-t`} className="block text-cuerpo font-semibold text-ink wrap-anywhere">{etiqueta}</span>
                  : <label htmlFor={id} className="block text-cuerpo font-semibold text-ink wrap-anywhere">{etiqueta}</label>}
                {p.descripcion && <p id={descripcion} className="text-ayuda text-muted wrap-anywhere">{p.descripcion}</p>}
              </div>
              {p.tipo_dato === 'booleano' && <Interruptor activo={valor === 'true'} alCambiar={(activo) => cambiar(p, String(activo))} etiquetadoPor={`${id}-t`} descritoPor={descripcion} />}
              {p.tipo_dato === 'entero' && <Paso id={id} etiqueta={etiqueta} valor={valor} min={1} max={90} alCambiar={(nuevo) => cambiar(p, nuevo)} descritoPor={descripcion} />}
              {p.tipo_dato === 'decimal' && <input id={id} type="number" inputMode="decimal" min={0} max={100000} step={0.0001} required value={valor} aria-describedby={descripcion}
                className="min-h-11 w-28 flex-none rounded-md border border-line bg-surface px-3 text-right text-cuerpo font-semibold text-ink focus:border-blue focus:outline-none focus:ring-[3px] focus:ring-blue/25"
                onChange={(e) => cambiar(p, e.target.value)} />}
            </div>
            {restablecer(p)}
          </li>
        })}
      </ul>}
      {contacto.length > 0 && <section aria-labelledby={`${prefijo}-contacto`} className="grid grid-cols-1 gap-3">
        <h3 id={`${prefijo}-contacto`} className="text-seccion text-ink">{tr("Contacto adicional")}</h3>
        <div className={cn(TARJETA, 'grid grid-cols-1 gap-4 p-4')}>
          {contacto.map((p) => <div key={p.nombre} className="grid grid-cols-1 gap-2">
            <TextField label={etiquetasParametros[p.nombre] ?? p.nombre.replaceAll('_', ' ')} hint={p.descripcion ?? undefined} value={valorVisible(p)}
              type={p.nombre.endsWith('_telefono') ? 'tel' : 'text'} maxLength={120} onChange={(e) => cambiar(p, e.target.value)} />
            {restablecer(p)}
          </div>)}
        </div>
      </section>}
    </Formulario>}
  </section>
}

/* ───────────── Cuidadores y titularidad ───────────── */

function Cuidadores({ base, token, cuenta }: OperacionProps) {
  const [id, setId] = useState('')
  const [revision, setRevision] = useState(0)
  const lista = usePagina<Candidato>(`${base}/candidatos/cuidado`, token, revision)
  const perfil = useDatos<PerfilCuidador | null>(id ? `${base}/miembros/${idRuta(id)}/cuidador` : null, token, revision)
  const tipos = useDatos<{ tipo_cuidado_id: number; nombre: string }[]>(id ? '/catalogos/tipos-cuidado' : null, token)
  const candidatos = lista.datos?.data ?? []
  return <section aria-labelledby="perfiles-cuidado" className={cn(TARJETA, 'grid grid-cols-1 gap-3 p-4 sm:p-5')}>
    <h3 id="perfiles-cuidado" className="text-seccion text-ink">{tr("Perfiles globales de cuidadores")}</h3>
    <p className="text-ayuda text-muted wrap-anywhere">{tr("El perfil se comparte entre las cuentas donde participa la persona.")}</p>
    <Estado consulta={lista} vacio={lista.datos?.data.length === 0 ? 'Cuando un cuidador acepte su invitación, podrás editar su perfil aquí.' : undefined} />
    {candidatos.length > 0 && <SelectField label={tr("Cuidador")} value={id} onChange={(e) => setId(e.target.value)}
      options={[{ value: '', label: 'Selecciona un cuidador' }, ...candidatos.map((c) => ({ value: c.membresia_id, label: c.nombre, traducir: false }))]} />}
    {lista.datos && <Paginador pagina={lista.pagina} total={lista.datos.meta.totalPages} cambiar={(n) => { setId(''); lista.cambiar(n) }} />}
    {id && <Estado consulta={perfil} />}
    {id && <Estado consulta={tipos} vacio={tipos.datos?.length === 0 ? 'Sin tipos de cuidado disponibles.' : undefined} />}
    {id && perfil.datos !== undefined && tipos.datos && tipos.datos.length > 0 && <Formulario key={id} titulo={tr("Editar perfil global")} accion="Guardar perfil" exito="Perfil del cuidador guardado." campos={[
      { name: 'tipo', label: 'Tipo de cuidado', options: tipos.datos.map((t) => ({ value: String(t.tipo_cuidado_id), label: t.nombre })),
        value: perfil.datos ? String(perfil.datos.tipo_cuidado_id) : '' },
      { name: 'independiente', label: 'Modalidad', options: [
        ...(perfil.datos ? [{ value: 'conservar', label: 'Conservar modalidad y empleador actuales' }] : []),
        { value: 'true', label: 'Independiente' }, { value: 'false', label: 'Asignar como empleador al titular de esta cuenta' },
      ], value: perfil.datos ? 'conservar' : '' },
    ]} enviar={async (datos) => {
      const modalidad = campo(datos, 'independiente')
      await guardarCuidador(token, cuenta.cuenta_id, id, {
        tipo_cuidado_id: Number(campo(datos, 'tipo')),
        cuidador_independiente: modalidad === 'conservar' ? perfil.datos?.cuidador_independiente === true : modalidad === 'true',
        ...(modalidad === 'conservar' ? { conservar_empleador: true } : {}),
      })
      setRevision((n) => n + 1)
    }} />}
  </section>
}

function Transferir({ base, token, cuenta, actualizar, cerrar }: OperacionProps & { actualizar: () => void; cerrar: () => void }) {
  const candidatos = usePagina<Candidato>(`${base}/candidatos/titularidad`, token)
  return <section className="grid grid-cols-1 gap-3">
    <Estado consulta={candidatos} vacio={candidatos.datos?.data.length === 0 ? 'No hay otro gestor activo elegible para recibir la titularidad.' : undefined} />
    {!!candidatos.datos?.data.length && <Formulario key={candidatos.pagina} titulo={tr("Transferir titularidad")} accion="Transferir cuenta" cancelar={cerrar} campos={[
      { name: 'membresia', label: 'Nuevo titular', options: candidatos.datos.data.map((m) => ({ value: m.membresia_id, label: m.nombre, traducir: false })) },
    ]} exito="Titularidad transferida. Los permisos se actualizarán con la cuenta." enviar={async (datos) => {
      await transferirTitularidad(token, cuenta.cuenta_id, campo(datos, 'membresia'))
      actualizar()
    }}>
      <p className="text-sm text-ink-2 wrap-anywhere"><Texto>{"Si hay una suscripción de Stripe, termina su renovación al finalizar el período pagado. La nueva persona titular podrá contratar su propio plan."}</Texto></p>
      <Checkbox label={tr("Confirmo que la persona seleccionada será titular de esta cuenta.")} required />
    </Formulario>}
    {candidatos.datos && <Paginador pagina={candidatos.pagina} total={candidatos.datos.meta.totalPages} cambiar={candidatos.cambiar} />}
  </section>
}

/* ───────────── Datos de la cuenta ───────────── */

/** Fila de datos de la cuenta (Figma «Datos de la cuenta»): ícono en baldosa gris, etiqueta y valor. */
function Dato({ icono, etiqueta, valor }: { icono: NombreIcono; etiqueta: string; valor: string }) {
  return <div className="flex min-h-14 items-center gap-3 py-3">
    <span className="grid size-10 flex-none place-items-center rounded-md bg-bg text-muted" aria-hidden><Icono nombre={icono} /></span>
    <div className="min-w-0"><dt className="text-ayuda text-muted">{tr(etiqueta)}</dt><dd className="text-cuerpo font-semibold text-ink wrap-anywhere">{valor}</dd></div>
  </div>
}

/** `ubicacion` (Configuración de una organización): municipio y dirección en una sola fila «Ubicación», como el Figma. */
function ListaDatos({ datos, cuenta, ubicacion }: { datos: CuentaDetalle; cuenta: OperacionProps['cuenta']; ubicacion?: boolean }) {
  const organizacion = cuenta.tipo === 'organizacion'
  const lugar = `${datos.municipio.nombre}, ${datos.municipio.provincia}`
  return <dl className={cn(TARJETA, 'divide-y divide-surface-2 px-4')}>
    {ubicacion
      ? <Dato icono="location_on" etiqueta={tr("Ubicación")} valor={datos.direccion ? `${lugar} · ${datos.direccion}` : lugar} />
      : <>
        <Dato icono="category" etiqueta={tr("Categoría")} valor={datos.categoria.nombre} />
        <Dato icono="location_on" etiqueta={tr("Municipio")} valor={lugar} />
        {datos.direccion && <Dato icono="location_on" etiqueta={tr("Dirección")} valor={datos.direccion} />}
      </>}
    {datos.telefono && <Dato icono="call" etiqueta={organizacion ? 'Teléfono institucional' : 'Teléfono'} valor={datos.telefono} />}
    {datos.correo && <Dato icono="mail" etiqueta={organizacion ? 'Correo institucional' : 'Correo'} valor={datos.correo} />}
    <Dato icono="badge" etiqueta={tr("Tu rol")} valor={cuenta.es_titular ? `${ROL_TEXTO[cuenta.rol]} · titular` : ROL_TEXTO[cuenta.rol]} />
    <Dato icono="calendar_month" etiqueta={tr("Fecha de creación")} valor={fechaCorta(datos.fecha_creacion)} />
  </dl>
}

/**
 * Datos, configuración y perfiles de cuidador de la cuenta. Tres vistas:
 * - `configuracion` (Figma «Configurar organización»): datos con «Editar datos», parámetros, equipo (roles y catálogos),
 *   titularidad y perfiles de cuidador. Editar datos, Roles y permisos y Catálogos son pantallas secundarias.
 * - `datos` («Datos de cuenta»): datos y perfiles de cuidador, para quien no puede configurar la cuenta.
 * - `resumen` (Inicio de los roles sin panel de gestión): datos, acceso a Configuración y perfiles de cuidador.
 */
export function GestionCuenta(props: OperacionProps & { actualizar: () => void; vista?: 'resumen' | 'configuracion' | 'datos' }) {
  const { cuenta, token, base, actualizar, vista = 'resumen' } = props
  const [revision, setRevision] = useState(0)
  const [transferir, setTransferir] = useState(false)
  const [pantalla, setPantalla] = useState<Pantalla>()
  const [guardado, setGuardado] = useState(false)
  const detalle = useDatos<DetalleCuenta>(base, token, revision)
  const configurar = cuenta.acceso_operativo === true && cuenta.permisos.includes('organizacion:configurar')
  const perfiles = cuenta.acceso_operativo === true && cuenta.permisos.includes('cuidadores:gestionar')
  const datos = detalle.datos?.cuenta
  const organizacion = cuenta.tipo === 'organizacion'
  const raiz = `/operacion/${idRuta(cuenta.cuenta_id)}`
  const refrescar = () => { setRevision((n) => n + 1); actualizar() }
  const enConfiguracion = vista === 'configuracion' && configurar
  const idCatalogo = pantalla?.startsWith('catalogo:') ? pantalla.slice('catalogo:'.length) : undefined
  const titulos = {
    editar: organizacion ? 'Editar datos de la organización' : 'Editar datos de la cuenta',
    roles: 'Roles y permisos',
    catalogos: 'Catálogos',
  }
  usePantallaSecundaria(enConfiguracion ? {
    titulo: idCatalogo ? CATALOGOS.find((catalogo) => catalogo.id === idCatalogo)?.titulo ?? 'Catálogo'
      : pantalla ? titulos[pantalla as keyof typeof titulos] : organizacion ? 'Organización' : 'Configurar cuenta',
    volver: !pantalla ? `${raiz}/cuenta` : idCatalogo ? () => setPantalla('catalogos') : () => setPantalla(undefined),
  } : null)
  useEffect(() => { window.scrollTo(0, 0) }, [pantalla])

  if (enConfiguracion && pantalla === 'editar' && datos) {
    return <DatosContacto {...props} datos={datos} actualizar={refrescar} guardado={() => { setGuardado(true); setPantalla(undefined) }} cancelar={() => setPantalla(undefined)} />
  }
  if (enConfiguracion && pantalla === 'roles') return <RolesPermisos token={token} cuenta={cuenta} />
  if (enConfiguracion && pantalla === 'catalogos') return <ListaCatalogos token={token} abrir={(id) => setPantalla(`catalogo:${id}`)} />
  if (enConfiguracion && idCatalogo) return <DetalleCatalogo id={idCatalogo} token={token} />

  if (enConfiguracion) return <section className="grid grid-cols-1 gap-5">
    <Estado consulta={detalle} />
    {datos && <>
      <div className="flex items-center gap-4">
        <span className="grid size-14 flex-none place-items-center rounded-2xl bg-blue-100 text-navy" aria-hidden><Icono nombre={organizacion ? 'add_business' : 'family_home'} tamano={28} /></span>
        <div className="min-w-0">
          <p className="text-seccion text-ink wrap-anywhere">{datos.nombre}</p>
          <p className="text-ayuda text-muted wrap-anywhere">{tr(TIPO_TEXTO[cuenta.tipo])} · {tr(datos.categoria.nombre)}</p>
        </div>
      </div>
      {guardado && <Aviso tipo="exito">{tr("Datos de contacto guardados.")}</Aviso>}
      <section className="grid grid-cols-1 gap-3" aria-labelledby="datos-cuenta">
        <h2 id="datos-cuenta" className="text-seccion text-ink">{organizacion ? 'Datos de la organización' : 'Datos de la cuenta'}</h2>
        <ListaDatos datos={datos} cuenta={cuenta} ubicacion />
        <Button variant="outline" onClick={() => { setGuardado(false); setPantalla('editar') }}>{tr("Editar datos")}</Button>
      </section>
    </>}
    <Configuracion {...props} actualizar={refrescar} />
    <section aria-labelledby="equipo-cuenta" className="grid grid-cols-1 gap-3">
      <h2 id="equipo-cuenta" className="text-seccion text-ink">{tr("Equipo")}</h2>
      <ul className={cn(TARJETA, 'divide-y divide-surface-2 px-4')}>
        <li><FilaLista icono="badge" titulo={tr("Roles y permisos")} descripcion="Qué puede hacer cada rol." onClick={() => setPantalla('roles')} /></li>
        <li><FilaLista icono="format_list_numbered" titulo={tr("Catálogos")} descripcion="Listas de referencia (solo lectura)." onClick={() => setPantalla('catalogos')} /></li>
      </ul>
    </section>
    {puedeConsultarSuscripcion(cuenta) && <section aria-labelledby="plan-cuenta" className="grid grid-cols-1 gap-3">
      <h2 id="plan-cuenta" className="text-seccion text-ink">{tr("Plan")}</h2>
      <ul className={cn(TARJETA, 'divide-y divide-surface-2 px-4')}>
        <li><FilaLista icono="credit_card" titulo={tr("Plan y suscripción")} descripcion="Tu plan, el estado de la suscripción y los pagos." to={`${raiz}/suscripcion`} /></li>
      </ul>
    </section>}
    {cuenta.es_titular && cuenta.permisos.includes('usuarios:gestionar') && <section className={cn(TARJETA, 'grid grid-cols-1 gap-3 p-4 sm:p-5')} aria-labelledby="titularidad">
      <h2 id="titularidad" className="text-seccion text-ink">{tr("Titularidad")}</h2>
      <p className="text-ayuda text-muted wrap-anywhere">{tr("Puedes entregar la titularidad a otro gestor activo de esta cuenta.")}</p>
      {transferir ? <Transferir {...props} actualizar={refrescar} cerrar={() => setTransferir(false)} /> : <Button variant="outline" className="justify-self-start" onClick={() => setTransferir(true)}>{tr("Transferir titularidad")}</Button>}
    </section>}
    {perfiles && <Cuidadores {...props} />}
  </section>

  return <section className="grid grid-cols-1 gap-4" aria-label={tr("Datos y gestión de cuenta")}>
    <Estado consulta={detalle} />
    {datos && <section className="grid grid-cols-1 gap-3" aria-labelledby="datos-cuenta">
      <h2 id="datos-cuenta" className="text-seccion text-ink"><Texto>{"Datos de la cuenta"}</Texto></h2>
      <ListaDatos datos={datos} cuenta={cuenta} />
      {configurar && vista === 'resumen' && <ButtonLink to={`${raiz}/configuracion`} variant="outline" className="max-w-full justify-self-start py-2">
        <span className="flex items-center gap-2 text-left">
          <span>{tr(organizacion ? 'Configurar organización' : 'Configurar cuenta')}</span>
          <Icono nombre="chevron_right" tamano={20} className="shrink-0" />
        </span>
      </ButtonLink>}
    </section>}
    {perfiles && <Cuidadores {...props} />}
  </section>
}
