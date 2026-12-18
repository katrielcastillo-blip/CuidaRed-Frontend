/*
 * client.ts — Cliente de Supabase Auth, cliente HTTP de la API Express y tipos base del acceso conectado.
 * Módulo: access-real (ID01 · ID02).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { createClient, type Session } from '@supabase/supabase-js'
import { cumplePoliticaPassword } from '../../domain/seguridad'
import { collectionSearch, readPaginatedResponse, type CollectionQuery, type PaginatedResponse } from '../../lib/api-contract'
import { reportarFallo } from './telemetria'

const LEGACY_KEY = 'cuidared.auth.real'
const CIERRE_PENDIENTE = 'cuidared.cierre-pendiente'

export function configuration() {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
  const api = import.meta.env.VITE_API_URL as string | undefined
  if (!url || !key?.startsWith('sb_publishable_') || !api) {
    throw new Error('Falta configurar el acceso a CuidaRed. Consulta al equipo responsable.')
  }
  const hostsLocales = ['localhost', '127.0.0.1', '[::1]']
  const paginaLocal = hostsLocales.includes(window.location.hostname)
  for (const value of [url, api]) {
    const parsed = new URL(value)
    const local = hostsLocales.includes(parsed.hostname)
    if (
      (parsed.protocol !== 'https:' && !(paginaLocal && local && parsed.protocol === 'http:')) ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error('La configuración de conexión no es válida.')
    }
  }
  return { url, key, api: api.replace(/\/$/, '') }
}

export function getClient(token: string) {
  const { url, key } = configuration()
  return createClient(url, key, { accessToken: async () => token })
}

// Invitación y recuperación usan una sesión efímera independiente de la sesión del navegador.
export function temporaryClient() {
  const { url, key } = configuration()
  return createClient(url, key, {
    auth: {
      storageKey: `cuidared.auth.temporary.${crypto.randomUUID()}`,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export class ApiError extends Error {
  status: number
  code?: string
  /** Segundos que faltan para que la API permita volver a intentar; no implica reenvío automático. */
  retryAfter?: number
  constructor(status: number, message: string, code?: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

// Solo el límite global declarado por el servidor pausa toda la API; una cuota de asistente/invitación no bloquea cuidados.
const limitesSolicitudes = new Map<string, number>()
const MENSAJE_LIMITE = 'Espera un momento antes de intentar de nuevo.'

function errorLimite(segundos: number) {
  return new ApiError(429, MENSAJE_LIMITE, 'RATE_LIMITED', segundos)
}

function esperaSolicitudes(clave: string) {
  const hasta = limitesSolicitudes.get(clave)
  if (!hasta) return 0
  const segundos = Math.ceil((hasta - Date.now()) / 1000)
  if (segundos > 0) return segundos
  limitesSolicitudes.delete(clave)
  return 0
}

function registrarLimite(clave: string, header: string | null) {
  const ahora = Date.now()
  const valor = header?.trim()
  const segundos = valor && /^\d+(?:\.\d+)?$/.test(valor) ? Number(valor) : NaN
  const fecha = valor ? Date.parse(valor) : NaN
  const espera = Number.isFinite(segundos) ? Math.max(1, Math.ceil(segundos))
    : Number.isFinite(fecha) ? Math.max(1, Math.ceil((fecha - ahora) / 1000)) : 60
  limitesSolicitudes.set(clave, Math.max(limitesSolicitudes.get(clave) ?? 0, ahora + espera * 1000))
  return esperaSolicitudes(clave)
}

export async function apiResponse(path: string, token: string | undefined, method = 'GET', data?: unknown, credentials: RequestCredentials = 'omit', signal?: AbortSignal): Promise<Response> {
  const { api: base } = configuration()
  const url = `${base}/api/v1${path}`
  const claveRuta = `${base}|${new URL(url).pathname}`
  const espera = Math.max(esperaSolicitudes(base), esperaSolicitudes(claveRuta))
  if (espera) throw errorLimite(espera)
  const res = await fetch(url, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    cache: 'no-store',
    credentials,
    signal: signal ?? AbortSignal.timeout(15_000),
  }).catch(() => {
    if (!signal?.aborted) reportarFallo('api.network', null, token)
    throw new ApiError(0, 'No se pudo conectar con CuidaRed. Revisa tu conexión e intenta de nuevo.', 'CONNECTION_UNAVAILABLE')
  })
  if (res.status === 429) {
    const alcance = res.headers.get('X-RateLimit-Scope') === 'api' ? base : claveRuta
    throw errorLimite(registrarLimite(alcance, res.headers.get('Retry-After')))
  }
  if (!res.ok) {
    if (res.status >= 500) reportarFallo('api.error', res.headers.get('X-Request-Id'), token)
    const body = await res.json().catch(() => null)
    const code = typeof body?.error?.code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(body.error.code) ? body.error.code : undefined
    const message = (code && ERRORES_CUIDADOS[code]) || (
      res.status === 401
        ? 'Tu sesión venció. Inicia sesión de nuevo.'
        : code === 'ACCOUNT_DISABLED'
          ? 'La cuenta está deshabilitada. Contacta a soporte. Los registros pendientes no se sincronizaron.'
          : code === 'USER_INACTIVE'
            ? 'Tu usuario está deshabilitado. Contacta a soporte.'
        : res.status === 403
          ? 'Tu usuario no tiene acceso.'
          : res.status === 404
            ? 'Recurso no encontrado.'
            : res.status === 409
              ? method === 'GET'
                ? 'El perfil de tu invitación no está disponible. Contacta a la persona responsable.'
                : 'No se pudo guardar el perfil con esos datos.'
              : res.status === 422
                ? 'Revisa los datos del formulario.'
                : 'No se pudo conectar con CuidaRed. Intenta de nuevo.')
    throw new ApiError(res.status, message, code)
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) && !/^\/cuentas\/[^/]+\/asistente\/consulta$/.test(path)) avisarCambioCuenta(path)
  return res
}

export async function api<T>(path: string, token: string, method = 'GET', data?: unknown): Promise<T> {
  const res = await apiResponse(path, token, method, data)
  return res.status === 204 ? (undefined as T) : ((await res.json()).data as T)
}

/**
 * Descarga un archivo del servidor con la sesión de la persona (Bearer). Los errores salen como `ApiError`, igual que en
 * el resto de la API. `Content-Disposition` solo es legible entre orígenes si el servidor lo expone por CORS; si no, el
 * nombre llega como `null` y quien llama arma uno propio.
 */
export async function apiDescarga(path: string, token: string): Promise<{ blob: Blob; contentDisposition: string | null }> {
  const res = await apiResponse(path, token)
  return { blob: await res.blob(), contentDisposition: res.headers.get('Content-Disposition') }
}

export async function apiPublica<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const res = await apiResponse('/publico' + path, undefined, method, data)
  return (await res.json()).data as T
}

export async function apiPage<T>(path: string, token: string, query: CollectionQuery = {}): Promise<PaginatedResponse<T>> {
  if (path.includes('?') || path.includes('#')) throw new Error('La ruta del listado no debe contener parámetros.')
  const res = await apiResponse(`${path}?${collectionSearch(query)}`, token)
  return readPaginatedResponse<T>(await res.json())
}

export type BrowserSession = { access_token: string; expires_at: number; user: { id: string } }
type SessionTokens = Pick<Session, 'access_token' | 'refresh_token'>

function conSesionDelNavegador<T>(tarea: () => Promise<T>): Promise<T> {
  // Las pestañas del mismo origen comparten la cookie y los refresh tokens rotan en Supabase.
  return navigator.locks ? navigator.locks.request('cuidared.browser-session', tarea) : tarea()
}

async function intercambiarSesion(sesion: SessionTokens): Promise<BrowserSession> {
  const res = await apiResponse('/session/browser/start', sesion.access_token, 'POST',
    { refresh_token: sesion.refresh_token }, 'include')
  window.sessionStorage.removeItem(LEGACY_KEY)
  window.localStorage.removeItem(CIERRE_PENDIENTE)
  return (await res.json()).data
}

export function guardarSesionDelNavegador(sesion: SessionTokens): Promise<BrowserSession> {
  return conSesionDelNavegador(() => intercambiarSesion(sesion))
}

function sesionAnterior(): SessionTokens | null {
  try {
    const datos = JSON.parse(window.sessionStorage.getItem(LEGACY_KEY) ?? 'null')
    if (typeof datos?.access_token === 'string' && typeof datos.refresh_token === 'string') return datos
  } catch {
    // Una sesión de una versión anterior puede haber quedado incompleta.
  }
  return null
}

let recuperacion: Promise<BrowserSession | null> | undefined
export function recuperarSesionDelNavegador(): Promise<BrowserSession | null> {
  recuperacion ??= conSesionDelNavegador(async () => {
    if (window.localStorage.getItem(CIERRE_PENDIENTE)) {
      await apiResponse('/session/browser/clear', undefined, 'POST', undefined, 'include')
      window.localStorage.removeItem(CIERRE_PENDIENTE)
      return null
    }
    try {
      const res = await apiResponse('/session/browser/restore', undefined, 'POST', undefined, 'include')
      if (res.status !== 204) {
        window.sessionStorage.removeItem(LEGACY_KEY)
        return (await res.json()).data as BrowserSession
      }
      const anterior = sesionAnterior()
      return anterior ? await intercambiarSesion(anterior) : null
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 409].includes(error.status)) {
        window.sessionStorage.removeItem(LEGACY_KEY)
      }
      throw error
    }
  }).finally(() => { recuperacion = undefined })
  return recuperacion
}

export interface Profile {
  id: string
  cedula: string
  nombres: string
  apellidos: string
  correo: string
  telefono: string | null
  estado: 'activo'
}
export type TipoCuenta = 'familia' | 'organizacion'
export type RolCuenta = 'administrador' | 'coordinador' | 'cuidador' | 'familiar' | 'voluntario'
export type EstadoSuscripcion = 'prueba' | 'activa' | 'vencida' | 'cancelada' | 'suspendida'
/** Límites del plan de la cuenta; `null` = ilimitado. */
export interface LimitesPlan {
  envejecientes: number | null
  usuarios: number | null
  familiares: number | null
}
/**
 * Membresía de la persona en una cuenta (CR-164, fase 2). Campos en snake_case según
 * CR-162. Todo es informativo para la interfaz: el servidor valida. Las cuentas `pendiente` son invitaciones sin
 * aceptar: no dan permisos ni acceso (permisos vacíos, sin suscripción) y traen `membresia_id` para aceptarlas.
 */
export interface CuentaMe {
  cuenta_id: string
  nombre: string
  tipo: TipoCuenta
  rol: RolCuenta
  estado_membresia: 'activa' | 'inactiva' | 'pendiente'
  /** Acciones permitidas para el rol en esa cuenta (p. ej. "visitas:registrar"). */
  permisos: string[]
  estado_suscripcion: EstadoSuscripcion | null
  /** Funcionalidades del plan (feature gating, CR-157/CR-187). */
  funcionalidades?: string[]
  es_titular?: boolean
  /** Con la prueba o plan vencidos solo quedan lectura de cuenta y gestión de suscripción. */
  acceso_operativo?: boolean
  limites?: LimitesPlan | null
  /** Solo en invitaciones pendientes: identifica la membresía que se acepta o rechaza. */
  membresia_id?: string
}
export interface CurrentUser {
  identity: { id: string; email: string }
  profile: Profile
}

/** Misma regla que la lista en vivo de requisitos (`REGLAS_PASSWORD`), alineada con la política de Supabase Auth. */
export function passwordError(value: string) {
  return cumplePoliticaPassword(value) ? undefined : 'Usa al menos 8 caracteres con mayúscula, minúscula, número y símbolo.'
}

/**
 * Teléfono de una persona o una cuenta. La base exige `^\+?[0-9]{10,15}$`: se quitan espacios, guiones, puntos y
 * paréntesis («(809) 555-1234» → «8095551234») antes de validar y de enviar.
 */
export const normalizarTelefono = (telefono: string) => telefono.trim().replace(/[\s().-]/g, '')

/** Mensaje para un teléfono opcional que no cumple la regla de la base, o undefined si está vacío o es válido. */
export function telefonoError(telefono: string) {
  const valor = normalizarTelefono(telefono)
  return valor && !/^\+?[0-9]{10,15}$/.test(valor) ? 'Escribe un teléfono de 10 a 15 dígitos, por ejemplo 809-555-1234.' : undefined
}

export async function obtenerSuscripcionPush() {
  if (!('serviceWorker' in navigator)) return null
  const registro = await navigator.serviceWorker.getRegistration()
  return registro?.pushManager ? registro.pushManager.getSubscription() : null
}

/**
 * Cierra la sesión del navegador (servidor, Supabase, cookie y avisos push) y recarga /inicio.
 * `contrasenaActualizada`: se llama tras restablecer la contraseña, cuando el cierre global de Supabase ya revocó todas
 * las sesiones; por eso un fallo de /session/logout no se anuncia como cierre pendiente y /inicio muestra el aviso.
 */
export async function logout(session: Pick<BrowserSession, 'access_token'>, opciones: { contrasenaActualizada?: boolean } = {}) {
  let revoked = true
  const suscripcion = await obtenerSuscripcionPush().catch(() => null)
  if (suscripcion) {
    await Promise.allSettled([
      suscripcion.unsubscribe(),
      api('/notificaciones-push/suscripciones/revocar', session.access_token, 'POST', { endpoint: suscripcion.endpoint }),
    ])
  }
  try {
    await conSesionDelNavegador(async () => {
      try {
        await api('/session/logout', session.access_token, 'POST')
      } catch {
        revoked = false
      }
      await temporaryClient().auth.admin.signOut(session.access_token, 'local').catch(() => {})
      await apiResponse('/session/browser/clear', undefined, 'POST', undefined, 'include')
    })
  } catch {
    revoked = false
    window.localStorage.setItem(CIERRE_PENDIENTE, '1')
  } finally {
    window.sessionStorage.removeItem(LEGACY_KEY)
    window.sessionStorage.removeItem('cuidared.cuenta.activa')
    const consulta = new URLSearchParams()
    if (opciones.contrasenaActualizada) consulta.set('aviso', 'contrasena-actualizada')
    else if (!revoked) consulta.set('cierre', 'pendiente')
    const texto = consulta.toString()
    window.location.assign(texto ? `/inicio?${texto}` : '/inicio')
  }
}
import { avisarCambioCuenta, ERRORES_CUIDADOS } from './eventos-cuenta'
