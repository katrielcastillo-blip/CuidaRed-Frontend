/*
 * cu-acceso.spec.ts — Casos de uso del grupo «Acceso público y cuenta» (CU-N01 a CU-N06): registro de una organización,
 * activación de una invitación de coordinador, recuperación de contraseña, inicio de sesión con el servicio de acceso caído,
 * Mi perfil (datos y contraseña) y una persona con dos cuentas. Cada caso es un recorrido completo de punta a punta.
 * Auth y API interceptados: jamás usa correo, base ni servicios reales.
 * Con CUIDARED_EVIDENCIAS=1 cada caso guarda su captura final (proyecto «mobile») en docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias.
 * Módulo: pruebas · access-real.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { expect, test, type Page } from '@playwright/test'
import { API, AUTH, CLAVE, cuentaActiva, invitacionPendiente, iniciarSesion, PERMISOS_CAMPO, simular, suscripcionDePrueba, type CuentaSim, type Json } from './ayudas-fase2'
import { INDICADORES } from './ayudas-reportes'

const ID_ALFA = '4101'
const ID_BETA = '4102'
const DIAS = 86_400_000

/** Prueba gratuita que termina dentro de `dias` días, para que los textos de fecha no dependan del día de la ejecución. */
const pruebaVigente = (dias: number) => suscripcionDePrueba(dias, {
  prueba: { gratuita: true, vigente: true, fecha_inicio: new Date(Date.now() - 2 * DIAS).toISOString(), fecha_fin: new Date(Date.now() + dias * DIAS).toISOString(), dias_restantes: dias },
})

/** Captura final del caso: solo con CUIDARED_EVIDENCIAS y solo en el proyecto «mobile» (360×640), para no reescribir los documentos. */
async function evidencia(page: Page, id: string) {
  if (process.env.CUIDARED_EVIDENCIAS && test.info().project.name === 'mobile') {
    await page.screenshot({ path: `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/${id}.png`, fullPage: true })
  }
}

/** Cifras que el Inicio de una cuenta toma de la API. */
interface DatosInicio { adultos: number; necesidades: number; alertasAbiertas: number }

/** Responde el contexto de la cuenta y los conteos del Inicio; lo demás pasa al simulador general. */
async function simularPortal(page: Page, cuenta: CuentaSim, datos: DatosInicio) {
  const prefijo = `/api/v1/cuentas/${cuenta.cuenta_id}`
  await page.route(`${API}${prefijo}/**`, (ruta) => {
    const solicitud = ruta.request()
    if (solicitud.method() !== 'GET') return ruta.fallback()
    const url = new URL(solicitud.url())
    const sub = url.pathname.slice(prefijo.length)
    // La API valida que `totalPages` sea coherente con `total` y `limit`; los conteos del Inicio piden limit=1 y leen `meta.total`.
    const limite = Number(url.searchParams.get('limit') ?? 20)
    const pagina = (total: number) => ruta.fulfill({ json: { data: [], meta: { page: 1, limit: limite, total, totalPages: Math.ceil(total / limite) } } })
    if (sub === '/contexto') return ruta.fulfill({ json: { data: cuenta } })
    if (sub === '/resumen-casos/indicadores') return ruta.fulfill({ json: { data: { ...INDICADORES, alertas_abiertas: datos.alertasAbiertas } as Json } })
    if (sub === '/envejecientes') return pagina(datos.adultos)
    if (sub === '/necesidades') return pagina(datos.necesidades)
    if (['/visitas', '/tareas', '/solicitudes-visita', '/alertas', '/casos-prioritarios', '/resumen-casos', '/notificaciones-alerta'].includes(sub)) return pagina(0)
    return ruta.fallback()
  })
}

/** Auth con contraseña «viva»: solo la última guardada con PUT /user inicia sesión, como haría Supabase. */
async function simularClaveVigente(page: Page, inicial: string) {
  const estado = { vigente: inicial, inicios: 0 }
  await page.route((url) => url.href.startsWith(`${AUTH}/auth/v1/token`), (ruta) => {
    estado.inicios++
    const cuerpo = ruta.request().postDataJSON() as { password?: string } | null
    if (cuerpo?.password !== estado.vigente) return ruta.fulfill({ status: 400, json: { error_code: 'invalid_credentials', msg: 'detalle_privado' } })
    return ruta.fallback()
  })
  await page.route((url) => url.href.startsWith(`${AUTH}/auth/v1/user`), (ruta) => {
    const cuerpo = ruta.request().postDataJSON() as { password?: string } | null
    if (ruta.request().method() === 'PUT' && cuerpo?.password) estado.vigente = cuerpo.password
    return ruta.fallback()
  })
  return estado
}

/** El perfil de GET /me refleja lo que se guarda con PATCH /me (el simulador general devuelve siempre el mismo). */
async function simularPerfilEditable(page: Page, correo: string, inicial: { nombres: string; apellidos: string; telefono: string | null; cedula?: string }) {
  const perfil = { id: 'c0a80101-0000-4000-8000-0000000000aa', cedula: '00112345678', correo, estado: 'activo', ...inicial }
  const parches: Array<Record<string, unknown>> = []
  await page.route(`${API}/api/v1/me`, (ruta) => {
    const metodo = ruta.request().method()
    if (metodo === 'PATCH') {
      const cuerpo = ruta.request().postDataJSON() as Record<string, unknown>
      parches.push(cuerpo)
      Object.assign(perfil, cuerpo)
      return ruta.fulfill({ json: { data: perfil } })
    }
    if (metodo === 'GET') return ruta.fulfill({ json: { data: { identity: { id: perfil.id, email: correo }, profile: perfil } } })
    return ruta.fallback()
  })
  return parches
}

const entrar = async (page: Page, correo: string, clave = CLAVE) => {
  await page.getByLabel(/^Correo electrónico/).fill(correo)
  await page.getByLabel(/^Contraseña/).fill(clave)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
}

const kpi = (page: Page, nombre: string) => page.getByRole('region', { name: 'Resumen de hoy' }).getByRole('link', { name: new RegExp(nombre) })

test('CU-N01 · Crear una cuenta de organización: registro público completo con el teléfono normalizado', async ({ page }) => {
  const sim = await simular(page, { correo: 'marta.reyes@example.test', suscripciones: { '100': pruebaVigente(7) } })
  await simularPerfilEditable(page, sim.correo, { nombres: 'Marta', apellidos: 'Reyes Santana', telefono: null, cedula: '40212345678' })
  await page.route(`${API}/api/v1/publico/organizaciones`, (ruta) => ruta.fulfill({ json: { data: [] } }))

  // Entrada pública: portada → «Crear cuenta» → tipo de cuenta.
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Crear cuenta', exact: true }).click()
  await expect(page).toHaveURL(/\/crear-cuenta$/)
  await expect(page.getByRole('heading', { name: '¿Para quién vas a usar CuidaRed?' })).toBeVisible()
  await page.getByRole('radio', { name: 'Organización' }).click()
  await expect(page.getByText(/Serás la persona administradora/)).toBeVisible()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // Datos de la persona.
  await expect(page.getByRole('heading', { name: 'Tus datos personales' })).toBeVisible()
  await page.getByLabel(/^Cédula/).fill('402-1234567-8')
  await page.getByLabel(/^Nombres/).fill('Marta')
  await page.getByLabel(/^Apellidos/).fill('Reyes Santana')
  await page.getByLabel(/^Correo electrónico/).fill('Marta.Reyes@Example.test')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // Contraseña.
  await expect(page.getByRole('heading', { name: 'Crea tu contraseña' })).toBeVisible()
  await page.getByLabel(/^Contraseña/).fill('Esperanza#2026')
  await page.getByLabel(/^Confirmar contraseña/).fill('Esperanza#2026')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Registrarme' }).click()

  // Código del correo.
  await expect(page.getByRole('heading', { name: 'Confirma tu correo' })).toBeVisible()
  await expect(page.getByText('marta.reyes@example.test')).toBeVisible()
  await page.getByLabel(/^Código de verificación/).fill('482913')
  await page.getByRole('button', { name: 'Verificar correo' }).click()

  // Datos de la organización, con el teléfono tal como lo escribe la gente.
  await expect(page.getByRole('heading', { name: 'Datos de la cuenta' })).toBeVisible()
  await page.getByLabel(/^Nombre de la organización/).fill('Fundación Esperanza Viva')
  await page.getByLabel(/^Tipo de organización/).selectOption({ label: 'Fundación u ONG' })
  await page.getByLabel(/^Teléfono institucional/).fill('809-555-1234')
  await page.getByLabel(/^Provincia/).selectOption({ label: 'Santiago' })
  await page.getByLabel(/^Municipio/).selectOption({ label: 'Santiago de los Caballeros' })
  await page.getByLabel(/^Dirección/).fill('Calle del Sol 15, Los Jardines')
  await page.getByRole('button', { name: 'Guardar organización' }).click()

  // Pantalla de confirmación: la cuenta nueva queda activa, con su prueba gratuita y la persona como titular.
  await expect(page).toHaveURL(/\/cuenta$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Marta Reyes Santana' })).toBeVisible()
  await expect(page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Fundación Esperanza Viva/ })).toHaveAttribute('aria-current', 'true')
  const resumen = page.getByTestId('resumen-cuenta')
  await expect(resumen).toContainText('Resumen de Fundación Esperanza Viva')
  await expect(resumen).toContainText('Organización')
  await expect(resumen).toContainText('Administrador · titular')
  await expect(resumen).toContainText('Prueba gratuita')
  await expect(resumen).toContainText('La prueba gratuita termina el')

  // La API recibió el teléfono normalizado, sin guiones, y solo los campos del contrato.
  const alta = sim.peticiones.find((p) => p.ruta.endsWith('/signup'))!
  expect(alta.cuerpo.email).toBe('marta.reyes@example.test')
  expect(alta.cuerpo.data).toEqual({ cedula: '40212345678', nombres: 'Marta', apellidos: 'Reyes Santana' })
  expect(sim.peticiones.find((p) => p.ruta.endsWith('/verify'))!.cuerpo).toMatchObject({ token: '482913', type: 'signup' })
  const creacion = sim.llamadas('POST', '/cuentas')
  expect(creacion).toHaveLength(1)
  expect(creacion[0]!.cuerpo).toEqual({
    tipo: 'organizacion',
    nombre: 'Fundación Esperanza Viva',
    categoria_cuenta_id: 4,
    municipio_cod: '2501',
    direccion: 'Calle del Sol 15, Los Jardines',
    telefono: '8095551234',
  })
  expect(creacion[0]!.autorizacion).toBe(`Bearer ${sim.token}`)
  await evidencia(page, 'CU-N01')
})

test('CU-N02 · Activar una invitación de coordinador: código, datos personales, contraseña y entrada a la cuenta', async ({ page }) => {
  const invitada = invitacionPendiente({ cuenta_id: ID_ALFA, nombre: 'Fundación Esperanza', rol: 'coordinador', membresia_id: '41' })
  const contexto = cuentaActiva({ cuenta_id: ID_ALFA, nombre: 'Fundación Esperanza', rol: 'coordinador', permisos: PERMISOS_CAMPO, estado_suscripcion: 'prueba' })
  const sim = await simular(page, { cuentas: [invitada], suscripciones: { [ID_ALFA]: pruebaVigente(5) } })
  await simularPortal(page, contexto, { adultos: 3, necesidades: 2, alertasAbiertas: 1 })
  const parches = await simularPerfilEditable(page, sim.correo, { nombres: 'Laura', apellidos: 'Díaz', telefono: null })

  // Paso 1: correo y código de la invitación.
  await page.goto('/registro')
  await expect(page.getByRole('heading', { name: 'Confirma tu invitación' })).toBeVisible()
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de invitación/).fill('123456')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // Paso 2: la cédula viene de la invitación y no se edita; el teléfono se escribe con paréntesis y espacios.
  await expect(page.getByRole('heading', { name: 'Tus datos personales' })).toBeVisible()
  await expect(page.getByLabel(/^Cédula/)).toHaveValue('00112345678')
  await expect(page.getByLabel(/^Cédula/)).toHaveAttribute('readonly', '')
  await page.getByLabel(/^Nombres/).fill('Laura María')
  await page.getByLabel(/^Apellidos/).fill('Díaz Peña')
  await page.getByLabel(/^Teléfono/).fill('(809) 555 1234')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // Paso 3: contraseña válida, con los requisitos cumplidos antes de enviar.
  await expect(page.getByRole('heading', { name: 'Crea tu contraseña' })).toBeVisible()
  await page.getByLabel(/^Contraseña/).fill('Coordina#2026')
  await page.getByLabel(/^Confirmar contraseña/).fill('Coordina#2026')
  for (const requisito of ['Al menos 8 caracteres', 'Una letra mayúscula (A-Z)', 'Una letra minúscula (a-z)', 'Un número', 'Un carácter especial']) {
    await expect(page.getByRole('listitem').filter({ hasText: requisito })).toContainText('(cumplido)')
  }
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Activar cuenta' }).click()

  // Mi perfil: la persona ya tiene sesión y ve su invitación pendiente; la acepta.
  await expect(page).toHaveURL(/\/cuenta$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Laura María Díaz Peña' })).toBeVisible()
  await expect(page.getByText('809 555 1234', { exact: true })).toBeVisible()
  const invitaciones = page.getByTestId('invitaciones-pendientes')
  await expect(invitaciones).toContainText('Te invitaron a Fundación Esperanza como Coordinador')
  await invitaciones.getByRole('button', { name: 'Aceptar' }).click()
  await expect(page.getByText('Aceptaste la invitación a Fundación Esperanza.')).toBeVisible()
  await expect(page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Fundación Esperanza/ })).toHaveAttribute('aria-current', 'true')

  // Entra a la cuenta: Inicio con el nombre de la cuenta, el saludo y sus datos.
  await page.getByTestId('resumen-cuenta').getByRole('link', { name: 'Abrir cuenta' }).click()
  await expect(page).toHaveURL(`/operacion/${ID_ALFA}/cuenta`)
  await expect(page.getByRole('banner').getByRole('heading', { level: 1, name: 'Fundación Esperanza' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hola, Laura' })).toBeVisible()
  await expect(page.getByText('Te quedan 5 días de prueba')).toBeVisible()
  await expect(kpi(page, 'Adultos activos')).toContainText('3')

  // Lo que recibió la API: teléfono sin símbolos, contraseña guardada una vez, sin rol ni cédula en el perfil.
  expect(parches).toEqual([{ nombres: 'Laura María', apellidos: 'Díaz Peña', telefono: '8095551234' }])
  expect(sim.peticiones.some((p) => p.ruta.endsWith('/verify') && p.cuerpo.type === 'invite' && p.cuerpo.token === '123456')).toBe(true)
  expect(sim.peticiones.filter((p) => p.metodo === 'PUT' && p.ruta === '/auth/v1/user' && p.cuerpo.password === 'Coordina#2026')).toHaveLength(1)
  expect(sim.llamadas('POST', '/me/membresias/41/aceptar')).toHaveLength(1)
  expect(sim.peticiones.some((p) => p.ruta.endsWith('/signup'))).toBe(false)
  await evidencia(page, 'CU-N02')
})

test('CU-N03 · Recuperar la contraseña: pedir el código, crear la nueva y entrar con ella', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: ID_ALFA, nombre: 'Fundación Esperanza', rol: 'coordinador', permisos: PERMISOS_CAMPO, estado_suscripcion: 'activa' })
  const sim = await simular(page, { cuentas: [cuenta] })
  await simularPortal(page, cuenta, { adultos: 8, necesidades: 3, alertasAbiertas: 2 })
  const claves = await simularClaveVigente(page, CLAVE)
  const NUEVA = 'Cuidado#2026'

  // Desde el acceso: «¿Olvidaste tu contraseña?» y petición del código.
  await page.goto('/inicio')
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
  await expect(page.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeVisible()
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByRole('button', { name: 'Enviar código', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Si el correo pertenece a una cuenta, recibirás un código')
  expect(sim.peticiones.some((p) => p.ruta.endsWith('/recover') && p.cuerpo.email === sim.correo)).toBe(true)

  // Código + contraseña nueva.
  await page.getByRole('link', { name: 'Ingresar el código' }).click()
  await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible()
  await page.getByLabel(/^Correo electrónico/).fill(sim.correo)
  await page.getByLabel(/^Código de verificación/).fill('654321')
  await page.getByLabel(/^Nueva contraseña/).fill(NUEVA)
  await page.getByLabel(/^Confirmar contraseña/).fill(NUEVA)
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click()

  // Vuelve al acceso con el aviso; la sesión de recuperación no queda abierta.
  await expect(page).toHaveURL(/\/inicio$/)
  await expect(page.getByText('Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  expect(sim.peticiones.some((p) => p.ruta.endsWith('/verify') && p.cuerpo.type === 'recovery' && p.cuerpo.token === '654321' && p.cuerpo.email === sim.correo)).toBe(true)
  expect(sim.peticiones.filter((p) => p.metodo === 'PUT' && p.ruta === '/auth/v1/user').map((p) => p.cuerpo.password)).toEqual([NUEVA])
  expect(sim.peticiones.some((p) => p.ruta === '/auth/v1/logout' && p.consulta.get('scope') === 'global')).toBe(true)
  expect(await page.evaluate(() => sessionStorage.getItem('cuidared.auth.real'))).toBeNull()

  // La contraseña anterior ya no sirve; la nueva abre el Inicio de la cuenta.
  await entrar(page, sim.correo, CLAVE)
  await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos.')
  await expect(page).toHaveURL(/\/inicio$/)
  await entrar(page, sim.correo, NUEVA)
  await expect(page).toHaveURL(`/operacion/${ID_ALFA}/cuenta`)
  await expect(page.getByRole('banner').getByRole('heading', { level: 1, name: 'Fundación Esperanza' })).toBeVisible()
  await expect(kpi(page, 'Adultos activos')).toContainText('8')
  expect(claves.inicios).toBeGreaterThanOrEqual(2)
  await evidencia(page, 'CU-N03')
})

test('CU-N04 · Iniciar sesión cuando el servicio de autenticación no responde: aviso de conexión y reintento', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: ID_ALFA, nombre: 'Fundación Esperanza', rol: 'coordinador', permisos: PERMISOS_CAMPO })
  const sim = await simular(page, { cuentas: [cuenta] })
  await simularPortal(page, cuenta, { adultos: 5, necesidades: 1, alertasAbiertas: 0 })
  let servicioCaido = true
  const intentos: Array<'sin-respuesta' | 'ok'> = []
  await page.route((url) => url.href.startsWith(`${AUTH}/auth/v1/token`), (ruta) => {
    if (servicioCaido) {
      intentos.push('sin-respuesta')
      return ruta.abort('internetdisconnected')
    }
    intentos.push('ok')
    return ruta.fallback()
  })
  const destino = `/operacion/${ID_ALFA}/aprende`

  // Entra por una ruta privada: pide iniciar sesión y recuerda a dónde iba.
  await page.goto(destino)
  await expect(page).toHaveURL(/\/inicio$/)
  await entrar(page, sim.correo)

  // Primer intento: el aviso habla de la conexión, no de credenciales, y no queda nada a medias.
  const alerta = page.getByRole('alert')
  await expect(alerta).toContainText('No se pudo conectar con CuidaRed. Revisa tu conexión e intenta de nuevo.')
  await expect(alerta).not.toContainText('Correo o contraseña incorrectos')
  await expect(page).toHaveURL(/\/inicio$/)
  await expect(page.getByLabel(/^Correo electrónico/)).toHaveValue(sim.correo)
  await expect(page.getByLabel(/^Contraseña/)).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeEnabled()
  expect(sim.peticiones.some((p) => p.ruta === '/api/v1/session/browser/start')).toBe(false)
  expect(await page.evaluate(() => sessionStorage.getItem('cuidared.auth.real'))).toBeNull()

  // Vuelve el servicio: la misma pantalla permite reintentar y lleva a la ruta que se pidió al principio.
  servicioCaido = false
  await page.getByLabel(/^Contraseña/).fill(CLAVE)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await expect(page).toHaveURL(destino)
  await expect(page.getByRole('heading', { level: 1, name: 'Aprende a usar CuidaRed' })).toBeVisible()
  await expect(page.getByText('No se pudo conectar')).toHaveCount(0)
  expect(intentos).toEqual(['sin-respuesta', 'ok'])
  expect(sim.peticiones.some((p) => p.ruta === '/api/v1/session/browser/start')).toBe(true)
  await evidencia(page, 'CU-N04')
})

test('CU-N05 · Mi perfil: editar nombre y teléfono y cambiar la contraseña con la política ASCII', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: ID_ALFA, nombre: 'Fundación Esperanza', rol: 'administrador', estado_suscripcion: 'prueba' })
  const sim = await simular(page, { cuentas: [cuenta], suscripciones: { [ID_ALFA]: pruebaVigente(6) } })
  await simularPortal(page, cuenta, { adultos: 4, necesidades: 1, alertasAbiertas: 0 })
  const claves = await simularClaveVigente(page, CLAVE)
  const parches = await simularPerfilEditable(page, sim.correo, { nombres: 'Laura', apellidos: 'Díaz', telefono: null })
  const guardadas = () => sim.peticiones.filter((p) => p.metodo === 'PUT' && p.ruta === '/auth/v1/user').map((p) => p.cuerpo.password)

  await iniciarSesion(page, sim.correo)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Laura Díaz' })).toBeVisible()
  await expect(page.getByText('Sin registrar')).toBeVisible()

  // Editar nombre y teléfono; el teléfono se guarda sin guiones ni espacios y se muestra con formato.
  await page.getByRole('button', { name: 'Editar perfil' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Editar mis datos' })).toBeVisible()
  await page.getByLabel(/^Nombres/).fill('Laura Elena')
  await page.getByLabel(/^Apellidos/).fill('Díaz Mena')
  await page.getByLabel(/^Teléfono/).fill('809-555-0142')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
  await expect(page.getByText('Cambios guardados.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Laura Elena Díaz Mena' })).toBeVisible()
  await expect(page.getByText('809 555 0142', { exact: true })).toBeVisible()
  expect(parches).toEqual([{ nombres: 'Laura Elena', apellidos: 'Díaz Mena', telefono: '8095550142' }])

  // Cambiar contraseña: «Ñandú2024!» no tiene mayúscula ASCII, ni en la lista en vivo ni al enviar.
  await page.getByRole('button', { name: /Cambiar contraseña/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Cambiar contraseña' })).toBeVisible()
  const requisito = (texto: string) => page.getByRole('listitem').filter({ hasText: texto })
  await page.getByLabel(/^Contraseña actual/).fill(CLAVE)
  await page.getByLabel(/^Nueva contraseña/).fill('Ñandú2024!')
  await page.getByLabel(/^Confirmar nueva contraseña/).fill('Ñandú2024!')
  await expect(requisito('Una letra mayúscula (A-Z)')).toContainText('(pendiente)')
  for (const texto of ['Al menos 8 caracteres', 'Una letra minúscula (a-z)', 'Un número', 'Un carácter especial']) await expect(requisito(texto)).toContainText('(cumplido)')
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('alert')).toContainText('Usa al menos 8 caracteres con mayúscula, minúscula, número y símbolo.')
  expect(guardadas()).toEqual([])
  expect(claves.inicios).toBe(1) // solo el inicio de sesión; la contraseña actual ni siquiera se comprobó

  // «Cuidado#2026» cumple todo y se guarda.
  await page.getByLabel(/^Nueva contraseña/).fill('Cuidado#2026')
  await page.getByLabel(/^Confirmar nueva contraseña/).fill('Cuidado#2026')
  for (const texto of ['Al menos 8 caracteres', 'Una letra mayúscula (A-Z)', 'Una letra minúscula (a-z)', 'Un número', 'Un carácter especial', 'Ambas contraseñas coinciden']) {
    await expect(requisito(texto)).toContainText('(cumplido)')
  }
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
  await expect(page.getByText('Contraseña actualizada.')).toBeVisible()
  expect(guardadas()).toEqual(['Cuidado#2026'])
  expect(claves.vigente).toBe('Cuidado#2026')
  // La sesión del navegador sigue abierta y el perfil conserva lo editado.
  expect(sim.llamadas('POST', '/session/logout')).toHaveLength(0)
  await expect(page.getByRole('heading', { level: 2, name: 'Laura Elena Díaz Mena' })).toBeVisible()
  await evidencia(page, 'CU-N05')
})

test('CU-N06 · Persona con dos cuentas: al cambiar de cuenta, Inicio muestra solo lo de la nueva', async ({ page }) => {
  const alfa = cuentaActiva({
    cuenta_id: ID_ALFA, nombre: 'Fundación Alfa', rol: 'administrador', es_titular: true,
    permisos: ['adultos:ver', 'necesidades:ver', 'alertas:ver', 'resumen:ver', 'usuarios:gestionar', 'organizacion:configurar', 'cuenta:suscripcion'],
  })
  const beta = cuentaActiva({
    cuenta_id: ID_BETA, nombre: 'Familia Beta', tipo: 'familia', rol: 'coordinador',
    permisos: ['adultos:ver', 'necesidades:ver', 'alertas:ver', 'alertas:gestionar', 'resumen:ver', 'usuarios:gestionar'], estado_suscripcion: 'prueba',
  })
  const sim = await simular(page, { cuentas: [alfa, beta], suscripciones: { [ID_ALFA]: suscripcionDePrueba(7, { estado: 'activa', prueba: { gratuita: true, vigente: false, fecha_inicio: '2026-10-01', fecha_fin: '2026-10-08', dias_restantes: 0 } }), [ID_BETA]: pruebaVigente(4) } })
  await simularPortal(page, alfa, { adultos: 12, necesidades: 5, alertasAbiertas: 7 })
  await simularPortal(page, beta, { adultos: 2, necesidades: 1, alertasAbiertas: 0 })
  const cabecera = page.getByRole('banner').getByRole('heading', { level: 1 })
  const cuentaElegida = () => page.evaluate(() => sessionStorage.getItem('cuidared.cuenta.activa'))
  const enMiPerfil = async (nombre: string) => {
    await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible()
    await expect(page.getByTestId('cuentas-conectadas').getByRole('button', { name: new RegExp(nombre) })).toHaveAttribute('aria-current', 'true')
  }

  // Entra a la primera cuenta: Inicio de Fundación Alfa con sus cifras.
  await iniciarSesion(page, sim.correo)
  await expect(page).toHaveURL(`/operacion/${ID_ALFA}/cuenta`)
  await expect(cabecera).toHaveText('Fundación Alfa')
  await expect(kpi(page, 'Adultos activos')).toContainText('12')
  await expect(kpi(page, 'Alertas abiertas')).toContainText('7')
  await expect(kpi(page, 'Necesidades')).toContainText('5')
  await expect(page.getByRole('navigation', { name: 'Módulos de la cuenta' }).getByRole('link', { name: 'Miembros' })).toBeVisible()
  await expect.poll(cuentaElegida).toBe(ID_ALFA)

  // Mi perfil → cambiar a Familia Beta (rol y tipo distintos).
  await enMiPerfil('Fundación Alfa')
  await expect(page.getByTestId('cuentas-conectadas').getByRole('button')).toHaveCount(2)
  await page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Familia Beta/ }).click()
  await expect(page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Familia Beta/ })).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('resumen-cuenta')).toContainText('Resumen de Familia Beta')
  await expect(page.getByTestId('resumen-cuenta')).toContainText('Coordinador')
  await expect(page.getByTestId('permisos-cuenta')).toContainText('Permisos en Familia Beta')
  await expect.poll(cuentaElegida).toBe(ID_BETA)
  // La flecha «Volver» de Mi perfil lleva al Inicio de la cuenta que se acaba de elegir (su enlace apunta a ella), no a la
  // pantalla anterior del historial, que es de la otra cuenta.
  await expect(page.getByRole('link', { name: 'Volver' })).toHaveAttribute('href', `/operacion/${ID_BETA}/cuenta`)
  const antesDeVolver = sim.peticiones.length
  await page.getByRole('link', { name: 'Volver' }).click()

  // Inicio de la cuenta nueva: nombre, cifras y menú propios, sin rastro de la anterior.
  await expect(page, 'Volver tras cambiar de cuenta abre el Inicio de la cuenta elegida').toHaveURL(`/operacion/${ID_BETA}/cuenta`)
  await expect(cabecera, 'el Inicio es el de la cuenta elegida').toHaveText('Familia Beta')
  await expect.poll(cuentaElegida).toBe(ID_BETA)
  await expect(kpi(page, 'Adultos activos')).toContainText('2')
  await expect(kpi(page, 'Alertas abiertas')).toContainText('0')
  await expect(kpi(page, 'Necesidades')).toContainText('1')
  await expect(page.getByText('Te quedan 4 días de prueba')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Fundación Alfa')
  await expect(page.getByRole('navigation', { name: 'Módulos de la cuenta' }).getByRole('link', { name: 'Adultos' })).toBeVisible()
  expect(sim.peticiones.slice(antesDeVolver).filter((p) => p.ruta.startsWith(`/api/v1/cuentas/${ID_ALFA}/`))).toEqual([])

  // Sin cambiar de cuenta, «Volver» de Mi perfil sigue regresando a la pantalla desde la que se llegó (aquí, Adultos).
  await page.getByRole('navigation', { name: 'Módulos de la cuenta' }).getByRole('link', { name: 'Adultos' }).click()
  await expect(page).toHaveURL(`/operacion/${ID_BETA}/envejecientes`)
  await enMiPerfil('Familia Beta')
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(page).toHaveURL(`/operacion/${ID_BETA}/envejecientes`)
  await expect.poll(cuentaElegida).toBe(ID_BETA)

  // La cuenta activa sigue a la URL: abrir la primera por su dirección la deja elegida en Mi perfil.
  await page.goto(`/operacion/${ID_ALFA}/cuenta`)
  await expect(cabecera).toHaveText('Fundación Alfa')
  await expect(kpi(page, 'Adultos activos')).toContainText('12')
  await enMiPerfil('Fundación Alfa')
  await expect.poll(cuentaElegida).toBe(ID_ALFA)

  // Y se vuelve a la segunda desde Mi perfil: el recorrido termina en el Inicio de Familia Beta.
  await page.getByTestId('cuentas-conectadas').getByRole('button', { name: /Familia Beta/ }).click()
  await page.getByTestId('resumen-cuenta').getByRole('link', { name: 'Abrir cuenta' }).click()
  await expect(page).toHaveURL(`/operacion/${ID_BETA}/cuenta`)
  await expect(cabecera).toHaveText('Familia Beta')
  await expect(kpi(page, 'Adultos activos')).toContainText('2')
  await expect(page.locator('body')).not.toContainText('Fundación Alfa')
  await evidencia(page, 'CU-N06')
})
