/* Ayuda móvil: una sola capa visible, navegación anidada e iconos distintos. Servicios sintéticos. */
import { expect, test } from '@playwright/test'
import { abrirOperacion, ruta } from './ayudas-responsive'

for (const [width, height] of [[320, 568], [390, 844], [768, 800], [1280, 800]]) {
  test(`ayuda sin logo detrás y preguntas dentro de Aprende a ${width}px`, async ({ page }, info) => {
    await abrirOperacion(page, 'cuenta')
    await page.setViewportSize({ width, height })
    const abrir = page.getByRole('button', { name: 'Ayuda', exact: true })
    await abrir.click()
    const menu = page.getByRole('dialog', { name: 'Ayuda', exact: true })
    await expect(page.locator('button[aria-label="Ayuda"]')).toHaveCSS('opacity', '0')
    await expect(menu.getByRole('link')).toHaveCount(5)
    await expect(menu.getByRole('link', { name: 'Preguntas frecuentes' })).toHaveCount(0)
    const asistente = menu.getByRole('button', { name: 'Asistente operativo' })
    const soporte = menu.getByRole('link', { name: 'Contactar soporte' })
    expect(await asistente.locator('svg path').getAttribute('d')).not.toBe(await soporte.locator('svg path').getAttribute('d'))
    for (const control of await menu.locator('a, button').all()) await expect(control).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(menu).toHaveCSS('opacity', '1')
    await page.screenshot({ path: info.outputPath(`ayuda-${width}.png`), scale: 'css' })
    await menu.getByRole('link', { name: 'Aprende a usar CuidaRed' }).click()
    await page.getByRole('region', { name: 'Preguntas frecuentes', exact: true }).getByRole('link', { name: /Preguntas frecuentes/ }).click()
    await expect(page).toHaveURL(`${ruta}/preguntas`)
    await expect(page.getByRole('searchbox', { name: 'Buscar una pregunta' })).toBeVisible()
    await page.getByRole('banner').getByRole('link', { name: 'Volver', exact: true }).click()
    await expect(page).toHaveURL(`${ruta}/aprende`)
  })
}

test('la ayuda cabe con poca altura y texto ampliado; cerrar devuelve el foco', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrirOperacion(page, 'cuenta')
  await page.setViewportSize({ width: 360, height: 400 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  const abrir = page.getByRole('button', { name: 'Ayuda', exact: true })
  await abrir.click()
  const menu = page.getByRole('dialog', { name: 'Ayuda', exact: true })
  await expect(menu.getByRole('button', { name: 'Cerrar ayuda' })).toBeInViewport({ ratio: 1 })
  expect(await menu.locator('ul').evaluate(e => e.scrollHeight > e.clientHeight)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(abrir).toBeFocused()
})

test('hay una sola ayuda flotante en módulos, pantallas secundarias y formularios', async ({ page }) => {
  await abrirOperacion(page, 'necesidades')
  const ayuda = page.getByRole('button', { name: 'Ayuda', exact: true })
  for (const seccion of ['necesidades', 'agenda', 'visitas', 'solicitudes-visita', 'reportes', 'auditoria', 'suscripcion', 'notificaciones', 'conexion', 'aprende', 'preguntas', 'idioma', 'tema', 'accesibilidad', 'soporte']) {
    await page.goto(`${ruta}/${seccion}`)
    await expect(ayuda).toHaveCount(1)
    await expect(ayuda).toBeInViewport({ ratio: 1 })
  }
  await page.goto(`${ruta}/necesidades`)
  await page.getByRole('button', { name: 'Registrar necesidad', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registrar necesidad', exact: true, level: 1 })).toBeVisible()
  await expect(ayuda).toHaveCount(1)
  await ayuda.click()
  const menu = page.getByRole('dialog', { name: 'Ayuda', exact: true })
  await expect(menu.getByRole('button', { name: 'Asistente operativo' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Contactar soporte' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(ayuda).toBeFocused()
})
