/* Acceso legible y navegación de registro sin controles duplicados. Servicios interceptados. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test } from '@playwright/test'
import { simular } from './ayudas-fase2'

test('el acceso deja el logo despejado y las opciones de cuenta con iconos', async ({ page, isMobile }, info) => {
  await simular(page)
  const vistas = isMobile ? [[320, 640], [360, 640], [390, 844], [428, 926]] : [[1280, 720], [1366, 768], [1100, 640]]
  for (const [width, height] of vistas) {
    await page.setViewportSize({ width, height })
    await page.goto('/inicio')
    await expect(page.getByLabel(/^Correo electrónico/)).toBeVisible()
    await page.evaluate(async () => { await document.fonts.ready })
    const logo = page.getByRole('img', { name: 'CuidaRed', exact: true })
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    const marca = (await logo.boundingBox())!
    const campo = (await page.getByLabel(/^Correo electrónico/).boundingBox())!
    const volver = (await page.getByRole('link', { name: 'Volver a la portada', exact: true }).boundingBox())!
    expect(marca.y + marca.height).toBeLessThan(campo.y)
    expect(volver.x + volver.width <= marca.x || volver.y + volver.height <= marca.y).toBe(true)
    const opciones = page.getByRole('navigation', { name: 'Opciones de cuenta' })
    const activar = opciones.getByRole('link', { name: 'Activar cuenta', exact: true })
    const crear = opciones.getByRole('link', { name: 'Crear cuenta', exact: true })
    await expect(activar.locator('svg')).toHaveCount(1)
    await expect(crear.locator('svg')).toHaveCount(1)
    for (const control of [activar, crear, page.getByRole('button', { name: 'Iniciar sesión', exact: true })]) {
      await expect(control).toBeInViewport({ ratio: 1 })
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    }
    const medidas = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, alto: document.documentElement.scrollHeight, disponible: innerWidth, ventana: innerHeight }))
    expect(medidas.ancho).toBeLessThanOrEqual(medidas.disponible)
    expect(medidas.alto).toBeLessThanOrEqual(medidas.ventana + 1)
    if (isMobile && height >= 800) {
      expect(marca.y).toBeGreaterThan(height * 0.12)
      const legales = (await page.getByRole('navigation', { name: 'Avisos legales', exact: true }).boundingBox())!
      expect(height - legales.y - legales.height).toBeLessThanOrEqual(32)
    }
    await page.screenshot({ path: info.outputPath(`login-${width}-${height}.png`), fullPage: true, scale: 'css' })
  }
})

test('la flecha del registro vuelve entre pasos y conserva los datos escritos', async ({ page }, info) => {
  const sim = await simular(page)
  await page.goto('/crear-cuenta')
  await expect(page.getByRole('button', { name: 'Volver a la portada', exact: true })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Volver a la portada', exact: true })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Familia', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel(/^Cédula/).fill('00112345678')
  await page.getByLabel(/^Nombres/).fill('Ana')
  await page.getByLabel(/^Apellidos/).fill('Pérez')
  await page.getByLabel(/^Correo electrónico/).fill('ana@example.test')
  const atras = page.getByRole('button', { name: 'Volver al paso anterior', exact: true })
  await expect(atras).toHaveCount(1)
  await expect(atras).toHaveText('')
  await expect(atras.locator('svg')).toHaveCount(1)
  await expect(page.locator('form').getByRole('button', { name: /^Volver/ })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('registro-datos.png'), fullPage: true, scale: 'css' })
  await atras.click()
  await expect(page.getByRole('radio', { name: 'Familia', exact: true })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByLabel(/^Nombres/)).toHaveValue('Ana')
  await expect(page.getByLabel(/^Correo electrónico/)).toHaveValue('ana@example.test')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByLabel(/^Confirmar contraseña/)).toBeVisible()
  await page.getByRole('button', { name: 'Volver al paso anterior', exact: true }).click()
  await expect(page.getByLabel(/^Nombres/)).toHaveValue('Ana')
  expect(sim.peticiones.some((peticion) => peticion.ruta.endsWith('/signup'))).toBe(false)
})
