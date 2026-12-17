/*
 * cola-operaciones.ts — Capturas persistentes de visitas y necesidades por usuario y cuenta.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { avisar as notificar } from '@/domain/avisos'
import { api, ApiError } from '../client'
import { eliminarCaptura, guardarCaptura, leerCapturas } from './capturas-visita-db'

type Entrada = { registro_id: string; datos: object } & (
  | { entidad: 'visita'; tipo: 'iniciar' | 'registrar'; base_actualizado_en: string }
  | { entidad: 'necesidad'; tipo: 'registrar'; base_actualizado_en?: never }
  | { entidad: 'necesidad'; tipo: 'cambiar_estado'; base_actualizado_en: string }
)
type Operacion = Entrada & { id_cliente: string; actualizado_en: string }
type Entidad = Entrada['entidad']

type Captura = { cuentaId: string; operacion: Operacion; rechazada?: true; motivo?: string }
type EstadoCola = {
  usuarioId?: string; capturas: Captura[]; enviando: boolean; cargadaVisitas: boolean; leyendo: boolean; falloLectura: boolean
  guardando: Set<string>
}
type Resultado = {
  id_cliente: string
  resultado: 'aplicada' | 'conflicto' | 'duplicada' | 'rechazada'
  resultado_original?: string
  gana?: 'local' | 'servidor'
  motivo?: string | null
}
const RESULTADOS = new Set(['aplicada', 'conflicto', 'duplicada', 'rechazada'])

/** Motivos de rechazo (sync.md) en palabras de quien captura. `SIN_ACCESO` es el rechazo de la cuenta entera (404/403). */
const MOTIVOS: Record<string, string> = {
  SIN_ACCESO: 'Ya no tienes acceso a esta cuenta o a su sincronización.',
  ACCOUNT_DISABLED: 'La cuenta está deshabilitada.',
  SUBSCRIPTION_INACTIVE: 'La cuenta no tiene una prueba o un plan vigente.',
  PLAN_LIMIT_REACHED: 'Se alcanzó el límite del plan de la cuenta.',
  RELOJ_INVALIDO: 'La fecha u hora de este teléfono estaba adelantada.',
  FORBIDDEN: 'No tienes permiso o ya no participas en este registro.',
  NOT_FOUND: 'El registro ya no existe o no está a tu alcance.',
  INVALID_INPUT: 'El servidor no aceptó los datos capturados.',
  INVALID_STATE: 'El registro no admite este cambio por ahora.',
  VISIT_CLOSED: 'La visita ya estaba cerrada.',
  NEED_CLOSED: 'La necesidad ya estaba cerrada.',
}
export const motivoRechazo = (motivo?: string) => (motivo && MOTIVOS[motivo]) || 'El servidor no aceptó esta captura.'

/** El servidor no respondió (sin red o tiempo agotado): la petición pudo haber llegado igual. */
export const esFalloDeConexion = (error: unknown) =>
  error instanceof ApiError && error.status === 0 && error.code === 'CONNECTION_UNAVAILABLE'

/**
 * Alta en línea que el servidor no confirmó. Puede que se haya guardado, así que se pide revisar antes de reintentar:
 * un segundo envío la duplicaría. `que` y `donde` completan el aviso («el registro…», «el listado…»).
 */
export async function altaSinDuplicar<T>(peticion: Promise<T>, que: string, donde: string): Promise<T> {
  try {
    return await peticion
  } catch (error) {
    if (esFalloDeConexion(error)) {
      throw new Error(`No se pudo confirmar ${que}. Puede que se haya guardado: revisa ${donde} antes de volver a intentarlo.`)
    }
    throw error
  }
}

/**
 * Error del lote que rechaza la cuenta entera y no se arregla solo: sin membresía activa (404), sin sync:usar u otro
 * 403 (FORBIDDEN, cuenta deshabilitada). La cuenta vencida (SUBSCRIPTION_INACTIVE), la sesión, la red y el 5xx se
 * reintentan solos.
 */
function rechazoDeCuenta(error: unknown) {
  if (!(error instanceof ApiError)) return undefined
  if (error.code === 'ACCOUNT_DISABLED') return 'ACCOUNT_DISABLED'
  if (error.status === 404 || (error.status === 403 && error.code !== 'SUBSCRIPTION_INACTIVE')) return 'SIN_ACCESO'
  return undefined
}

const claveAviso = (cuentaId: string, entidad: Entidad) => `${cuentaId}/${entidad}`
const claveOperacion = (cuentaId: string, operacion: Entrada) => `${cuentaId}/${operacion.entidad}/${operacion.registro_id}/${operacion.tipo}`

async function guardarPersistida(usuarioId: string, captura: Captura) {
  await guardarCaptura(usuarioId, captura)
}

async function eliminarPersistida(usuarioId: string, captura: Captura) {
  await eliminarCaptura(usuarioId, captura.operacion.id_cliente)
}

export function useColaOperaciones(usuarioId: string | undefined, token: string | undefined) {
  const estado = useRef<EstadoCola>({ capturas: [], enviando: false, cargadaVisitas: false, leyendo: false, falloLectura: false, guardando: new Set() })
  const [vista, setVista] = useState<{ usuarioId?: string; capturas: Captura[]; avisos: Record<string, string>; revision: number; sinAlmacen: boolean }>({ capturas: [], avisos: {}, revision: 0, sinAlmacen: false })
  const publicar = useCallback((actual: typeof estado.current, avisos: Record<string, string> = {}) => {
    if (actual !== estado.current) return
    setVista((anterior) => ({
      usuarioId: actual.usuarioId, capturas: [...actual.capturas], revision: anterior.revision + 1,
      avisos: { ...(anterior.usuarioId === actual.usuarioId ? anterior.avisos : {}), ...avisos },
      sinAlmacen: actual.falloLectura && !actual.cargadaVisitas,
    }))
  }, [])
  const enviar = useCallback(async (soloCuenta?: string, soloEntidad?: Entidad) => {
    const actual = estado.current
    if (!token || !usuarioId || actual.usuarioId !== usuarioId || actual.enviando || !navigator.onLine) return
    const disponibles = actual.capturas.filter((c) => !c.rechazada && (!soloCuenta || c.cuentaId === soloCuenta)
      && (!soloEntidad || c.operacion.entidad === soloEntidad))
    if (!disponibles.length) return
    actual.enviando = true
    let huboConflictos = false
    const mensajes = new Map<string, Set<string>>()
    const avisar = (cuentaId: string, entidad: Entidad, mensaje: string) => {
      const clave = claveAviso(cuentaId, entidad)
      const previos = mensajes.get(clave) ?? new Set<string>()
      previos.add(mensaje)
      mensajes.set(clave, previos)
    }
    try {
      for (const cuentaId of new Set(disponibles.map((c) => c.cuentaId))) {
        if (actual !== estado.current) return
        const lote = disponibles.filter((c) => c.cuentaId === cuentaId).slice(0, 25)
        try {
          const { resultados } = await api<{ resultados: Resultado[] }>(
            `/cuentas/${encodeURIComponent(cuentaId)}/sync`, token, 'POST',
            { operaciones: lote.map((c) => c.operacion) },
          )
          if (!Array.isArray(resultados) || resultados.some((r) => !r || !RESULTADOS.has(r.resultado))) {
            throw new Error('Confirmación inválida')
          }
          huboConflictos ||= resultados.some((resultado) => resultado.resultado === 'conflicto')
          const porId = new Map(resultados.map((r) => [r.id_cliente, r]))
          if (resultados.length !== lote.length || porId.size !== lote.length || lote.some((c) => !porId.has(c.operacion.id_cliente))) {
            throw new Error('Confirmación incompleta')
          }
          await Promise.all(lote.map((c) => {
            const r = porId.get(c.operacion.id_cliente)
            if (r?.motivo === 'VISIT_EVIDENCE_PENDING' && c.operacion.entidad === 'visita') return
            return r?.resultado === 'rechazada'
              ? guardarPersistida(usuarioId, { ...c, rechazada: true, motivo: r.motivo ?? undefined })
              : eliminarPersistida(usuarioId, c)
          }))
          actual.capturas = actual.capturas.flatMap((c) => {
            const resultado = porId.get(c.operacion.id_cliente)
            if (!resultado) return [c]
            const { entidad } = c.operacion
            if (entidad === 'visita' && resultado.motivo === 'VISIT_EVIDENCE_PENDING') {
              avisar(cuentaId, entidad, 'Una captura espera la revisión de sus evidencias. Se enviará después de la validación.')
              return [c]
            }
            if (resultado.resultado === 'rechazada') {
              avisar(cuentaId, entidad, 'Hay capturas rechazadas que puedes reintentar o descartar.')
              if (resultado.motivo === 'PLAN_LIMIT_REACHED') avisar(cuentaId, entidad, 'Se alcanzó el límite del plan de la cuenta.')
              if (resultado.motivo === 'RELOJ_INVALIDO') {
                avisar(cuentaId, entidad, 'La fecha u hora de este teléfono está adelantada: corrígela y vuelve a intentar.')
              }
              return [{ ...c, rechazada: true as const, motivo: resultado.motivo ?? undefined }]
            }
            if (resultado.resultado === 'conflicto' || resultado.resultado_original === 'conflicto') {
              if (resultado.gana === 'servidor') avisar(cuentaId, entidad, `El servidor conservó su versión de una ${entidad}.`)
              if (resultado.gana === 'local') avisar(cuentaId, entidad, `Tu captura prevaleció en un conflicto de ${entidad}.`)
            }
            if (!mensajes.has(claveAviso(cuentaId, entidad))) mensajes.set(claveAviso(cuentaId, entidad), new Set())
            return []
          })
        } catch (error) {
          // Si la cuenta rechaza el lote de forma definitiva, todas sus capturas quedan rechazadas (no se reintentan
          // cada 30 s) y se pueden descartar, también desde otra cuenta en «Conexión y sincronización».
          const motivo = rechazoDeCuenta(error)
          const afectadas = motivo ? actual.capturas.filter((c) => c.cuentaId === cuentaId && !c.rechazada) : lote
          if (motivo) {
            const ids = new Set(afectadas.map((c) => c.operacion.id_cliente))
            await Promise.all(afectadas.map((c) => guardarPersistida(usuarioId, { ...c, rechazada: true, motivo })))
            actual.capturas = actual.capturas.map((c) => ids.has(c.operacion.id_cliente) ? { ...c, rechazada: true, motivo } : c)
          }
          for (const entidad of new Set(afectadas.map((c) => c.operacion.entidad))) {
            avisar(cuentaId, entidad, motivo === 'ACCOUNT_DISABLED'
              ? 'La cuenta está deshabilitada. Las capturas del lote fueron rechazadas al sincronizar.'
              : motivo
                ? 'Ya no tienes acceso a esta cuenta o a su sincronización. Las capturas fueron rechazadas: puedes descartarlas.'
                : 'Quedan capturas pendientes. Revisa el acceso a la cuenta o la conexión.')
          }
        }
      }
      publicar(actual, Object.fromEntries([...mensajes].map(([clave, avisos]) => [
        clave, [...avisos].join(' ') || 'Capturas sincronizadas.',
      ])))
      const confirmadas = disponibles.filter((captura) => !actual.capturas.some((pendiente) => pendiente.operacion.id_cliente === captura.operacion.id_cliente)).length
      const rechazadas = disponibles.filter((captura) => actual.capturas.some((pendiente) => pendiente.operacion.id_cliente === captura.operacion.id_cliente && pendiente.rechazada)).length
      if (confirmadas) notificar(huboConflictos ? 'Sincronización completada con diferencias de versión. Revisa el detalle de las capturas.' : `${confirmadas} captura(s) sincronizada(s).`, huboConflictos ? 'warning' : 'ok')
      if (rechazadas) notificar('Hay capturas rechazadas. Revisa el motivo antes de reintentar o descartar.', 'warning')
    } catch {
      for (const { cuentaId, operacion } of disponibles) {
        avisar(cuentaId, operacion.entidad, 'No pudimos actualizar las capturas de este dispositivo. Se reintentará la sincronización.')
      }
      publicar(actual, Object.fromEntries([...mensajes].map(([clave, avisos]) => [clave, [...avisos].join(' ')])))
    } finally {
      actual.enviando = false
    }
  }, [token, usuarioId, publicar])

  // Lee las capturas de visitas guardadas en IndexedDB. Si falla, la captura de visitas sin conexión queda en pausa y se
  // vuelve a leer al recuperar la conexión o el foco y cada 30 s (ver abajo), con un aviso mientras tanto.
  const cargarVisitas = useCallback((actual: EstadoCola) => {
    const id = actual.usuarioId
    if (!id || actual.cargadaVisitas || actual.leyendo || actual !== estado.current) return
    actual.leyendo = true
    void leerCapturas(id).then((capturas) => {
      actual.leyendo = false
      if (estado.current !== actual) return
      actual.capturas.push(...capturas.sort((a, b) => a.operacion.actualizado_en.localeCompare(b.operacion.actualizado_en)
        || a.operacion.tipo.localeCompare(b.operacion.tipo)))
      actual.cargadaVisitas = true
      actual.falloLectura = false
      publicar(actual)
      void enviar()
    }, () => {
      actual.leyendo = false
      if (estado.current !== actual) return
      actual.falloLectura = true
      publicar(actual)
    })
  }, [publicar, enviar])

  useEffect(() => {
    if (estado.current.usuarioId === usuarioId) return
    const actual: EstadoCola = { usuarioId, capturas: [], enviando: false, cargadaVisitas: false, leyendo: false, falloLectura: false, guardando: new Set() }
    estado.current = actual
    cargarVisitas(actual)
  }, [usuarioId, cargarVisitas])

  useEffect(() => {
    const reanudar = () => { cargarVisitas(estado.current); void enviar() }
    const releer = () => cargarVisitas(estado.current)
    window.addEventListener('online', reanudar)
    window.addEventListener('focus', releer)
    const timer = window.setInterval(reanudar, 30_000)
    reanudar()
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', reanudar)
      window.removeEventListener('focus', releer)
    }
  }, [enviar, cargarVisitas])

  /** `aviso` reemplaza el mensaje de «captura guardada» (p. ej. cuando el envío en línea no se pudo confirmar). */
  const agregar = async (cuentaId: string, entrada: Entrada, aviso?: string) => {
    const actual = estado.current
    if (!usuarioId || actual.usuarioId !== usuarioId) throw new Error('Vuelve a iniciar sesión.')
    if (!actual.cargadaVisitas) throw new Error('El almacenamiento de capturas todavía no está disponible.')
    const clave = claveOperacion(cuentaId, entrada)
    if (actual.guardando.has(clave) || actual.capturas.some((c) => claveOperacion(c.cuentaId, c.operacion) === clave)) {
      throw new Error('Esta acción ya está pendiente de sincronización.')
    }
    const captura: Captura = { cuentaId, operacion: {
      ...entrada, id_cliente: crypto.randomUUID(), actualizado_en: new Date().toISOString(),
    } }
    actual.guardando.add(clave)
    try {
      await guardarPersistida(usuarioId, captura)
    } catch {
      throw new Error('No pudimos guardar en este dispositivo. Conserva el formulario abierto y vuelve a intentar.')
    } finally {
      actual.guardando.delete(clave)
    }
    actual.capturas.push(captura)
    notificar('Captura guardada en este dispositivo. Pendiente de sincronizar.', 'info')
    publicar(actual, { [claveAviso(cuentaId, entrada.entidad)]: aviso ?? 'Captura guardada en este dispositivo y pendiente de sincronización.' })
    void enviar()
  }

  const reintentar = async (cuentaId: string, entidad: Entidad) => {
    const actual = estado.current
    if (!usuarioId || actual.usuarioId !== usuarioId || actual.enviando) return
    const clave = claveAviso(cuentaId, entidad)
    // Un rechazo por reloj adelantado se reintenta con la marca de ahora: reenviar la marca futura nunca pasaría. La
    // versión base es la que el servidor tenía al capturar (no la escribe el dispositivo), así que se conserva.
    const ahora = new Date().toISOString()
    const reanudadas = actual.capturas.filter((c) => c.rechazada && c.cuentaId === cuentaId && c.operacion.entidad === entidad)
      .map((c) => ({ cuentaId, operacion: c.motivo === 'RELOJ_INVALIDO' ? { ...c.operacion, actualizado_en: ahora } : c.operacion }))
    actual.enviando = true
    try {
      await Promise.all(reanudadas.map((c) => guardarPersistida(usuarioId, c)))
      const porId = new Map(reanudadas.map((c) => [c.operacion.id_cliente, c]))
      actual.capturas = actual.capturas.map((c) => porId.get(c.operacion.id_cliente) ?? c)
    } catch {
      publicar(actual, { [clave]: 'No pudimos actualizar las capturas. Vuelve a intentar.' })
      return
    } finally {
      actual.enviando = false
    }
    void enviar(cuentaId, entidad)
  }
  const quitar = async (descartar: (c: Captura) => boolean) => {
    const actual = estado.current
    if (!usuarioId || actual.usuarioId !== usuarioId || actual.enviando) return
    const descartadas = actual.capturas.filter((c) => c.rechazada && descartar(c))
    const claves = new Set(descartadas.map((c) => claveAviso(c.cuentaId, c.operacion.entidad)))
    const avisar = (mensaje: string) => Object.fromEntries([...claves].map((clave) => [clave, mensaje]))
    actual.enviando = true
    try {
      await Promise.all(descartadas.map((c) => eliminarPersistida(usuarioId, c)))
      const ids = new Set(descartadas.map((c) => c.operacion.id_cliente))
      actual.capturas = actual.capturas.filter((c) => !ids.has(c.operacion.id_cliente))
      publicar(actual, avisar('Se descartaron las capturas rechazadas.'))
    } catch {
      publicar(actual, avisar('No pudimos descartar las capturas. Vuelve a intentar.'))
    } finally {
      actual.enviando = false
    }
  }
  const quitarRechazadas = (cuentaId: string, entidad: Entidad) =>
    quitar((c) => c.cuentaId === cuentaId && c.operacion.entidad === entidad)
  /** Descarta las capturas rechazadas de las demás cuentas (p. ej. una a la que ya no se tiene acceso). */
  const quitarRechazadasDeOtrasCuentas = (cuentaActual: string) => quitar((c) => c.cuentaId !== cuentaActual)
  const propia = vista.usuarioId === usuarioId
  const mensaje = (cuentaId: string, entidad: Entidad) => propia ? vista.avisos[claveAviso(cuentaId, entidad)] : undefined
  const sincronizar = () => enviar()
  return {
    agregar, reintentar, quitarRechazadas, quitarRechazadasDeOtrasCuentas, sincronizar, mensaje,
    capturas: propia ? vista.capturas : [], revision: propia ? vista.revision : 0,
    /** La lectura del almacenamiento de visitas falló: por ahora no se pueden guardar visitas sin conexión. */
    almacenamientoNoDisponible: propia && vista.sinAlmacen,
  }
}

export type ColaOperaciones = ReturnType<typeof useColaOperaciones>
