import { formatoNumero } from '@/i18n/formatos'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * conexion.tsx — Pantalla «Conexión y sincronización» (Figma 08 y 11): estado de la red, lo guardado solo en este teléfono
 * y el espacio usado. La cola (cola-operaciones.ts) envía sola al volver la conexión y cada 30 s; aquí se puede forzar el
 * envío y reintentar o descartar las capturas rechazadas. También lista lo guardado para otras cuentas (p. ej. una a la
 * que se perdió el acceso), que solo se puede descartar desde aquí.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Aviso,Badge,Button,Icono,type NombreIcono } from '@/components/ui'
import { fechaHora } from '@/domain/dates'
import { cn } from '@/lib/cn'
import { useEffect,useState,type ReactNode } from 'react'
import { motivoRechazo,type ColaOperaciones } from '../cola-operaciones'

type Captura = ColaOperaciones['capturas'][number]
type Entidad = Captura['operacion']['entidad']

const ENTIDADES: Entidad[] = ['visita', 'necesidad']
const ENTIDAD_TEXTO: Record<Entidad, string> = { visita: 'Visitas', necesidad: 'Necesidades' }
const ENTIDAD_VISUAL: Record<Entidad, { icono: NombreIcono; tono: string }> = {
  visita: { icono: 'calendar_month', tono: 'bg-teal-100 text-teal' },
  necesidad: { icono: 'volunteer_activism', tono: 'bg-warning-100 text-warning-700' },
}

/** Límite de datos que la app guarda en el teléfono (SRS §9.1.1 · RNF-5.2): la barra compara el uso contra este valor. */
const LIMITE_MB = 50
const MB = 1024 * 1024
const decimal = formatoNumero({ maximumFractionDigits: 1 })

function descripcion({ operacion }: Captura) {
  if (operacion.entidad === 'visita') return operacion.tipo === 'iniciar' ? 'Inicio de visita' : 'Visita'
  return operacion.tipo === 'registrar' ? 'Necesidad' : 'Cambio de estado de una necesidad'
}

const estimacionDisponible = () => typeof navigator !== 'undefined' && typeof navigator.storage?.estimate === 'function'

/** Uso de almacenamiento del origen (`navigator.storage.estimate()`), en MB. `null` mientras mide; `'no-disponible'` si el navegador no lo ofrece. */
function useEspacioUsado(refrescar: unknown): number | null | 'no-disponible' {
  // Sin la API (navegador antiguo o contexto no seguro) la pantalla lo dice en vez de quedarse midiendo.
  const [uso, setUso] = useState<number | null | 'no-disponible'>(() => (estimacionDisponible() ? null : 'no-disponible'))
  useEffect(() => {
    if (!estimacionDisponible()) return
    let vigente = true
    navigator.storage.estimate().then(
      (estimacion) => { if (vigente) setUso(estimacion.usage === undefined ? 'no-disponible' : estimacion.usage / MB) },
      () => { if (vigente) setUso('no-disponible') },
    )
    return () => { vigente = false }
  }, [refrescar])
  return uso
}

function Tarjeta({ icono, titulo, children, tono = 'normal' }: { icono: NombreIcono; titulo: string; children?: ReactNode; tono?: 'normal' | 'aviso' }) {
  return <div className="flex items-start gap-3 rounded-md border border-surface-2 bg-surface p-4 shadow-1">
    <span aria-hidden className={cn('grid size-12 flex-none place-items-center rounded-md', tono === 'aviso' ? 'bg-warning-100 text-warning-700' : 'bg-teal-100 text-teal')}><Icono nombre={icono} /></span>
    <div className="grid min-w-0 flex-1 gap-1">
      <h2 className="text-tarjeta text-ink">{tr(titulo)}</h2>
      {tr(children)}
    </div>
  </div>
}

function EspacioUsado({ uso }: { uso: number | null | 'no-disponible' }) {
  return <section aria-labelledby="espacio-titulo" className="grid gap-3">
    <h2 id="espacio-titulo" className="text-tarjeta text-ink"><Texto>{"Espacio usado en este teléfono"}</Texto></h2>
    {uso === 'no-disponible'
      ? <p role="status" className="rounded-md border border-surface-2 bg-surface p-4 text-ayuda text-ink-2"><Texto>{"Tu navegador no informa cuánto espacio usa CuidaRed."}</Texto></p>
      : <div className="grid gap-2 rounded-md border border-surface-2 bg-surface p-4 shadow-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-cuerpo text-ink"><Texto>{"Registros y fotos"}</Texto></span>
          <span className="text-cuerpo font-semibold text-ink">{tr(uso === null ? 'Midiendo…' : `${decimal.format(uso)} de ${LIMITE_MB} MB`)}</span>
        </div>
        <div role="progressbar" aria-label={tr("Espacio usado en este teléfono")} aria-valuemin={0} aria-valuemax={LIMITE_MB}
          aria-valuenow={uso === null ? undefined : Math.min(LIMITE_MB, Math.round(uso * 10) / 10)}
          aria-valuetext={uso === null ? 'Midiendo' : `${decimal.format(uso)} de ${LIMITE_MB} megabytes`}
          className="h-2 overflow-hidden rounded-pill bg-bg">
          <div className={cn('h-full rounded-pill', uso !== null && uso > LIMITE_MB * 0.9 ? 'bg-danger' : 'bg-teal')}
            style={{ width: `${uso === null ? 0 : Math.min(100, Math.max(2, (uso / LIMITE_MB) * 100))}%` }} />
        </div>
      </div>}
  </section>
}

function ListaCapturas({ capturas, etiqueta }: { capturas: Captura[]; etiqueta: string }) {
  return <ul aria-label={etiqueta} className="divide-y divide-surface-2 overflow-hidden rounded-md border border-surface-2 bg-surface shadow-1">
    {capturas.map((captura) => {
      const visual = captura.rechazada ? { icono: 'error' as const, tono: 'bg-danger-100 text-danger' } : ENTIDAD_VISUAL[captura.operacion.entidad]
      return <li key={captura.operacion.id_cliente} className="flex items-center gap-3 p-3">
        <span aria-hidden className={cn('grid size-11 flex-none place-items-center rounded-md', visual.tono)}><Icono nombre={visual.icono} /></span>
        <div className="grid min-w-0 flex-1">
          <p className="text-cuerpo font-semibold text-ink wrap-anywhere">{descripcion(captura)}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-ayuda text-muted">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className={cn('size-2 rounded-full', captura.rechazada ? 'bg-danger' : 'bg-warning')} />
              {captura.rechazada ? 'Rechazada por el servidor' : 'Pendiente de sincronización'}
            </span>
            <time dateTime={captura.operacion.actualizado_en}>{fechaHora(captura.operacion.actualizado_en)}</time>
          </p>
          {captura.rechazada && <p className="text-ayuda text-ink-2 wrap-anywhere">{motivoRechazo(captura.motivo)}</p>}
        </div>
        <Badge tone={captura.rechazada ? 'danger' : 'warning'}>{captura.rechazada ? 'Rechazada' : 'Pendiente'}</Badge>
      </li>
    })}
  </ul>
}

export function PantallaConexion({ cola, cuentaId, enLinea }: { cola: ColaOperaciones; cuentaId: string; enLinea: boolean }) {
  const propias = cola.capturas.filter((captura) => captura.cuentaId === cuentaId)
  const ajenas = cola.capturas.filter((captura) => captura.cuentaId !== cuentaId)
  const rechazadas = propias.filter((captura) => captura.rechazada)
  // «Sincronizar ahora» envía las pendientes de todas las cuentas de este teléfono.
  const pendientes = cola.capturas.filter((captura) => !captura.rechazada).length
  const uso = useEspacioUsado(cola.capturas.length)
  const mensajes = ENTIDADES.flatMap((entidad) => {
    const texto = cola.mensaje(cuentaId, entidad)
    return texto ? [{ entidad, texto }] : []
  })
  return <div className="grid gap-5">
    {enLinea
      ? <Tarjeta icono="cloud_done" titulo={tr("En línea")}>
        <p className="text-cuerpo text-ink-2">{tr(cola.capturas.length === 0 ? 'Todo está sincronizado. Tus cambios se envían automáticamente.' : 'Tus cambios se envían automáticamente.')}</p>
      </Tarjeta>
      : <Tarjeta icono="wifi" titulo={tr("Sin conexión")} tono="aviso">
        <p className="text-cuerpo text-ink-2"><Texto>{"Puedes seguir registrando visitas y necesidades: se guardan en este teléfono y se envían cuando vuelva Internet. La información mostrada puede no estar actualizada."}</Texto></p>
      </Tarjeta>}

    {cola.almacenamientoNoDisponible && <Aviso tipo="advertencia" role="status">
      {tr("No pudimos abrir el almacenamiento de este teléfono. Por ahora las visitas no se pueden guardar sin conexión; lo seguimos intentando.")}</Aviso>}

    {propias.length > 0 && <section aria-labelledby="pendientes-titulo" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pendientes-titulo" className="text-tarjeta text-ink"><Texto>{"Guardado solo en este teléfono · "}</Texto>{tr(propias.length)}</h2>
      </div>
      <ListaCapturas capturas={propias} etiqueta={tr("Capturas de esta cuenta")} />
    </section>}

    <div className="grid gap-3">
      <Button fullWidth icon={<Icono nombre="sync" tamano={20} />} disabled={!enLinea || pendientes === 0} onClick={() => { void cola.sincronizar() }}>{tr("Sincronizar ahora")}</Button>
      {cola.capturas.length > 0 && <p className="text-ayuda text-muted">{tr("Se enviará solo cuando vuelva la conexión. No borres los datos del navegador mientras haya registros pendientes.")}</p>}
      {mensajes.map(({ entidad, texto }) => <p key={entidad} role="status" className="rounded-md bg-blue-100 p-3 text-ayuda text-ink">
        <strong>{tr(ENTIDAD_TEXTO[entidad])}:</strong> {tr(texto)}
      </p>)}
    </div>

    {rechazadas.length > 0 && <section aria-labelledby="rechazadas-titulo" className="grid gap-3">
      <h2 id="rechazadas-titulo" className="text-tarjeta text-ink"><Texto>{"Capturas rechazadas"}</Texto></h2>
      <p className="text-ayuda text-ink-2"><Texto>{"El servidor no aceptó estas capturas. Puedes reintentarlas o descartarlas."}</Texto></p>
      {ENTIDADES.filter((entidad) => rechazadas.some((captura) => captura.operacion.entidad === entidad)).map((entidad) =>
        <div key={entidad} className="flex flex-wrap items-center gap-2">
          <span className="min-w-24 text-cuerpo font-semibold text-ink">{tr(ENTIDAD_TEXTO[entidad])}</span>
          <Button variant="outline" size="sm" disabled={!enLinea} onClick={() => { void cola.reintentar(cuentaId, entidad) }}><Texto>{"Reintentar "}</Texto>{tr(ENTIDAD_TEXTO[entidad].toLowerCase())}</Button>
          <Button variant="ghost" onClick={() => { void cola.quitarRechazadas(cuentaId, entidad) }}><Texto>{"Descartar"}</Texto></Button>
        </div>)}
    </section>}

    {ajenas.length > 0 && <section aria-labelledby="otras-cuentas-titulo" className="grid gap-3">
      <h2 id="otras-cuentas-titulo" className="text-tarjeta text-ink">{tr("De otras cuentas · ")}{ajenas.length}</h2>
      <p className="text-ayuda text-ink-2">{tr("Capturas guardadas en este teléfono para otras cuentas. Se envían solas; si ya no tienes acceso a esa cuenta, quedan rechazadas y puedes descartarlas aquí.")}</p>
      <ListaCapturas capturas={ajenas} etiqueta={tr("Capturas de otras cuentas")} />
      {ajenas.some((captura) => captura.rechazada) &&
        <Button variant="outline" onClick={() => { void cola.quitarRechazadasDeOtrasCuentas(cuentaId) }}>{tr("Descartar las rechazadas de otras cuentas")}</Button>}
    </section>}

    <EspacioUsado uso={uso} />
  </div>
}
