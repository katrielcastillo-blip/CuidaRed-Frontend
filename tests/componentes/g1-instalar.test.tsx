/*
 * g1-instalar.test.tsx — «Instalar la app» en el modo conectado: la ayuda flotante solo ofrece la opción cuando el
 * navegador guardó `beforeinstallprompt` (public/pwa-instalacion.js) o en iPhone/iPad, y la pantalla abre el cuadro de
 * instalación o muestra los pasos de Safari. Cada prueba carga los módulos de nuevo: el estado de instalación es global.
 * Módulo: pruebas · access-real/operacion/marco · PWA.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type VentanaPWA = Window & { __cuidaredInstalar?: unknown }
const agenteOriginal = navigator.userAgent

const usarAgente = (agente: string) => Object.defineProperty(window.navigator, 'userAgent', { value: agente, configurable: true })

/** Evento `beforeinstallprompt` simulado, ya capturado por public/pwa-instalacion.js. */
function eventoGuardado(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn(async () => {})
  ;(window as VentanaPWA).__cuidaredInstalar = { prompt, userChoice: Promise.resolve({ outcome }) }
  return prompt
}

const cargar = async () => ({
  ...(await import('@/features/access-real/operacion/marco/ayuda')),
  ...(await import('@/features/access-real/operacion/marco/pantallas-ayuda')),
})

beforeEach(() => {
  vi.resetModules()
  usarAgente('Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36')
})

afterEach(() => {
  delete (window as VentanaPWA).__cuidaredInstalar
  usarAgente(agenteOriginal)
})

describe('ayuda flotante', () => {
  it('sin instalación disponible conserva los cinco enlaces y no separa preguntas frecuentes', async () => {
    const { AyudaFlotante } = await cargar()
    const u = userEvent.setup()
    render(<MemoryRouter><AyudaFlotante raiz="/operacion/1" /></MemoryRouter>)
    await u.click(screen.getByRole('button', { name: 'Ayuda' }))
    expect(screen.getByRole('dialog', { name: 'Ayuda' }).querySelectorAll('a')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Aprende a usar CuidaRed' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Preguntas frecuentes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Instalar la app' })).not.toBeInTheDocument()
  })

  it('con el cuadro de instalación disponible ofrece «Instalar la app»', async () => {
    eventoGuardado('accepted')
    const { AyudaFlotante } = await cargar()
    const u = userEvent.setup()
    render(<MemoryRouter><AyudaFlotante raiz="/operacion/1" /></MemoryRouter>)
    await u.click(screen.getByRole('button', { name: 'Ayuda' }))
    expect(screen.getByRole('link', { name: 'Instalar la app' })).toHaveAttribute('href', '/operacion/1/instalar')
  })

  it('en iPhone también la ofrece (con instrucciones)', async () => {
    usarAgente('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
    const { AyudaFlotante } = await cargar()
    const u = userEvent.setup()
    render(<MemoryRouter><AyudaFlotante raiz="/operacion/1" /></MemoryRouter>)
    await u.click(screen.getByRole('button', { name: 'Ayuda' }))
    expect(screen.getByRole('link', { name: 'Instalar la app' })).toBeInTheDocument()
  })
})

describe('PantallaInstalar', () => {
  it('Android/Chrome: el botón abre el cuadro del navegador y confirma la instalación', async () => {
    const prompt = eventoGuardado('accepted')
    const { PantallaInstalar } = await cargar()
    const u = userEvent.setup()
    render(<PantallaInstalar />)
    await u.click(screen.getByRole('button', { name: 'Instalar CuidaRed' }))
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/CuidaRed ya está instalada en este dispositivo/)).toBeInTheDocument()
  })

  it('si la persona cancela, lo explica sin mostrar un error', async () => {
    eventoGuardado('dismissed')
    const { PantallaInstalar } = await cargar()
    const u = userEvent.setup()
    render(<PantallaInstalar />)
    await u.click(screen.getByRole('button', { name: 'Instalar CuidaRed' }))
    expect(await screen.findByText(/No se instaló/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('iPhone: muestra los tres pasos de Safari', async () => {
    usarAgente('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
    const { PantallaInstalar } = await cargar()
    render(<PantallaInstalar />)
    expect(screen.getByRole('heading', { name: /En iPhone y iPad/ })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Instalar CuidaRed' })).not.toBeInTheDocument()
  })

  it('sin instalación disponible explica cómo hacerlo desde el menú del navegador', async () => {
    const { PantallaInstalar } = await cargar()
    await act(async () => { render(<PantallaInstalar />) })
    expect(screen.getByText(/Este navegador no ofrece instalar CuidaRed desde aquí/)).toBeInTheDocument()
  })
})
