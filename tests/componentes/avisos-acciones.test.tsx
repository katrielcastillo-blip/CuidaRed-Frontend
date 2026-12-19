/* Avisos de resultado: confirmación real, duración, accesibilidad y cierre de formularios. © 2026 Equipo CuidaRed – INTEC. */
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { avisar } from '@/domain/avisos'
import { Formulario } from '@/features/access-real/operacion/controles'
import { ApiError } from '@/features/access-real/client'

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }) })
afterEach(() => { cleanup(); vi.useRealTimers() })
const publicar = (texto: string, tono: 'ok' | 'error' | 'info' | 'warning' = 'ok') => act(() => { avisar(texto, tono); vi.advanceTimersByTime(0) })

describe('avisos temporales de acciones', () => {
  it('muestra los cuatro resultados con su icono y permite cerrarlos', () => {
    render(<ToastProvider><p>Contenido</p></ToastProvider>)
    for (const tono of ['ok', 'error', 'info', 'warning'] as const) {
      publicar(`Resultado ${tono}`, tono)
      const aviso = screen.getByText(`Resultado ${tono}`).closest('[data-tono]')!
      expect(aviso).toHaveAttribute('data-tono', tono)
      expect(aviso.querySelector('svg')).not.toBeNull()
      fireEvent.click(within(aviso as HTMLElement).getByRole('button', { name: 'Cerrar aviso' }))
      expect(screen.queryByText(`Resultado ${tono}`)).not.toBeInTheDocument()
    }
  })

  it('desaparece automáticamente y espera mientras se está leyendo con el puntero', () => {
    render(<ToastProvider><p>Contenido</p></ToastProvider>)
    publicar('Cambio guardado.')
    const aviso = screen.getByText('Cambio guardado.').closest('[data-tono]')!
    act(() => vi.advanceTimersByTime(3000))
    fireEvent.pointerEnter(aviso)
    act(() => vi.advanceTimersByTime(10000))
    expect(screen.getByText('Cambio guardado.')).toBeInTheDocument()
    fireEvent.pointerLeave(aviso)
    act(() => vi.advanceTimersByTime(2600))
    expect(screen.queryByText('Cambio guardado.')).not.toBeInTheDocument()
  })

  it('mantiene el aviso cuando el teclado tiene foco en su acción de cierre', () => {
    render(<ToastProvider><p>Contenido</p></ToastProvider>)
    publicar('Cambio guardado.')
    const cerrar = screen.getByRole('button', { name: 'Cerrar aviso' })
    fireEvent.focus(cerrar)
    act(() => vi.advanceTimersByTime(20000))
    expect(screen.getByText('Cambio guardado.')).toBeInTheDocument()
    fireEvent.blur(cerrar, { relatedTarget: document.body })
    act(() => vi.advanceTimersByTime(5600))
    expect(screen.queryByText('Cambio guardado.')).not.toBeInTheDocument()
  })

  it('no acumula avisos iguales ni una lista que cubra la pantalla', () => {
    render(<ToastProvider><p>Contenido</p></ToastProvider>)
    publicar('Cambio guardado.'); publicar('Cambio guardado.')
    expect(screen.getAllByText('Cambio guardado.')).toHaveLength(1)
    publicar('Segundo.'); publicar('Tercero.'); publicar('Cuarto.')
    expect(screen.getAllByRole('button', { name: 'Cerrar aviso' })).toHaveLength(3)
    expect(screen.queryByText('Cambio guardado.')).not.toBeInTheDocument()
  })

  it('confirma después de resolver el guardado y sigue visible aunque el formulario se cierre', async () => {
    let terminar!: () => void
    function Caso() {
      const [abierto, setAbierto] = useState(true)
      return abierto ? <Formulario titulo="Prueba" campos={[]} exito="Registro creado." enviar={async () => {
        await new Promise<void>((resolver) => { terminar = resolver })
        setAbierto(false)
      }} /> : <p>Vista de detalle</p>
    }
    render(<ToastProvider><Caso /></ToastProvider>)
    await act(async () => { fireEvent.submit(screen.getByRole('form', { name: 'Prueba' })) })
    expect(screen.queryByText('Registro creado.')).not.toBeInTheDocument()
    await act(async () => { terminar(); await Promise.resolve() })
    act(() => vi.advanceTimersByTime(0))
    expect(screen.getByText('Vista de detalle')).toBeInTheDocument()
    expect(screen.getByText('Registro creado.')).toBeInTheDocument()
  })

  it('un conflicto muestra un solo error dentro del formulario y no genera un aviso duplicado', async () => {
    render(<ToastProvider><Formulario titulo="Prueba" campos={[]} exito="Registro creado."
      enviar={async () => { throw new ApiError(409, 'Conflicto', 'LAST_MANAGER') }} /></ToastProvider>)
    await act(async () => { fireEvent.submit(screen.getByRole('form', { name: 'Prueba' })) })
    act(() => vi.advanceTimersByTime(0))
    expect(screen.queryByText('Registro creado.')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Avisos de la aplicación' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('La cuenta debe conservar')
  })
})
