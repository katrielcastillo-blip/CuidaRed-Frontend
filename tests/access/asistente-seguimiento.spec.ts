/* Conversación desde el chat: transporte efímero, aclaraciones y cambio de alcance. Servicios sintéticos. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const raiz = '/operacion/25', pedro = '11111111-1111-4111-8111-111111111112', luisa = '11111111-1111-4111-8111-111111111113'
const contexto = (tema: 'alertas' | 'cuidados', periodo = 'esta_semana') => ({ alcance: 'a'.repeat(64), tema, periodo, estado: tema === 'alertas' ? 'resuelta' : 'todas', por_cuidador: tema === 'cuidados' })
async function preparar(page: Page) {
  const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Cuenta sintética', rol: 'coordinador', permisos: ['adultos:ver', 'agenda:ver', 'alertas:ver'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const preguntas: Record<string, unknown>[] = []
  const controles = { sinFecha: false }
  await page.route(`${API}/api/v1/cuentas/*/**`, async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/contexto')) return route.fulfill({ json: { data: { ...cuenta, cuenta_id: url.pathname.split('/')[4] } } })
    if (url.pathname.endsWith('/asistente')) return route.fulfill({ json: { data: { modo: 'privado', gemini_configurado: true, sugerencias: [{ tema: 'alertas', pregunta: '¿Qué alertas activas hay?' }] } } })
    if (!url.pathname.endsWith('/asistente/consulta')) return route.fallback()
    const body = route.request().postDataJSON()
    preguntas.push(body)
    const cuidado = /cuidador|cuidados|Pedro|Luisa/i.test(body.mensaje) || body.contexto?.tema === 'cuidados' && /^¿?Y /i.test(body.mensaje)
    const periodo = /pasada/i.test(body.mensaje) ? 'semana_pasada' : body.seleccion_cuidador ? body.contexto?.periodo : 'esta_semana'
    let data: Record<string, unknown> = {
      modo: 'privado', generado_en: '2026-12-09T16:00:00Z', origen: 'directo', tema: cuidado ? 'cuidados' : 'alertas', sugerencias: [],
      contexto: contexto(cuidado ? 'cuidados' : 'alertas', periodo),
      enlaces: [{ modulo: cuidado ? 'agenda' : 'alertas' }], tarjetas: [],
      respuesta: 'Encontré 137 alertas resueltas esta semana.', total: 137,
    }
    if (!cuidado && /pasada/i.test(body.mensaje)) data = { ...data, respuesta: 'Encontré 12 alertas resueltas la semana pasada.', total: 12 }
    if (cuidado && !body.cuidador_id && !body.contexto?.cuidador_id) data = { ...data, requiere_cuidador: true,
      respuesta: '¿Qué cuidador quieres revisar? Solo te muestro opciones de tu alcance autorizado.',
      tarjetas: [{ titulo: 'Pedro Sintético', cuidador_id: pedro, enlace: { modulo: 'agenda' } }, { titulo: 'Luisa Sintética', cuidador_id: luisa, enlace: { modulo: 'agenda' } }] }
    else if (cuidado) data = { ...data, contexto: { ...contexto('cuidados', periodo), cuidador_id: body.cuidador_id ?? body.contexto?.cuidador_id },
      respuesta: periodo === 'semana_pasada' ? 'No hay registros que coincidan con este período y responsable.' : 'Hay 10 cuidados programados: 8 completados, 1 pendiente y 1 vencido.',
      resumen_cuidados: { programados: periodo === 'semana_pasada' ? 0 : 10, completados: 8, pendientes: 1, vencidos: 1, omitidos: 0, cancelados: 0 }, total: periodo === 'semana_pasada' ? 0 : 10,
      nota: 'Los vencidos se cuentan aparte de los pendientes.' }
    if (controles.sinFecha) data = { ...data, respuesta: 'No puedo asegurar el total: hay 2 alertas sin fecha de resolución.', total: 0, total_exacto: false, sin_fecha: 2, nota: 'No se sustituye el cierre por la fecha de creación.' }
    return route.fulfill({ json: { data } })
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(raiz + '/cuenta')
  return { cuenta, preguntas, controles }
}
async function abrir(page: Page) {
  await page.getByRole('button', { name: 'Ayuda', exact: true }).click()
  await page.getByRole('button', { name: 'Asistente operativo', exact: true }).click()
  return page.getByRole('dialog', { name: 'Asistente CuidaRed', exact: true })
}
async function escribir(chat: ReturnType<typeof pageChat>, mensaje: string) {
  await chat.getByRole('textbox', { name: 'Escribe tu mensaje', exact: true }).fill(mensaje)
  await chat.getByRole('button', { name: 'Enviar mensaje', exact: true }).click()
}
function pageChat(page: Page) { return page.getByRole('dialog', { name: 'Asistente CuidaRed', exact: true }) }

test('consulta escrita y cambio de semana conservan filtros sin escoger sugerencias', async ({ page }) => {
  const f = await preparar(page), chat = await abrir(page)
  await escribir(chat, '¿Cuántas alertas se resolvieron esta semana?')
  await expect(chat.getByText('Encontré 137 alertas resueltas esta semana.')).toBeVisible()
  expect(f.preguntas[0].tema).toBeUndefined()
  await escribir(chat, '¿Y la semana pasada?')
  await expect(chat.getByText('Encontré 12 alertas resueltas la semana pasada.')).toBeVisible()
  expect(f.preguntas[1].contexto).toMatchObject({ tema: 'alertas', estado: 'resuelta', periodo: 'esta_semana' })
  await expect(chat.getByRole('link', { name: 'Abrir Alertas', exact: true }).last()).toHaveAttribute('href', raiz + '/alertas')
  await chat.getByRole('button', { name: 'Nueva conversación' }).click()
  await escribir(chat, '¿Cómo están las alertas?')
  expect(f.preguntas[2].contexto).toBeUndefined()
})

test('aclara cuidador dentro del chat, conserva período y comunica ausencia de datos', async ({ page }) => {
  const f = await preparar(page), chat = await abrir(page)
  await escribir(chat, '¿Qué seguimiento ha dado mi cuidador esta semana?')
  await expect(chat.getByText('¿Qué cuidador quieres revisar? Solo te muestro opciones de tu alcance autorizado.')).toBeVisible()
  await chat.getByRole('button', { name: 'Elegir cuidador', exact: true }).first().click()
  await expect(chat.getByText('Hay 10 cuidados programados: 8 completados, 1 pendiente y 1 vencido.')).toBeVisible()
  expect(f.preguntas[1]).toMatchObject({ cuidador_id: pedro, seleccion_cuidador: true, contexto: { periodo: 'esta_semana' } })
  await escribir(chat, '¿Y la semana pasada?')
  await expect(chat.getByText('No hay registros que coincidan con este período y responsable.')).toBeVisible()
  await expect(chat.getByText('Los vencidos se cuentan aparte de los pendientes.').last()).toBeVisible()
  expect(f.preguntas[2].contexto).toMatchObject({ cuidador_id: pedro })
  await page.setViewportSize({ width: 320, height: 640 })
  expect((await chat.boundingBox())!.width).toBeLessThanOrEqual(320)
})

test('una opción de un intercambio anterior conserva su propio período', async ({ page }) => {
  const f = await preparar(page), chat = await abrir(page)
  await escribir(chat, 'Seguimiento de mi cuidador la semana pasada')
  await expect(chat.getByRole('button', { name: 'Elegir cuidador', exact: true }).first()).toBeVisible()
  await escribir(chat, 'Alertas resueltas esta semana')
  await expect(chat.getByText('Encontré 137 alertas resueltas esta semana.')).toBeVisible()
  await chat.getByRole('button', { name: 'Elegir cuidador', exact: true }).first().click()
  expect(f.preguntas[2].contexto).toMatchObject({ tema: 'cuidados', periodo: 'semana_pasada' })
  await expect(chat.getByText('No hay registros que coincidan con este período y responsable.')).toBeVisible()
})

test('una fecha ausente se explica incluso si el total comprobable es cero', async ({ page }) => {
  const f = await preparar(page), chat = await abrir(page)
  f.controles.sinFecha = true
  await escribir(chat, 'Alertas resueltas esta semana')
  await expect(chat.getByText('No puedo asegurar el total: hay 2 alertas sin fecha de resolución.')).toBeVisible()
  await expect(chat.getByText('No se sustituye el cierre por la fecha de creación.')).toBeVisible()
})

for (const cambio of ['cuenta', 'rol', 'permisos'] as const) test(`limpia la conversación al cambiar ${cambio} sin persistir filtros`, async ({ page }) => {
  const f = await preparar(page), chat = await abrir(page)
  await escribir(chat, 'Alertas resueltas esta semana')
  await expect(chat.getByText('Encontré 137 alertas resueltas esta semana.')).toBeVisible()
  if (cambio === 'cuenta') await page.evaluate(() => { history.pushState({}, '', '/operacion/26/cuenta'); window.dispatchEvent(new PopStateEvent('popstate')) })
  else {
    if (cambio === 'rol') f.cuenta.rol = 'cuidador'
    else f.cuenta.permisos = ['adultos:ver', 'agenda:ver']
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  }
  await expect(chat).not.toBeVisible()
  const nuevo = await abrir(page)
  await expect(nuevo.getByText('Encontré 137 alertas resueltas esta semana.')).toHaveCount(0)
  await escribir(nuevo, '¿Y la semana pasada?')
  expect(f.preguntas[1].contexto).toBeUndefined()
  expect(f.preguntas[1].anterior).toBeUndefined()
})
