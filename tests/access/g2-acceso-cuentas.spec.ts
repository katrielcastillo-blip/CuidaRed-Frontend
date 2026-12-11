/*
 * g2-acceso-cuentas.spec.ts — Regresiones del grupo «acceso y cuentas»: teléfono validado y normalizado (activación y
 * Mi perfil), contraseña guardada una sola vez al activar, política de contraseña única, errores de Supabase Auth que
 * no se confunden con credenciales o códigos incorrectos, restablecer con la sesión abierta, cuenta de la URL recordada
 * y regreso a la ruta pedida tras iniciar sesión.
 * Auth y API interceptados: jamás usa correo, base ni servicios reales.
 * Módulo: pruebas · access-real.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { expect, test, type Page } from '@playwright/test'
import { API, AUTH, CLAVE, cuentaActiva, iniciarSesion, simular, simularSesionDelNavegador } from './ayudas-fase2'

const TELEFONO_INVALIDO = 'Escribe un teléfono de 10 a 15 dígitos, por ejemplo 809-555-1234.'
const CUENTA_A = '9007199254740991'
const CUENTA_B = '9007199254740993'

/** Intercepta una ruta de Supabase Auth (con o sin consulta) antes que el simulador general. */
const rutaAuth = (page: Page, ruta: string, manejar: Parameters<Page['route']>[1]) =>
  page.route((url) => url.href.startsWith(`${AUTH}/auth/v1${ruta}`), manejar)

/** El contexto de cada cuenta del usuario simulado; el resto de cuentas responde 404. */
async function simularContextos(page: Page, cuentas: Array<ReturnType<typeof cuentaActiva>>) {
  await page.context().route(`${API}/api/v1/cuentas/*/contexto`, (ruta) => {
    const id = new URL(ruta.request().url()).pathname.split('/').at(-2)
    const cuenta = cuentas.find((c) => c.cuenta_id === id)
    return cuenta ? ruta.fulfill({ json: { data: cuenta } }) : ruta.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } })
  })
  await page.context().route(`${API}/api/v1/cuentas/*/notificaciones-alerta?*`, (ruta) => ruta.fulfill({ json: {
    data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
  } }))
}

async function entrar(page: Page, correo: string) {
  await page.getByLabel(/^Correo electrónico/).fill(correo)
  await page.getByLabel(/^Contraseña/).fill(CLAVE)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
}

test('activar: el teléfono se valida junto al campo y se envía normalizado; la contraseña se guarda una sola vez', async ({ page }) => {
  const sim = await simular(page)
  const parches: Array<Record<string, unknown>> = []
  let patchFalla = true
  let inicioFalla = true
  await page.route(`${API}/api/v1/me`, (ruta) => {
    if (ruta.request().method() !== 'PATCH') return ruta.fallback()
    parches.push(ruta.request().postDataJSON())
    if (patchFalla) {
      patchFalla = false
      return ruta.fulfill({ status: 503, json: { error: { code: 'DEPENDENCY_UNAVAILABLE' } } })
    }
    return ruta.fallback()
  })
  await page.route(`${API}/api/v1/session/browser/start`, (ruta) => {
    if (ruta.request().method() === 'POST' && inicioFalla) {
      inicioFalla = false
      return ruta.abort()
    }
    return ruta.fallback()
  })
  const clavesGuardadas = () => sim.peticiones.filter((p) => p.metodo === 'PUT' && p.ruta === '/auth/v1/user').length

  await page.goto('/registro')
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de invitación/).fill('123456')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByLabel(/^Cédula/)).toHaveValue('00112345678')

  // Paso 2 → 1 → 2: lo corregido se conserva y el perfil de la invitación no se vuelve a pedir.
  await page.getByLabel(/^Nombres/).fill('Laura María')
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(page.getByLabel(/^Código de invitación/)).toBeDisabled()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByLabel(/^Nombres/)).toHaveValue('Laura María')
  expect(sim.llamadas('GET', '/me')).toHaveLength(1)

  // 1. Un teléfono que la base rechazaría se señala junto al campo, sin avanzar.
  const telefono = page.getByLabel(/^Teléfono/)
  await telefono.fill('809-555-12')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByText(TELEFONO_INVALIDO)).toBeVisible()
  await expect(telefono).toHaveAttribute('aria-invalid', 'true')
  await expect(telefono).toBeFocused()
  await telefono.fill('(809) 555-1234')
  await expect(page.getByText(TELEFONO_INVALIDO)).toHaveCount(0)
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // 3. La lista en vivo y la validación al enviar usan la misma regla: «Ñ» no cuenta como mayúscula.
  await page.getByLabel(/^Contraseña/).fill('Ñandú2024!')
  await page.getByLabel(/^Confirmar contraseña/).fill('Ñandú2024!')
  await expect(page.getByRole('listitem').filter({ hasText: 'Una letra mayúscula (A-Z)' })).toContainText('(pendiente)')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Activar cuenta' }).click()
  await expect(page.getByRole('alert')).toContainText('Usa al menos 8 caracteres con mayúscula, minúscula, número y símbolo.')
  expect(clavesGuardadas()).toBe(0)

  // 2. Primero se guarda el perfil: si falla, la contraseña sigue sin cambiar.
  await page.getByLabel(/^Contraseña/).fill(CLAVE)
  await page.getByLabel(/^Confirmar contraseña/).fill(CLAVE)
  await page.getByRole('button', { name: 'Activar cuenta' }).click()
  await expect(page.getByRole('alert')).toContainText('No se pudo conectar')
  expect(parches).toHaveLength(1)
  expect(clavesGuardadas()).toBe(0)

  // Perfil y contraseña guardados, pero falla la sesión del navegador: el reintento no repite la contraseña.
  await page.getByRole('button', { name: 'Activar cuenta' }).click()
  await expect.poll(clavesGuardadas).toBe(1)
  await expect(page.getByRole('alert')).toContainText('No se pudo conectar')
  await expect(page.getByLabel(/^Contraseña/)).toBeDisabled()
  await page.getByRole('button', { name: 'Activar cuenta' }).click()
  await expect(page).toHaveURL(/\/cuenta$/)
  expect(clavesGuardadas()).toBe(1)
  expect(parches.map((cuerpo) => cuerpo.telefono)).toEqual(['8095551234', '8095551234', '8095551234'])
})

test('Editar mis datos: el teléfono se valida junto al campo y se guarda sin espacios, guiones ni paréntesis', async ({ page }) => {
  const sim = await simular(page)
  await iniciarSesion(page, sim.correo)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await page.getByRole('button', { name: 'Editar perfil' }).click()
  const telefono = page.getByLabel(/^Teléfono/)
  await telefono.fill('809-555-12')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText(TELEFONO_INVALIDO)).toBeVisible()
  await expect(telefono).toBeFocused()
  expect(sim.llamadas('PATCH', '/me')).toHaveLength(0)
  await telefono.fill('(809) 555-1234')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Cambios guardados.')).toBeVisible()
  expect(sim.llamadas('PATCH', '/me').map((p) => p.cuerpo.telefono)).toEqual(['8095551234'])
})

test('iniciar sesión: sin conexión, límite, servicio caído o correo sin confirmar no se anuncian como credenciales incorrectas', async ({ page }) => {
  const sim = await simular(page)
  let modo: 'red' | 'limite' | 'caido' | 'sin-confirmar' = 'red'
  await rutaAuth(page, '/token', (ruta) => {
    if (modo === 'red') return ruta.abort('internetdisconnected')
    if (modo === 'limite') return ruta.fulfill({ status: 429, json: { error_code: 'over_request_rate_limit', msg: 'detalle_privado' } })
    if (modo === 'caido') return ruta.fulfill({ status: 503, json: { msg: 'detalle_privado' } })
    return ruta.fulfill({ status: 400, json: { error_code: 'email_not_confirmed', msg: 'detalle_privado' } })
  })
  await page.goto('/inicio')
  for (const [siguiente, texto] of [
    ['red', 'No se pudo conectar con CuidaRed. Revisa tu conexión'],
    ['limite', 'Se hicieron demasiados intentos seguidos'],
    ['caido', 'El servicio de acceso no está disponible'],
    ['sin-confirmar', 'Todavía no confirmas tu correo'],
  ] as const) {
    modo = siguiente
    await entrar(page, sim.correo)
    const alerta = page.getByRole('alert')
    await expect(alerta).toContainText(texto)
    await expect(alerta).not.toContainText('Correo o contraseña incorrectos')
    await expect(alerta).not.toContainText('detalle_privado')
  }
  await expect(page).toHaveURL(/\/inicio$/)
})

test('códigos y contraseña actual: un límite o un corte no se anuncian como código o contraseña incorrectos', async ({ page }) => {
  const sim = await simular(page)
  let verificar: 'limite' | 'red' = 'limite'
  await rutaAuth(page, '/verify', (ruta) => verificar === 'limite'
    ? ruta.fulfill({ status: 429, json: { error_code: 'over_request_rate_limit', msg: 'detalle_privado' } })
    : ruta.abort('internetdisconnected'))

  // Código de invitación.
  await page.goto('/registro')
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de invitación/).fill('123456')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Se hicieron demasiados intentos seguidos')
  await expect(page.getByRole('alert')).not.toContainText('El código no es válido')

  // Código de recuperación.
  verificar = 'red'
  await page.goto('/restablecer')
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de verificación/).fill('123456')
  await page.getByLabel(/^Nueva contraseña/).fill('Otra123!')
  await page.getByLabel(/^Confirmar contraseña/).fill('Otra123!')
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click()
  await expect(page.getByRole('alert')).toContainText('No se pudo conectar')
  await expect(page.getByRole('alert')).not.toContainText('El código no es válido')

  // Contraseña actual al cambiarla desde Mi perfil.
  await iniciarSesion(page, sim.correo)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await page.getByRole('button', { name: /Cambiar contraseña/ }).click()
  await rutaAuth(page, '/token', (ruta) => ruta.fulfill({ status: 503, json: { msg: 'detalle_privado' } }))
  await page.getByLabel(/^Contraseña actual/).fill(CLAVE)
  await page.getByLabel(/^Nueva contraseña/).fill('Otra123!')
  await page.getByLabel(/^Confirmar nueva contraseña/).fill('Otra123!')
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('alert')).toContainText('El servicio de acceso no está disponible')
  await expect(page.getByRole('alert')).not.toContainText('La contraseña actual no es correcta')
  expect(sim.peticiones.some((p) => p.metodo === 'PUT' && p.ruta === '/auth/v1/user')).toBe(false)
})

test('registro: un servicio caído al verificar el código del correo no marca el código como inválido', async ({ page }) => {
  await simular(page)
  await rutaAuth(page, '/verify', (ruta) => ruta.fulfill({ status: 503, json: { msg: 'detalle_privado' } }))
  await page.goto('/registro-familia')
  await page.getByLabel(/^Cédula/).fill('00112345678')
  await page.getByLabel(/^Nombres/).fill('Ana')
  await page.getByLabel(/^Apellidos/).fill('Pérez')
  await page.getByLabel(/^Correo electrónico/).fill('ana.perez@example.test')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel(/^Contraseña/).fill(CLAVE)
  await page.getByLabel(/^Confirmar contraseña/).fill(CLAVE)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Registrarme' }).click()
  await page.getByLabel(/^Código de verificación/).fill('123456')
  await page.getByRole('button', { name: 'Verificar correo' }).click()
  await expect(page.getByRole('alert')).toContainText('El servicio de acceso no está disponible')
  await expect(page.getByText('El código no es válido o ha vencido')).toHaveCount(0)
  await expect(page.getByLabel(/^Código de verificación/)).toHaveValue('123456')
})

test('restablecer con la sesión abierta la cierra del todo y la portada avisa que la contraseña cambió', async ({ page }) => {
  const sim = await simular(page)
  await iniciarSesion(page, sim.correo)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await page.getByRole('button', { name: /Cambiar contraseña/ }).click()
  await page.getByRole('link', { name: /Recupérala con un código/ }).click()
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByRole('button', { name: 'Enviar código', exact: true }).click()
  await page.getByRole('link', { name: 'Ingresar el código' }).click()
  await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible()
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de verificación/).fill('123456')
  await page.getByLabel(/^Nueva contraseña/).fill('Otra123!')
  await page.getByLabel(/^Confirmar contraseña/).fill('Otra123!')
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click()

  await expect(page.getByText('Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña.')).toBeVisible()
  await expect(page).toHaveURL(/\/inicio$/)
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  await expect(page.getByText('Tu sesión venció')).toHaveCount(0)
  await expect(page.getByText('no se pudo confirmar su revocación')).toHaveCount(0)
  expect(sim.peticiones.some((p) => p.ruta === '/auth/v1/logout' && p.consulta.get('scope') === 'global')).toBe(true)
  expect(sim.llamadas('POST', '/session/logout')).toHaveLength(1)
  expect(sim.llamadas('POST', '/session/browser/clear').length).toBeGreaterThan(0)
  // La cookie se borró: recargar no recupera la sesión anterior.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible()
})

test('una notificación que abre otra cuenta la deja elegida: Mi perfil y Volver siguen en esa cuenta', async ({ page }) => {
  const cuentaA = cuentaActiva({ cuenta_id: CUENTA_A, nombre: 'Fundación Alfa' })
  const cuentaB = cuentaActiva({ cuenta_id: CUENTA_B, nombre: 'Familia Beta', permisos: ['alertas:ver'] })
  const sim = await simular(page, { cuentas: [cuentaA, cuentaB] })
  await simularContextos(page, [cuentaA, cuentaB])
  const elegida = () => page.evaluate(() => sessionStorage.getItem('cuidared.cuenta.activa'))

  await page.goto(`/operacion/${CUENTA_B}/alertas?bandeja=avisos`)
  await entrar(page, sim.correo)
  await expect(page.getByRole('region', { name: 'Notificaciones de alertas' })).toBeVisible()
  await expect.poll(elegida).toBe(CUENTA_B)

  await page.goto('/cuenta')
  await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
  await expect(page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Familia Beta/ })).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('link', { name: 'Volver' }).first()).toHaveAttribute('href', `/operacion/${CUENTA_B}/cuenta`)

  // Una cuenta a la que no pertenece no reemplaza la elegida.
  const lista = page.waitForResponse((respuesta) => new URL(respuesta.url()).pathname === '/api/v1/cuentas')
  await page.goto('/operacion/9007199254740999/aprende')
  await lista
  await page.evaluate(() => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo))))
  expect(await elegida()).toBe(CUENTA_B)
})

test('tras iniciar sesión vuelve a la ruta privada que se pidió, también cuando la sesión venció', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: CUENTA_B, nombre: 'Familia Beta' })
  const sim = await simular(page, { cuentas: [cuenta] })
  await simularContextos(page, [cuenta])
  let vencida = false
  await page.route(`${API}/api/v1/session/browser/restore`, async (ruta) => {
    if (!vencida) return ruta.fallback()
    await simularSesionDelNavegador(ruta, sim.token, sim.usuarioId, { status: 401, code: 'INVALID_SESSION' })
  })
  const destino = `/operacion/${CUENTA_B}/aprende`

  await page.goto(destino)
  await expect(page).toHaveURL(/\/inicio$/)
  await entrar(page, sim.correo)
  await expect(page).toHaveURL(destino)

  vencida = true
  await page.reload()
  await expect(page).toHaveURL(/\/inicio$/)
  await expect(page.getByRole('alert')).toContainText('Tu sesión venció')
  vencida = false
  await entrar(page, sim.correo)
  await expect(page).toHaveURL(destino)
})

test('el destino guardado solo acepta rutas internas conocidas', async ({ page }) => {
  const sim = await simular(page)
  // Pone en el estado del historial de /inicio el destino que la prueba deja en sessionStorage (como lo haría la redirección).
  await page.addInitScript(() => {
    const destino = sessionStorage.getItem('g2-destino')
    if (location.pathname === '/inicio' && destino) history.replaceState({ usr: { destino }, key: 'g2', idx: 0 }, '')
  })
  await page.goto('/inicio')
  await expect(page.getByLabel(/^Contraseña/)).toBeVisible()
  await entrar(page, sim.correo)
  await expect(page.getByRole('link', { name: 'Mi cuenta', exact: true })).toBeVisible()
  // Con la sesión abierta y un destino aceptado, /inicio redirigiría en vez de mostrar «Mi cuenta».
  for (const ajeno of ['//sitio-ajeno.example/cuenta', 'https://sitio-ajeno.example/cuenta', '/cuenta#ancla', '/cuenta?x=<b>']) {
    await page.evaluate((valor) => sessionStorage.setItem('g2-destino', valor), ajeno)
    await page.goto('/inicio')
    await expect(page.getByRole('link', { name: 'Mi cuenta', exact: true })).toBeVisible()
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/inicio$/)
  }
  // Control: una ruta interna conocida sí se retoma, así que el estado inyectado se lee.
  await page.evaluate(() => sessionStorage.setItem('g2-destino', '/cuenta'))
  await page.goto('/inicio')
  await expect(page).toHaveURL(/\/cuenta$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
})
