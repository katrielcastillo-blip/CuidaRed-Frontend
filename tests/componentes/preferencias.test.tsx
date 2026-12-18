/* Idiomas y apariencia: reversibilidad, persistencia y datos. © 2026 Equipo CuidaRed – INTEC. */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { aplicarPreferencias, guardarPreferencias, leerPreferencias, localeActual, usePreferencias } from '@/i18n/preferencias'
import { formatoFecha } from '@/i18n/formatos'
import { PantallaIdioma, PantallaTema } from '@/features/access-real/operacion/marco/pantallas-ayuda'
import { FilaDato } from '@/features/access-real/operacion/expediente-ui'
import { Datum, SelectField } from '@/components/ui'
import { describirGrafico, localizarGrafico, type Grafico } from '@/features/gestion/lib/reportes-comun'
import { etiquetaMes } from '@/features/access-real/operacion/reportes-modelo'

beforeEach(() => { act(() => guardarPreferencias({ idioma: 'es', tema: 'claro' })) })
describe('preferencias de interfaz', () => {
  it('cambia textos existentes y vuelve a la copia española sin modificar datos ingresados', () => {
    render(<><Texto>Guardar cambios</Texto><input aria-label="Dato personal" defaultValue="María de los Ángeles" /></>)
    act(() => guardarPreferencias({ idioma: 'en' }))
    expect(screen.getByText('Save changes')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByLabelText('Dato personal')).toHaveValue('María de los Ángeles')
    act(() => guardarPreferencias({ idioma: 'es' }))
    expect(screen.getByText('Guardar cambios')).toBeInTheDocument()
    expect(screen.getByLabelText('Dato personal')).toHaveValue('María de los Ángeles')
  })

  it('traduce mensajes con valores y conserva los identificadores y números', () => {
    act(() => guardarPreferencias({ idioma: 'en' }))
    expect(tr('Paso 2 de 5')).toMatch(/Step 2 of 5/i)
    expect(tr('Correo o contraseña incorrectos.')).toMatch(/email|password/i)
    expect(tr('VIS-ABCD-2345')).toBe('VIS-ABCD-2345')
    expect(tr('constructor')).toBe('constructor')
    expect(tr(25)).toBe(25)
  })

  it('traduce las etiquetas, pero conserva una nota aunque coincida con un texto del catálogo', () => {
    function DatosPersonales() {
      usePreferencias()
      return <><FilaDato icono="info" etiqueta="Condición general" valor="Guardar cambios" /><Datum label="Observaciones" value="Crear cuenta" /></>
    }
    render(<DatosPersonales />)
    act(() => guardarPreferencias({ idioma: 'en' }))
    expect(screen.getByText('General condition')).toBeInTheDocument()
    expect(screen.getByText('Observations')).toBeInTheDocument()
    expect(screen.getByText('Guardar cambios')).toBeInTheDocument()
    expect(screen.getByText('Crear cuenta')).toBeInTheDocument()
  })

  it('los formatos creados antes del cambio siguen el idioma nuevo', () => {
    const fecha = formatoFecha({ month: 'long', timeZone: 'UTC' })
    const valor = new Date('2026-11-29T12:00:00Z')
    expect(fecha.format(valor)).toBe('noviembre')
    act(() => guardarPreferencias({ idioma: 'en' }))
    expect(localeActual()).toBe('en-US')
    expect(fecha.format(valor)).toBe('November')
    act(() => guardarPreferencias({ idioma: 'es' }))
    expect(fecha.format(valor)).toBe('noviembre')
  })

  it('localiza los meses y la descripción accesible de un gráfico conservando las categorías escritas por el equipo', () => {
    const grafico: Grafico = { id: 'adultos-por_zona', titulo: 'Adultos activos por sector', forma: 'h', unidad: ['adulto', 'adultos'], barras: [{ etiqueta: 'Crear cuenta', valor: 2, pct: 100 }] }
    expect(etiquetaMes('2026-01')).toBe('Ene 2026')
    act(() => guardarPreferencias({ idioma: 'en' }))
    expect(etiquetaMes('2026-01')).toBe('Jan 2026')
    expect(localizarGrafico(grafico)).toMatchObject({ barras: [{ etiqueta: 'Crear cuenta', valor: 2, pct: 100 }] })
    expect(describirGrafico(grafico)).toContain('bar chart:')
    expect(describirGrafico(grafico)).toContain('Crear cuenta: 2 (100%)')
    expect(grafico.titulo).toBe('Adultos activos por sector')
    act(() => guardarPreferencias({ idioma: 'es' }))
    expect(etiquetaMes('2026-01')).toBe('Ene 2026')
  })

  it('localiza opciones del sistema y mantiene nombres y valores de las opciones de datos', () => {
    act(() => guardarPreferencias({ idioma: 'en' }))
    render(<SelectField label="Personas" options={[{ value: 'activo', label: 'Activo' }, { value: 'persona-25', label: 'Crear cuenta', traducir: false }]} />)
    expect(screen.getByRole('option', { name: 'Active', exact: true })).toHaveValue('activo')
    expect(screen.getByRole('option', { name: 'Crear cuenta', exact: true })).toHaveValue('persona-25')
  })

  it('las opciones de idioma funcionan por botones y guardan la elección', () => {
    render(<PantallaIdioma />)
    fireEvent.click(screen.getByRole('button', { name: /^English/ }))
    expect(leerPreferencias().idioma).toBe('en')
    expect(JSON.parse(localStorage.getItem('cuidared.preferencias.v1')!).idioma).toBe('en')
    fireEvent.click(screen.getByRole('button', { name: /^Español/ }))
    expect(leerPreferencias().idioma).toBe('es')
  })

  it('aplica oscuro y claro con los controles de apariencia', () => {
    render(<PantallaTema />)
    fireEvent.click(screen.getByRole('button', { name: /^Oscuro/ }))
    expect(document.documentElement.dataset.tema).toBe('oscuro')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    fireEvent.click(screen.getByRole('button', { name: /^Claro/ }))
    expect(document.documentElement.dataset.tema).toBe('claro')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('sigue funcionando cuando el navegador no permite guardar preferencias', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('No disponible') })
    expect(() => guardarPreferencias({ idioma: 'en', tema: 'oscuro' })).not.toThrow()
    aplicarPreferencias()
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dataset.tema).toBe('oscuro')
  })
})
