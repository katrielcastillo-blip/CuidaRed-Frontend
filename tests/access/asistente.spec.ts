/* Asistente integrado: permisos de UI, navegación, errores, contexto e idiomas. © 2026 Equipo CuidaRed – INTEC. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const raiz = '/operacion/25', base = `${API}/api/v1/cuentas/25`, id = '11111111-1111-4111-8111-111111111111'
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } })
async function preparar(page: Page, rol = 'cuidador', tipo: 'familia' | 'organizacion' = 'organizacion') {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Cuenta de prueba', rol, tipo, permisos: ['adultos:ver', 'agenda:ver', 'alertas:ver', 'necesidades:ver', ...(tipo === 'organizacion' ? ['visitas:ver'] : [])] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const preguntas: Record<string, unknown>[] = [], controles = { fallar: false, demora: 0 }
  await page.route(`${base}/**`, async r => {
    const u = new URL(r.request().url()), path = u.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([{ envejeciente_id: id, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }]) })
    if (path.endsWith('/asistente')) {
      const en = u.searchParams.get('idioma') === 'en'
      return r.fulfill({ json: { data: { modo: 'privado', gemini_configurado: true, sugerencias: [
        { tema: rol === 'familiar' ? 'adultos' : 'tareas', pregunta: rol === 'familiar' ? en ? 'My family member’s status' : 'Estado de mi familiar' : en ? 'My pending tasks' : 'Mis tareas pendientes' },
        { tema: 'necesidades', pregunta: en ? 'Pending needs' : 'Necesidades pendientes' },
      ] } } })
    }
    if (path.endsWith('/asistente/consulta')) {
      const body = r.request().postDataJSON(); preguntas.push(body)
      if (controles.demora) await new Promise(resolve => setTimeout(resolve, controles.demora))
      if (controles.fallar) return r.fulfill({ status: 503, json: { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'No disponible' } } })
      if (body.mensaje === 'Indicaciones vigentes' && !body.adulto_id) return r.fulfill({ json: { data: {
        modo: 'privado', tema: 'indicaciones', origen: 'directo', generado_en: '2026-12-02T12:00:00Z',
        respuesta: 'Claro. ¿De qué persona quieres que lo revisemos?', requiere_adulto: true, adulto_actual: null,
        tarjetas: [{ titulo: 'Juana Prueba', adulto_id: id, enlace: { modulo: 'envejecientes', registro: id } }],
        enlaces: [], sugerencias: [], pagina_adultos: { actual: 1, total: 1 },
      } } })
      return r.fulfill({ json: { data: { modo: 'privado', tema: 'tareas', origen: 'directo', generado_en: '2026-12-02T12:00:00Z',
        respuesta: body.idioma === 'en' ? 'Your authorized pending tasks.' : 'Estas son tus tareas pendientes autorizadas.',
        adulto_actual: body.adulto_id ? { id, nombre: 'Juana Prueba' } : null,
        tarjetas: [{ titulo: 'Apoyo de prueba', subtitulo: 'Juana Prueba', estado: 'pendiente', enlace: { modulo: 'agenda', registro: id } }],
        enlaces: [{ modulo: 'agenda' }, { modulo: 'https://example.com/' }], nota: 'Mostrando 1 de 1.', total: 1, sugerencias: [],
      } } })
    }
    if (path.endsWith(`/tareas/${id}`)) return r.fulfill({ json: { data: { tarea_id: id, titulo: 'Apoyo de prueba', fecha_programada: '2026-12-02', estado: 'pendiente', evidencias: { pendientes: 0, validadas: 0, rechazadas: 0 } } } })
    if (path.endsWith('/adjuntos')) return r.fulfill({ json: { data: [] } })
    if (path.endsWith('/cuidados/pendientes')) return r.fulfill({ json: { data: { total: 1, alertas_activas: 0, necesidades_pendientes: 0, tareas_pendientes: 1, administraciones_pendientes: 0 } } })
    if (path.endsWith('/cuidados/agenda') || path.endsWith('/tareas') || path.endsWith('/notificaciones-alerta') || path.endsWith('/evidencias')) return r.fulfill({ json: pagina([]) })
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  return { cuenta, preguntas, controles }
}
async function abrir(page: Page) {
  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  await page.getByRole('button', { name: 'Asistente operativo', exact: true }).click()
  return page.getByRole('dialog', { name: 'Asistente CuidaRed', exact: true })
}

test('se integra en Ayuda, conserva sus opciones y consulta tarjetas con enlaces válidos', async ({ page }, info) => {
  const f = await preparar(page)
  await page.goto(raiz + '/cuenta')
  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Contactar soporte', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Cambiar idioma', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Asistente operativo', exact: true }).click()
  const chat = page.getByRole('dialog', { name: 'Asistente CuidaRed', exact: true })
  const envio = chat.getByRole('button', { name: 'Enviar mensaje', exact: true })
  const campo = chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true })
  expect(await envio.evaluate(e => parseFloat(getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThanOrEqual(24)
  const boton = (await envio.boundingBox())!, entrada = (await campo.boundingBox())!
  expect(boton.width).toBe(48); expect(boton.height).toBe(48)
  expect(Math.abs(boton.y + boton.height / 2 - entrada.y - entrada.height / 2)).toBeLessThanOrEqual(1)
  const icono = (await envio.locator('svg').boundingBox())!
  expect(Math.abs(icono.x + icono.width / 2 - boton.x - boton.width / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(icono.y + icono.height / 2 - boton.y - boton.height / 2)).toBeLessThanOrEqual(1)
  await campo.fill('¿Cómo están las alertas?')
  await expect(envio).toBeEnabled()
  await chat.screenshot({ path: info.outputPath('asistente-envio.png'), scale: 'css' })
  await expect(chat).toContainText('No emite diagnósticos ni prescripciones médicas.')
  await expect(chat.getByText('Contexto de la consulta')).toHaveCount(0)
  await expect(chat.getByText(/Modo privado|Gemini/)).toHaveCount(0)
  await chat.getByRole('button', { name: 'Mis tareas pendientes', exact: true }).click()
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toBeVisible()
  expect(f.preguntas[0]).toMatchObject({ tema: 'tareas', idioma: 'es' })
  await expect(chat.locator('a[href^="https:"]')).toHaveCount(0)
  await expect(chat.getByRole('article', { name: 'Tu mensaje', exact: true })).toBeInViewport()
  const usuario = (await chat.getByRole('article', { name: 'Tu mensaje', exact: true }).boundingBox())!
  const bot = (await chat.getByRole('article', { name: 'Respuesta de CuidaRed', exact: true }).boundingBox())!
  expect(usuario.x).toBeGreaterThan(bot.x)
  expect(usuario.x + usuario.width).toBeGreaterThanOrEqual(bot.x + bot.width - 1)
  await expect(chat.getByRole('img', { name: 'CuidaRed', exact: true })).toHaveCount(2)
  expect((await chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true }).boundingBox())!.width).toBeGreaterThan(130)
  await page.screenshot({ path: info.outputPath('asistente-respuesta.png'), scale: 'css' })
  await chat.getByRole('link', { name: 'Ver tarea', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/agenda\\?tarea=${id}`))
  await expect(page.getByRole('heading', { name: 'Apoyo de prueba', exact: true })).toBeVisible()
})

test('minimiza, recupera el foco, conserva la conversación y permite empezar otra', async ({ page }) => {
  await preparar(page); await page.goto(raiz + '/cuenta')
  const chat = await abrir(page)
  await chat.getByRole('button', { name: 'Mis tareas pendientes', exact: true }).click()
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(chat).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Ayuda', exact: true })).toBeFocused()
  await abrir(page)
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toBeVisible()
  await chat.getByRole('button', { name: 'Nueva conversación', exact: true }).click()
  await expect(chat.getByText('¡Hola! Soy el asistente de CuidaRed. ¿Qué te gustaría revisar hoy?', { exact: true })).toBeVisible()
})

test('envía el adulto seleccionado, evita duplicados y permite corregir una consulta fallida', async ({ page }) => {
  const f = await preparar(page); await page.goto(raiz + '/cuenta')
  const chat = await abrir(page)
  await chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true }).fill('Indicaciones vigentes')
  await chat.getByRole('button', { name: 'Enviar mensaje', exact: true }).click()
  await expect(chat.getByText('Claro. ¿De qué persona quieres que lo revisemos?', { exact: true })).toBeVisible()
  await chat.getByRole('button', { name: 'Elegir a esta persona', exact: true }).click()
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toBeVisible()
  expect(f.preguntas[0].adulto_id).toBeUndefined()
  expect(f.preguntas[1]).toMatchObject({ adulto_id: id, tema: 'indicaciones', mensaje: 'Juana Prueba' })
  f.controles.demora = 400; f.controles.fallar = true
  await chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true }).fill('Mis tareas de hoy')
  await chat.getByRole('button', { name: 'Enviar mensaje', exact: true }).click()
  await expect(chat.getByRole('button', { name: 'Enviar mensaje', exact: true })).toBeDisabled()
  await expect(chat.getByRole('alert')).toContainText('Tu información no se ha modificado.')
  // Una nueva pregunta no arrastra silenciosamente la persona de la consulta anterior.
  expect(f.preguntas).toHaveLength(3); expect(f.preguntas[2].adulto_id).toBeUndefined()
  await expect(chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true })).toHaveValue('Mis tareas de hoy')
  f.controles.fallar = false
  await chat.getByRole('button', { name: 'Enviar mensaje', exact: true }).click()
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toHaveCount(2)
  expect(f.preguntas).toHaveLength(4)
})

test('no envía consultas sin conexión ni conserva la conversación al recargar', async ({ page, context }) => {
  const f = await preparar(page); await page.goto(raiz + '/cuenta')
  const chat = await abrir(page)
  await chat.getByRole('button', { name: 'Mis tareas pendientes', exact: true }).click()
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toBeVisible()
  await context.setOffline(true)
  await expect(chat.getByRole('status').filter({ hasText: 'Conéctate a Internet' })).toBeVisible()
  await expect(chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true })).toBeDisabled()
  expect(f.preguntas).toHaveLength(1)
  await context.setOffline(false); await page.reload(); await abrir(page)
  await expect(chat.getByText('Estas son tus tareas pendientes autorizadas.', { exact: true })).toHaveCount(0)
})

test('el chat familiar y el modo oscuro English se ajustan a 320 px', async ({ page }, info) => {
  await preparar(page, 'familiar', 'familia')
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => localStorage.setItem('cuidared.preferencias.v1', JSON.stringify({ idioma: 'en', tema: 'oscuro' })))
  await page.goto(raiz + '/cuenta')
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('button', { name: 'Operations assistant', exact: true }).click()
  const chat = page.getByRole('dialog', { name: 'CuidaRed assistant', exact: true })
  await expect(chat.getByRole('button', { name: 'My family member’s status', exact: true })).toBeVisible()
  await expect(chat.getByRole('textbox', { name: 'Write your message', exact: true })).toBeVisible()
  await expect(chat).toContainText('It does not provide diagnoses or medical prescriptions.')
  const caja = (await chat.boundingBox())!
  expect(caja.x).toBeGreaterThanOrEqual(10); expect(caja.width).toBeLessThanOrEqual(300)
  expect(caja.y).toBeGreaterThanOrEqual(0); expect(caja.y + caja.height).toBeLessThanOrEqual(740)
  expect(await chat.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('asistente-english-oscuro-320.png'), scale: 'css' })
})
