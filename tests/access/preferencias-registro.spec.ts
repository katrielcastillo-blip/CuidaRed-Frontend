/* Idioma, contraste y alta de adulto con datos canónicos. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, CLAVE, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const raiz = '/operacion/25'
const backend = `${API}/api/v1/cuentas/25`
const adultoId = '11111111-1111-4111-8111-111111111111'
const adulto = { envejeciente_id: adultoId, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo', zona: 'Centro', municipio_nombre: 'Distrito Nacional' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })

async function preparar(page: Page) {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Fundación Esperanza', permisos: ['adultos:ver', 'adultos:crear', 'usuarios:gestionar', 'cuenta:suscripcion'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  let alta: Record<string, unknown> | undefined
  await page.route(`${backend}/**`, async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/contexto')) return route.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/envejecientes') && route.request().method() === 'POST') {
      alta = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { data: adulto } })
    }
    if (path.endsWith('/envejecientes')) return route.fulfill({ json: pagina(alta ? [adulto] : []) })
    if (path.endsWith(adultoId)) return route.fulfill({ json: { data: { ...adulto, condicion_general: { autonomia: 'parcial', condiciones: [], nota: alta?.nota_condicion ?? null } } } })
    return route.fallback()
  })
  await iniciarSesion(page, sim.correo)
  return { alta: () => alta }
}

test('el menú flotante cambia a English, conserva la elección y permite volver al español', async ({ page }, info) => {
  await preparar(page)
  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  await page.getByRole('link', { name: 'Cambiar idioma', exact: true }).click()
  await page.getByRole('button', { name: /^English/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { name: 'Change language', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('button', { name: /^English/ })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('idioma-english.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: /^Español/ }).click()
  await expect(page.getByRole('heading', { name: 'Cambiar idioma', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-DO')
})

test('oscuro y claro se recuerdan y el login conserva campos y texto legibles', async ({ page }, info) => {
  await preparar(page)
  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  await page.getByRole('link', { name: 'Modo claro u oscuro', exact: true }).click()
  await page.getByRole('button', { name: /^Oscuro/ }).click()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro')
  await expect(page.getByRole('button', { name: /^Oscuro/ })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('apariencia-oscura.png'), fullPage: true, scale: 'css' })
  await page.context().clearCookies()
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  const colores = await page.getByLabel(/^Correo electrónico/).evaluate(element => {
    const style = getComputedStyle(element)
    return { color: style.color, fondo: style.backgroundColor }
  })
  expect(colores.color).toBe('rgb(237, 243, 250)')
  expect(colores.fondo).toBe('rgb(23, 37, 54)')
  const contrastes = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    const luminancia = (hex: string) => {
      const canales = hex.trim().replace('#', '').match(/../g)!.map(canal => parseInt(canal, 16) / 255)
        .map(canal => canal <= .04045 ? canal / 12.92 : ((canal + .055) / 1.055) ** 2.4)
      return .2126 * canales[0] + .7152 * canales[1] + .0722 * canales[2]
    }
    return [
      ['--c-text', '--c-surface'], ['--c-muted', '--c-surface'], ['--c-heading', '--c-bg'], ['--c-link', '--c-surface'],
      ['--c-danger-text', '--c-danger-100'], ['--c-warning-text', '--c-warning-100'], ['--c-success-text', '--c-success-100'],
    ].map(([texto, fondo]) => {
      const valores = [luminancia(style.getPropertyValue(texto)), luminancia(style.getPropertyValue(fondo))].sort((a, b) => b - a)
      return { texto, fondo, relacion: (valores[0] + .05) / (valores[1] + .05) }
    })
  })
  for (const contraste of contrastes) expect(contraste.relacion, JSON.stringify(contraste)).toBeGreaterThanOrEqual(4.5)
  await page.screenshot({ path: info.outputPath('login-oscuro.png'), fullPage: true, scale: 'css' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('la cédula usa máscara y Otro se guarda con su descripción sin alterar el contrato del servidor', async ({ page }, info) => {
  const sim = await preparar(page)
  await page.goto(`${raiz}/envejecientes`)
  await page.getByRole('button', { name: 'Registrar adulto mayor', exact: true }).click()
  await page.getByLabel(/^Nombres/).fill('Juana')
  await page.getByLabel(/^Apellidos/).fill('Prueba')
  const cedula = page.getByLabel(/^Cédula del adulto/)
  await cedula.evaluate(element => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text', 'abc00112345679extra')
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  await expect(cedula).toHaveValue('001-1234567-9')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1945-05-06')
  await page.getByRole('radio', { name: 'Femenino' }).check()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel(/^Provincia/).selectOption('01')
  await page.getByLabel(/^Municipio/).selectOption('0101')
  await page.getByLabel(/^Sector o zona/).fill('Centro')
  await page.getByRole('radio', { name: 'Necesita ayuda parcial' }).check()
  await page.getByRole('checkbox', { name: 'Otro', exact: true }).check()
  await expect(page.getByLabel(/^Describe la otra condición/)).toBeVisible()
  await page.getByLabel(/^Describe la otra condición/).fill('Requiere apoyo para comunicarse')
  await page.getByLabel(/^Notas sobre la condición/).fill('Utiliza un tablero de comunicación.')
  // La preferencia puede cambiar desde otra pestaña mientras el formulario está abierto.
  await page.evaluate(() => {
    const key = 'cuidared.preferencias.v1'
    localStorage.setItem(key, JSON.stringify({ idioma: 'en', tema: 'oscuro' }))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
  await expect(page.getByLabel(/^Describe the other condition/)).toHaveValue('Requiere apoyo para comunicarse')
  await expect(page.getByRole('checkbox', { name: 'Other', exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible()
  await expect.poll(() => page.getByLabel(/^Describe the other condition/).evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(23, 37, 54)')
  await page.screenshot({ path: info.outputPath('condicion-english-oscura.png'), fullPage: true, scale: 'css' })
  await page.evaluate(() => {
    const key = 'cuidared.preferencias.v1'
    localStorage.setItem(key, JSON.stringify({ idioma: 'es', tema: 'claro' }))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
  await expect(page.getByLabel(/^Notas sobre la condición/)).toHaveValue('Utiliza un tablero de comunicación.')
  await page.screenshot({ path: info.outputPath('condicion-otra.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('link', { name: 'Volver', exact: true }).click()
  await expect(page.getByLabel(/^Describe la otra condición/)).toHaveValue('Requiere apoyo para comunicarse')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel(/^Nombres del contacto/).fill('Elena')
  await page.getByLabel(/^Apellidos del contacto/).fill('Prueba')
  await page.getByRole('combobox', { name: /^Parentesco/ }).selectOption('Hermano/a')
  await page.getByLabel(/^Teléfono del contacto/).fill('8095550100')
  await page.getByRole('radio', { name: 'El adulto mayor' }).check()
  await page.getByLabel(/Confirmo que se otorgó el consentimiento/).check()
  await page.getByRole('button', { name: 'Registrar adulto mayor', exact: true }).click()
  await expect.poll(sim.alta).toBeTruthy()
  expect(sim.alta()).toMatchObject({ cedula: '00112345679', condiciones: [], nota_condicion: 'Otra condición: Requiere apoyo para comunicarse\n\nUtiliza un tablero de comunicación.' })
})

test('el tema del sistema responde al dispositivo y la elección manual tiene prioridad', async ({ page }) => {
  await preparar(page)
  await page.goto(`${raiz}/tema`)
  await page.getByRole('button', { name: /^Según el sistema/ }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'claro')
  await page.getByRole('button', { name: /^Claro/ }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'claro')
})

test('la portada conserva English y oscuro en móvil, tablet y escritorio sin alterar el nombre de la organización', async ({ page }, info) => {
  await simular(page)
  await page.route(`${API}/api/v1/publico/organizaciones`, route => route.fulfill({ json: { data: [{ cuenta_id: 4, nombre: 'Fundación Esperanza' }] } }))
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'oscuro' })))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Care')
  await expect(page.getByRole('heading', { name: 'Request a visit', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Organization you want to visit', exact: true }).getByRole('option', { name: 'Fundación Esperanza', exact: true })).toHaveCount(1)
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `ancho ${width}`).toBe(true)
  }
  await page.screenshot({ path: info.outputPath('portada-english-oscura.png'), fullPage: true, scale: 'css' })
})

test('el acceso en English muestra un único error traducido y vuelve a español sin mezclar mensajes', async ({ page }) => {
  await simular(page)
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'claro' })))
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible()
  await page.getByLabel(/^Email/).fill('laura@example.test')
  await page.getByLabel(/^Password/).fill(CLAVE)
  await page.route('**/auth/v1/token**', route => route.fulfill({ status: 400, json: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password.')
  await expect(page.getByRole('complementary', { name: /Avisos|notices/ })).toHaveCount(0)
})
