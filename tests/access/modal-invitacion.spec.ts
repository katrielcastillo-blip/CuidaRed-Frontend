/* Invitaciones centradas, foco, animación local y acciones reales interceptadas. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, invitacionPendiente, simular } from './ayudas-fase2'

async function preparar(page: Page, varias = false) {
  const familia = cuentaActiva({ cuenta_id: '91', nombre: 'Familia de Prueba', tipo: 'familia', rol: 'cuidador', permisos: ['adultos:ver'] })
  const cuentas = [familia, invitacionPendiente({ cuenta_id: '92', nombre: 'Fundación de Prueba', membresia_id: '58', rol: 'cuidador' })]
  if (varias) cuentas.push(invitacionPendiente({ cuenta_id: '93', nombre: 'Otra Organización', membresia_id: '59', rol: 'coordinador' }))
  const sim = await simular(page, { cuentas })
  await page.route(`${API}/api/v1/cuentas/*/contexto`, async ruta => {
    const id = new URL(ruta.request().url()).pathname.split('/').at(-2)
    const cuenta = sim.cuentas().find(c => c.cuenta_id === id && c.estado_membresia === 'activa')
    await ruta.fulfill(cuenta ? { json: { data: cuenta } } : { status: 404, json: { error: { code: 'NOT_FOUND' } } })
  })
  return sim
}
const modal = (page: Page) => page.getByRole('dialog', { name: 'Invitación a una cuenta', exact: true })

test('se centra, reproduce el sticker sin controles y conserva la invitación al cerrar', async ({ page }, info) => {
  const externas: string[] = []
  page.on('request', req => { if (/lottie\.host|lottiefiles\.com/.test(req.url())) externas.push(req.url()) })
  const sim = await preparar(page)
  await iniciarSesion(page, sim.correo)
  const ventana = modal(page)
  await expect(ventana).toContainText('Te invitaron a Fundación de Prueba con el rol de Cuidador.')
  const animacion = ventana.getByTestId('animacion-invitacion')
  await expect(animacion).toHaveAttribute('data-estado', 'animada')
  await expect(animacion.locator('svg')).toBeVisible()
  const inicial = await animacion.locator('svg').innerHTML()
  await expect.poll(() => animacion.locator('svg').innerHTML()).not.toBe(inicial)
  await expect(ventana.locator('iframe, video')).toHaveCount(0)
  await expect(animacion.locator('button')).toHaveCount(0)
  await ventana.evaluate(async d => { await Promise.all(d.getAnimations().map(a => a.finished)) })
  const caja = (await ventana.boundingBox())!, vista = page.viewportSize()!
  expect(Math.abs(caja.x + caja.width / 2 - vista.width / 2)).toBeLessThan(2)
  expect(Math.abs(caja.y + caja.height / 2 - vista.height / 2)).toBeLessThan(2)
  const aceptar = (await ventana.getByRole('button', { name: 'Aceptar', exact: true }).boundingBox())!
  const rechazar = (await ventana.getByRole('button', { name: 'Rechazar', exact: true }).boundingBox())!
  expect(aceptar.height).toBeGreaterThanOrEqual(48)
  expect(Math.abs(aceptar.width - rechazar.width)).toBeLessThan(1)
  await page.keyboard.press('Tab')
  expect(await ventana.evaluate(d => d.contains(document.activeElement))).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.screenshot({ path: info.outputPath('invitacion-modal.png'), scale: 'css' })
  await ventana.getByRole('button', { name: 'Cerrar invitación' }).click()
  await expect(ventana).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ver invitaciones pendientes' })).toBeVisible()
  expect(sim.llamadas('POST', '/me/membresias/58/rechazar')).toHaveLength(0)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await expect(ventana).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver invitaciones pendientes' }).click()
  await expect(ventana).toBeVisible()
  expect(externas).toEqual([])
})

test('bloquea cierre y doble envío mientras procesa y avanza a la siguiente invitación', async ({ page }) => {
  const sim = await preparar(page, true)
  let liberar: () => void = () => {}
  const respuesta = new Promise<void>(resolve => { liberar = resolve })
  let peticiones = 0
  await page.route(`${API}/api/v1/me/membresias/58/rechazar`, async ruta => {
    peticiones++
    await respuesta
    await ruta.fulfill({ status: 204 })
  })
  await iniciarSesion(page, sim.correo)
  const ventana = modal(page)
  await ventana.getByRole('button', { name: 'Rechazar', exact: true }).click()
  await expect(ventana.getByRole('button', { name: 'Aceptar', exact: true })).toBeDisabled()
  await expect(ventana.getByRole('button', { name: 'Cerrar invitación' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(ventana).toBeVisible()
  liberar()
  await expect(ventana).toContainText('Otra Organización')
  await expect(ventana).not.toContainText('Fundación de Prueba')
  expect(peticiones).toBe(1)
})

test('el movimiento reducido y el modo oscuro se ajustan a 320 px', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'es', tema: 'oscuro' })))
  const sim = await preparar(page)
  await iniciarSesion(page, sim.correo)
  const ventana = modal(page)
  await expect(ventana.getByTestId('animacion-invitacion')).toHaveAttribute('data-estado', 'estatica')
  expect(await ventana.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true)
  const caja = (await ventana.boundingBox())!
  expect(caja.x).toBeGreaterThanOrEqual(16)
  expect(caja.y).toBeGreaterThanOrEqual(16)
  expect(caja.height).toBeLessThanOrEqual(536)
  await page.screenshot({ path: info.outputPath('invitacion-oscuro-320.png'), scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(ventana).toHaveCount(0)
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'oscuro' })))
  await page.reload()
  const english = page.getByRole('dialog', { name: 'Account invitation', exact: true })
  await expect(english).toContainText('Fundación de Prueba')
  await expect(english.getByRole('button', { name: 'Accept', exact: true })).toBeVisible()
  await expect(english.getByRole('button', { name: 'Reject', exact: true })).toBeVisible()
  expect(await english.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('invitacion-english-320.png'), scale: 'css' })
})

test('si falla la animación conserva los detalles y permite aceptar', async ({ page }) => {
  const sim = await preparar(page)
  await page.route('**/invitacion-cuenta.json', ruta => ruta.fulfill({ status: 404, body: '' }))
  await iniciarSesion(page, sim.correo)
  const ventana = modal(page)
  await expect(ventana.getByTestId('animacion-invitacion')).toHaveAttribute('data-estado', 'error')
  await expect(ventana).toContainText('Fundación de Prueba')
  await ventana.getByRole('button', { name: 'Aceptar', exact: true }).click()
  await expect(ventana).toHaveCount(0)
  expect(sim.llamadas('POST', '/me/membresias/58/aceptar')).toHaveLength(1)
})
