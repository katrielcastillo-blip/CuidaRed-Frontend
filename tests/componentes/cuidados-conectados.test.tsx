/* Seguimiento por dosis: formulario conectado, programación y fotografías privadas. © 2026 Equipo CuidaRed – INTEC. */
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RegistroNecesidad } from '@/features/access-real/operacion/necesidad-registro'
import { validarProgramacion, type ProgramacionCuidado } from '@/features/access-real/operacion/cuidados-modelo'
import { subirImagenCuidado, validarImagenCuidado } from '@/features/access-real/operacion/cuidados-archivos'
import { api, getClient, type CuentaMe } from '@/features/access-real/client'
import type { ColaOperaciones } from '@/features/access-real/operacion/cola-operaciones'

vi.mock('@/features/access-real/client', async original => ({
  ...(await original<typeof import('@/features/access-real/client')>()), api: vi.fn(), getClient: vi.fn(),
}))
const id = 'a071ce25-7f40-4c45-b5ba-dbc6a0011234'
const cuidador = 'b071ce25-7f40-4c45-b5ba-dbc6a0011234'
const programa: ProgramacionCuidado = { fecha_inicio: '2026-11-29', frecuencia: 'diaria', horas: ['08:00'], fin: 'nunca' }
describe('programación explícita e imágenes', () => {
  it('admite horarios y un fin sin inventar una pauta', () => expect(() => validarProgramacion(programa)).not.toThrow())
  it.each([
    { ...programa, horas: [''] }, { ...programa, horas: ['08:00', '08:00'] },
    { ...programa, frecuencia: 'semanal' as const },
    { ...programa, frecuencia: 'por_horas' as const, intervalo_horas: 0 },
    { ...programa, fin: 'fecha' as const, fecha_fin: '2026-11-28' },
    { ...programa, fin: 'ocurrencias' as const, ocurrencias: 0 },
  ])('no envía una recurrencia incompleta %#', p => expect(() => validarProgramacion(p)).toThrow())
  it('solo admite fotografías de hasta 5 MB', () => {
    expect(() => validarImagenCuidado(new File(['img'], 'receta.png', { type: 'image/png' }))).not.toThrow()
    for (const archivo of [new File(['<svg/>'], 'receta.svg', { type: 'image/svg+xml' }), new File([], 'vacia.png', { type: 'image/png' }), new File([new Uint8Array(5242881)], 'grande.jpg', { type: 'image/jpeg' })]) expect(() => validarImagenCuidado(archivo)).toThrow()
  })
  it('una subida fallida no confirma una evidencia inexistente', async () => {
    vi.mocked(api).mockResolvedValue({ adjunto_id: id, ruta: 'ruta/privada.png', bucket: 'evidencias', token: 'solo-subida' })
    const subir = vi.fn().mockResolvedValue({ error: new Error('falló la red') })
    vi.mocked(getClient).mockReturnValue({ storage: { from: () => ({ uploadToSignedUrl: subir }) } } as unknown as ReturnType<typeof getClient>)
    await expect(subirImagenCuidado('/cuentas/7', 'jwt-prueba', 'necesidad', id, new File(['img'], 'receta.png', { type: 'image/png' }))).rejects.toThrow('No se pudo subir')
    expect(vi.mocked(api).mock.calls.filter(([, , method]) => method === 'POST')).toHaveLength(1)
    expect(subir).toHaveBeenCalledWith('ruta/privada.png', 'solo-subida', expect.any(File), { contentType: 'image/png', upsert: false })
  })
  it('si falla la confirmación, reintenta sin volver a subir ni consumir otra reserva', async () => {
    vi.clearAllMocks()
    let confirmar = 0
    vi.mocked(api).mockImplementation(async ruta => {
      if (ruta.endsWith('/subida')) return { adjunto_id: id, ruta: 'ruta/privada.png', bucket: 'evidencias', token: 'solo-subida' }
      if (++confirmar === 1) throw new Error('Respuesta perdida')
      return { adjunto_id: id }
    })
    const subir = vi.fn().mockResolvedValue({ error: null })
    vi.mocked(getClient).mockReturnValue({ storage: { from: () => ({ uploadToSignedUrl: subir }) } } as unknown as ReturnType<typeof getClient>)
    const archivo = new File(['img'], 'receta.png', { type: 'image/png' })
    await expect(subirImagenCuidado('/cuentas/7', 'jwt-prueba', 'necesidad', id, archivo)).rejects.toThrow('Respuesta perdida')
    await expect(subirImagenCuidado('/cuentas/7', 'jwt-prueba', 'necesidad', id, archivo)).resolves.toBe(id)
    expect(subir).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api).mock.calls.filter(([ruta]) => ruta.endsWith('/subida'))).toHaveLength(1)
  }, 10000)
})

describe('alta conectada de medicamento', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api).mockImplementation(async (ruta) => {
      if (ruta === '/catalogos/unidades') return [{ codigo: 'gotas_prueba', nombre: 'gotas administradas' }]
      if (ruta.endsWith('/cuidados/tipos-necesidad')) return [{ tipo_necesidad_id: 7, nombre: 'Medicamentos', codigo: 'medicamentos', medicamento: true }]
      if (ruta.includes('/cuidados/responsables/')) return [{ usuario_id: cuidador, nombre: 'Cuidador asignado' }]
      if (ruta.endsWith('/necesidades')) return { envejeciente_necesidad_id: id }
      throw new Error('Ruta inesperada: ' + ruta)
    })
  })
  const abrir = () => {
    const registrada = vi.fn()
    const consulta = { sinConexion: false, reintentar: vi.fn(), revisionConsultada: 0 }
    render(<MemoryRouter><RegistroNecesidad base="/cuentas/7" token="jwt-prueba" cuenta={{ cuenta_id: '7', rol: 'cuidador', permisos: ['necesidades:registrar'], tipo: 'organizacion' } as CuentaMe} usuarioId={cuidador} adultoId={id} cola={{ agregar: vi.fn() } as unknown as ColaOperaciones} cancelar={vi.fn()} registrada={registrada}
      adultos={{ ...consulta, datos: { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } }, pagina: 1, cambiar: vi.fn() }}
      tipos={{ ...consulta, datos: [{ tipo_necesidad_id: 7, nombre: 'Medicamentos', codigo: 'medicamentos', medicamento: true }] }} items={{ ...consulta, datos: [{ necesidad_id: 23, tipo_necesidad_id: 7, nombre: 'Administración de medicamento' }] }} prioridades={{ ...consulta, datos: [{ prioridad_id: 1, nombre: 'Alta' }] }} /></MemoryRouter>)
    return registrada
  }
  it('conserva lo escrito al volver y envía cantidad, pauta, cuidador y horario', async () => {
    const u = userEvent.setup(), registrada = abrir()
    await u.selectOptions(await screen.findByLabelText(/Categoría de la necesidad/), '7')
    await u.selectOptions(screen.getByLabelText(/Necesidad del catálogo/), '23')
    await u.selectOptions(screen.getByLabelText(/^Prioridad/), '1')
    await u.type(screen.getByLabelText(/Descripción de la necesidad/), 'Indicación de prueba, sin datos clínicos reales.')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByLabelText(/Cuidador responsable/)).toHaveValue(cuidador)
    await u.type(screen.getByLabelText(/Nombre del medicamento/), 'Medicamento sintético')
    await u.type(screen.getByLabelText(/Cantidad indicada/), '1')
    await u.type(screen.getByLabelText(/Unidad de medida/), 'unidad')
    expect(document.querySelector('datalist option[value="gotas administradas"]')).toBeInTheDocument()
    await u.type(screen.getByLabelText(/Frecuencia indicada de uso/), 'Según indicación sintética')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    await u.click(screen.getByRole('button', { name: 'Volver al paso anterior' }))
    expect(screen.getByLabelText(/Nombre del medicamento/)).toHaveValue('Medicamento sintético')
    expect(screen.getByLabelText(/Cantidad indicada/)).toHaveValue(1)
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    await u.type(screen.getByLabelText(/Horario 1/), '08:00')
    await u.click(screen.getByRole('button', { name: 'Registrar necesidad' }))
    await waitFor(() => expect(registrada).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith(`/cuentas/7/envejecientes/${id}/necesidades`, 'jwt-prueba', 'POST', expect.objectContaining({ cantidad: 1, unidad_medida: 'unidad', usuario_responsable_id: cuidador, medicamento: { nombre: 'Medicamento sintético', frecuencia_uso: 'Según indicación sintética' }, programacion: expect.objectContaining({ frecuencia: 'unica', horas: ['08:00'], fin: 'ocurrencias', ocurrencias: 1 }) }))
  }, 10000)
})
