/*
 * g1-consulta.test.tsx — `useDatos` y `Estado` (operacion/controles.tsx) con «stale-while-revalidate»: un refresco que
 * falla por la red o el servidor, o la renovación del token, no borran los últimos datos (la pantalla y sus formularios
 * siguen montados); cambiar de ruta sí los descarta, y un fallo definitivo (403) también.
 * Módulo: pruebas · access-real/operacion.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const red = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock('@/features/access-real/client', async (original) => ({
  ...(await original<typeof import('@/features/access-real/client')>()),
  api: red.api,
}))

import { ApiError } from '@/features/access-real/client'
import { Estado, useDatos } from '@/features/access-real/operacion/controles'

type Cuenta = { nombre: string }

function Prueba({ ruta, token, revision }: { ruta: string; token: string; revision: number }) {
  const consulta = useDatos<Cuenta>(ruta, token, revision)
  return <div>
    <Estado consulta={consulta} />
    {consulta.datos && <p data-testid="dato">{consulta.datos.nombre}</p>}
    <span data-testid="error">{consulta.error ? 'con error' : 'sin error'}</span>
    <span data-testid="revision">{String(consulta.revisionConsultada)}</span>
  </div>
}

/** Promesa que la prueba resuelve o rechaza cuando quiere (para ver el estado mientras se consulta). */
function pendiente<T>() {
  let resolver!: (valor: T) => void
  let rechazar!: (fallo: unknown) => void
  const promesa = new Promise<T>((ok, mal) => { resolver = ok; rechazar = mal })
  return { promesa, resolver, rechazar }
}

const montar = async (props: { ruta?: string; token?: string; revision?: number } = {}) => {
  const valores = { ruta: '/cuentas/1/contexto', token: 'token-1', revision: 0, ...props }
  const vista = render(<Prueba {...valores} />)
  await act(async () => {})
  return {
    ...vista,
    cambiar: async (cambios: Partial<typeof valores>) => {
      Object.assign(valores, cambios)
      vista.rerender(<Prueba {...valores} />)
      await act(async () => {})
    },
  }
}

afterEach(() => red.api.mockReset())

describe('useDatos · stale-while-revalidate', () => {
  it('si un refresco falla por la red conserva los datos, avisa sin el bloque de error y reintenta', async () => {
    red.api.mockResolvedValueOnce({ nombre: 'Fundación Esperanza' })
    const vista = await montar()
    expect(screen.getByTestId('dato')).toHaveTextContent('Fundación Esperanza')

    red.api.mockRejectedValueOnce(new ApiError(0, 'Sin conexión', 'CONNECTION_UNAVAILABLE'))
    await vista.cambiar({ revision: 1 })
    expect(screen.getByTestId('dato')).toHaveTextContent('Fundación Esperanza')
    expect(screen.getByTestId('error')).toHaveTextContent('con error')
    expect(screen.getByTestId('revision')).toHaveTextContent('1')
    expect(screen.queryByText(/No se pudo consultar/)).not.toBeInTheDocument()
    expect(screen.getByText('No se pudo actualizar. Se muestran los últimos datos consultados.')).toBeInTheDocument()

    red.api.mockResolvedValueOnce({ nombre: 'Fundación Esperanza y Dignidad' })
    await act(async () => { screen.getByRole('button', { name: 'Reintentar' }).click() })
    expect(screen.getByTestId('dato')).toHaveTextContent('Fundación Esperanza y Dignidad')
    expect(screen.getByTestId('error')).toHaveTextContent('sin error')
    expect(screen.queryByText(/No se pudo actualizar/)).not.toBeInTheDocument()
  })

  it('un error 500 en el refresco también conserva los datos', async () => {
    red.api.mockResolvedValueOnce({ nombre: 'Cuenta A' })
    const vista = await montar()
    red.api.mockRejectedValueOnce(new ApiError(503, 'Servicio no disponible'))
    await vista.cambiar({ revision: 1 })
    expect(screen.getByTestId('dato')).toHaveTextContent('Cuenta A')
  })

  it('al renovarse el token sigue mostrando los datos mientras consulta con el token nuevo', async () => {
    red.api.mockResolvedValueOnce({ nombre: 'Cuenta A' })
    const vista = await montar()
    const respuesta = pendiente<Cuenta>()
    red.api.mockReturnValueOnce(respuesta.promesa)
    await vista.cambiar({ token: 'token-2' })
    expect(red.api).toHaveBeenLastCalledWith('/cuentas/1/contexto', 'token-2')
    expect(screen.getByTestId('dato')).toHaveTextContent('Cuenta A')
    expect(screen.queryByText('Consultando…')).not.toBeInTheDocument()
    await act(async () => respuesta.resolver({ nombre: 'Cuenta A renovada' }))
    expect(screen.getByTestId('dato')).toHaveTextContent('Cuenta A renovada')
  })

  it('al cambiar de ruta descarta los datos anteriores', async () => {
    red.api.mockResolvedValueOnce({ nombre: 'Cuenta A' })
    const vista = await montar()
    red.api.mockReturnValueOnce(pendiente<Cuenta>().promesa)
    await vista.cambiar({ ruta: '/cuentas/2/contexto' })
    expect(screen.queryByTestId('dato')).not.toBeInTheDocument()
    expect(screen.getByText('Consultando…')).toBeInTheDocument()
  })

  it('un fallo definitivo (403: ya no tiene acceso) descarta los datos y muestra el bloque de error', async () => {
    red.api.mockResolvedValueOnce({ nombre: 'Cuenta A' })
    const vista = await montar()
    red.api.mockRejectedValueOnce(new ApiError(403, 'Tu usuario no tiene acceso.'))
    await vista.cambiar({ revision: 1 })
    expect(screen.queryByTestId('dato')).not.toBeInTheDocument()
    expect(screen.getByText('No se pudo consultar. Comprueba tu acceso o conexión.')).toBeInTheDocument()
  })

  it('sin datos previos, el fallo muestra el bloque de error con Reintentar', async () => {
    red.api.mockRejectedValueOnce(new ApiError(0, 'Sin conexión', 'CONNECTION_UNAVAILABLE'))
    await montar()
    expect(screen.getByText('No se pudo consultar. Comprueba tu acceso o conexión.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})
