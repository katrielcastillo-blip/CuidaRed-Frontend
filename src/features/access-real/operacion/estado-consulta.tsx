import { tr } from '@/i18n/traducir';
/*
 * estado-consulta.tsx — Estado de una consulta de la fase 7 (cargando, sin conexión o fallo) con el motivo explicado: cuenta
 * sin acceso vigente, permiso o plan, servicio no disponible. A diferencia del estado genérico, no oculta la causa.
 * Módulo: access-real (ID07).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Aviso,Button } from '@/components/ui';
import { mensajeReporte } from './reportes-errores';

export function EstadoConsulta({ consulta }: { consulta: { datos?: unknown; error?: true; fallo?: unknown; sinConexion?: boolean; reintentar: () => void } }) {
  if (consulta.sinConexion && consulta.datos === undefined) {
    return <Aviso tipo="advertencia" icono="wifi_off" role="status">{tr("Sin conexión. Los datos se consultarán cuando vuelva Internet.")}</Aviso>
  }
  if (consulta.error && consulta.datos === undefined) {
    return <div className="flex flex-col items-start gap-3">
      <Aviso tipo="error" className="w-full">{mensajeReporte(consulta.fallo, 'consultar')}</Aviso>
      <Button variant="outline" size="sm" onClick={consulta.reintentar}>{tr("Reintentar")}</Button>
    </div>
  }
  if (consulta.datos === undefined) return <p role="status" className="py-2 text-ayuda text-muted">{tr("Consultando…")}</p>
  // Con datos anteriores, un refresco fallido no los oculta (ver `useConsulta`): solo se avisa que pueden estar desactualizados.
  if (consulta.error && !consulta.sinConexion) {
    return <div role="status" className="flex flex-wrap items-center gap-x-3">
      <p className="min-w-0 text-ayuda text-muted">{tr("No se pudo actualizar. Se muestran los últimos datos consultados.")}</p>
      <Button variant="ghost" size="sm" onClick={consulta.reintentar}>{tr("Reintentar")}</Button>
    </div>
  }
  return null
}
