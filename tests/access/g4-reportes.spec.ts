/*
 * g4-reportes.spec.ts — Regresiones de los reportes conectados: el generador del archivo se carga antes de registrar la
 * exportación, «hoy» se actualiza pasada la medianoche y el análisis avanzado vacío se exporta como «sin datos» · ID07, RF-08.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular, type CuentaSim } from './ayudas-fase2'
import { abrirFiltros, entrarEnAvanzado, entrarEnReporte, montarReportes, prefijoApi, ruta, SIN_FILTROS, volverALaPortada, type OpcionesReportes } from './ayudas-reportes'

const PERMISOS = ['adultos:ver', 'adultos:ver-sensible', 'visitas:ver', 'resumen:ver', 'reportes:ver', 'cuenta:suscripcion']
const cuentaDe = (datos: Partial<CuentaSim> = {}) => cuentaActiva({
  cuenta_id: '9007199254740993', nombre: 'Fundación Esperanza', tipo: 'organizacion', rol: 'coordinador', permisos: PERMISOS,
  funcionalidades: ['dashboard_metricas', 'reportes_avanzados'], ...datos,
})

async function abrir(page: Page, opciones: OpcionesReportes = {}) {
  const cuenta = cuentaDe()
  const sim = await simular(page, { cuentas: [cuenta] })
  const api = await montarReportes(page, cuenta, opciones)
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/reportes`)
  await entrarEnReporte(page, 'Adultos mayores registrados')
  return api
}

/** Día del calendario de Santo Domingo de una fecha dada. */
const diaRD = (fecha: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo', dateStyle: 'short' }).format(fecha)

test('si el generador del PDF no carga, no se registra ninguna exportación aunque se reintente', async ({ page }) => {
  test.setTimeout(60_000)
  // Simula una versión nueva publicada: el archivo del generador ya no existe en el servidor.
  await page.route('**/exportarPdf.ts*', (r) => r.abort('failed'))
  const { de, orden } = await abrir(page)
  const exportarPdf = page.getByRole('button', { name: 'Exportar PDF' })
  for (let intento = 0; intento < 2; intento++) {
    await exportarPdf.click()
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo preparar el PDF y no se registró ninguna exportación.' })).toBeVisible()
    await expect(exportarPdf).toBeEnabled()
  }
  // El análisis avanzado sigue la misma regla.
  await volverALaPortada(page)
  await entrarEnAvanzado(page)
  await page.getByRole('button', { name: 'Análisis en PDF' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'no se registró ninguna exportación' })).toBeVisible()
  await page.waitForTimeout(500)
  expect(de(/^\/reportes\/exportaciones$/, 'POST')).toHaveLength(0)
  expect(orden).toEqual([])
})

test('si el generador de Excel no carga, tampoco se registra la exportación', async ({ page }) => {
  await page.route('**/exportarExcel.ts*', (r) => r.abort('failed'))
  const { de } = await abrir(page)
  await page.getByRole('button', { name: 'Exportar Excel' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'No se pudo preparar el archivo de Excel y no se registró ninguna exportación.' })).toBeVisible()
  await page.waitForTimeout(500)
  expect(de(/^\/reportes\/exportaciones$/, 'POST')).toHaveLength(0)
})

test('«Este mes» incluye el día nuevo si la pantalla queda abierta pasada la medianoche', async ({ page }) => {
  // 23:58 del día anterior en Santo Domingo (UTC-4 todo el año): siempre antes de la hora real del servidor simulado.
  const inicio = new Date(new Date(`${diaRD(new Date())}T00:00:00-04:00`).getTime() - 2 * 60_000)
  const despues = new Date(inicio.getTime() + 5 * 60_000)
  await page.clock.install({ time: inicio })
  const { de } = await abrir(page)
  const ultima = () => de(/^\/reportes\/adultos$/).at(-1)?.consulta
  await abrirFiltros(page)
  await page.getByRole('button', { name: 'Este mes' }).click()
  await expect.poll(() => ultima()?.get('filter[hasta]')).toBe(diaRD(inicio))
  expect(ultima()?.get('filter[desde]')).toBe(`${diaRD(inicio).slice(0, 8)}01`)

  await page.clock.fastForward('05:00')
  await expect.poll(() => ultima()?.get('filter[hasta]')).toBe(diaRD(despues))
  expect(ultima()?.get('filter[desde]')).toBe(`${diaRD(despues).slice(0, 8)}01`)
  // El máximo del rango personalizado también es el día nuevo.
  await page.getByRole('button', { name: 'Personalizado' }).click()
  await expect(page.getByLabel('Hasta')).toHaveAttribute('max', diaRD(despues))
})

test('el análisis avanzado sin datos se exporta explicando que no hay datos', async ({ page }) => {
  test.setTimeout(60_000)
  const cuenta = cuentaDe()
  const sim = await simular(page, { cuentas: [cuenta] })
  const { de } = await montarReportes(page, cuenta)
  // Registrada después de montarReportes: tiene prioridad sobre su respuesta con datos.
  await page.route(`${API}${prefijoApi}/reportes/analisis-avanzado*`, (r) => r.fulfill({ json: { data: {
    tipo: 'analisis_avanzado', zona_horaria: 'America/Santo_Domingo', generado_en: '2026-11-20T14:05:00.481+00:00', filtros: SIN_FILTROS,
    vacio: true, comparativo_zonas: [], comparativo_municipios: [], tendencias: [],
  } } }))
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/reportes`)
  await entrarEnAvanzado(page)
  await expect(page.getByText('No hay datos para el análisis avanzado con los filtros seleccionados.')).toBeVisible()
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 45_000 }), page.getByRole('button', { name: 'Análisis en PDF' }).click()])
  const pdf = readFileSync((await descarga.path())!).toString('latin1')
  expect(pdf.startsWith('%PDF')).toBe(true)
  expect(pdf).toContain('No existen datos disponibles para este reporte')
  expect(de(/^\/reportes\/exportaciones$/, 'POST')[0]!.cuerpo).toMatchObject({ tipo: 'analisis_avanzado', formato: 'pdf' })
})
