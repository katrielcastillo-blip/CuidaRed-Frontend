/* Agenda de cuidados y solicitud familiar con contratos interceptados, sin pacientes ni correos reales. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const id = '11111111-1111-4111-8111-111111111111'
const adulto = { envejeciente_id: id, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const raiz = '/operacion/25'
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })
async function preparar(page: Page, familiar = false) {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Fundación de Prueba', rol: familiar ? 'familiar' : 'cuidador', permisos: familiar ? ['adultos:ver', 'necesidades:ver', 'necesidades:registrar', 'visitas:ver'] : ['adultos:ver', 'agenda:ver', 'agenda:ejecutar', 'necesidades:ver', 'necesidades:registrar', 'necesidades:actualizar', 'alertas:ver', 'alertas:cerrar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  await page.route(`${API}/api/v1/catalogos/**`, route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/necesidades')) return route.fulfill({ json: { data: [{ necesidad_id: 23, tipo_necesidad_id: 7, nombre: 'Administración de medicamento' }] } })
    if (path.endsWith('/tipos-necesidad')) return route.fulfill({ json: { data: [{ tipo_necesidad_id: 7, nombre: 'Medicamentos' }] } })
    if (path.endsWith('/prioridades')) return route.fulfill({ json: { data: [{ prioridad_id: 1, nombre: 'Alta' }] } })
    return route.fallback()
  })
  let registrada = false, solicitud: Record<string, unknown> | undefined
  await page.route(`${API}/api/v1/cuentas/25/**`, async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/contexto')) return route.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/cuidados/tipos-necesidad')) return route.fulfill({ json: { data: [{ tipo_necesidad_id: 7, nombre: 'Medicamentos', codigo: 'medicamentos', medicamento: true }] } })
    if (path.includes('/cuidados/responsables/')) return route.fulfill({ json: { data: [{ usuario_id: sim.usuarioId, nombre: 'Laura Díaz' }] } })
    if (path.endsWith('/necesidades')) return route.fulfill({ json: pagina([]) })
    if (path.endsWith('/envejecientes')) return route.fulfill({ json: pagina([adulto]) })
    if (path.endsWith('/cuidados/pendientes')) return route.fulfill({ json: { data: { total: registrada ? 2 : 3, alertas_activas: 1, alertas_sin_leer: 1, necesidades_pendientes: 0, tareas_pendientes: 1, administraciones_pendientes: registrada ? 0 : 1 } } })
    if (path.endsWith('/cuidados/agenda')) return route.fulfill({ json: pagina(registrada ? [] : [{ cuidado_ocurrencia_id: id, envejeciente_id: id, envejeciente_necesidad_id: id, adulto: 'Juana Prueba', titulo: 'Medicamento sintético', necesidad_nombre: 'Administración de medicamento', descripcion: 'Registro de prueba', cantidad: 1, unidad_medida: 'unidad', frecuencia_uso: 'Indicación de prueba', fecha_programada: '2026-11-29T12:00:00Z', ordinal: 1, estado: 'pendiente', revision: 'sin_revision', responsable: 'Laura Díaz', puede_registrar: true, puede_revisar: false }]) })
    if (path.endsWith('/registrar')) { registrada = true; return route.fulfill({ json: { data: { estado: 'realizada' } } }) }
    if (path.endsWith('/visitas-familiares/solicitudes')) { solicitud = route.request().postDataJSON(); return route.fulfill({ status: 201, json: { data: { codigo: 'VIS-ABCD-EFGH', estado: 'pendiente', organizacion: cuenta.nombre } } }) }
    if (path.endsWith('/adjuntos')) return route.fulfill({ json: { data: [] } })
    if (path.endsWith('/notificaciones-alerta')) return route.fulfill({ json: pagina([]) })
    return route.fallback()
  })
  await iniciarSesion(page, sim.correo)
  return { registrada: () => registrada, solicitud: () => solicitud }
}

test('el cuidador filtra por adulto y registra solo la ocurrencia seleccionada', async ({ page }, info) => {
  const estado = await preparar(page)
  await page.goto(raiz + '/agenda')
  await expect(page.getByRole('heading', { name: 'Cuidados y pendientes' })).toBeVisible()
  await page.getByLabel('Filtrar por adulto mayor').selectOption(id)
  await expect(page.getByRole('heading', { name: 'Medicamento sintético' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('agenda-cuidados.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Registrar constancia' }).click()
  await page.getByLabel(/¿Se realizó este cuidado/).selectOption('realizada')
  await page.getByLabel(/Observaciones del cuidado/).fill('Constancia de prueba sin datos reales.')
  await page.getByRole('button', { name: 'Confirmar constancia' }).click()
  await expect.poll(estado.registrada).toBe(true)
  await expect(page.getByRole('status').filter({ hasText: 'Constancia registrada.' })).toBeVisible()
  await expect(page.getByText('No hay cuidados para estos filtros.', { exact: true })).toBeVisible()
})

test('el familiar solicita una visita futura y recibe el código sin controles de ejecución', async ({ page }, info) => {
  const estado = await preparar(page, true)
  await page.goto(raiz + '/visitas')
  await expect(page.getByRole('heading', { name: 'Visitar a mi familiar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Programar visita' })).toHaveCount(0)
  await page.getByLabel(/Familiar que quieres visitar/).selectOption(id)
  await page.getByLabel(/Día propuesto/).fill(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10))
  await page.getByLabel(/^Desde/).fill('10:00'); await page.getByLabel(/^Hasta/).fill('11:00')
  await page.getByLabel(/Teléfono de contacto/).fill('8095550101')
  await page.getByLabel(/Motivo de la visita/).fill('Visita familiar de prueba.')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('solicitud-familiar.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click()
  await expect(page.getByText('VIS-ABCD-EFGH', { exact: true })).toBeVisible()
  expect(estado.solicitud()).toMatchObject({ envejeciente_id: id, correo: 'laura@example.test', cantidad_visitantes: 1, hora_propuesta: '10:00', hora_fin_propuesta: '11:00' })
  await page.getByRole('link', { name: 'Consultar mi solicitud', exact: true }).click()
  await expect(page.getByLabel('Código de seguimiento', { exact: true })).toHaveValue('VIS-ABCD-EFGH')
  await expect(page).toHaveURL(/\/solicitud-visita$/)
  await page.getByRole('link', { name: 'Volver a mis visitas', exact: true }).click()
  await expect(page).toHaveURL(`${raiz}/visitas`)
})

test('el familiar consulta una visita anterior sin crear otra solicitud y vuelve a su organización', async ({ page }, info) => {
  const estado = await preparar(page, true)
  let codigoConsultado: unknown
  await page.route(`${API}/api/v1/publico/solicitudes-visita/consulta`, async route => {
    codigoConsultado = route.request().postDataJSON().codigo
    await route.fulfill({ json: { data: { organizacion: 'Fundación de Prueba', estado: 'autorizada', estado_texto: 'Autorizada', fecha: '2026-12-15', hora: '10:00', hora_fin_programada: '11:00', motivo_rechazo: null, puede_registrar_observacion: false, observacion: null } } })
  })
  await page.goto(raiz + '/visitas')
  await expect(page.getByRole('heading', { name: '¿Ya enviaste una solicitud?' })).toBeVisible()
  await page.getByRole('link', { name: 'Consultar mi visita', exact: true }).click()
  await page.getByLabel('Código de seguimiento', { exact: true }).fill('VIS-ABCD-EFGH')
  await page.getByRole('button', { name: 'Consultar solicitud', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Estado de tu solicitud' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Autorizada')
  expect(codigoConsultado).toBe('VIS-ABCD-EFGH')
  expect(estado.solicitud()).toBeUndefined()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('consulta-familiar.png'), fullPage: true, scale: 'css' })
  await page.getByRole('link', { name: 'Volver a mis visitas', exact: true }).click()
  await expect(page).toHaveURL(`${raiz}/visitas`)
})

test('la recurrencia conserva sus campos y se ajusta al móvil', async ({ page }, info) => {
  await preparar(page)
  await page.goto(raiz + '/agenda')
  await page.getByLabel('Filtrar por adulto mayor').selectOption(id)
  await page.getByRole('tab', { name: 'Necesidades', exact: true }).click()
  await page.getByRole('button', { name: 'Registrar necesidad', exact: true }).click()
  await page.getByLabel(/Categoría de la necesidad/).selectOption('7')
  await page.getByLabel(/Necesidad del catálogo/).selectOption('23')
  await page.getByRole('form', { name: 'Registrar necesidad', exact: true }).getByLabel(/^Prioridad/).selectOption('1')
  await page.getByLabel(/Descripción de la necesidad/).fill('Indicación sintética de prueba.')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel(/Nombre del medicamento/).fill('Medicamento sintético')
  await page.getByLabel(/Cantidad indicada/).fill('1')
  await page.getByLabel(/Unidad de medida/).fill('unidad')
  await page.getByLabel(/Frecuencia indicada de uso/).fill('Según indicación de prueba')
  await page.screenshot({ path: info.outputPath('necesidad-medicamento.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel('Es recurrente', { exact: true }).check()
  await page.getByLabel('Finaliza', { exact: true }).selectOption('ocurrencias')
  await page.getByLabel(/Cantidad de ocurrencias/).fill('6')
  await page.getByLabel(/Horario 1/).fill('08:00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('necesidad-recurrencia.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Volver al paso anterior' }).click()
  await expect(page.getByLabel(/Nombre del medicamento/)).toHaveValue('Medicamento sintético')
})

test('English y oscuro mantienen la agenda legible a 320 px y permiten volver a español', async ({ page }, info) => {
  await preparar(page)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'oscuro' })))
  await page.goto(raiz + '/agenda')
  await expect(page.getByRole('heading', { name: 'Care and pending items' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Record care', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('agenda-english-oscuro-320.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('link', { name: 'Change language', exact: true }).click()
  await page.getByRole('button', { name: /^Español/ }).click()
  await expect(page.getByRole('heading', { name: 'Cambiar idioma', exact: true })).toBeVisible()
})

test('el administrador filtra la auditoría y consulta una tabla detallada', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Organización de Prueba', rol: 'administrador', permisos: ['adultos:ver', 'auditoria:ver'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  let consultada = new URLSearchParams()
  await page.route(`${API}/api/v1/cuentas/25/**`, async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/contexto')) return route.fulfill({ json: { data: cuenta } })
    if (url.pathname.endsWith('/auditoria')) { consultada = url.searchParams; return route.fulfill({ json: pagina([{ auditoria_id: '5', referencia: id, actor: 'Persona de Prueba', accion: 'alta', entidad: 'cuidado_ocurrencia', fecha: '2026-11-29T12:00:00Z', resultado: 'confirmado' }]) }) }
    return route.fallback()
  })
  await iniciarSesion(page, sim.correo); await page.goto(raiz + '/auditoria')
  await page.getByLabel('Registro', { exact: true }).selectOption('cuidado_ocurrencia')
  await page.getByLabel('Persona que realizó el cambio', { exact: true }).fill('Persona')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect.poll(() => consultada.get('filter[entidad]')).toBe('cuidado_ocurrencia')
  await expect(page.getByRole('table').getByRole('cell', { name: 'Persona de Prueba' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('auditoria-filtrada.png'), fullPage: true, scale: 'css' })
})
