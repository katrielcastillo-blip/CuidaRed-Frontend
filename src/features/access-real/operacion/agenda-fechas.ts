/*
 * Fechas y horas de la agenda conectada con el estilo del diseño («jueves 26 de noviembre», «8:00 a. m.»), siempre en hora
 * de República Dominicana (la fecha de negocio del servidor).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { fechaCorta } from '@/domain/dates'
import { sumarDias } from '@/features/agenda/lib/fechas'
import { fechaDominicana, momentoDominicano } from './visitas-fechas'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const partes = (iso: string) => {
  const [anio = 0, mes = 1, dia = 1] = iso.slice(0, 10).split('-').map(Number)
  return { anio, mes, dia, semana: new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() }
}
const mayuscula = (texto: string) => texto.replace(/^./, (letra) => letra.toUpperCase())

/** Día de la semana ISO (1 = lunes … 7 = domingo). */
export const diaIsoDe = (iso: string) => partes(iso).semana || 7
/** Lunes de la semana de una fecha. */
export const lunesDe = (iso: string) => sumarDias(iso, 1 - diaIsoDe(iso))
export const diaDelMes = (iso: string) => partes(iso).dia
export const nombreDia = (iso: string) => DIAS[partes(iso).semana]!
/** `2026-11-26` → «Noviembre 2026». */
export const mesYAnio = (iso: string) => `${mayuscula(MESES[partes(iso).mes - 1]!)} ${partes(iso).anio}`
/** `2026-11-26` → «jueves 26 de noviembre» (con el año si no es el actual). */
export function fechaConDia(iso: string) {
  const { anio, mes, dia, semana } = partes(iso)
  return `${DIAS[semana]} ${dia} de ${MESES[mes - 1]}${anio === partes(fechaDominicana()).anio ? '' : ` de ${anio}`}`
}
/** `2026-12-24` → «24 de diciembre». */
export function diaYMes(iso: string) {
  const { anio, mes, dia } = partes(iso)
  return `${dia} de ${MESES[mes - 1]}${anio === partes(fechaDominicana()).anio ? '' : ` de ${anio}`}`
}

/** «Hoy» · «Mañana» · «Ayer» o el día con su fecha, con inicial mayúscula. */
export function etiquetaDia(iso: string) {
  if (iso === fechaDominicana()) return 'Hoy'
  if (iso === fechaDominicana(1)) return 'Mañana'
  if (iso === fechaDominicana(-1)) return 'Ayer'
  return mayuscula(fechaConDia(iso))
}

/** «Hoy · jueves 26 de noviembre» o «Jueves 27 de noviembre»: el día para encabezar una lista. */
export function etiquetaDiaCompleta(iso: string) {
  const etiqueta = etiquetaDia(iso)
  return ['Hoy', 'Mañana', 'Ayer'].includes(etiqueta) ? `${etiqueta} · ${fechaConDia(iso)}` : etiqueta
}

/** `08:00` o `08:00:00` → partes de la hora de 12 h: `{ hora: '8:00', meridiano: 'a. m.' }`. */
export function partesHora(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return { hora: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, meridiano: h >= 12 ? 'p.\u00a0m.' : 'a.\u00a0m.' }
}
/** `14:00` → «2:00 p. m.». */
export const hora12 = (hhmm: string) => {
  const { hora, meridiano } = partesHora(hhmm)
  return `${hora} ${meridiano}`
}

/** «Hoy, 8:12 a. m.» · «Ayer, 10:05 a. m.» · «24/11/2026, 8:12 a. m.» de un instante UTC. */
export function momentoEvidencia(instante: string) {
  const { fecha, hora } = momentoDominicano(instante)
  const dia = fecha === fechaDominicana() ? 'Hoy' : fecha === fechaDominicana(-1) ? 'Ayer' : fechaCorta(fecha)
  return `${dia}, ${hora12(hora)}`
}

/** Días de calendario entre dos fechas AAAA-MM-DD (positivo si `hasta` es posterior). */
export const diasEntre = (desde: string, hasta: string) => {
  const a = partes(desde)
  const b = partes(hasta)
  return Math.round((Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / 86_400_000)
}

/** «Atrasada desde ayer» · «Atrasada hace 3 días» (una tarea abierta de un día anterior). */
export function textoAtraso(fecha: string) {
  const dias = diasEntre(fecha, fechaDominicana())
  return dias <= 1 ? 'Atrasada desde ayer' : `Atrasada hace ${dias} días`
}
