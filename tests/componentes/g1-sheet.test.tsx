/*
 * g1-sheet.test.tsx — `Sheet` del kit (components/ui/Overlay.tsx) como diálogo modal: con un `onClose` en línea el
 * panel no roba el foco en cada render del padre (se puede escribir en sus campos), Tab y Mayús+Tab no salen del panel,
 * Escape usa el `onClose` vigente y al cerrar el foco vuelve al disparador.
 * Módulo: pruebas · kit de componentes UI.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from '@/components/ui'

function ConFiltros({ alCerrar = () => {} }: { alCerrar?: () => void }) {
  const [abierta, setAbierta] = useState(false)
  const [texto, setTexto] = useState('')
  return <>
    <button type="button" onClick={() => setAbierta(true)}>Abrir filtros</button>
    {/* `onClose` en línea: una función nueva en cada render, como en envejecientes.tsx. */}
    <Sheet open={abierta} title="Filtros" onClose={() => { alCerrar(); setAbierta(false) }}
      footer={<button type="button">Aplicar filtros</button>}>
      <label htmlFor="nombre">Nombre</label>
      <input id="nombre" value={texto} onChange={(event) => setTexto(event.target.value)} />
      <input type="hidden" name="oculto" value="x" />
    </Sheet>
  </>
}

describe('Sheet', () => {
  it('con onClose en línea se puede escribir sin que el panel robe el foco', async () => {
    const u = userEvent.setup()
    render(<ConFiltros />)
    await u.click(screen.getByRole('button', { name: 'Abrir filtros' }))
    expect(screen.getByRole('dialog', { name: 'Filtros' })).toHaveFocus()
    const campo = screen.getByLabelText('Nombre')
    await u.click(campo)
    await u.keyboard('María')
    expect(campo).toHaveValue('María')
    expect(campo).toHaveFocus()
  })

  it('Tab y Mayús+Tab quedan dentro del panel', async () => {
    const u = userEvent.setup()
    render(<ConFiltros />)
    await u.click(screen.getByRole('button', { name: 'Abrir filtros' }))
    const cerrar = screen.getByRole('button', { name: 'Cerrar' })
    const aplicar = screen.getByRole('button', { name: 'Aplicar filtros' })
    // Desde el propio panel (foco inicial), Mayús+Tab va al último control, no a la página de atrás.
    await u.tab({ shift: true })
    expect(aplicar).toHaveFocus()
    await u.tab()
    expect(cerrar).toHaveFocus()
    await u.tab({ shift: true })
    expect(aplicar).toHaveFocus()
    await u.tab({ shift: true })
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
  })

  it('Escape cierra con el onClose vigente y devuelve el foco al disparador', async () => {
    const u = userEvent.setup()
    const alCerrar = vi.fn()
    render(<ConFiltros alCerrar={alCerrar} />)
    const abrir = screen.getByRole('button', { name: 'Abrir filtros' })
    await u.click(abrir)
    await u.type(screen.getByLabelText('Nombre'), 'Ana')
    await u.keyboard('{Escape}')
    expect(alCerrar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(abrir).toHaveFocus()
  })
})
