/*
 * cu-administracion.spec.ts — Casos de uso CU-N25 a CU-N30 (Grupo E: administración, reportes y marco de la app) del modo
 * conectado: invitar y reenviar, cambiar rol y desactivar, configuración de la organización, reporte filtrado con CSV,
 * plan de prueba hacia plan de pago con Stripe simulado, y ayuda con accesibilidad. Supabase Auth, la API de CuidaRed y
 * Stripe están interceptados con `page.route`; nada toca servicios reales.
 * Con `CUIDARED_EVIDENCIAS=1` cada caso guarda una captura final en `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/`
 * (solo en el proyecto `mobile`, para que las capturas de los documentos sean siempre las mismas).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, iniciarSesionEnMiCuenta, miembro, simular, suscripcionDePrueba, type MiembroSim } from './ayudas-fase2'
import { abrirFiltros, entrarEnReporte, hoyRD, montarReportes, prefijoApi, ruta as rutaReportes } from './ayudas-reportes'
import { cuentaCompleta, montar, ruta } from './ayudas-responsive'

const CORREO = 'laura@example.test'
/** Identificador de la persona que inicia sesión en el simulador (para su propia membresía). */
const YO = 'c0a80101-0000-4000-8000-0000000000aa'

/** Captura final del caso, solo si se pide con la variable de entorno y solo en el proyecto móvil. */
async function evidencia(page: Page, testInfo: TestInfo, id: string) {
  if (process.env.CUIDARED_EVIDENCIAS && testInfo.project.name === 'mobile') {
    await page.screenshot({ path: `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/${id}.png`, fullPage: true })
  }
}

/* ───────────── Miembros (CU-N25 y CU-N26) ───────────── */

const organizacion = () => cuentaActiva({ cuenta_id: 'org-a', nombre: 'Fundación Esperanza', es_titular: true })

/** Equipo de la organización: la administradora titular que entra y once personas más (pendientes e inactivas incluidas). */
function equipo(): MiembroSim[] {
  const yo = miembro('1', 'Laura', 'Díaz', 'administrador', 'activa', { es_titular: true })
  yo.usuario.id = YO
  return [
    yo,
    miembro('2', 'Diego', 'Cuidador', 'cuidador'),
    miembro('3', 'Elena', 'Coordina', 'coordinador'),
    miembro('4', 'Fabio', 'Familiar', 'familiar'),
    miembro('5', 'Gloria', 'Voluntaria', 'voluntario', 'inactiva'),
    miembro('6', 'Hugo', 'Pendiente', 'cuidador', 'pendiente'),
    ...[7, 8, 9, 10, 11, 12].map((n) => miembro(String(n), `Persona${n}`, 'Prueba', 'cuidador')),
  ]
}

async function abrirMiembros(page: Page) {
  await iniciarSesionEnMiCuenta(page, CORREO)
  await page.getByRole('link', { name: 'Miembros de la cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Miembros', exact: true })).toBeVisible()
}

const filas = (page: Page) => page.getByTestId('lista-miembros').getByRole('listitem')
const fila = (page: Page, nombre: string) => filas(page).filter({ hasText: nombre })

async function abrirPerfil(page: Page, nombre: string) {
  await page.getByTestId('lista-miembros').getByRole('button', { name: new RegExp(`^${nombre}`) }).click()
  await expect(page.getByRole('heading', { name: 'Miembro', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible()
}

/** Estado desde la hoja «Filtros»; el rol son las píldoras de la lista. */
async function filtrarEstado(page: Page, estado: 'Todos' | 'Activos' | 'Invitados' | 'Inactivos') {
  await page.getByRole('button', { name: /^Filtros/ }).click()
  const hoja = page.getByRole('dialog', { name: 'Filtros' })
  await hoja.getByRole('radio', { name: estado, exact: true }).click()
  await hoja.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(hoja).toHaveCount(0)
}
const filtrarRol = (page: Page, rol: string) => page.getByRole('group', { name: 'Filtrar por rol' }).getByRole('button', { name: rol, exact: true }).click()
const abrirMasAcciones = async (page: Page, accion: string) => {
  await page.getByRole('button', { name: 'Más acciones', exact: true }).click()
  await page.getByRole('dialog', { name: 'Más acciones' }).getByRole('button', { name: accion, exact: true }).click()
}

test('CU-N25 · El administrador invita a un voluntario y reenvía la invitación desde la lista de miembros', async ({ page }, testInfo) => {
  const sim = await simular(page, { cuentas: [organizacion()], miembros: { 'org-a': equipo() } })
  // El simulador base no conoce «reenviar-invitacion»: el primer envío topa con el limitador (429) y el segundo funciona.
  const reenvios: Array<{ ruta: string; cuerpo: string | null; autorizacion?: string }> = []
  await page.route(`${API}/api/v1/cuentas/org-a/miembros/*/reenviar-invitacion`, (route) => {
    const peticion = route.request()
    reenvios.push({ ruta: new URL(peticion.url()).pathname, cuerpo: peticion.postData(), autorizacion: peticion.headers().authorization })
    return reenvios.length === 1
      ? route.fulfill({ status: 429, json: { error: { code: 'RATE_LIMITED', message: 'mensaje_privado' }, requestId: 'prueba' } })
      : route.fulfill({ json: { data: { resultado: 'enviada' } } })
  })
  await abrirMiembros(page)
  await expect(page.getByTestId('total-miembros')).toHaveText('12')
  await expect(page.getByText('Página 1 de 2')).toBeVisible()

  // 1. Invitar a una persona nueva con el rol Voluntario (datos personales, rol y acceso).
  await page.getByRole('button', { name: 'Agregar miembro', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Agregar miembro', exact: true })).toBeVisible()
  await page.getByLabel(/^Correo electrónico/).fill('Valeria.Gomez@Example.test')
  await page.getByLabel(/^Cédula/).fill('00311223344')
  await page.getByLabel(/^Nombre/).fill('Valeria')
  await page.getByLabel(/^Apellido/).fill('Gómez')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('radio', { name: /^Voluntario/ }).check()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Agregar miembro', exact: true }).click()

  await expect(page.getByText('Invitación enviada a valeria.gomez@example.test. Recibirá un código por correo para activar su cuenta.')).toBeVisible()
  const invitaciones = sim.llamadas('POST', '/cuentas/org-a/miembros')
  expect(invitaciones).toHaveLength(1)
  expect(invitaciones[0]!.cuerpo).toEqual({ correo: 'valeria.gomez@example.test', cedula: '00311223344', nombres: 'Valeria', apellidos: 'Gómez', rol: 'voluntario' })
  expect(invitaciones[0]!.autorizacion).toBe(`Bearer ${sim.token}`)

  // 2. La lista se vuelve a pedir: ahora hay 13 personas y la nueva figura como invitada con su rol.
  await expect(page.getByTestId('total-miembros')).toHaveText('13')
  await expect(page.getByText('Página 1 de 2')).toBeVisible()
  await filtrarEstado(page, 'Invitados')
  await expect(filas(page)).toHaveCount(2)
  await expect(fila(page, 'Valeria Gómez')).toContainText('Voluntario')
  await expect(fila(page, 'Valeria Gómez')).toContainText('Invitado')
  await expect(fila(page, 'Hugo Pendiente')).toContainText('Invitado')

  // 3. Reenviar desde su perfil: el primer intento topa con el limitador y muestra el texto propio de invitaciones.
  await abrirPerfil(page, 'Valeria Gómez')
  await page.getByRole('button', { name: 'Reenviar invitación', exact: true }).click()
  const hoja = page.getByRole('dialog', { name: 'Reenviar invitación' })
  await expect(hoja).toContainText('se enviará un código nuevo a valeria.gomez@example.test')
  await hoja.getByRole('button', { name: 'Reenviar código', exact: true }).click()
  await expect(hoja.getByRole('alert')).toHaveText('Hiciste demasiadas invitaciones seguidas. Espera unos minutos e intenta de nuevo.')
  await expect(page.locator('body')).not.toContainText('mensaje_privado')

  await page.clock.install()
  await page.clock.fastForward(61_000)
  // 4. Segundo intento: el servidor acepta el reenvío y la pantalla vuelve a la lista con la confirmación.
  await hoja.getByRole('button', { name: 'Reenviar código', exact: true }).click()
  await expect(hoja).toHaveCount(0)
  await expect(page.getByText('Se reenvió el código de invitación a Valeria Gómez.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Miembros', exact: true })).toBeVisible()
  expect(reenvios).toHaveLength(2)
  for (const reenvio of reenvios) {
    expect(reenvio.ruta).toBe('/api/v1/cuentas/org-a/miembros/500/reenviar-invitacion')
    expect(reenvio.cuerpo ?? '').toBe('')
    expect(reenvio.autorizacion).toBe(`Bearer ${sim.token}`)
  }
  // El reenvío no crea otra membresía: sigue habiendo una sola invitación enviada.
  expect(sim.llamadas('POST', '/cuentas/org-a/miembros')).toHaveLength(1)
  await expect(fila(page, 'Valeria Gómez')).toContainText('Invitado')
  await evidencia(page, testInfo, 'CU-N25')
})

test('CU-N26 · El administrador cambia el rol de un miembro activo y después lo desactiva; la lista refleja ambos cambios', async ({ page }, testInfo) => {
  const sim = await simular(page, { cuentas: [organizacion()], miembros: { 'org-a': equipo() } })
  await abrirMiembros(page)
  await expect(fila(page, 'Diego Cuidador').getByText('Cuidador', { exact: true })).toBeVisible()
  await expect(fila(page, 'Diego Cuidador')).toContainText('Activo')

  // 1. Cambiar el rol de Cuidador a Coordinador, desde su propia pantalla.
  await abrirPerfil(page, 'Diego Cuidador')
  await page.getByRole('button', { name: 'Cambiar rol', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Cambiar rol', exact: true })).toBeVisible()
  await expect(page.getByText('Rol actual: Cuidador')).toBeVisible()
  await page.getByRole('radio', { name: /^Coordinador/ }).check()
  await page.getByRole('button', { name: 'Guardar rol', exact: true }).click()
  await expect(page.getByText('Se cambió el rol de Diego Cuidador a Coordinador.')).toBeVisible()
  expect(sim.llamadas('PATCH', '/cuentas/org-a/miembros/2')).toHaveLength(1)
  expect(sim.llamadas('PATCH', '/cuentas/org-a/miembros/2')[0]!.cuerpo).toEqual({ rol: 'coordinador' })
  // La lista ya muestra el rol nuevo; el servidor devuelve a Diego dentro de los coordinadores.
  await expect(fila(page, 'Diego Cuidador').getByText('Coordinador', { exact: true })).toBeVisible()
  await expect(fila(page, 'Diego Cuidador').getByText('Cuidador', { exact: true })).toHaveCount(0)
  await filtrarRol(page, 'Coordinadores')
  await expect(filas(page)).toHaveCount(2)
  await expect(fila(page, 'Elena Coordina')).toBeVisible()
  await expect(fila(page, 'Diego Cuidador')).toBeVisible()
  await filtrarRol(page, 'Todos')
  await expect(filas(page)).toHaveCount(10)

  // 2. Desactivarlo, con confirmación.
  await abrirPerfil(page, 'Diego Cuidador')
  await expect(page.getByText('Coordinador', { exact: true }).first()).toBeVisible()
  await abrirMasAcciones(page, 'Desactivar miembro')
  const baja = page.getByRole('dialog', { name: 'Desactivar miembro' })
  await expect(baja).toContainText('Diego Cuidador perderá el acceso a Fundación Esperanza.')
  await baja.getByRole('button', { name: 'Desactivar', exact: true }).click()
  await expect(page.getByText('Diego Cuidador ya no tiene acceso a la cuenta.')).toBeVisible()
  expect(sim.llamadas('POST', '/cuentas/org-a/miembros/2/desactivar')).toHaveLength(1)
  expect(sim.llamadas('POST', '/cuentas/org-a/miembros/2/desactivar')[0]!.cuerpo).toEqual({})

  // 3. La lista conserva el rol nuevo y marca la membresía como inactiva; el filtro por estado lo confirma.
  await expect(fila(page, 'Diego Cuidador')).toContainText('Coordinador')
  await expect(fila(page, 'Diego Cuidador')).toContainText('Inactivo')
  await filtrarEstado(page, 'Inactivos')
  await expect(filas(page)).toHaveCount(2)
  await expect(fila(page, 'Gloria Voluntaria')).toContainText('Inactivo')
  await expect(fila(page, 'Diego Cuidador')).toContainText('Coordinador')

  // 4. Ya sin acceso, su perfil solo ofrece reactivarlo.
  await abrirPerfil(page, 'Diego Cuidador')
  await expect(page.getByRole('button', { name: 'Reactivar miembro', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cambiar rol', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Más acciones', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Volver', exact: true }).click()
  await expect(fila(page, 'Diego Cuidador')).toContainText('Inactivo')

  // Orden de las llamadas de escritura: primero el rol, después la baja.
  const escrituras = sim.peticiones.filter((p) => p.metodo !== 'GET' && /^\/api\/v1\/cuentas\/org-a\/miembros\/2/.test(p.ruta)).map((p) => `${p.metodo} ${p.ruta.split('/').slice(-1)[0]}`)
  expect(escrituras).toEqual(['PATCH 2', 'POST desactivar'])
  await evidencia(page, testInfo, 'CU-N26')
})

/* ───────────── Configuración de la organización (CU-N27) ───────────── */

// En una organización el módulo se llama «Organización» en el teléfono (hoja «Más») y «Configuración» en el menú lateral.
const CONFIGURACION = /^(Configuración|Organización)$/

/**
 * Abre un módulo desde la navegación: el menú lateral en pantallas anchas, la barra inferior o «Más» en el teléfono. En una
 * pantalla secundaria del teléfono (sin barra inferior), «Inicio» se alcanza con «Volver».
 */
async function irAModulo(page: Page, nombre: string | RegExp) {
  await expect(page.getByRole('banner')).toBeVisible()
  const navegacion = page.getByRole('navigation', { name: 'Módulos de la cuenta' })
  const enlace = navegacion.getByRole('link', { name: nombre, ...(typeof nombre === 'string' && { exact: true }) })
  const mas = navegacion.getByRole('button', { name: 'Más' })
  if (await enlace.first().isVisible()) await enlace.first().click()
  else if (await mas.isVisible()) {
    await mas.click()
    await page.getByRole('dialog', { name: 'Más opciones' }).getByRole('link', { name: nombre, ...(typeof nombre === 'string' && { exact: true }) }).click()
  } else if (nombre === 'Inicio') await page.getByRole('banner').getByRole('link', { name: 'Volver' }).click()
  else throw new Error('No se encontró el módulo ' + nombre)
}

test('CU-N27 · Configuración de la organización: cambiar el umbral de días sin visita, guardar y ver que persiste al volver a entrar', async ({ page }, testInfo) => {
  const cuenta = cuentaCompleta({ rol: 'administrador', nombre: 'Fundación Esperanza' })
  const { sim } = await montar(page, { cuenta })
  // Servidor con memoria: lo guardado con PATCH es lo que devuelve el siguiente GET.
  const parametros = [
    { nombre: 'dias_sin_visita_alerta', valor: '15', tipo_dato: 'entero', valor_general: '15', es_propio: false, descripcion: 'Cantidad de días sin visita antes de generar una alerta de seguimiento vencido.' },
    { nombre: 'notificar_casos_prioritarios', valor: 'true', tipo_dato: 'booleano', valor_general: 'true', es_propio: false, descripcion: null },
  ]
  const guardados: unknown[] = []
  await page.route(`${API}${prefijoApi}/configuracion`, (route) => {
    if (route.request().method() === 'PATCH') {
      const { valores } = route.request().postDataJSON() as { valores: Record<string, string> }
      guardados.push(route.request().postDataJSON())
      for (const parametro of parametros) {
        if (parametro.nombre in valores) Object.assign(parametro, { valor: valores[parametro.nombre], es_propio: true })
      }
    }
    return route.fulfill({ json: { data: parametros } })
  })
  await iniciarSesion(page, sim.correo)
  await expect(page.getByRole('region', { name: 'Resumen de hoy' })).toBeVisible()

  // 1. Entrar a Configuración desde la navegación y ver el valor vigente.
  await irAModulo(page, CONFIGURACION)
  await expect(page).toHaveURL(`${ruta}/configuracion`)
  await expect(page.getByRole('heading', { level: 1, name: 'Organización' })).toBeVisible()
  const preferencias = page.getByRole('form', { name: 'Preferencias de la cuenta' })
  const umbral = preferencias.getByRole('spinbutton', { name: /^Días sin visita/ })
  await expect(umbral).toHaveValue('15')
  await expect(preferencias.getByRole('button', { name: 'Guardar preferencias' })).toBeDisabled()

  // 2. Cambiar el umbral a 20 días y guardar.
  await umbral.fill('20')
  await preferencias.getByRole('button', { name: 'Guardar preferencias' }).click()
  await expect(page.getByText('Preferencias guardadas.')).toBeVisible()
  expect(guardados).toEqual([{ valores: { dias_sin_visita_alerta: '20' } }])
  await expect(umbral).toHaveValue('20')
  await expect(preferencias.getByRole('button', { name: 'Guardar preferencias' })).toBeDisabled()

  // 3. Salir a Inicio y volver a entrar: el valor guardado persiste.
  await irAModulo(page, 'Inicio')
  await expect(page).toHaveURL(`${ruta}/cuenta`)
  await expect(page.getByRole('region', { name: 'Resumen de hoy' })).toBeVisible()
  await irAModulo(page, CONFIGURACION)
  await expect(page.getByRole('spinbutton', { name: /^Días sin visita/ })).toHaveValue('20')

  // 4. Y también tras recargar la aplicación por completo.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Organización' })).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: /^Días sin visita/ })).toHaveValue('20')
  expect(guardados).toHaveLength(1)
  await evidencia(page, testInfo, 'CU-N27')
})

/* ───────────── Reportes: filtro por municipio y CSV (CU-N28) ───────────── */

const PERMISOS_REPORTES = ['adultos:ver', 'adultos:ver-sensible', 'visitas:ver', 'resumen:ver', 'reportes:ver', 'cuenta:suscripcion']

test('CU-N28 · Reportes: filtrar por municipio y exportar en CSV; el archivo trae el nombre y las columnas esperadas y se registra una sola vez', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  const cuenta = cuentaActiva({
    cuenta_id: '9007199254740993', nombre: 'Fundación Esperanza', tipo: 'organizacion', rol: 'administrador',
    permisos: PERMISOS_REPORTES, funcionalidades: ['dashboard_metricas', 'reportes_avanzados'],
  })
  const sim = await simular(page, { cuentas: [cuenta] })
  const { de } = await montarReportes(page, cuenta)

  // El CSV del servidor depende del filtro: este simulador responde con las filas del municipio pedido.
  const adultos = [
    { apellidos: 'Pérez Díaz', nombres: 'Juana', municipio: '0101', sector: 'Villa Juana', edad: 82, sexo: 'F', riesgo: 'alto', estado: 'activo', alta: '2026-11-02', asignados: 0 },
    { apellidos: 'Ramos', nombres: 'Pedro', municipio: '2501', sector: 'Centro', edad: 79, sexo: 'M', riesgo: 'Sin evaluación vigente', estado: 'activo', alta: '2026-10-14', asignados: 1 },
    { apellidos: 'Núñez Peña', nombres: 'Rosa', municipio: '2501', sector: 'Los Jardines', edad: 85, sexo: 'F', riesgo: 'medio', estado: 'activo', alta: '2026-09-30', asignados: 2 },
  ]
  const registros: Array<{ metodo: string; ruta: string; consulta: string }> = []
  page.on('request', (peticion) => {
    const url = new URL(peticion.url())
    if (/\/reportes\/(exportaciones|[^/]+\/exportacion)$/.test(url.pathname)) registros.push({ metodo: peticion.method(), ruta: url.pathname, consulta: url.search })
  })
  await page.route(/\/reportes\/adultos\/exportacion\?/, (route) => {
    const codigo = new URL(route.request().url()).searchParams.get('filter[municipio_cod]')
    const filtradas = adultos.filter((a) => !codigo || a.municipio === codigo)
    const cuerpo = [
      'Reporte CuidaRed,Adultos mayores registrados', 'Cuenta,Fundación Esperanza', 'Generado,2026-12-11T14:05:00.481+00:00', 'Generado por,Laura Díaz',
      'Fecha filtrada,fecha_alta', 'Desde,', 'Hasta,', `Municipio,${codigo ?? 'Todos'}`, 'Sector,Todos', 'Riesgo,Todos', '',
      'Indicadores', 'Indicador,Valor', `Registrados,${filtradas.length}`, '',
      'Detalle', 'Apellidos,Nombres,Municipio,Sector,Edad,Sexo,Riesgo vigente,Estado,Fecha de alta,Personal asignado',
      ...filtradas.map((a) => [a.apellidos, a.nombres, a.municipio, a.sector, a.edad, a.sexo, a.riesgo, a.estado, a.alta, a.asignados].join(',')),
    ].join('\r\n') + '\r\n'
    return route.fulfill({
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="reporte-adultos-${hoyRD()}.csv"`,
        'access-control-expose-headers': 'Content-Disposition',
      },
      body: `\uFEFF${cuerpo}`,
    })
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${rutaReportes}/reportes`)
  await entrarEnReporte(page, 'Adultos mayores registrados')

  // 1. Filtrar por el municipio de Santiago de los Caballeros.
  await abrirFiltros(page)
  await expect(page.getByLabel('Municipio', { exact: true }).locator('option')).toHaveText(['Todos', 'Santiago de los Caballeros', 'Santo Domingo de Guzmán'])
  await page.getByLabel('Municipio', { exact: true }).selectOption({ label: 'Santiago de los Caballeros' })
  await expect.poll(() => de(/^\/reportes\/adultos$/).at(-1)?.consulta.get('filter[municipio_cod]')).toBe('2501')
  expect(Object.fromEntries(de(/^\/reportes\/adultos$/).at(-1)!.consulta)).toEqual({ 'filter[municipio_cod]': '2501' })
  await expect(page.getByText('Municipio: Santiago de los Caballeros').first()).toBeVisible()

  // 2. Descargar el CSV con un solo clic.
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar CSV' }).click()])
  await expect(page.getByRole('status').filter({ hasText: 'Reporte descargado en formato CSV' })).toBeVisible()

  // 3. Nombre del archivo y contenido: BOM, filtro aplicado, columnas del contrato y solo las filas del municipio.
  expect(descarga.suggestedFilename()).toBe(`reporte-adultos-${hoyRD()}.csv`)
  const bytes = readFileSync((await descarga.path())!)
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  const lineas = bytes.toString('utf8').replace(/^\uFEFF/, '').split('\r\n')
  expect(lineas[0]).toBe('Reporte CuidaRed,Adultos mayores registrados')
  expect(lineas).toContain('Municipio,2501')
  expect(lineas).toContain('Registrados,2')
  const encabezado = lineas.indexOf('Apellidos,Nombres,Municipio,Sector,Edad,Sexo,Riesgo vigente,Estado,Fecha de alta,Personal asignado')
  expect(encabezado).toBeGreaterThan(0)
  expect(lineas.slice(encabezado + 1).filter(Boolean)).toEqual([
    'Ramos,Pedro,2501,Centro,79,M,Sin evaluación vigente,activo,2026-10-14,1',
    'Núñez Peña,Rosa,2501,Los Jardines,85,F,medio,activo,2026-09-30,2',
  ])
  expect(lineas.join('\n')).not.toContain('Juana')

  // 4. Un solo registro: una consulta al CSV con el filtro y sesión, y ningún registro duplicado del lado del cliente
  // (el CSV lo audita el servidor al servirlo; el POST de exportaciones es solo para PDF y Excel).
  await page.waitForTimeout(500)
  const csv = registros.filter((r) => r.metodo === 'GET' && r.ruta.endsWith('/reportes/adultos/exportacion'))
  expect(csv).toHaveLength(1)
  expect(Object.fromEntries(new URLSearchParams(csv[0]!.consulta))).toEqual({ formato: 'csv', 'filter[municipio_cod]': '2501' })
  expect(registros.filter((r) => r.metodo === 'POST')).toHaveLength(0)
  expect(registros).toHaveLength(1)
  expect(sim.llamadas('POST', /^\/cuentas\/[^/]+\/reportes\/exportaciones$/)).toHaveLength(0)
  await evidencia(page, testInfo, 'CU-N28')
})

/* ───────────── Plan y pago (CU-N29) ───────────── */

const stripe = 'https://checkout.stripe.com/c/pay/cs_test_plan_de_pago'
const ofertaBase = {
  codigo: 'operacion_base_mensual', nombre: 'Operación Base', periodicidad: 'mensual', importe_centavos: 9900, moneda: 'USD',
  limites: { envejecientes: 15, usuarios: 20, familiares: null },
  funcionalidades: ['dashboard_metricas', 'necesidades_diarias', 'registro_visitas', 'tablon_notificaciones'], actual: false,
}

test('CU-N29 · Plan y pago: ver los días de prueba, iniciar el cambio a un plan de pago en Stripe de prueba y volver con el retorno de Stripe', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  const cuenta = cuentaCompleta({ rol: 'administrador', nombre: 'Fundación Esperanza', es_titular: true, estado_suscripcion: 'prueba' })
  const gestion = {
    sandbox: true, pagos_disponibles: true, es_titular: true, estado: 'prueba', acceso_operativo: true, vigencia_hasta: null,
    cancelacion_programada: false, suscripcion_stripe: false, puede_modificar: false, checkout_en_curso: null, cambio_en_curso: null,
    ofertas: [{ ...ofertaBase }],
  }
  const pagos: unknown[] = []
  const checkouts: Array<{ cuerpo: unknown; autorizacion?: string }> = []
  let suscripcion = suscripcionDePrueba(5, {
    prueba: { gratuita: true, vigente: true, fecha_inicio: new Date(Date.now() - 2.5 * 86_400_000).toISOString(), fecha_fin: new Date(Date.now() + 4.5 * 86_400_000).toISOString(), dias_restantes: 5 },
  })
  const { sim } = await montar(page, { cuenta, gestion })
  const cuentaApi = `${API}${prefijoApi}`
  await page.route(`${cuentaApi}/suscripcion`, (route) => route.fulfill({ json: { data: suscripcion } }))
  await page.route(`${cuentaApi}/suscripcion/gestion`, (route) => route.fulfill({ json: { data: gestion } }))
  await page.route(`${cuentaApi}/suscripcion/catalogo`, (route) => route.fulfill({ json: { data: [{
    codigo: 'operacion_base', nombre: 'Operación Base', limites: { ...ofertaBase.limites, cuidadores: null }, funcionalidades: [...ofertaBase.funcionalidades], precios_referencia: null,
  }] } }))
  await page.route(`${cuentaApi}/suscripcion/pagos*`, (route) => route.fulfill({ json: { data: pagos, meta: { page: 1, limit: 20, total: pagos.length, totalPages: pagos.length ? 1 : 0 } } }))
  await page.route(`${cuentaApi}/suscripcion/cotizaciones`, (route) => route.fulfill({ json: { data: { cotizaciones: [] } } }))
  await page.route(`${cuentaApi}/suscripcion/checkout`, (route) => {
    checkouts.push({ cuerpo: route.request().postDataJSON(), autorizacion: route.request().headers().authorization })
    return route.fulfill({ json: { data: { url: stripe } } })
  })
  await page.route(stripe, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Pago de prueba simulado</h1>' }))

  // 1. Inicio avisa cuántos días de prueba quedan y ofrece ver los planes.
  await iniciarSesion(page, sim.correo)
  await expect(page.getByRole('region', { name: 'Resumen de hoy' })).toBeVisible()
  const aviso = page.getByRole('status').filter({ hasText: 'de prueba' })
  await expect(aviso).toContainText('Te quedan 5 días de prueba')
  await page.getByRole('link', { name: 'Ver planes' }).click()
  await expect(page).toHaveURL(`${ruta}/suscripcion`)

  // 2. Estado actual: prueba gratuita con acceso operativo, y la oferta de pago con su precio.
  await expect(page.getByRole('heading', { name: 'Plan y suscripción' })).toBeVisible()
  const estado = page.getByRole('region', { name: 'Estado de la suscripción' })
  await expect(estado.getByText('Prueba gratuita', { exact: true })).toBeVisible()
  await expect(estado.getByText('Operativo', { exact: true })).toBeVisible()
  await expect(page.getByText('Aún no hay pagos de prueba registrados.')).toBeVisible()
  await expect(page.getByText(/USD\s+99[.,]00 al mes/)).toBeVisible()

  // 3. Iniciar el cambio al plan de pago: la app pide el Checkout y entrega al navegador la dirección de Stripe.
  await page.getByRole('button', { name: 'Elegir Operación Base (mensual)' }).click()
  await expect(page.getByRole('heading', { name: 'Pago de prueba simulado' })).toBeVisible()
  expect(page.url()).toBe(stripe)
  expect(checkouts).toEqual([{ cuerpo: { oferta: 'operacion_base_mensual' }, autorizacion: `Bearer ${sim.token}` }])

  // 4. Retorno de Stripe: mientras CuidaRed no recibe la confirmación, la cuenta sigue en prueba y no se muestra pago alguno.
  await page.goto(`${ruta}/suscripcion?checkout=retorno`)
  await expect(page.getByText(/Volviste de Stripe\. El estado y el historial se actualizan cuando CuidaRed recibe la confirmación/)).toBeVisible()
  await expect(estado.getByText('Prueba gratuita', { exact: true })).toBeVisible()
  await expect(page.getByText('Completado', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Consultar estado del pago' }).click()
  await expect(page.getByText(/Estado consultado\. Todavía esperamos/)).toBeVisible()

  // 5. Llega la confirmación de Stripe al servidor: el plan queda activo, el pago aparece y desaparece la oferta.
  Object.assign(gestion, { estado: 'activa', suscripcion_stripe: true, puede_modificar: true, vigencia_hasta: new Date(Date.now() + 30 * 86_400_000).toISOString() })
  gestion.ofertas = [{ ...ofertaBase, actual: true }]
  Object.assign(cuenta, { estado_suscripcion: 'activa' })
  suscripcion = suscripcionDePrueba(0, { estado: 'activa', prueba: { gratuita: true, vigente: false, fecha_inicio: '2026-12-09T12:00:00Z', fecha_fin: '2026-12-16T12:00:00Z', dias_restantes: 0 } })
  pagos.push({ pago_id: '1', plan: 'Operación Base', periodicidad: 'mensual', importe_centavos: 9900, moneda: 'USD', estado: 'completado', fecha: new Date().toISOString(), importe_reembolsado_centavos: 0 })
  await page.getByRole('button', { name: 'Consultar estado del pago' }).click()
  await expect(estado.getByText('Plan activo', { exact: true })).toBeVisible()
  await expect(estado.getByText(/Operación Base · USD\s+99[.,]00 al mes/)).toBeVisible()
  await expect(page.getByText('Completado', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Elegir Operación/ })).toHaveCount(0)
  await expect(page.getByText('Plan actual', { exact: true })).toBeVisible()
  // Captura del estado final esperado: plan activo y pago completado (antes de volver a Inicio).
  await evidencia(page, testInfo, 'CU-N29')

  // 6. De vuelta en Inicio ya no hay aviso de prueba.
  await irAModulo(page, 'Inicio')
  await expect(page.getByRole('region', { name: 'Resumen de hoy' })).toBeVisible()
  await expect(page.getByText(/Te quedan \d+ días? de prueba/)).toHaveCount(0)
  expect(checkouts).toHaveLength(1)
})

/* ───────────── Ayuda y accesibilidad (CU-N30) ───────────── */

test('CU-N30 · Ayuda y accesibilidad: elegir el texto más grande, ver Adultos a 390 px sin desplazamiento horizontal y abrir Preguntas frecuentes', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const { sim } = await montar(page, { cuenta: cuentaCompleta({ rol: 'administrador', nombre: 'Cuenta de prueba' }) })
  await page.setViewportSize({ width: 390, height: 844 })
  const sinDesborde = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/cuenta`)
  await expect(page.getByText('Consultando…')).toHaveCount(0, { timeout: 10_000 })

  // 1. Botón de ayuda → Accesibilidad.
  const abrirAyuda = async () => {
    await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
    const menu = page.getByRole('dialog', { name: 'Ayuda' })
    await expect(menu).toBeVisible()
    return menu
  }
  const menu = await abrirAyuda()
  for (const titulo of ['Aprende a usar CuidaRed', 'Cambiar idioma', 'Contactar soporte', 'Modo claro u oscuro', 'Accesibilidad']) {
    await expect(menu.getByRole('link', { name: titulo })).toBeVisible()
  }
  await menu.getByRole('link', { name: 'Accesibilidad' }).click()
  await expect(page).toHaveURL(`${ruta}/accesibilidad`)
  await expect(page.getByRole('banner').getByRole('heading', { level: 1, name: 'Accesibilidad' })).toBeVisible()

  // 2. Elegir el tamaño de letra más grande: cambia el tamaño base del documento y se recuerda.
  const html = page.locator('html')
  await expect(page.getByRole('radio', { name: /^Normal/ })).toBeChecked()
  await expect(html).toHaveCSS('font-size', '16px')
  await page.locator('label').filter({ hasText: 'Muy grande' }).click()
  await expect(page.getByRole('radio', { name: /^Muy grande/ })).toBeChecked()
  await expect(html).toHaveCSS('font-size', '20px')
  expect(await page.evaluate(() => localStorage.getItem('cuidared.accesibilidad.tamano-texto'))).toBe('muy-grande')
  expect(await sinDesborde()).toBe(true)

  // 3. Adultos con la letra grande, a 390 px de ancho: sin desplazamiento horizontal.
  await page.getByRole('banner').getByRole('link', { name: 'Volver' }).click()
  await expect(page).toHaveURL(`${ruta}/cuenta`)
  await page.getByRole('navigation', { name: 'Módulos de la cuenta' }).getByRole('link', { name: 'Adultos', exact: true }).click()
  await expect(page).toHaveURL(`${ruta}/envejecientes`)
  await expect(page.getByText('Consultando…')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.getByRole('group', { name: 'Estado del expediente' })).toBeVisible()
  await expect(html).toHaveCSS('font-size', '20px')
  await expect.poll(sinDesborde).toBe(true)
  expect(await page.evaluate(() => window.innerWidth)).toBe(390)

  // 4. Desde Ayuda, Preguntas frecuentes: el acordeón se abre y también cabe sin desplazamiento.
  const menuDeNuevo = await abrirAyuda()
  await menuDeNuevo.getByRole('link', { name: 'Aprende a usar CuidaRed' }).click()
  await page.getByRole('link', { name: /Preguntas frecuentes/ }).click()
  await expect(page).toHaveURL(`${ruta}/preguntas`)
  await expect(page.getByRole('banner').getByRole('heading', { level: 1, name: 'Preguntas frecuentes' })).toBeVisible()
  const pregunta = page.getByRole('button', { name: /No veo a una persona/ })
  await expect(pregunta).toHaveAttribute('aria-expanded', 'false')
  await pregunta.click()
  await expect(pregunta).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('Pide al coordinador que te la asigne.')).toBeVisible()
  await expect(html).toHaveCSS('font-size', '20px')
  await expect.poll(sinDesborde).toBe(true)
  await evidencia(page, testInfo, 'CU-N30')
})
