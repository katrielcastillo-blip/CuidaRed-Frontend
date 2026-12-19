/* Calendarios y tableros con contratos interceptados; sin datos ni servicios reales. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const raiz = '/operacion/25', base = `${API}/api/v1/cuentas/25`, dia = '2026-11-30'
const id = '11111111-1111-4111-8111-111111111111', otro = '22222222-2222-4222-8222-222222222222'
const adulto = { envejeciente_id: id, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })

async function preparar(page: Page, lectura = false) {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Organización de prueba', rol: 'cuidador', permisos: [
    'adultos:ver', 'agenda:ver', 'visitas:ver', 'necesidades:ver', 'alertas:ver',
    ...(lectura ? [] : ['agenda:ejecutar', 'necesidades:actualizar', 'alertas:cerrar']),
  ] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const consultas: URL[] = [], cambios: { path: string; body: unknown }[] = []
  let registrada = false, completa = false, resuelta = false
  const tarea = { tarea_id: id, titulo: 'Preparar acompañamiento', fecha_programada: dia, hora_programada: '09:00', estado: 'pendiente', envejeciente_id: id, envejeciente_nombre: 'Juana Prueba', cuidador_id: sim.usuarioId, cuidador_nombre: 'Laura Díaz', prioridad: 'alta', requiere_evidencia: false, es_historica: false, es_repetitiva: false, evidencias: { validadas: 0, pendientes: 0, rechazadas: 0 } }
  const cuidado = { cuidado_ocurrencia_id: id, envejeciente_id: id, envejeciente_necesidad_id: id, adulto: 'Juana Prueba', titulo: 'Cuidado nocturno', necesidad_nombre: 'Administración de medicamento', descripcion: 'Pauta sintética para comprobar el detalle.', cantidad: 1, unidad_medida: 'unidad', frecuencia_uso: 'Según indicación de prueba', fecha_programada: '2026-12-01T02:30:00Z', ordinal: 1, estado: 'pendiente', revision: 'sin_revision', responsable: 'Laura Díaz', puede_registrar: !lectura, puede_revisar: false }
  const necesidad = { envejeciente_necesidad_id: id, envejeciente_id: id, envejeciente_nombre: 'Juana Prueba', envejeciente_estado: 'activo', necesidad_id: 23, necesidad_nombre: 'Apoyo de alimentación', tipo_necesidad_id: 2, tipo_necesidad_nombre: 'Alimentación', prioridad_id: 1, prioridad: 'Alta', estado: 'pendiente', descripcion: 'Acompañamiento de prueba.', cantidad: 1, unidad_medida: 'porción', fecha_necesidad: `${dia}T12:00:00Z`, fecha_actualizacion: `${dia}T12:00:00Z`, usuario_responsable_id: sim.usuarioId, responsable: 'Laura Díaz', indicacion_medica_id: null, fecha_resolucion: null, motivo_resolucion: null, es_recurrente: false }
  const alerta = { alerta_envejeciente_id: id, envejeciente_id: id, nombres: 'Juana', apellidos: 'Prueba', tipo: { codigo: 'necesidad_prioritaria', nombre: 'Necesidad prioritaria' }, prioridad: { nombre: 'Alta', orden: 1 }, descripcion: 'Revisar el apoyo de alimentación.', estado: 'pendiente', fecha_alerta: `${dia}T12:00:00Z`, fecha_atencion: null, accion_tomada: null, atendida_por: null, cierre_automatico: false, fuente: null, es_prioritaria: true }
  await page.route(`${base}/**`, async r => {
    const u = new URL(r.request().url()), path = u.pathname, method = r.request().method()
    consultas.push(u)
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (method === 'POST') {
      cambios.push({ path, body: r.request().postData() ? r.request().postDataJSON() : null })
      if (path.endsWith('/registrar')) registrada = true
      if (path.endsWith('/completar')) completa = true
      if (path.endsWith('/resolver')) resuelta = true
      return r.fulfill({ status: 204 })
    }
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto, { ...adulto, envejeciente_id: otro, nombres: 'Pedro' }]) })
    if (path.endsWith('/cuidados/pendientes')) return r.fulfill({ json: { data: { total: 4, alertas_activas: 1, alertas_sin_leer: 1, necesidades_pendientes: 1, tareas_pendientes: 1, administraciones_pendientes: 1 } } })
    if (path.endsWith('/cuidados/agenda')) return r.fulfill({ json: pagina(registrada || (u.searchParams.has('filter[desde]') && !(u.searchParams.get('filter[desde]')! <= dia && u.searchParams.get('filter[hasta]')! >= dia)) ? [] : [cuidado]) })
    if (path.endsWith('/tareas')) return r.fulfill({ json: pagina([{ ...tarea, estado: completa ? 'completada' : 'pendiente' }, { ...tarea, tarea_id: otro, titulo: 'Cuidado sin hora', hora_programada: null }]) })
    if (path.endsWith(`/tareas/${id}`)) return r.fulfill({ json: { data: { ...tarea, estado: completa ? 'completada' : 'pendiente' } } })
    if (path.endsWith('/necesidades')) return r.fulfill({ json: pagina([necesidad]) })
    if (path.endsWith(`/necesidades/${id}`)) return r.fulfill({ json: { data: necesidad } })
    if (path.endsWith('/alertas')) return r.fulfill({ json: pagina([{ ...alerta, estado: resuelta ? 'resuelta' : 'pendiente' }]) })
    if (path.endsWith(`/alertas/${id}`)) return r.fulfill({ json: { data: { ...alerta, estado: resuelta ? 'resuelta' : 'pendiente' } } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([{ visita_id: id, fecha: dia, hora_programada: '09:00', hora_fin_programada: '10:00', razon: 'Acompañamiento de prueba', estado: 'programada', adultos: [], participantes: [] }]) })
    if (path.endsWith('/adjuntos')) return r.fulfill({ json: { data: [] } })
    if (path.endsWith('/evidencias') || path.endsWith('/eventos') || path.endsWith('/historial') || path.endsWith('/notificaciones-alerta')) return r.fulfill({ json: pagina([]) })
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  return { consultas, cambios }
}

test('el calendario de tareas conserva adulto, rango y ejecución al abrir y volver', async ({ page }, info) => {
  const datos = await preparar(page)
  await page.goto(raiz + '/agenda')
  await page.getByLabel('Filtrar por adulto mayor').selectOption(id)
  await page.getByRole('tab', { name: 'Tareas', exact: true }).click()
  await page.getByRole('tab', { name: 'Calendario', exact: true }).click()
  await page.getByRole('tab', { name: 'Día', exact: true }).click()
  await page.getByLabel('Fecha del calendario').fill(dia)
  const region = page.getByRole('region', { name: 'Horario de tareas', exact: true })
  await expect(region.getByRole('button', { name: /Abrir tarea:/ })).toHaveCount(2)
  await expect(page.getByLabel('Fecha del calendario')).toBeFocused()
  await expect(region).toContainText('Sin hora fija')
  expect(datos.consultas.some(u => u.pathname.endsWith('/tareas') && u.searchParams.get('filter[envejeciente_id]') === id && u.searchParams.get('filter[desde]') === dia && u.searchParams.get('filter[hasta]') === dia)).toBe(true)
  await page.screenshot({ path: info.outputPath('calendario-tareas.png'), fullPage: true, scale: 'css' })
  await region.getByRole('button', { name: /Abrir tarea: Preparar acompañamiento/ }).click()
  await page.getByRole('button', { name: 'Completar', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Tarea completada.' })).toBeVisible()
  expect(datos.cambios.some(c => c.path.endsWith(`/tareas/${id}/completar`))).toBe(true)
  await page.getByRole('banner').getByRole('link', { name: 'Volver', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Calendario', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('Filtrar por adulto mayor')).toHaveValue(id)
  await expect(page.getByLabel('Fecha del calendario')).toHaveValue(dia)
})

test('el calendario de cuidados convierte UTC, amplía el detalle y registra una sola constancia', async ({ page }, info) => {
  const datos = await preparar(page)
  await page.goto(raiz + '/agenda')
  await page.getByRole('tab', { name: 'Calendario', exact: true }).click()
  await page.getByRole('tab', { name: 'Día', exact: true }).click()
  await page.getByLabel('Fecha del calendario').fill(dia)
  // Se conserva la presentación al filtrar por adulto.
  await page.getByLabel('Filtrar por adulto mayor').selectOption(id)
  const evento = page.getByRole('button', { name: /Abrir cuidado: Cuidado nocturno/ })
  await expect(evento).toContainText('10:30')
  await evento.click()
  const modal = page.getByRole('dialog', { name: 'Detalle del cuidado', exact: true })
  await expect(modal).toContainText('Pauta sintética para comprobar el detalle.')
  await page.screenshot({ path: info.outputPath('detalle-cuidado.png'), fullPage: true, scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(modal).not.toBeVisible()
  await expect(evento).toBeFocused()
  await evento.click()
  await modal.getByRole('button', { name: 'Registrar constancia', exact: true }).click()
  const formulario = page.getByRole('dialog', { name: 'Registrar constancia', exact: true })
  await expect(formulario.getByLabel('Adjuntar una imagen')).toBeVisible()
  await formulario.getByLabel(/¿Se realizó este cuidado/).selectOption('realizada')
  await formulario.getByLabel(/Observaciones del cuidado/).fill('Atención de prueba realizada.')
  await formulario.getByRole('button', { name: 'Confirmar constancia', exact: true }).click()
  await expect(formulario).not.toBeVisible()
  expect(datos.cambios.filter(c => c.path.endsWith(`/ocurrencias/${id}/registrar`))).toHaveLength(1)
  expect(datos.cambios[0].body).toMatchObject({ resultado: 'realizada', observacion: 'Atención de prueba realizada.' })
})

test('necesidades y alertas tienen tablero, filtros y el mismo formulario para resolver', async ({ page }, info) => {
  const datos = await preparar(page)
  await page.goto(raiz + '/agenda')
  await page.getByLabel('Filtrar por adulto mayor').selectOption(id)
  await page.getByRole('tab', { name: 'Necesidades', exact: true }).click()
  await page.getByRole('tab', { name: 'Tablero', exact: true }).click()
  await expect(page.getByLabel('Tablero de necesidades', { exact: true })).toContainText('Apoyo de alimentación')
  await page.getByRole('button', { name: /Ver necesidad:/ }).click()
  await expect(page.getByRole('button', { name: 'Cambiar estado', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Alertas', exact: true }).click()
  await page.getByRole('tab', { name: 'Tablero', exact: true }).click()
  await expect(page.getByLabel('Tablero de alertas', { exact: true })).toContainText('Juana Prueba')
  await page.screenshot({ path: info.outputPath('tablero-alertas.png'), fullPage: true, scale: 'css' })
  await page.getByRole('button', { name: /Ver alerta:/ }).click()
  await page.getByRole('button', { name: 'Resolver alerta', exact: true }).click()
  await expect(page.getByLabel('Adjuntar una imagen')).toBeVisible()
  await page.getByLabel(/Acción tomada/).fill('Apoyo de prueba completado.')
  await page.getByRole('button', { name: 'Confirmar resolución', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Alerta resuelta.' })).toBeVisible()
  expect(datos.cambios.at(-1)).toMatchObject({ path: expect.stringContaining(`/alertas/${id}/resolver`), body: { accion_tomada: 'Apoyo de prueba completado.' } })
  expect(datos.consultas.some(u => u.pathname.endsWith('/alertas') && u.searchParams.get('filter[envejeciente_id]') === id)).toBe(true)
})

test('un lector accede al calendario de visitas sin acciones administrativas y navega por mes', async ({ page }, info) => {
  const datos = await preparar(page, true)
  await page.goto(raiz + '/visitas')
  await page.getByRole('tab', { name: 'Calendario', exact: true }).click()
  await page.getByLabel('Fecha del calendario').fill(dia)
  await page.getByRole('tab', { name: 'Mes', exact: true }).click()
  await page.getByLabel('Estado de la visita', { exact: true }).selectOption('programada')
  await expect(page.getByRole('region', { name: 'Horario de visitas', exact: true }).getByRole('button', { name: /Abrir visita:/ })).toHaveCount(1)
  expect(datos.consultas.some(u => u.pathname.endsWith('/visitas') && u.searchParams.get('filter[estado]') === 'programada')).toBe(true)
  await expect(page.getByRole('button', { name: 'Programar visita', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Período siguiente', exact: true }).click()
  await expect(page.getByLabel('Fecha del calendario')).toHaveValue('2026-12-30')
  await expect.poll(() => datos.consultas.some(u => u.pathname.endsWith('/visitas') && u.searchParams.get('filter[desde]') === '2026-11-30' && u.searchParams.get('filter[hasta]') === '2027-01-10')).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('calendario-mes.png'), fullPage: true, scale: 'css' })
})

test('calendario y detalle se ajustan a 320 px con English y modo oscuro', async ({ page }, info) => {
  await preparar(page)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'oscuro' })))
  await page.goto(raiz + '/agenda')
  await page.getByRole('tab', { name: 'Calendar', exact: true }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await page.getByLabel('Calendar date').fill(dia)
  await expect(page.getByRole('heading', { name: 'Care calendar', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Open care: Cuidado nocturno/ }).click()
  const modal = page.getByRole('dialog', { name: 'Care details', exact: true })
  await expect(modal).toBeVisible()
  const caja = (await modal.boundingBox())!
  expect(caja.x).toBeGreaterThanOrEqual(15)
  expect(caja.width).toBeLessThanOrEqual(290)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('calendario-english-oscuro.png'), fullPage: true, scale: 'css' })
})

test('el tablero de necesidades mantiene el texto legible en columnas estrechas y toda la tarjeta abre la necesidad', async ({ page, isMobile }, info) => {
  await preparar(page)
  await page.goto(raiz + '/necesidades')
  await page.getByRole('tab', { name: 'Tablero', exact: true }).click()
  const tablero = page.getByLabel('Tablero de necesidades', { exact: true })
  const tarjeta = tablero.getByRole('region', { name: 'Pendiente', exact: true }).locator('li').first()
  // Regla de listas (revisión del 18/12): la tarjeta entera es el botón, sin una acción «Ver necesidad» aparte.
  const accion = tarjeta.getByRole('button', { name: /Ver necesidad:/ })
  const titulo = accion.getByText('Apoyo de alimentación', { exact: true })
  for (const ancho of isMobile ? [320, 390] : [1280, 1536, 1920]) {
    await page.setViewportSize({ width: ancho, height: 900 })
    await expect(titulo).toBeVisible()
    const texto = (await titulo.boundingBox())!
    expect(texto.width).toBeGreaterThan(120)
    expect(texto.height).toBeLessThan(100)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath(`necesidades-tablero-${ancho}.png`), fullPage: true, scale: 'css' })
  }
  await accion.click()
  await expect(page.getByRole('button', { name: 'Cambiar estado', exact: true })).toBeVisible()
})
