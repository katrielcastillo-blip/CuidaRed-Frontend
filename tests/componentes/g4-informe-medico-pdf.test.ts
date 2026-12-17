/*
 * g4-informe-medico-pdf.test.ts — El PDF del informe médico no deja texto fuera de los márgenes con nombres largos
 * (adulto, cuenta y quién lo generó): lo pasa a la línea siguiente o, en el pie, lo recorta con «...».
 * Módulo: pruebas (ID07).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { describe, expect, it, vi } from 'vitest'
import type { InformeMedicoApi } from '@/features/access-real/api/reportes'

type Trazo = { lineas: string[]; x: number; y: number; alineacion: string; anchos: number[] }
const trazos: Trazo[] = []

// Envuelve jsPDF para anotar cada texto dibujado con su posición y el ancho que ocupa con la fuente activa.
vi.mock('jspdf', async (importOriginal) => {
  const real = await importOriginal<typeof import('jspdf')>()
  function JsPdfEspia(this: unknown, ...args: ConstructorParameters<typeof real.jsPDF>) {
    const doc = new real.jsPDF(...args)
    const text = doc.text.bind(doc)
    doc.text = ((texto: string | string[], x: number, y: number, opciones?: { align?: string }, ...resto: unknown[]) => {
      const lineas = (Array.isArray(texto) ? texto : [texto]).flatMap((linea) => String(linea).split('\n'))
      trazos.push({ lineas, x, y, alineacion: opciones?.align ?? 'left', anchos: lineas.map((linea) => doc.getTextWidth(linea)) })
      return (text as (...a: unknown[]) => unknown)(texto, x, y, opciones, ...resto)
    }) as typeof doc.text
    return doc
  }
  return { ...real, jsPDF: JsPdfEspia, default: JsPdfEspia }
})

const largo = (base: string, total: number) => base.repeat(Math.ceil(total / base.length)).slice(0, total).trim()

const informe: InformeMedicoApi = {
  informe_id: '9a3c5e10-2b4f-4c6d-8e1a-7f0b9c2d3e41', generado_en: '2026-11-20T14:07:30.112+00:00',
  generado_por: { nombres: largo('Altagracia Mercedes ', 60), apellidos: largo('Fernández Rodríguez ', 60), rol: 'coordinador' },
  cuenta: { nombre: largo('Fundación Comunitaria para el Cuidado del Adulto Mayor ', 120) },
  aviso: 'CuidaRed no diagnostica ni sustituye al médico tratante.', secciones_omitidas: ['indicaciones', 'riesgo', 'visitas'],
  identificacion: {
    envejeciente_id: '0b6e1f0e-5c8f-4a51-9f8e-2d9d7a1c4b10', nombres: largo('María de los Ángeles ', 60), apellidos: largo('Peña Santana ', 60),
    cedula: '00112345678', fecha_nacimiento: '1944-03-12', edad: 82, sexo: 'F', municipio: { codigo: '0101', nombre: 'Santo Domingo de Guzmán' },
    provincia: { codigo: '01', nombre: 'Distrito Nacional' }, estado: 'activo',
  },
  riesgo: null, indicaciones: null, visitas: null,
}

describe('PDF del informe médico con nombres largos', () => {
  it('ningún texto sobrepasa los márgenes de 15 mm y los datos largos ocupan varias líneas', async () => {
    const { generarInformePdf } = await import('@/features/access-real/operacion/informe-medico-pdf')
    const doc = await generarInformePdf(informe)
    const ancho = doc.internal.pageSize.getWidth()
    const fuera = trazos.flatMap((trazo) => trazo.lineas.map((linea, i) => {
      const w = trazo.anchos[i]!
      const [izquierda, derecha] = trazo.alineacion === 'right' ? [trazo.x - w, trazo.x] : trazo.alineacion === 'center' ? [trazo.x - w / 2, trazo.x + w / 2] : [trazo.x, trazo.x + w]
      return izquierda < 15 - 0.5 || derecha > ancho - 15 + 0.5 ? `${linea} (${izquierda.toFixed(1)}–${derecha.toFixed(1)} mm)` : null
    })).filter(Boolean)
    expect(fuera).toEqual([])

    const dibujado = (inicio: string) => trazos.find((trazo) => trazo.lineas[0]?.startsWith(inicio))
    expect(dibujado('María de los')!.lineas.length).toBeGreaterThan(1)
    expect(dibujado('Generado el')!.lineas.length).toBeGreaterThan(1)
    expect(dibujado('Fundación Comunitaria')!.lineas.length).toBeGreaterThan(1)
    // En el pie no hay espacio para otra línea: se recorta.
    expect(trazos.some((trazo) => trazo.y > 280 && trazo.lineas[0]!.startsWith('Generado el') && trazo.lineas[0]!.endsWith('...'))).toBe(true)
  })
})
