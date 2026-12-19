/* Catálogos de plataforma en formularios reales: API/Auth interceptadas, sin datos ni altas remotas. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

test('condiciones y parentescos publicados llegan al formulario sin perder el borrador', async ({ page }) => {
  const cuentaId = '731'
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Organización de prueba', permisos: ['adultos:ver', 'adultos:crear'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const base = `${API}/api/v1/cuentas/${cuentaId}`
  let nombreCondicion = 'Apoyo inicial publicado'
  let solicitudes = 0
  let alta: Record<string, unknown> | undefined
  await page.route(`${API}/api/v1/catalogos/condiciones-generales`, r => {
    solicitudes++
    return r.fulfill({ json: { data: [{ codigo: 'apoyo_dinamico', nombre: nombreCondicion }] } })
  })
  await page.route(`${API}/api/v1/catalogos/parentescos`, r => r.fulfill({ json: { data: [{ codigo: 'persona_apoyo', nombre: 'Persona de apoyo publicada' }] } }))
  await page.route(`${base}/**`, r => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/envejecientes') && r.request().method() === 'POST') {
      alta = r.request().postDataJSON()
      return r.fulfill({ status: 201, json: { data: { envejeciente_id: '11111111-1111-4111-8111-111111111111', nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' } } })
    }
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } })
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`/operacion/${cuentaId}/envejecientes`)
  await page.getByRole('button', { name: 'Registrar adulto mayor' }).click()
  await page.getByLabel(/^Nombres/).fill('Juana')
  await page.getByLabel(/^Apellidos/).fill('Prueba')
  await page.getByLabel(/^Cédula del adulto/).fill('00112345679')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1945-05-06')
  await page.getByRole('radio', { name: 'Femenino' }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^Provincia/).selectOption('01')
  await page.getByLabel(/^Municipio/).selectOption('0101')
  await page.getByLabel(/^Sector o zona/).fill('Sector que no se debe perder')
  await page.getByRole('radio', { name: 'Necesita ayuda parcial' }).check()
  await page.getByRole('checkbox', { name: 'Apoyo inicial publicado' }).check()
  nombreCondicion = 'Apoyo actualizado desde plataforma'
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('checkbox', { name: nombreCondicion })).toBeChecked()
  expect(solicitudes).toBeGreaterThanOrEqual(2)
  await expect(page.getByLabel(/^Sector o zona/)).toHaveValue('Sector que no se debe perder')
  await page.getByRole('checkbox', { name: 'Otro', exact: true }).check()
  await page.getByLabel(/^Describe la otra condición/).fill('Otro apoyo descrito sin modificar el catálogo')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^Nombres del contacto/).fill('Elena')
  await page.getByLabel(/^Apellidos del contacto/).fill('Prueba')
  await page.getByLabel(/^Parentesco/).selectOption('Persona de apoyo publicada')
  await page.getByLabel(/^Teléfono del contacto/).fill('8095550100')
  await page.getByRole('radio', { name: 'El adulto mayor' }).check()
  await page.getByLabel(/Confirmo que se otorgó el consentimiento/).check()
  await page.getByRole('button', { name: 'Registrar adulto mayor', exact: true }).click()
  await expect.poll(() => alta).toMatchObject({
    condiciones: ['apoyo_dinamico'], zona: 'Sector que no se debe perder',
    nota_condicion: 'Otra condición: Otro apoyo descrito sin modificar el catálogo',
    contactos: [{ parentesco: 'Persona de apoyo publicada' }],
  })
})
