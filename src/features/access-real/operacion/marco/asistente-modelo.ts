/* Contrato público del asistente de solo consulta. © 2026 Equipo CuidaRed – INTEC. */
import type { CuentaMe } from '../../client'
export interface ContextoAsistente { cuenta: CuentaMe; token: string }
export interface SugerenciaAsistente { tema: string; pregunta: string }
export interface EnlaceAsistente { modulo: string; registro?: string }
export interface TarjetaAsistente { titulo: string; subtitulo?: string; estado?: string; fecha?: string; hora?: string; enlace: EnlaceAsistente; adulto_id?: string; cuidador_id?: string; destacada?: boolean; prioridad?: string }
export interface ContextoConsultaAsistente {
  alcance: string; tema: 'alertas' | 'cuidados'; estado: string; periodo: string; por_cuidador: boolean
  desde?: string; hasta?: string; adulto_id?: string; cuidador_id?: string
}
export interface RespuestaAsistente {
  respuesta: string; tema: string; origen: 'directo' | 'gemini'; generado_en: string; modo: 'privado'
  tarjetas: TarjetaAsistente[]; enlaces: EnlaceAsistente[]; nota?: string; total?: number; sugerencias: SugerenciaAsistente[]
  requiere_adulto?: boolean; pagina_adultos?: { actual: number; total: number }; adulto_actual?: { id: string; nombre: string } | null
  contexto?: ContextoConsultaAsistente; requiere_cuidador?: boolean; pagina_cuidadores?: { actual: number; total: number }
  total_exacto?: boolean; sin_fecha?: number
  resumen_cuidados?: { programados: number; completados: number; pendientes: number; vencidos: number; omitidos: number; cancelados: number }
}
// El servidor vuelve a interpretar y autorizar el contexto. La PWA solo evita arrastrar una persona a una pregunta nueva.
export const esContinuacionAsistente = (mensaje: string) => /^[¿?\s]*(y\b|and\b|what about\b)/i.test(mensaje) || /\b(esa persona|ese cuidador|esa cuidadora|same (person|caregiver))\b/i.test(mensaje)
export interface ConfigAsistente { sugerencias: SugerenciaAsistente[]; modo: 'privado'; gemini_configurado: boolean }

const PERMISOS: Record<string, string> = { alertas: 'alertas:ver', agenda: 'agenda:ver', visitas: 'visitas:ver', envejecientes: 'adultos:ver', necesidades: 'necesidades:ver', resumen: 'resumen:ver', conexion: 'sync:usar' }
export function destinoAsistente(e: EnlaceAsistente, raiz: string, cuenta: CuentaMe) {
  if (!Object.hasOwn(PERMISOS, e.modulo) && e.modulo !== 'aprende') return undefined
  if (PERMISOS[e.modulo] && !cuenta.permisos.includes(PERMISOS[e.modulo])) return undefined
  if ((e.modulo === 'visitas' || e.modulo === 'resumen') && cuenta.tipo !== 'organizacion') return undefined
  const parametros: Record<string, string> = { alertas: 'alerta', agenda: 'tarea', visitas: 'visita', envejecientes: 'adulto' }
  const idValido = e.registro && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(e.registro)
  return `${raiz}/${e.modulo}${idValido && parametros[e.modulo] ? '?' + parametros[e.modulo] + '=' + encodeURIComponent(e.registro!) : ''}`
}
export const NOMBRES_MODULOS: Record<string, string> = { alertas: 'Abrir Alertas', agenda: 'Abrir Agenda', visitas: 'Abrir Visitas', envejecientes: 'Abrir expediente', necesidades: 'Abrir Necesidades', resumen: 'Abrir Resumen', conexion: 'Ver conexión y sincronización', aprende: 'Aprende a usar CuidaRed' }
export const NOMBRES_DETALLES: Record<string, string> = { alertas: 'Ver alerta', agenda: 'Ver tarea', visitas: 'Ver visita', envejecientes: 'Abrir expediente' }
