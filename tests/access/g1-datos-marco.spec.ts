/*
 * g1-datos-marco.spec.ts — Datos y marco del modo conectado: un refresco fallido del contexto no desmonta el formulario
 * que se está llenando; Atrás (navegador o Android) cierra la hoja «Más» y el menú de ayuda; Miembros conserva el menú
 * lateral en escritorio; el temporizador de 30 s solo refresca el contexto y la campana (el panel de Inicio cada 2 min).
 * Corre en el proyecto `desktop` (cada prueba fija su ancho). Mocks con page.route, como el resto de las pruebas de acceso.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { expect, test, type Page } from '@playwright/test'
import { API, iniciarSesion } from './ayudas-fase2'
import { prefijoApi } from './ayudas-reportes'
import { cuentaCompleta, montar, ruta } from './ayudas-responsive'

test.beforeEach(({ browserName: _navegador }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Cada prueba fija su propio viewport.')
  test.setTimeout(90_000)
})

const MOVIL = { width: 390, height: 844 }

async function entrar(page: Page, seccion: string, rol: 'administrador' | 'coordinador', tamano = MOVIL) {
  const { sim } = await montar(page, { cuenta: cuentaCompleta({ rol, nombre: 'Cuenta de prueba' }) })
  await page.setViewportSize(tamano)
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/${seccion}`)
  await expect(page.getByText('Consultando…')).toHaveCount(0, { timeout: 10_000 })
}

test('un refresco fallido del contexto conserva la pantalla y el formulario a medio llenar', async ({ page }) => {
  await entrar(page, 'envejecientes', 'coordinador')
  let fallar = false
  await page.route(`${API}${prefijoApi}/contexto`, (route) => fallar
    ? route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'mensaje_privado' } } })
    : route.fallback())
  await page.getByRole('button', { name: 'Registrar adulto mayor' }).click()
  const nombres = page.getByLabel(/^Nombres/)
  await nombres.fill('Juana')

  for (const motivo of ['503', 'sin red'] as const) {
    fallar = true
    if (motivo === 'sin red') await page.unroute(`${API}${prefijoApi}/contexto`)
    if (motivo === 'sin red') await page.route(`${API}${prefijoApi}/contexto`, (route) => route.abort('internetdisconnected'))
    // Volver a la app (o el temporizador de 30 s) consulta otra vez el contexto, ahora con la señal caída.
    const consulta = page.waitForRequest((request) => request.url().endsWith(`${prefijoApi}/contexto`))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await consulta
    await expect(page.getByText(/No se pudo consultar/)).toHaveCount(0)
    await expect(nombres).toHaveValue('Juana')
    await expect(nombres).toBeVisible()
    await page.waitForTimeout(2_100) // el Portal agrupa los avisos de «volver a la app» que llegan en menos de 2 s
  }
  await nombres.fill('Juana María')
  await expect(nombres).toHaveValue('Juana María')
})

test('Atrás cierra la hoja «Más» y el menú de ayuda, y no los vuelve a abrir al ir adelante', async ({ page }) => {
  await entrar(page, 'cuenta', 'administrador')
  const nav = page.getByRole('navigation', { name: 'Módulos de la cuenta' })
  await nav.getByRole('link', { name: 'Adultos' }).click()
  await expect(page).toHaveURL(`${ruta}/envejecientes`)

  await nav.getByRole('button', { name: 'Más' }).click()
  const hoja = page.getByRole('dialog', { name: 'Más opciones' })
  await expect(hoja).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(`${ruta}/cuenta`)
  await expect(hoja).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('')
  await page.goForward()
  await expect(page).toHaveURL(`${ruta}/envejecientes`)
  await expect(hoja).toHaveCount(0)

  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  const ayuda = page.getByRole('dialog', { name: 'Ayuda' })
  await expect(ayuda).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(`${ruta}/cuenta`)
  await expect(ayuda).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ayuda', exact: true })).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('')
})

test('Miembros conserva el menú lateral en escritorio y la barra inferior en el teléfono', async ({ page }) => {
  await entrar(page, 'miembros', 'administrador', { width: 1280, height: 800 })
  const menu = page.getByRole('navigation', { name: 'Módulos de la cuenta' })
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Miembros' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Miembros de la cuenta' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar miembro', exact: true })).toBeVisible()
  await menu.getByRole('link', { name: 'Adultos' }).click()
  await expect(page).toHaveURL(`${ruta}/envejecientes`)

  await page.setViewportSize(MOVIL)
  await page.goBack()
  await expect(page).toHaveURL(`${ruta}/miembros`)
  const barra = page.getByRole('navigation', { name: 'Módulos de la cuenta' })
  await expect(barra.getByRole('link', { name: 'Miembros' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Cuenta de prueba' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Miembros', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar miembro', exact: true })).toBeVisible()
})

test('cada 30 s solo se refrescan el contexto y la campana; el panel de Inicio, cada 2 min', async ({ page }) => {
  await page.clock.install()
  const consultas: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() === 'GET' && pathname.startsWith(prefijoApi)) consultas.push(pathname.slice(prefijoApi.length))
  })
  await entrar(page, 'cuenta', 'administrador', { width: 1280, height: 800 })
  await expect(page.getByRole('region', { name: 'Resumen de hoy' })).toBeVisible()
  const contar = (sub: string) => consultas.filter((ruta) => ruta === sub).length
  const panel = () => contar('/resumen-casos/indicadores') + contar('/envejecientes') + contar('/visitas')
  await expect.poll(panel).toBeGreaterThan(0)
  const inicio = { contexto: contar('/contexto'), panel: panel() }

  await page.clock.runFor(30_000)
  await expect.poll(() => contar('/contexto')).toBe(inicio.contexto + 1)
  await page.waitForTimeout(500)
  expect(panel()).toBe(inicio.panel)

  await page.clock.runFor(90_000)
  await expect.poll(() => contar('/contexto')).toBe(inicio.contexto + 4)
  await expect.poll(panel).toBeGreaterThan(inicio.panel)
})
