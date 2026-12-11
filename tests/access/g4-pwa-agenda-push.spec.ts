/*
 * g4-pwa-agenda-push.spec.ts — Regresiones: recarga única tras una versión nueva (vite:preloadError), aviso cuando no se
 * puede consultar la configuración de Web Push, período por omisión de la agenda y alta de tarea sin respuesta del servidor.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const cuentaId = '9007199254740993'
const ruta = `/operacion/${cuentaId}`
const backend = `${API}/api/v1/cuentas/${cuentaId}`
const adultoId = '11111111-1111-4111-8111-111111111111'
const adulto = { envejeciente_id: adultoId, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo', zona: 'Centro', municipio_nombre: 'Distrito Nacional' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })
/** Día del calendario de Santo Domingo, con un desplazamiento en días. */
const diaRD = (desplazamiento = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo', dateStyle: 'short' })
  .format(new Date(Date.now() + desplazamiento * 86_400_000))

/* ───────────── Versión nueva de la app ───────────── */
test('un archivo de la versión anterior que ya no existe recarga la página una sola vez', async ({ page }) => {
  await simular(page, { cuentas: [] })
  await page.goto('/inicio')
  await expect(page.getByLabel(/^Correo electrónico/)).toBeVisible()
  const marcar = (valor: string) => page.evaluate((v) => { (window as unknown as { marca?: string }).marca = v }, valor)
  const marca = () => page.evaluate(() => (window as unknown as { marca?: string }).marca)
  const fallo = () => page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true })))

  await marcar('antes')
  await Promise.all([page.waitForEvent('load'), fallo()])
  expect(await marca()).toBeUndefined()
  expect(await page.evaluate(() => sessionStorage.getItem('cuidared.recarga-por-version'))).not.toBeNull()

  // Si vuelve a fallar enseguida, no hay otra recarga: la pantalla muestra su propio error.
  await expect(page.getByLabel(/^Correo electrónico/)).toBeVisible()
  await marcar('despues')
  await fallo()
  await page.waitForTimeout(700)
  expect(await marca()).toBe('despues')
})

/* ───────────── Web Push ───────────── */
test('si no se puede consultar la configuración de avisos, se explica y se puede reintentar', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Familia CuidaRed', tipo: 'familia', rol: 'coordinador', permisos: ['alertas:ver'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  let disponible = false
  let consultas = 0
  await page.route(`${API}/api/v1/notificaciones-push/configuracion`, (r) => {
    consultas++
    return disponible
      ? r.fulfill({ json: { data: { habilitado: false, clave_publica: null } } })
      : r.fulfill({ status: 503, json: { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'privado' }, requestId: 'prueba' } })
  })
  await page.route(`${backend}/contexto`, (r) => r.fulfill({ json: { data: cuenta } }))
  await page.route(`${backend}/notificaciones-alerta?*`, (r) => r.fulfill({ json: pagina([]) }))
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/alertas?bandeja=avisos`)

  const seccion = page.getByRole('region', { name: 'Notificaciones en este dispositivo' })
  await expect(seccion.getByText('No se pudo comprobar las notificaciones.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Notificaciones de alertas' })).toBeVisible()
  disponible = true
  const antes = consultas
  await seccion.getByRole('button', { name: 'Reintentar' }).click()
  // Con la función apagada y sin dispositivo activo no hay nada que mostrar.
  await expect(seccion).toHaveCount(0)
  expect(consultas).toBeGreaterThan(antes)
})

/* ───────────── Agenda ───────────── */
async function abrirAgenda(page: Page, alta?: (cuerpo: unknown) => void) {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta sintética', permisos: ['adultos:ver', 'agenda:ver', 'agenda:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const consultas: URLSearchParams[] = []
  const cuidador = { usuario_id: sim.usuarioId, cuidador_id: '12', nombre: 'Patricia Prueba' }
  await page.route(`${API}/api/v1/catalogos/prioridades`, (r) => r.fulfill({ json: { data: [{ prioridad_id: 2, nombre: 'Media' }] } }))
  await page.route(`${backend}/**`, async (r) => {
    const url = new URL(r.request().url())
    const path = url.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto]) })
    if (path.endsWith('/asignaciones')) return r.fulfill({ json: { data: { cuidadores: [{ usuario_id: cuidador.usuario_id }] } } })
    if (path.endsWith('/candidatos/agenda')) return r.fulfill({ json: pagina([cuidador]) })
    if (path.endsWith('/tareas') && r.request().method() === 'POST') {
      alta?.(r.request().postDataJSON())
      return r.abort('timedout')
    }
    if (path.endsWith('/tareas')) {
      consultas.push(url.searchParams)
      return r.fulfill({ json: pagina([]) })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/agenda`)
  await expect(page.getByRole('heading', { name: 'Agenda de cuidado' })).toBeVisible()
  return consultas
}

test('la agenda abre en «Hoy y próximas» y los demás períodos envían filtros y orden válidos', async ({ page }) => {
  const consultas = await abrirAgenda(page)
  // Además del listado hay consultas de apoyo (semana, atrasadas y cifras) con otros límites: el listado es el de 20 por página.
  const ultima = () => Object.fromEntries(consultas.filter((consulta) => consulta.get('limit') === '20').at(-1) ?? [])
  await expect.poll(() => ultima()['filter[desde]']).toBe(diaRD())
  expect(ultima()).toEqual({ page: '1', limit: '20', 'filter[desde]': diaRD() })
  await expect(page.getByText('No hay tareas de hoy en adelante con estos filtros.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toBeDisabled()

  const periodo = page.getByRole('combobox', { name: /^Período/ })
  await periodo.selectOption('anteriores')
  await expect.poll(() => ultima()['filter[hasta]']).toBe(diaRD(-1))
  expect(ultima()).toEqual({ page: '1', limit: '20', sort: '-fecha_programada,-hora_programada', 'filter[hasta]': diaRD(-1) })

  await periodo.selectOption('dia')
  await expect(page.getByLabel(/^Fecha programada/)).toHaveValue(diaRD())
  await expect.poll(() => ultima()['filter[hasta]']).toBe(diaRD())
  expect(ultima()['filter[desde]']).toBe(diaRD())

  await periodo.selectOption('todas')
  await expect.poll(() => ultima()).toEqual({ page: '1', limit: '20' })
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(periodo).toHaveValue('proximas')
  await expect.poll(() => ultima()['filter[desde]']).toBe(diaRD())
})

test('elegir un día de la semana equivale a «Un día» y volver a tocarlo regresa a «Hoy y próximas»', async ({ page }) => {
  const consultas = await abrirAgenda(page)
  const ultima = () => Object.fromEntries(consultas.filter((consulta) => consulta.get('limit') === '20').at(-1) ?? [])
  const semana = () => Object.fromEntries(consultas.filter((consulta) => consulta.get('limit') === '100').at(-1) ?? [])
  const hoy = page.getByRole('button', { name: /, hoy/ })
  await expect(hoy).toHaveAttribute('aria-pressed', 'false')
  await hoy.click()
  await expect(hoy).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => ultima()['filter[hasta]']).toBe(diaRD())
  expect(ultima()['filter[desde]']).toBe(diaRD())
  await page.getByRole('button', { name: 'Filtros, 1 activo' }).click()
  await expect(page.getByRole('combobox', { name: /^Período/ })).toHaveValue('dia')
  await page.getByRole('button', { name: 'Listo' }).click()
  await hoy.click()
  await expect.poll(() => ultima()['filter[hasta]']).toBeUndefined()
  expect(ultima()['filter[desde]']).toBe(diaRD())
  // Las flechas cambian la semana que se consulta para marcar los días con tareas.
  const antes = semana()['filter[desde]']
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect.poll(() => semana()['filter[desde]']).not.toBe(antes)
  expect(semana()['filter[hasta]']! > semana()['filter[desde]']!).toBe(true)
})

test('si el alta de una tarea no recibe respuesta, se pide revisar la agenda antes de reintentar', async ({ page }) => {
  let alta: unknown
  await abrirAgenda(page, (cuerpo) => { alta = cuerpo })
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  await page.getByLabel(/^Título de la tarea/).fill('Tomar la presión')
  await page.getByRole('combobox', { name: /^Adulto mayor/ }).selectOption(adultoId)
  await page.getByRole('combobox', { name: /^Cuidador asignado/ }).selectOption('12')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('radio', { name: 'Media' }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(page.getByText('No se pudo confirmar si la tarea se guardó.', { exact: false })).toBeVisible()
  await expect(page.getByText('comprueba si aparece en la agenda antes de volver a crearla', { exact: false })).toBeVisible()
  expect(alta).toMatchObject({ titulo: 'Tomar la presión', envejeciente_id: adultoId, cuidador_id: '12' })
})
