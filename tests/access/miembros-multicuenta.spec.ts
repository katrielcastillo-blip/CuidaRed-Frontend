/* Una identidad, varias membresías y permisos independientes. Auth/API interceptadas. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, invitacionPendiente, miembro, simular } from './ayudas-fase2'

const correo = 'persona.existente@example.test'
const cedula = '00100021003'
const organizacion = () => cuentaActiva({ cuenta_id: '92', nombre: 'Fundación Multicuenta', es_titular: true })

async function formulario(page: Page) {
  await page.goto('/cuenta/miembros?vista=invitar')
  await page.getByLabel(/^Nombre/).fill('Persona')
  await page.getByLabel(/^Apellido/).fill('Existente')
  await page.getByLabel(/^Correo electrónico/).fill(correo)
  await page.getByLabel(/^Cédula/).fill('001-0002100-3')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('radio', { name: /^Coordinador/ }).check()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
}

test('invita el correo existente a otra cuenta sin pedirle activar otra identidad', async ({ page }) => {
  const sim = await simular(page, { cuentas: [organizacion()] })
  let cuerpo: Record<string, unknown> | undefined
  await page.route(`${API}/api/v1/cuentas/92/miembros`, async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    cuerpo = route.request().postDataJSON()
    const persona = miembro('58', 'Persona', 'Existente', 'coordinador', 'pendiente')
    persona.usuario.correo = correo
    await route.fulfill({ status: 201, json: { data: { ...persona, usuario_existente: true } } })
  })
  await iniciarSesion(page, sim.correo)
  await formulario(page)
  await expect(page.getByText(/Puedes invitar a un correo que ya usa CuidaRed/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.getByText(correo, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Agregar miembro' }).click()
  await expect(page.getByText(`Invitación enviada a ${correo}. Verá la invitación al iniciar sesión.`, { exact: true })).toBeVisible()
  expect(cuerpo).toEqual({ correo, cedula, nombres: 'Persona', apellidos: 'Existente', rol: 'coordinador' })
})

test('un correo y cédula que no coinciden muestran una sola ayuda y conservan los datos', async ({ page }) => {
  const sim = await simular(page, { cuentas: [organizacion()] })
  await page.route(`${API}/api/v1/cuentas/92/miembros`, async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fulfill({ status: 409, json: { error: { code: 'IDENTITY_MISMATCH', message: 'mensaje_privado' } } })
  })
  await iniciarSesion(page, sim.correo)
  await formulario(page)
  await page.getByRole('button', { name: 'Agregar miembro' }).click()
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(page.getByRole('alert')).toContainText('pídele la cédula que aparece en Mi perfil')
  await expect(page.getByText(correo, { exact: true })).toBeVisible()
  await page.getByRole('banner').getByRole('link', { name: 'Volver', exact: true }).click()
  await page.getByRole('banner').getByRole('link', { name: 'Volver', exact: true }).click()
  await expect(page.getByLabel(/^Correo electrónico/)).toHaveValue(correo)
  await expect(page.getByLabel(/^Cédula/)).toHaveValue(cedula)
  await expect(page.locator('body')).not.toContainText('mensaje_privado')
})

test('el cuidador de Familia acepta desde Inicio y cambia a Organización con otro rol', async ({ page }) => {
  const familia = cuentaActiva({ cuenta_id: '91', nombre: 'Familia Multicuenta', tipo: 'familia', rol: 'cuidador', permisos: ['adultos:ver'] })
  const invitacion = invitacionPendiente({ cuenta_id: '92', nombre: 'Fundación Multicuenta', membresia_id: '58', rol: 'coordinador' })
  const sim = await simular(page, { cuentas: [familia, invitacion] })
  await page.route(`${API}/api/v1/cuentas/*/contexto`, async route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)
    const cuenta = sim.cuentas().find(c => c.cuenta_id === id && c.estado_membresia === 'activa')
    await route.fulfill(cuenta ? { json: { data: cuenta } } : { status: 404, json: { error: { code: 'NOT_FOUND' } } })
  })
  let consultasVisitasFamilia = 0
  await page.route(`${API}/api/v1/cuentas/91/visitas*`, async route => {
    consultasVisitasFamilia++
    await route.fulfill({ status: 403, json: { error: { code: 'FORBIDDEN' } } })
  })
  await page.route(`${API}/api/v1/me/membresias/58/aceptar`, async route => {
    const destino = sim.cuentas().find(c => c.cuenta_id === '92')!
    Object.assign(destino, cuentaActiva({ cuenta_id: '92', nombre: destino.nombre, rol: 'coordinador', permisos: ['adultos:ver', 'visitas:ver', 'visitas:programar', 'visitas:autorizar'] }))
    delete destino.membresia_id
    await route.fulfill({ json: { data: { membresia_id: '58', cuenta_id: '92', estado: 'activa', rol: 'coordinador' } } })
  })
  await page.route(`${API}/api/v1/cuentas/92/visitas*`, route => route.fulfill({ json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } }))
  await iniciarSesion(page, sim.correo)
  await expect(page).toHaveURL(/\/operacion\/91\/cuenta$/)
  const pendientes = page.getByTestId('invitaciones-pendientes')
  await expect(pendientes).toContainText('Fundación Multicuenta')
  await pendientes.getByRole('button', { name: 'Aceptar', exact: true }).click()
  await expect(pendientes).toHaveCount(0)
  await page.goto('/cuenta')
  const cuentas = page.getByTestId('cuentas-conectadas')
  await expect(cuentas.getByRole('button', { name: /Familia Multicuenta/ })).toContainText('Cuidador')
  await expect(cuentas.getByRole('button', { name: /Fundación Multicuenta/ })).toContainText('Coordinador')
  await cuentas.getByRole('button', { name: /Fundación Multicuenta/ }).click()
  await expect(cuentas.getByRole('button', { name: /Fundación Multicuenta/ })).toHaveAttribute('aria-current', 'true')
  await page.goto('/inicio')
  await expect(page).toHaveURL(/\/operacion\/92\/cuenta$/)
  await page.goto('/operacion/92/visitas')
  await expect(page.getByRole('button', { name: 'Programar visita', exact: true })).toBeVisible()
  await page.goto('/cuenta')
  await cuentas.getByRole('button', { name: /Familia Multicuenta/ }).click()
  await page.goto('/inicio')
  await expect(page).toHaveURL(/\/operacion\/91\/cuenta$/)
  await page.goto('/operacion/91/visitas')
  await expect(page.getByText('No tienes acceso a este módulo de la cuenta.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Programar visita', exact: true })).toHaveCount(0)
  expect(consultasVisitasFamilia).toBe(0)
})
