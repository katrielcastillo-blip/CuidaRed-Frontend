/* Catálogos publicados: renovación de opciones sin perder borradores ni la última lectura offline. © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/features/access-real/client'
import { Formulario, useDatos } from '@/features/access-real/operacion/controles'
import type { OpcionCatalogo } from '@/features/access-real/api/catalogos'

vi.mock('@/features/access-real/client', async original => ({
  ...(await original<typeof import('@/features/access-real/client')>()), api: vi.fn(),
}))

function Borrador({ ruta = '/catalogos/parentescos' }: { ruta?: string }) {
  const consulta = useDatos<OpcionCatalogo[]>(ruta, 'sesion-prueba')
  const [nota, setNota] = useState('')
  return <>
    <Formulario titulo="Contacto" enviar={async () => {}} campos={[
      { name: 'parentesco', label: 'Parentesco', options: consulta.datos?.map(o => ({ value: o.codigo, label: o.nombre })) ?? [] },
    ]}>
      <label>Mi borrador<input value={nota} onChange={e => setNota(e.target.value)} /></label>
    </Formulario>
    <output aria-label="Resultado de catálogo">{JSON.stringify(consulta.datos ?? [])}</output>
    {consulta.error && <p role="status">No se pudo renovar</p>}
  </>
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('Catálogos de referencia mientras se completa un formulario', () => {
  it('actualiza al volver a la pestaña y conserva texto y opción elegida aunque se retire', async () => {
    let opciones = [{ codigo: 'apoyo', nombre: 'Persona de apoyo' }]
    vi.mocked(api).mockImplementation(async () => opciones)
    render(<Borrador />)
    await screen.findByRole('option', { name: 'Persona de apoyo' })
    fireEvent.change(screen.getByLabelText(/^Parentesco/), { target: { value: 'apoyo' } })
    fireEvent.change(screen.getByLabelText('Mi borrador'), { target: { value: 'Contacto aún sin enviar' } })
    opciones = [{ codigo: 'tutor', nombre: 'Tutor o tutora' }]
    fireEvent.focus(window)
    await screen.findByRole('option', { name: 'Tutor o tutora' })
    expect(screen.getByLabelText(/^Parentesco/)).toHaveValue('apoyo')
    expect(screen.getByRole('option', { name: 'Persona de apoyo' })).toBeInTheDocument()
    expect(screen.getByLabelText('Mi borrador')).toHaveValue('Contacto aún sin enviar')
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('conserva la última copia ante un fallo temporal y la renueva al recuperar la conexión', async () => {
    const conexion = vi.spyOn(navigator, 'onLine', 'get')
    vi.mocked(api).mockResolvedValueOnce([{ codigo: 'apoyo', nombre: 'Apoyo anterior' }]).mockRejectedValueOnce(new Error('Sin servicio')).mockResolvedValue([{ codigo: 'apoyo', nombre: 'Apoyo actualizado' }])
    render(<Borrador />)
    await screen.findByRole('option', { name: 'Apoyo anterior' })
    fireEvent.focus(window)
    await screen.findByText('No se pudo renovar')
    expect(screen.getByRole('option', { name: 'Apoyo anterior' })).toBeInTheDocument()
    conexion.mockReturnValue(false)
    fireEvent(window, new Event('offline'))
    fireEvent.focus(window)
    expect(api).toHaveBeenCalledTimes(2)
    conexion.mockReturnValue(true)
    fireEvent(window, new Event('online'))
    await screen.findByRole('option', { name: 'Apoyo actualizado' })
    expect(api).toHaveBeenCalledTimes(3)
  })

  it('renueva cada treinta segundos solo con la pestaña visible y conectada', async () => {
    vi.useFakeTimers()
    const visible = vi.spyOn(document, 'visibilityState', 'get')
    const conexion = vi.spyOn(navigator, 'onLine', 'get')
    vi.mocked(api).mockResolvedValue([{ codigo: 'ml', nombre: 'mililitros' }])
    render(<Borrador ruta="/catalogos/unidades" />)
    await act(async () => {})
    expect(api).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(30_000) })
    expect(api).toHaveBeenCalledTimes(2)
    visible.mockReturnValue('hidden')
    await act(async () => { vi.advanceTimersByTime(30_000) })
    expect(api).toHaveBeenCalledTimes(2)
    visible.mockReturnValue('visible')
    conexion.mockReturnValue(false)
    await act(async () => { vi.advanceTimersByTime(30_000) })
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('renueva los tipos de cuidado enriquecidos sin agregar polling a datos operativos', async () => {
    vi.mocked(api).mockResolvedValue([{ codigo: 'apoyo', nombre: 'Apoyo' }])
    const { rerender } = render(<Borrador ruta="/cuentas/7/cuidados/tipos-necesidad" />)
    await screen.findByRole('option', { name: 'Apoyo' })
    fireEvent.focus(window)
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2))
    rerender(<Borrador ruta="/cuentas/7/alertas" />)
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3))
    fireEvent.focus(window)
    await act(async () => {})
    expect(api).toHaveBeenCalledTimes(3)
  })
})
