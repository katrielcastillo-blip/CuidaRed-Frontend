import { tr } from '@/i18n/traducir'
/*
 * organizacion-equipo.tsx — Pantallas «Roles y permisos» y «Catálogos» de Configuración (Figma «Organización»).
 * Roles: la lista y su descripción vienen de GET /catalogos/roles; lo que puede hacer cada rol sale de la matriz de
 * permisos del dominio (la misma que el servidor, ver cuentas.md), solo para consulta. Catálogos: listas de referencia de
 * GET /catalogos/:catalogo, solo lectura.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { FilaLista,Icono } from '@/components/ui'
import { permisosDe,type Accion } from '@/domain/permisos'
import type { Rol } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useState } from 'react'
import type { CuentaMe } from '../client'
import { Estado,useDatos } from './controles'
import { CATALOGOS,type DefinicionCatalogo } from './organizacion-catalogos'

/* ───────────── Roles y permisos ───────────── */

interface RolCatalogo { rol_id: number; codigo: string; nombre: string; descripcion: string | null; tipos?: string[] }

const GRUPOS: { titulo: string; filas: { texto: string; acciones: Accion[] }[] }[] = [
  { titulo: 'Perfiles', filas: [
    { texto: 'Consultar perfiles de adultos mayores', acciones: ['adultos:ver'] },
    { texto: 'Ver la información sensible de salud', acciones: ['adultos:ver-sensible'] },
    { texto: 'Registrar perfiles', acciones: ['adultos:crear'] },
    { texto: 'Editar perfiles', acciones: ['adultos:editar'] },
    { texto: 'Asignar cuidadores y voluntarios', acciones: ['adultos:asignar'] },
    { texto: 'Evaluar el riesgo', acciones: ['adultos:evaluar'] },
    { texto: 'Anonimizar datos personales', acciones: ['adultos:anonimizar'] },
  ] },
  { titulo: 'Visitas', filas: [
    { texto: 'Consultar visitas', acciones: ['visitas:ver'] },
    { texto: 'Registrar visitas', acciones: ['visitas:registrar'] },
    { texto: 'Programar visitas', acciones: ['visitas:programar'] },
    { texto: 'Autorizar visitas solicitadas', acciones: ['visitas:autorizar'] },
  ] },
  { titulo: 'Necesidades', filas: [
    { texto: 'Consultar necesidades', acciones: ['necesidades:ver'] },
    { texto: 'Registrar y actualizar necesidades', acciones: ['necesidades:registrar', 'necesidades:actualizar'] },
  ] },
  { titulo: 'Alertas', filas: [
    { texto: 'Consultar alertas', acciones: ['alertas:ver'] },
    { texto: 'Atender y cerrar alertas', acciones: ['alertas:gestionar'] },
    { texto: 'Cerrar alertas de sus adultos asignados', acciones: ['alertas:cerrar'] },
  ] },
  { titulo: 'Agenda y salud', filas: [
    { texto: 'Consultar la agenda', acciones: ['agenda:ver'] },
    { texto: 'Crear y asignar tareas', acciones: ['agenda:gestionar'] },
    { texto: 'Completar tareas con evidencia', acciones: ['agenda:ejecutar'] },
    { texto: 'Validar evidencias', acciones: ['evidencias:validar'] },
    { texto: 'Consultar indicaciones médicas', acciones: ['indicaciones:ver'] },
    { texto: 'Gestionar indicaciones médicas', acciones: ['indicaciones:gestionar'] },
    { texto: 'Exportar el informe médico', acciones: ['informe:exportar'] },
  ] },
  { titulo: 'Reportes', filas: [
    { texto: 'Consultar el resumen de casos', acciones: ['resumen:ver'] },
    { texto: 'Ver reportes y estadísticas', acciones: ['reportes:ver'] },
  ] },
  { titulo: 'Cuenta', filas: [
    { texto: 'Gestionar miembros e invitaciones', acciones: ['usuarios:gestionar'] },
    { texto: 'Autorizar familiares', acciones: ['familiares:autorizar'] },
    { texto: 'Configurar la cuenta', acciones: ['organizacion:configurar'] },
    { texto: 'Gestionar el plan y los pagos', acciones: ['cuenta:suscripcion'] },
    { texto: 'Gestionar perfiles de cuidadores', acciones: ['cuidadores:gestionar'] },
    { texto: 'Consultar la auditoría', acciones: ['auditoria:ver'] },
    { texto: 'Trabajar sin conexión', acciones: ['sync:usar'] },
  ] },
]

const rolDeDominio = (codigo: string): Rol | undefined =>
  codigo === 'administrador' ? 'admin' : (['voluntario', 'familiar', 'coordinador', 'cuidador'] as const).find((rol) => rol === codigo)

export function RolesPermisos({ token, cuenta }: { token: string; cuenta: Pick<CuentaMe, 'tipo'> }) {
  const roles = useDatos<RolCatalogo[]>('/catalogos/roles', token)
  const [elegido, setElegido] = useState<string>()
  const disponibles = (roles.datos ?? []).filter((rol) => !Array.isArray(rol.tipos) || rol.tipos.includes(cuenta.tipo))
  const rol = disponibles.find((item) => item.codigo === elegido) ?? disponibles.find((item) => item.codigo === 'coordinador') ?? disponibles[0]
  const dominio = rol ? rolDeDominio(rol.codigo) : undefined
  const permisos = dominio ? permisosDe(dominio, cuenta.tipo) : []
  return <section aria-label={tr("Roles y permisos")} className="grid min-w-0 grid-cols-1 gap-5">
    <Estado consulta={roles} vacio={roles.datos?.length === 0 ? 'No hay roles disponibles.' : undefined} />
    {rol && <>
      <div role="group" aria-label={tr("Rol")} className="flex flex-wrap gap-2">
        {disponibles.map((item) => <button key={item.codigo} type="button" aria-pressed={item.codigo === rol.codigo} onClick={() => setElegido(item.codigo)}
          className={cn('min-h-12 flex-none rounded-pill border-2 px-5 text-cuerpo font-semibold transition',
            item.codigo === rol.codigo ? 'border-navy bg-navy text-white' : 'border-surface-2 bg-surface text-ink hover:bg-blue-100')}>
          {item.nombre}
        </button>)}
      </div>
      {rol.descripcion && <p className="text-cuerpo text-muted wrap-anywhere">{rol.descripcion}</p>}
      {!dominio && <p role="status" className="text-ayuda text-muted">{tr("No hay detalle de permisos para este rol.")}</p>}
      {dominio && GRUPOS.map((grupo) => <section key={grupo.titulo} aria-labelledby={`permisos-${grupo.titulo}`} className="grid min-w-0 gap-3">
        <h2 id={`permisos-${grupo.titulo}`} className="text-seccion text-ink">{grupo.titulo}</h2>
        <ul className="divide-y divide-surface-2 rounded-2xl bg-surface px-4 shadow-1">
          {grupo.filas.map((fila) => {
            const puede = fila.acciones.some((accion) => permisos.includes(accion))
            return <li key={fila.texto} className="flex min-h-14 items-center gap-3 py-3">
              <Icono nombre={puede ? 'check_circle' : 'close'} tamano={24} className={cn('flex-none', puede ? 'text-teal' : 'text-muted')} />
              <span className={cn('min-w-0 flex-1 text-cuerpo wrap-anywhere', puede ? 'text-ink' : 'text-muted')}>{fila.texto}</span>
              <span className={cn('flex-none text-ayuda font-semibold', puede ? 'text-success-700' : 'text-muted')}>{puede ? 'Puede' : 'No puede'}</span>
            </li>
          })}
        </ul>
      </section>)}
    </>}
  </section>
}

/* ───────────── Catálogos ───────────── */

interface ElementoCatalogo { nombre: string; descripcion?: string | null }
function resumenCatalogo(id: string, elementos: ElementoCatalogo[]) {
  if (elementos.length === 0) return 'Sin elementos.'
  if (id === 'provincias') return `${elementos.length} provincias de la República Dominicana`
  const nombres = elementos.slice(0, 4).map((elemento) => elemento.nombre).join(', ')
  return elementos.length > 4 ? `${nombres}…` : nombres
}

function FilaCatalogo({ definicion, token, abrir }: { definicion: DefinicionCatalogo; token: string; abrir: () => void }) {
  const consulta = useDatos<ElementoCatalogo[]>(`/catalogos/${definicion.id}`, token)
  const descripcion = consulta.datos ? resumenCatalogo(definicion.id, consulta.datos)
    : consulta.error ? 'No se pudo consultar.' : 'Consultando…'
  return <li><FilaLista icono={definicion.icono} titulo={definicion.titulo} descripcion={descripcion} onClick={abrir} /></li>
}

export function ListaCatalogos({ token, abrir }: { token: string; abrir: (id: string) => void }) {
  return <section aria-label={tr("Catálogos")} className="grid min-w-0 grid-cols-1 gap-4">
    <p className="text-cuerpo text-muted">{tr("Listas de referencia que usa la app. Solo se pueden consultar.")}</p>
    <ul className="divide-y divide-surface-2 rounded-2xl bg-surface px-4 shadow-1">
      {CATALOGOS.map((definicion) => <FilaCatalogo key={definicion.id} definicion={definicion} token={token} abrir={() => abrir(definicion.id)} />)}
    </ul>
  </section>
}

export function DetalleCatalogo({ id, token }: { id: string; token: string }) {
  const consulta = useDatos<ElementoCatalogo[]>(`/catalogos/${encodeURIComponent(id)}`, token)
  const titulo = CATALOGOS.find((definicion) => definicion.id === id)?.titulo ?? 'Catálogo'
  return <section aria-label={titulo} className="grid min-w-0 grid-cols-1 gap-4">
    <Estado consulta={consulta} vacio={consulta.datos?.length === 0 ? 'Esta lista no tiene elementos.' : undefined} />
    {!!consulta.datos?.length && <ul className="divide-y divide-surface-2 rounded-2xl bg-surface px-4 shadow-1">
      {consulta.datos.map((elemento, indice) => <li key={`${elemento.nombre}-${indice}`} className="grid min-h-14 content-center py-3">
        <span className="text-cuerpo font-semibold text-ink wrap-anywhere">{elemento.nombre}</span>
        {elemento.descripcion && <span className="text-ayuda text-muted wrap-anywhere">{elemento.descripcion}</span>}
      </li>)}
    </ul>}
  </section>
}
