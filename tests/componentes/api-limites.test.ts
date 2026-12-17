/*
 * api-limites.test.ts — HTTP 429: espera del servidor, pausa compartida y ausencia de reenvíos de escrituras.
 * Módulo: acceso conectado (protección de la API). © 2026 Equipo CuidaRed – INTEC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AHORA = new Date('2026-12-05T14:31:09.000Z')
const limitado = (retryAfter?: string, global = false) => new Response(JSON.stringify({ error: { code: 'RATE_LIMITED' } }), {
  status: 429,
  headers: { ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }), ...(global ? { 'X-RateLimit-Scope': 'api' } : {}) },
})
const correcto = () => new Response(JSON.stringify({ data: { guardado: true } }), { status: 200 })

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.setSystemTime(AHORA)
  vi.stubEnv('VITE_SUPABASE_URL', 'https://auth.cuidared.test')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_pruebas')
  vi.stubEnv('VITE_API_URL', 'https://api.cuidared.test')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Protección del cliente ante RATE_LIMITED', () => {
  it('respeta Retry-After y bloquea nuevas lecturas/escrituras sin reenviarlas al vencer', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(limitado('30', true)).mockImplementation(async () => correcto())
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')

    await expect(apiResponse('/cuentas/3/alertas', 'token')).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfter: 30 })
    await expect(apiResponse('/cuentas/3/tareas', 'token')).rejects.toMatchObject({ status: 429, retryAfter: 30 })
    await expect(apiResponse('/cuentas/3/necesidades', 'token', 'POST', { descripcion: 'No reenviar' })).rejects.toMatchObject({ status: 429 })
    expect(fetch).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(29_001)
    await expect(apiResponse('/cuentas/3/tareas', 'token')).rejects.toMatchObject({ retryAfter: 1 })
    vi.advanceTimersByTime(1000)
    expect(fetch).toHaveBeenCalledTimes(1)
    await expect(apiResponse('/cuentas/3/tareas', 'token')).resolves.toBeInstanceOf(Response)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls.every(([, options]) => options.method === 'GET')).toBe(true)
  })

  it('acepta la fecha HTTP y comparte la pausa entre identidades de la misma API', async () => {
    const fetch = vi.fn().mockResolvedValue(limitado(new Date(AHORA.getTime() + 45_000).toUTCString(), true))
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')
    await expect(apiResponse('/me', 'primera-persona')).rejects.toMatchObject({ retryAfter: 45 })
    vi.advanceTimersByTime(5000)
    await expect(apiResponse('/me', 'segunda-persona')).rejects.toMatchObject({ retryAfter: 40 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([undefined, 'no-es-una-fecha'])('espera sesenta segundos si la cabecera no es utilizable (%s)', async (header) => {
    const fetch = vi.fn().mockResolvedValue(limitado(header))
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')
    await expect(apiResponse('/me', 'token')).rejects.toMatchObject({ retryAfter: 60, message: 'Espera un momento antes de intentar de nuevo.' })
    vi.advanceTimersByTime(59_000)
    await expect(apiResponse('/me', 'token')).rejects.toMatchObject({ retryAfter: 1 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('una cuota específica no impide consultar otros módulos; cambiar filtros no evade su espera', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(limitado('900')).mockImplementation(async () => correcto())
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')
    await expect(apiResponse('/cuentas/3/asistente/consulta', 'token', 'POST', { mensaje: 'Consulta' })).rejects.toMatchObject({ retryAfter: 900 })
    await expect(apiResponse('/cuentas/3/agenda', 'token')).resolves.toBeInstanceOf(Response)
    await expect(apiResponse('/cuentas/3/asistente', 'token')).resolves.toBeInstanceOf(Response)
    await expect(apiResponse('/cuentas/3/asistente/consulta?idioma=en', 'token', 'POST', { mensaje: 'Otro intento' })).rejects.toMatchObject({ retryAfter: 900 })
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('no bloquea otra API configurada ni conserva la pausa después de recargar el módulo', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(limitado('60', true)).mockImplementation(async () => correcto())
    vi.stubGlobal('fetch', fetch)
    let client = await import('../../src/features/access-real/client')
    await expect(client.apiResponse('/me', 'token')).rejects.toMatchObject({ status: 429 })
    vi.stubEnv('VITE_API_URL', 'https://otra-api.cuidared.test')
    await expect(client.apiResponse('/me', 'token')).resolves.toBeInstanceOf(Response)
    vi.stubEnv('VITE_API_URL', 'https://api.cuidared.test')
    vi.resetModules()
    client = await import('../../src/features/access-real/client')
    await expect(client.apiResponse('/me', 'token')).resolves.toBeInstanceOf(Response)
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('una respuesta simultánea con espera menor no acorta el bloqueo conocido', async () => {
    const pendientes: Array<(response: Response) => void> = []
    const fetch = vi.fn(() => new Promise<Response>(resolve => pendientes.push(resolve)))
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')
    const primera = expect(apiResponse('/cuentas', 'token')).rejects.toMatchObject({ retryAfter: 60 })
    const segunda = expect(apiResponse('/me', 'token')).rejects.toMatchObject({ retryAfter: 60 })
    pendientes[0](limitado('60', true))
    await primera
    pendientes[1](limitado('1', true))
    await segunda
    vi.advanceTimersByTime(2000)
    await expect(apiResponse('/me', 'token')).rejects.toMatchObject({ retryAfter: 58 })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('las escrituras limitadas no emiten un evento de cambios confirmados', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(limitado('2')).mockImplementation(async () => correcto())
    vi.stubGlobal('fetch', fetch)
    const { apiResponse } = await import('../../src/features/access-real/client')
    const cambios = vi.fn()
    window.addEventListener('cuidared:cuenta-actualizada', cambios)
    try {
      await expect(apiResponse('/cuentas/3/necesidades', 'token', 'POST', { descripcion: 'Necesidad' })).rejects.toMatchObject({ status: 429 })
      vi.advanceTimersByTime(2000)
      expect(cambios).not.toHaveBeenCalled()
      expect(fetch).toHaveBeenCalledTimes(1)
      await apiResponse('/cuentas/3/necesidades', 'token', 'POST', { descripcion: 'Reintento explícito' })
      expect(cambios).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('cuidared:cuenta-actualizada', cambios)
    }
  })

  it('el seguimiento de soporte usa la misma espera y mantiene su señal de cancelación', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(limitado('12')).mockImplementation(async () => correcto())
    vi.stubGlobal('fetch', fetch)
    const { eventosSoporte } = await import('../../src/features/access-real/api/soporte')
    const controller = new AbortController()
    await expect(eventosSoporte('token', '3', controller.signal)).rejects.toMatchObject({ retryAfter: 12 })
    await expect(eventosSoporte('token', '3', controller.signal)).rejects.toMatchObject({ retryAfter: 12 })
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(12_000)
    await eventosSoporte('token', '3', controller.signal)
    expect(fetch.mock.lastCall?.[1]).toMatchObject({ signal: controller.signal, credentials: 'omit', cache: 'no-store' })
  })

  it('el mensaje del límite no afirma que se enviaron invitaciones', async () => {
    const { ApiError } = await import('../../src/features/access-real/client')
    const { mensajeDeError } = await import('../../src/features/access-real/errores')
    expect(mensajeDeError(new ApiError(429, 'No debe usarse este texto', 'RATE_LIMITED'))).toBe('Hiciste muchas solicitudes seguidas. Espera un momento e intenta de nuevo.')
  })
})
