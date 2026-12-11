/* Calendario operativo de CuidaRed en República Dominicana. © 2026 Equipo CuidaRed – INTEC. */
import { campo } from './controles'
const formatoFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit',
})
const formatoMomento = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function fechaDominicana(desplazamiento = 0) {
  const partes = Object.fromEntries(formatoFecha.formatToParts(new Date()).map(({ type, value }) => [type, value]))
  const fecha = new Date(`${partes.year}-${partes.month}-${partes.day}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + desplazamiento)
  return fecha.toISOString().slice(0, 10)
}

/** Instante actual en ISO 8601 UTC (la marca que usan las capturas). */
export const instanteActual = () => new Date().toISOString()

/** Fecha (`YYYY-MM-DD`) y hora (`HH:MM`) de República Dominicana de un instante (por defecto, ahora). */
export function momentoDominicano(instante: Date | string = new Date()) {
  const partes = Object.fromEntries(formatoMomento.formatToParts(new Date(instante)).map(({ type, value }) => [type, value]))
  return { fecha: `${partes.year}-${partes.month}-${partes.day}`, hora: `${partes.hour}:${partes.minute}` }
}

/**
 * Horas de realización que se envían con el registro de una visita (`hora_inicio` y `hora_fin`, `HH:MM`). Sin ellas el
 * servidor usa la hora en que llega la captura, que en una sincronización tardía no es la de la visita. Solo valen las
 * del día de la visita (el servidor las interpreta en esa fecha) y el fin nunca queda antes del inicio: si no, la
 * captura se rechazaría. `inicioServidor` es la hora de inicio que ya tiene la visita, cuando no hay una propia.
 */
export function horasRealizacion(fechaVisita: string, inicio: string | undefined, fin: string, inicioServidor?: string | null) {
  const comienzo = inicio ? momentoDominicano(inicio) : undefined
  const final = momentoDominicano(fin)
  const hora_inicio = comienzo?.fecha === fechaVisita ? comienzo.hora : undefined
  const minimo = hora_inicio ?? inicioServidor?.slice(0, 5)
  const hora_fin = final.fecha !== fechaVisita ? undefined : minimo && final.hora < minimo ? minimo : final.hora
  return { ...(hora_inicio && { hora_inicio }), ...(hora_fin && { hora_fin }) }
}

/*
 * Inicio real de las visitas iniciadas sin confirmación del servidor. Iniciar no admite datos ({}) y, al sincronizar,
 * el servidor anota su propia hora; por eso el dispositivo recuerda el momento del toque hasta registrar la visita.
 * Solo guarda identificadores y la hora (nada clínico) y descarta lo que tenga más de tres días.
 */
const CLAVE_INICIOS = 'cuidared:inicios-visita'
const VIGENCIA_INICIO_MS = 3 * 24 * 60 * 60 * 1000
const claveInicio = (usuarioId: string, visitaId: string) => `${usuarioId}/${visitaId}`

function leerInicios(): Record<string, string> {
  try {
    const valor: unknown = JSON.parse(window.localStorage.getItem(CLAVE_INICIOS) ?? '{}')
    return valor && typeof valor === 'object' ? Object.fromEntries(Object.entries(valor).filter(([, hora]) => typeof hora === 'string')) : {}
  } catch {
    return {}
  }
}

function guardarInicios(inicios: Record<string, string>) {
  try {
    if (Object.keys(inicios).length) window.localStorage.setItem(CLAVE_INICIOS, JSON.stringify(inicios))
    else window.localStorage.removeItem(CLAVE_INICIOS)
  } catch {
    // Sin almacenamiento local, el registro usa la hora de la captura de inicio que siga en la cola.
  }
}

export function recordarInicio(usuarioId: string, visitaId: string, instante: string) {
  const limite = Date.now() - VIGENCIA_INICIO_MS
  const vigentes = Object.entries(leerInicios()).filter(([, hora]) => Date.parse(hora) > limite)
  guardarInicios({ ...Object.fromEntries(vigentes), [claveInicio(usuarioId, visitaId)]: instante })
}

export const inicioRecordado = (usuarioId: string, visitaId: string): string | undefined => leerInicios()[claveInicio(usuarioId, visitaId)]

export function olvidarInicio(usuarioId: string, visitaId: string) {
  const inicios = leerInicios()
  if (!(claveInicio(usuarioId, visitaId) in inicios)) return
  delete inicios[claveInicio(usuarioId, visitaId)]
  guardarInicios(inicios)
}

export function leerVentana(datos: FormData) {
  const hora = campo(datos, 'hora')
  const hora_fin_programada = campo(datos, 'hora_fin_programada')
  if (!hora || hora_fin_programada <= hora) throw new Error('La hora de fin debe ser posterior a la de inicio, en el mismo día.')
  return { fecha: campo(datos, 'fecha'), hora, hora_fin_programada }
}
