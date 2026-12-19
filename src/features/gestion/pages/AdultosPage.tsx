import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * AdultosPage.tsx — Listado de perfiles de adultos mayores (CU-04 · RF-01): búsqueda (nombre, cédula, sector,
 * municipio), filtros de riesgo, municipio (Municipio_Cod), sector (zona) y estado (Env_Estado), e indicadores
 * de frecuencia de visitas (días desde la última visita REALIZADA, umbral configurable y «Atención inicial
 * pendiente», RF-05 · CU-06), alertas abiertas (RF-04), necesidades pendientes y personal asignado (Vinculo).
 * Módulo: gestión (administrador y coordinador).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bell, HandHelping, Plus, UserX } from '@/components/icons'
import { Badge, ButtonLink, Datum, EmptyState, IconTile, LinkCard, RiesgoBadge, SearchInput } from '@/components/ui'
import { useUser } from '@/domain/auth'
import { adultosVisibles, puede } from '@/domain/permisos'
import { nombreMunicipio, asignadosDe } from '@/domain/relaciones'
import { useDB } from '@/domain/store'
import type { Riesgo } from '@/domain/types'
import { Page, useShell } from '@/layouts/AppShell'
import { cn } from '@/lib/cn'
import { FilaFiltros, FilterChip } from '../components/FilterChip'
import { IndicadorFrecuencia } from '../components/IndicadorFrecuencia'
import { necesidadAbierta, nombreAdulto, norm, plural } from '../lib/formato'
import { enUbicacion, municipiosEnUso, sectoresEnUso } from '../lib/ubicacion'

type EstadoFiltro = 'activo' | 'inactivo' | 'todos'

export default function AdultosPage() {
  const { base } = useShell()
  const user = useUser()
  const location = useLocation()
  const resaltar = (location.state as { resaltar?: string } | null)?.resaltar
  const todos = useDB((s) => s.adultos)
  const alertas = useDB((s) => s.alertas)
  const necesidades = useDB((s) => s.necesidades)
  const vinculos = useDB((s) => s.vinculos)
  const catalogos = useDB((s) => s.catalogos)
  const [q, setQ] = useState('')
  const [riesgo, setRiesgo] = useState<'' | Riesgo>('')
  const [municipio, setMunicipio] = useState('')
  const [sector, setSector] = useState('')
  const [estado, setEstado] = useState<EstadoFiltro>('activo')
  const puedeCrear = puede(user, 'adultos:crear')

  const visibles = useMemo(() => adultosVisibles(user, todos), [user, todos])
  const municipios = useMemo(() => municipiosEnUso(catalogos, visibles), [catalogos, visibles])
  const sectores = useMemo(() => sectoresEnUso(visibles, municipio || undefined), [visibles, municipio])

  const indicadores = useMemo(() => {
    const m = new Map<string, { alertas: number; necesidades: number; asignados: number }>()
    for (const a of visibles) {
      m.set(a.id, {
        alertas: alertas.filter((al) => al.adultoId === a.id && al.estado !== 'atendida').length,
        necesidades: necesidades.filter((n) => n.adultoId === a.id && necesidadAbierta(n.estado)).length,
        asignados: asignadosDe(vinculos, a.id).length,
      })
    }
    return m
  }, [visibles, alertas, necesidades, vinculos])

  const lista = useMemo(() => {
    const t = norm(q)
    return visibles
      .filter((a) => (estado === 'todos' ? true : a.estado === estado))
      .filter((a) => !riesgo || a.riesgo === riesgo)
      .filter((a) => enUbicacion(a, municipio, sector))
      .filter((a) => !t || norm(`${nombreAdulto(a)} ${a.cedula} ${a.zona} ${nombreMunicipio(catalogos, a.municipioCod)}`).includes(t))
      .sort((x, y) => nombreAdulto(x).localeCompare(nombreAdulto(y), 'es'))
  }, [visibles, q, riesgo, municipio, sector, estado, catalogos])

  // Perfil recién registrado (CU-02 paso 6): se lleva a la vista.
  useEffect(() => {
    if (!resaltar) return
    requestAnimationFrame(() => document.getElementById(`adulto-${resaltar}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }, [resaltar])

  const hayFiltros = q !== '' || riesgo !== '' || municipio !== '' || sector !== '' || estado !== 'activo'
  const limpiar = () => {
    setQ('')
    setRiesgo('')
    setMunicipio('')
    setSector('')
    setEstado('activo')
  }

  const botonLimpiar = (
    <button type="button" className="min-h-12 px-2 font-semibold text-navy underline underline-offset-2" onClick={limpiar}><Texto>{"Limpiar filtros"}</Texto></button>
  )

  return (
    <Page title={tr("Adultos Mayores")} wide>
      <div className="flex items-center gap-4">
        <SearchInput className="flex-1 max-w-[560px]" placeholder={tr("Nombre, cédula, sector o municipio")} aria-label={tr("Buscar adultos")} value={q} onChange={(e) => setQ(e.target.value)} />
        {puedeCrear && (
          <div className="hidden md:block">
            <ButtonLink to={`${base}/adultos/nuevo`} icon={<Plus size={20} aria-hidden />}><Texto>{"Nuevo perfil"}</Texto></ButtonLink>
          </div>
        )}
      </div>

      <FilaFiltros>
        <FilterChip
          etiqueta={tr("Riesgo")}
          value={riesgo}
          onChange={setRiesgo}
          opciones={[
            { value: '', label: 'Todos' },
            { value: 'alto', label: 'Alto' },
            { value: 'medio', label: 'Medio' },
            { value: 'bajo', label: 'Bajo' },
          ]}
        />
        <FilterChip
          etiqueta={tr("Municipio")}
          value={municipio}
          onChange={(m) => {
            setMunicipio(m)
            setSector('')
          }}
          opciones={[{ value: '', label: 'Todos' }, ...municipios]}
        />
        <FilterChip etiqueta={tr("Sector")} value={sector} onChange={setSector} opciones={[{ value: '', label: 'Todos' }, ...sectores.map((z) => ({ value: z, label: z }))]} />
        <FilterChip
          etiqueta={tr("Estado")}
          value={estado}
          neutro="activo"
          onChange={setEstado}
          opciones={[
            { value: 'activo', label: 'Activos' },
            { value: 'inactivo', label: 'Inactivos' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
      </FilaFiltros>

      <p className="flex flex-wrap items-center gap-x-1 text-sm text-ink-2 -my-2" aria-live="polite">
        {tr(plural(lista.length, 'adulto mayor', 'adultos mayores'))}
        {hayFiltros && <> · {tr(botonLimpiar)}</>}
      </p>

      {lista.length === 0 ? (
        <EmptyState
          title={tr("Sin resultados")}
          text={visibles.length === 0 ? 'Aún no hay adultos mayores registrados.' : 'Ningún adulto coincide con la búsqueda o los filtros.'}
          action={visibles.length === 0 && puedeCrear ? <ButtonLink to={`${base}/adultos/nuevo`}><Texto>{"Registrar adulto mayor"}</Texto></ButtonLink> : botonLimpiar}
        />
      ) : (
        <ul className="grid-auto" aria-label={tr("Adultos mayores")}>
          {lista.map((a) => {
            const ind = indicadores.get(a.id)
            return (
              <li key={a.id} id={`adulto-${a.id}`} className={cn('rounded-sm', a.id === resaltar && 'ring-4 ring-blue ring-offset-2 ring-offset-bg animate-pop')}>
                <LinkCard to={`${base}/adultos/${a.id}`} footer="Ver perfil">
                  <div className="flex items-center gap-3">
                    <IconTile size={48} />
                    <div className="flex flex-col flex-1 min-w-0">
                      <h2 className="text-xl font-semibold text-ink wrap-anywhere">{tr(nombreAdulto(a))}</h2>
                      <span className="text-sm text-muted">{a.cedula}</span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {a.id === resaltar && <Badge tone="info"><Texto>{"Nuevo"}</Texto></Badge>}
                      {a.estado === 'inactivo' && <Badge tone="neutral"><Texto>{"Inactivo"}</Texto></Badge>}
                      <RiesgoBadge riesgo={a.riesgo} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <Datum label={tr("Sector")} value={a.zona || '—'} />
                    <Datum label={tr("Municipio")} value={nombreMunicipio(catalogos, a.municipioCod) || '—'} />
                  </div>
                  {ind && a.estado === 'activo' && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 pt-3 border-t border-line-soft text-sm">
                      <IndicadorFrecuencia adulto={a} variante="compacto" />
                      {ind.alertas > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-danger font-semibold">
                          <Bell size={16} aria-hidden />
                          {tr(plural(ind.alertas, 'alerta abierta', 'alertas abiertas'))}
                        </span>
                      )}
                      {ind.asignados === 0 && (
                        <span className="inline-flex items-center gap-1.5 text-warning-700 font-semibold">
                          <UserX size={16} aria-hidden /><Texto>{"Sin personal asignado"}</Texto></span>
                      )}
                      {ind.necesidades > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-warning-700 font-semibold">
                          <HandHelping size={16} aria-hidden />
                          {tr(plural(ind.necesidades, 'necesidad', 'necesidades'))}
                        </span>
                      )}
                    </div>
                  )}
                </LinkCard>
              </li>
            )
          })}
        </ul>
      )}

      {puedeCrear && (
        <div className="md:hidden">
          <ButtonLink to={`${base}/adultos/nuevo`} fullWidth icon={<Plus size={20} aria-hidden />}><Texto>{"Nuevo perfil"}</Texto></ButtonLink>
        </div>
      )}
    </Page>
  )
}
