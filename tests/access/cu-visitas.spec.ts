/*
 * cu-visitas.spec.ts — Casos de uso CU-N13 a CU-N18 («Visitas y necesidades») de la revisión del 11/12/2026.
 * Cada prueba recorre un flujo completo de una persona con su rol, con la API y Supabase simulados con `page.route`.
 * La documentación de cada caso está en docs/pruebas/revision-2026-12-11/casos-de-uso/.
 * Con CUIDARED_EVIDENCIAS=1 se guarda una captura final (solo en el proyecto «mobile») para esa documentación.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { API, AUTH, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const cuentaId = '9007199254740993'
const adultoId = '11111111-1111-4111-8111-111111111111'
const otroAdultoId = '12121212-1212-4212-8212-121212121212'
const visitaId = '22222222-2222-4222-8222-222222222222'
const solicitudId = '44444444-4444-4444-8444-444444444444'
const patriciaId = '77777777-7777-4777-8777-777777777777'
const marianaId = '99999999-9999-4999-8999-999999999999'
const ruta = `/operacion/${cuentaId}`
const backend = `${API}/api/v1/cuentas/${cuentaId}`
const adulto = { envejeciente_id: adultoId, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })
const fechaRD = (dias = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo' }).format(new Date(Date.now() + dias * 86_400_000))
const ddmmaaaa = (iso: string) => iso.split('-').reverse().join('/')

/** Captura final del caso, solo para documentar y solo en «mobile»: en las corridas normales no reescribe nada. */
async function evidencia(page: Page, info: TestInfo, id: string) {
  if (!process.env.CUIDARED_EVIDENCIAS || info.project.name !== 'mobile') return
  await page.screenshot({ path: `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/${id}.png`, fullPage: true })
}

/** Lo que el contrato de visitas devuelve para el listado, con los filtros `filter[desde|hasta|estado]` y `limit`. */
function listarVisitas(url: URL, visitas: Array<{ fecha: string; estado: string }>) {
  const filtro = (nombre: string) => url.searchParams.get(`filter[${nombre}]`)
  const [desde, hasta, estado] = [filtro('desde'), filtro('hasta'), filtro('estado')]
  const limite = Number(url.searchParams.get('limit') ?? 20)
  const filtradas = visitas.filter((v) => (!desde || v.fecha >= desde) && (!hasta || v.fecha <= hasta) && (!estado || v.estado === estado))
  return { data: filtradas.slice(0, limite), meta: { page: 1, limit: limite, total: filtradas.length, totalPages: filtradas.length ? Math.ceil(filtradas.length / limite) : 0 } }
}

/** Capturas guardadas en IndexedDB (la cola sin conexión del teléfono). */
async function capturasGuardadas(page: Page) {
  return page.evaluate(() => new Promise<unknown[]>((resolve, reject) => {
    const db = indexedDB.open('cuidared-capturas-visita', 1)
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const filas = db.result.transaction('capturas').objectStore('capturas').getAll()
      filas.onerror = () => reject(filas.error)
      filas.onsuccess = () => { db.result.close(); resolve(filas.result) }
    }
  }))
}

// PNG de 1×1 píxel: una «foto pequeña» que no necesita reducirse.
const FOTO_PEQUENA = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('CU-N13 · El coordinador programa una visita para mañana, asigna a una cuidadora y la ve en Próximas y en el calendario', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'coordinador',
    permisos: ['adultos:ver', 'visitas:ver', 'visitas:programar', 'visitas:autorizar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const manana = fechaRD(1)
  const patricia = { usuario_id: patriciaId, membresia_id: '31', cuidador_id: '1', nombre: 'Patricia Reyes', rol: 'cuidador' }
  const marcos = { usuario_id: '88888888-8888-4888-8888-888888888888', membresia_id: '32', cuidador_id: null, nombre: 'Marcos Peña', rol: 'voluntario' }
  const visitas: Array<Record<string, unknown> & { fecha: string; estado: string }> = []
  let alta: unknown
  await page.route(`${backend}/**`, async (r) => {
    const solicitud = r.request()
    const url = new URL(solicitud.url())
    const path = url.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto]) })
    if (path.endsWith('/candidatos/visita')) return r.fulfill({ json: pagina([patricia, marcos]) })
    if (path.endsWith('/visitas') && solicitud.method() === 'POST') {
      alta = solicitud.postDataJSON()
      const datos = alta as { fecha: string; hora_programada: string; hora_fin_programada: string; razon: string }
      const creada = { visita_id: visitaId, fecha: datos.fecha, hora_programada: datos.hora_programada, hora_fin_programada: datos.hora_fin_programada,
        razon: datos.razon, estado: 'programada', pendiente_autorizacion: false, autorizada_por: { usuario_id: sim.usuarioId }, fecha_actualizacion: new Date().toISOString(),
        participantes: [{ usuario_id: patriciaId, nombres: 'Patricia', apellidos: 'Reyes' }], adultos: [adulto] }
      visitas.push(creada)
      return r.fulfill({ status: 201, json: { data: creada } })
    }
    if (path.endsWith('/visitas')) return r.fulfill({ json: listarVisitas(url, visitas) })
    if (path.endsWith(visitaId)) return r.fulfill({ json: { data: visitas[0] } })
    return r.fallback()
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas`)
  await expect(page.getByRole('heading', { name: 'Visitas', level: 2 })).toBeVisible()
  await expect(page.getByText('No hay visitas en este período.')).toBeVisible()

  // Programa la visita: fecha de mañana, horario, motivo, la persona mayor y la cuidadora responsable.
  await page.getByRole('button', { name: 'Programar visita', exact: true }).click()
  await page.getByLabel(/^Nombre de quien realizará la visita/).fill('Visitante sintético')
  await page.getByLabel(/^Correo del visitante/).fill('visitante@example.test')
  await page.getByRole('button', { name: 'Continuar con el horario' }).click()
  await page.getByLabel(/^Fecha/).fill(manana)
  await page.getByLabel(/^Desde/).fill('14:00')
  await page.getByLabel(/^Hasta/).fill('15:30')
  await page.getByLabel(/^Motivo de la visita/).fill('Control mensual de bienestar')
  await page.getByLabel(/^Notas/).fill('Llevar la tensión arterial anotada.')
  const guardar = page.getByRole('button', { name: 'Programar y autorizar visita', exact: true })
  await expect(guardar).toBeDisabled()
  // Los adultos y los responsables se eligen en una hoja («Añadir») y quedan como fichas.
  await page.getByRole('button', { name: /^Añadir.*adultos de la visita/i }).click()
  await page.getByRole('checkbox', { name: 'Juana Prueba' }).check()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(guardar).toBeEnabled()
  await page.getByRole('button', { name: /^Quitar Yo coordino la visita/ }).click()
  // Solo se ofrecen como responsables quienes pueden registrar: la cuidadora con perfil y el voluntario.
  await page.getByRole('button', { name: /^Añadir.*responsables/i }).click()
  await expect(page.getByRole('checkbox', { name: 'Marcos Peña' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Patricia Reyes' }).check()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(guardar).toBeEnabled()
  await guardar.click()

  await expect(page.getByRole('heading', { name: 'Visita', exact: true, level: 1 })).toBeVisible()
  await expect(page.getByText('Visita programada y autorizada. El aviso al visitante quedó preparado para su envío.')).toBeVisible()
  expect(alta).toMatchObject({ fecha: manana, hora_programada: '14:00', hora_fin_programada: '15:30', autorizar: true,
    razon: 'Control mensual de bienestar', notas: 'Llevar la tensión arterial anotada.', envejeciente_ids: [adultoId], participante_ids: [patriciaId] })
  const detalle = page.getByRole('heading', { name: 'Control mensual de bienestar' })
  await expect(detalle).toBeVisible()
  await expect(page.getByText('Patricia Reyes', { exact: true })).toBeVisible()
  await expect(page.getByText(ddmmaaaa(manana), { exact: true })).toBeVisible()

  // En el listado «Próximas» aparece con la fecha, la hora y la persona mayor.
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(page.getByRole('button', { name: 'Próximas' })).toHaveAttribute('aria-pressed', 'true')
  const tarjeta = page.getByRole('button', { name: /Control mensual de bienestar.*Juana Prueba/ })
  await expect(tarjeta).toBeVisible()
  await expect(tarjeta).toContainText('2:00')
  await expect(tarjeta).toContainText('p. m.')
  await expect(page.getByText('Programada', { exact: true })).toBeVisible()
  await expect(page.getByText(/1 próxima/)).toBeVisible()

  // Y en el calendario de ese día aparece con el horario y quién la hará.
  await page.getByRole('button', { name: 'Calendario de visitas' }).click()
  await page.getByRole('tab', { name: 'Día', exact: true }).click()
  await page.getByLabel('Fecha del calendario').fill(manana)
  const calendario = page.getByRole('region', { name: 'Horario de visitas' })
  await expect(calendario.getByRole('button', { name: /Abrir visita:/ })).toBeVisible()
  await expect(calendario).toContainText('02:00 p.m. – 03:30 p.m.')
  await expect(calendario.getByRole('button', { name: /Abrir visita:/ })).toContainText('Control mensual de bienestar')
  await expect(calendario).toContainText('Programada')
  await evidencia(page, info, 'CU-N13')
})

test('CU-N14 · La cuidadora inicia y registra una visita en línea con observaciones y una foto, y la visita queda completada', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'cuidador',
    permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const visita: Record<string, unknown> = {
    visita_id: visitaId, razon: 'Control mensual de bienestar', fecha: fechaRD(), hora_programada: '09:00', hora_fin_programada: '10:00',
    estado: 'programada', fecha_actualizacion: '2026-12-10T12:00:00Z', autorizada_por: { usuario_id: patriciaId },
    participantes: [{ usuario_id: sim.usuarioId, nombres: 'Laura', apellidos: 'Díaz' }], adultos: [adulto],
  }
  const evidencias: unknown[] = []
  const llamadas = { iniciar: [] as unknown[], registrar: [] as unknown[], subida: [] as unknown[], evidencia: [] as unknown[], storage: 0, sync: 0 }
  await page.route(`${backend}/**`, async (r) => {
    const solicitud = r.request()
    const path = new URL(solicitud.url()).pathname
    const metodo = solicitud.method()
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/sync')) { llamadas.sync++; return r.fulfill({ json: { data: { resultados: [] } } }) }
    if (path.endsWith('/iniciar')) {
      llamadas.iniciar.push(solicitud.postDataJSON())
      Object.assign(visita, { estado: 'en_curso', hora_inicio: '09:04' })
      return r.fulfill({ json: { data: visita } })
    }
    if (path.endsWith('/registrar')) {
      const cuerpo = solicitud.postDataJSON() as { detalles: Array<{ envejeciente_id: string; estado_general: string; observacion: string }>; checklist: string[] }
      llamadas.registrar.push(cuerpo)
      Object.assign(visita, { estado: 'completada', hora_fin: '09:50', checklist: cuerpo.checklist,
        adultos: [{ ...adulto, observacion: cuerpo.detalles[0].observacion, estado_general: cuerpo.detalles[0].estado_general }] })
      return r.fulfill({ json: { data: visita } })
    }
    if (path.endsWith('/evidencias/subida')) {
      llamadas.subida.push(solicitud.postDataJSON())
      return r.fulfill({ status: 201, json: { data: { ruta: `visitas/${visitaId}/foto-visita.png`, bucket: 'evidencias' } } })
    }
    if (path.endsWith('/evidencias') && metodo === 'POST') {
      llamadas.evidencia.push(solicitud.postDataJSON())
      evidencias.push({ evidencia_id: '1', nombre_archivo: 'foto-visita.png', estado_validacion: 'pendiente', url_descarga: null })
      return r.fulfill({ status: 201, json: { data: { evidencia_id: '1' } } })
    }
    if (path.endsWith('/evidencias')) return r.fulfill({ json: { data: evidencias } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([visita]) })
    if (path.endsWith(visitaId)) return r.fulfill({ json: { data: visita } })
    return r.fallback()
  })
  await page.route(`${AUTH}/storage/v1/object/**`, (r) => {
    llamadas.storage++
    return r.fulfill({ json: { Key: `evidencias/visitas/${visitaId}/foto-visita.png`, Id: 'objeto-1' } })
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas`)
  await page.getByRole('button', { name: /Control mensual de bienestar/ }).click()
  await expect(page.getByRole('heading', { name: 'Visita', exact: true, level: 1 })).toBeVisible()
  await expect(page.getByText('Programada', { exact: true })).toBeVisible()

  // 1. Inicia la visita (en línea: va directo al servidor, sin cola).
  await page.getByRole('button', { name: 'Iniciar visita', exact: true }).click()
  await expect(page.getByText('En curso', { exact: true })).toBeVisible()
  expect(llamadas.iniciar).toEqual([{}])

  // 2. Abre «Registrar visita» y anota el estado de la persona, la observación y los aspectos verificados.
  // Las fichas son radios y casillas nativas que cubren toda la tarjeta: se marcan por su nombre accesible.
  await page.getByRole('button', { name: 'Registrar realización', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registrar visita', exact: true, level: 1 })).toBeVisible()
  const registro = page.getByRole('form', { name: 'Registrar realización' })
  const observacion = 'Se mostró animada, almorzó completo y tomó sus medicamentos.'
  await registro.getByRole('radio', { name: 'Estable' }).check()
  await registro.getByLabel(/Observación de Juana Prueba/).fill(observacion)
  await registro.getByRole('checkbox', { name: 'Alimentación adecuada' }).check()
  await registro.getByRole('checkbox', { name: 'Toma de medicamentos' }).check()

  // 3. En la misma pantalla (Figma «Registrar visita»), adjunta una foto pequeña. La carga tiene su propio formulario,
  // entre los aspectos y el botón de registrar: subirla no envía el registro ni borra lo ya anotado.
  await page.getByRole('button', { name: 'Adjuntar foto o archivo' }).click()
  const formulario = page.getByRole('form', { name: 'Adjuntar evidencia privada' })
  await formulario.locator('input[type="file"]').setInputFiles({ name: 'foto-visita.png', mimeType: 'image/png', buffer: FOTO_PEQUENA })
  await formulario.getByRole('button', { name: 'Adjuntar archivo' }).click()
  await expect(formulario).toHaveCount(0)
  await expect(page.getByText('foto-visita.png', { exact: true })).toBeVisible()
  await expect(page.getByText('Por validar', { exact: true })).toBeVisible()
  expect(llamadas.subida).toEqual([{ nombre_archivo: 'foto-visita.png', tipo_mime: 'image/png', tamano_bytes: FOTO_PEQUENA.length }])
  expect(llamadas.storage).toBe(1)
  expect(llamadas.evidencia).toEqual([{ nombre_archivo: 'foto-visita.png', tipo_mime: 'image/png', tamano_bytes: FOTO_PEQUENA.length,
    ruta: `visitas/${visitaId}/foto-visita.png` }])
  expect(llamadas.registrar).toHaveLength(0)
  await expect(registro.getByRole('radio', { name: 'Estable' })).toBeChecked()
  await expect(registro.getByLabel(/Observación de Juana Prueba/)).toHaveValue(observacion)
  await expect(registro.getByRole('checkbox', { name: 'Alimentación adecuada' })).toBeChecked()
  await expect(registro.getByRole('checkbox', { name: 'Toma de medicamentos' })).toBeChecked()

  // 4. «Registrar visita» (fuera del formulario, unido con el atributo `form`) envía el registro.
  await page.getByRole('button', { name: 'Registrar visita', exact: true }).click()

  // 5. La visita queda completada, con la observación y la evidencia.
  await expect(page.getByText('Completada', { exact: true })).toBeVisible()
  await expect(page.getByText('Se mostró animada, almorzó completo y tomó sus medicamentos.')).toBeVisible()
  const aspectos = page.getByRole('list', { name: 'Aspectos verificados' })
  await expect(aspectos.getByText('Alimentación adecuada')).toBeVisible()
  await expect(aspectos.getByText('Toma de medicamentos')).toBeVisible()
  await expect(page.getByText('Estado observado')).toBeVisible()
  await expect(page.getByText('foto-visita.png', { exact: true })).toBeVisible()
  expect(llamadas.registrar).toEqual([{
    detalles: [{ envejeciente_id: adultoId, estado_general: 'estable', observacion: 'Se mostró animada, almorzó completo y tomó sus medicamentos.' }],
    checklist: ['alimentacion', 'medicamentos'],
  }])
  // En línea no se usa la cola: nada pasa por /sync ni queda guardado en el teléfono.
  expect(llamadas.sync).toBe(0)
  expect(await capturasGuardadas(page)).toHaveLength(0)
  await expect(page.getByText(/pendiente\(s\) en esta cuenta/)).toHaveCount(0)
  await evidencia(page, info, 'CU-N14')
})

test('CU-N15 · La cuidadora registra una visita sin conexión, ve la captura pendiente en Conexión y sincronización y se envía al volver la red', async ({ page, context }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'cuidador',
    permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const visita: Record<string, unknown> = {
    visita_id: visitaId, razon: 'Control mensual de bienestar', fecha: fechaRD(), hora_programada: '09:00',
    estado: 'programada', fecha_actualizacion: '2026-12-10T12:00:00Z', autorizada_por: { usuario_id: patriciaId },
    participantes: [{ usuario_id: sim.usuarioId, nombres: 'Laura', apellidos: 'Díaz' }], adultos: [adulto],
  }
  type Operacion = { id_cliente: string; registro_id: string; entidad: string; tipo: string; datos: Record<string, unknown> }
  const operaciones: Operacion[] = []
  await context.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([visita]) })
    if (path.endsWith(visitaId)) return r.fulfill({ json: { data: visita } })
    if (path.endsWith('/evidencias')) return r.fulfill({ json: { data: [] } })
    if (path.endsWith('/sync')) {
      const lote = r.request().postDataJSON().operaciones as Operacion[]
      operaciones.push(...lote)
      if (lote.some((c) => c.tipo === 'registrar')) visita.estado = 'completada'
      return r.fulfill({ json: { data: { resultados: lote.map((c) => ({ id_cliente: c.id_cliente, resultado: 'aplicada' })) } } })
    }
    return r.fallback()
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas?visita=${visitaId}`)
  await expect(page.getByRole('button', { name: 'Iniciar visita', exact: true })).toBeVisible()

  // Sin señal: inicia y registra la visita. Todo queda guardado en el teléfono.
  await context.setOffline(true)
  try {
    await page.getByRole('button', { name: 'Iniciar visita', exact: true }).click()
    await expect(page.getByText(/1 pendiente\(s\) en esta cuenta/)).toBeVisible()
    await page.getByRole('button', { name: 'Registrar realización', exact: true }).click()
    await page.getByRole('radio', { name: 'Requiere atención' }).check()
    await page.getByLabel(/Observación de Juana Prueba/).fill('Dice tener poco apetito; se avisó a la familia.')
    await page.getByRole('checkbox', { name: 'Estado de ánimo' }).check()
    await page.getByRole('button', { name: 'Registrar visita', exact: true }).click()
    await expect(page.getByText(/2 pendiente\(s\) en esta cuenta/)).toBeVisible()
    expect(operaciones).toHaveLength(0)
    expect(await capturasGuardadas(page)).toHaveLength(2)

    // «Conexión y sincronización» muestra lo pendiente y que no hay red. El detalle es una pantalla secundaria (en el
    // teléfono, solo volver y título): se vuelve al listado de Visitas, cuya barra superior tiene el acceso.
    await page.getByRole('banner').getByRole('link', { name: 'Volver' }).click()
    await expect(page.getByRole('heading', { name: 'Visitas', level: 2 })).toBeVisible()
    await page.getByRole('banner').getByRole('link', { name: 'Conexión y sincronización: sin conexión' }).click()
    await expect(page).toHaveURL(`${ruta}/conexion`)
    await expect(page.getByRole('heading', { level: 2, name: 'Sin conexión' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Guardado solo en este teléfono · 2' })).toBeVisible()
    const pendientes = page.getByRole('list', { name: 'Capturas de esta cuenta' })
    await expect(pendientes.getByText('Inicio de visita', { exact: true })).toBeVisible()
    await expect(pendientes.getByText('Visita', { exact: true })).toBeVisible()
    await expect(pendientes.getByText('Pendiente de sincronización')).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Sincronizar ahora' })).toBeDisabled()
  } finally {
    await context.setOffline(false)
  }

  // Vuelve la red: la cola envía sola y la pantalla lo refleja.
  await expect.poll(() => operaciones.length).toBe(2)
  await expect(page.getByRole('heading', { level: 2, name: 'En línea' })).toBeVisible()
  await expect(page.getByText('Todo está sincronizado. Tus cambios se envían automáticamente.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Guardado solo en este teléfono/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sincronizar ahora' })).toBeDisabled()
  expect(operaciones[0]).toMatchObject({ registro_id: visitaId, entidad: 'visita', tipo: 'iniciar', datos: {} })
  expect(operaciones[1]).toMatchObject({ registro_id: visitaId, entidad: 'visita', tipo: 'registrar', datos: {
    detalles: [{ envejeciente_id: adultoId, estado_general: 'requiere_atencion', observacion: 'Dice tener poco apetito; se avisó a la familia.' }],
    checklist: ['animo'], hora_inicio: expect.stringMatching(/^\d{2}:\d{2}$/), hora_fin: expect.stringMatching(/^\d{2}:\d{2}$/),
  } })
  expect(operaciones[0].id_cliente).not.toBe(operaciones[1].id_cliente)
  expect(await capturasGuardadas(page)).toHaveLength(0)
  await evidencia(page, info, 'CU-N15')
})

// Catálogos que el formulario de necesidades consulta (los comparten CU-N16 y CU-N17).
async function simularCatalogosDeNecesidades(page: Page) {
  await page.route(`${API}/api/v1/catalogos/tipos-necesidad`, (r) =>
    r.fulfill({ json: { data: [{ tipo_necesidad_id: 1, nombre: 'Alimentación' }, { tipo_necesidad_id: 2, nombre: 'Medicamentos' }] } }))
  await page.route(`${API}/api/v1/catalogos/necesidades`, (r) =>
    r.fulfill({ json: { data: [{ necesidad_id: 4, tipo_necesidad_id: 2, nombre: 'Medicamentos (general)' }, { necesidad_id: 7, tipo_necesidad_id: 1, nombre: 'Despensa básica' }] } }))
  await page.route(`${API}/api/v1/catalogos/prioridades`, (r) =>
    r.fulfill({ json: { data: [{ prioridad_id: 1, nombre: 'Baja', orden: 3 }, { prioridad_id: 2, nombre: 'Media', orden: 2 }, { prioridad_id: 3, nombre: 'Alta', orden: 1 }] } }))
}

interface NecesidadSim extends Record<string, unknown> { envejeciente_necesidad_id: string; estado: string; envejeciente_id: string; prioridad_id: number; tipo_necesidad_id: number }
const necesidadBase = (id: string, datos: Record<string, unknown>): NecesidadSim => ({
  envejeciente_necesidad_id: id, envejeciente_id: adultoId, envejeciente_nombre: 'Juana Prueba', envejeciente_estado: 'activo',
  necesidad_id: 4, necesidad_nombre: 'Medicamentos (general)', tipo_necesidad_id: 2, tipo_necesidad_nombre: 'Medicamentos',
  prioridad_id: 3, prioridad: 'Alta', descripcion: null, estado: 'pendiente', fecha_necesidad: '2026-12-09T14:15:00Z',
  fecha_actualizacion: '2026-12-09T14:15:00Z', cantidad: null, unidad_medida: null, usuario_responsable_id: null, responsable: null,
  indicacion_medica_id: null, fecha_resolucion: null, motivo_resolucion: null, es_recurrente: false, ...datos,
})

/** Listado de necesidades con los filtros del contrato (`filter[envejeciente_id|activas|estado]`). */
function listarNecesidades(url: URL, necesidades: NecesidadSim[]) {
  const filtro = (nombre: string) => url.searchParams.get(`filter[${nombre}]`)
  const limite = Number(url.searchParams.get('limit') ?? 20)
  const filtradas = necesidades.filter((n) => (!filtro('envejeciente_id') || n.envejeciente_id === filtro('envejeciente_id'))
    && (filtro('activas') !== 'true' || ['pendiente', 'en_proceso'].includes(n.estado)) && (!filtro('estado') || n.estado === filtro('estado')))
  return { data: filtradas.slice(0, limite), meta: { page: 1, limit: limite, total: filtradas.length, totalPages: filtradas.length ? Math.ceil(filtradas.length / limite) : 0 } }
}

test('CU-N16 · Se registra una necesidad desde el expediente con tipo, prioridad y responsable y se ve en el módulo Necesidades', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'coordinador',
    permisos: ['adultos:ver', 'necesidades:ver', 'necesidades:registrar', 'necesidades:actualizar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  await simularCatalogosDeNecesidades(page)
  await page.route(`${backend}/cuidados/tipos-necesidad`, r => r.fulfill({ json: { data: [{ tipo_necesidad_id: 2, nombre: 'Medicamentos', medicamento: true }] } }))
  await page.route(`${backend}/cuidados/responsables/*`, r => r.fulfill({ json: { data: [{ usuario_id: marianaId, nombre: 'Mariana Reyes' }] } }))
  const necesidades: NecesidadSim[] = []
  const envios: unknown[] = []
  await page.route(`${backend}/**`, async (r) => {
    const solicitud = r.request()
    const url = new URL(solicitud.url())
    const path = url.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.includes('/cuidados/responsables/')) return r.fulfill({ json: { data: [{ usuario_id: marianaId, nombre: 'Mariana Reyes' }] } })
    if (path.endsWith('/candidatos')) return r.fulfill({ json: pagina([{ usuario_id: marianaId, nombre: 'Mariana Reyes' }]) })
    if (path.endsWith('/historial')) return r.fulfill({ json: pagina([]) })
    if (path.endsWith('/necesidades') && solicitud.method() === 'POST') {
      const cuerpo = solicitud.postDataJSON() as { descripcion: string; usuario_responsable_id: string }
      envios.push(cuerpo)
      const nueva = necesidadBase('55555555-5555-4555-8555-555555555555', { descripcion: cuerpo.descripcion,
        usuario_responsable_id: cuerpo.usuario_responsable_id, responsable: 'Mariana Reyes', fecha_necesidad: new Date().toISOString(), fecha_actualizacion: new Date().toISOString() })
      necesidades.push(nueva)
      return r.fulfill({ status: 201, json: { data: nueva } })
    }
    if (path.endsWith('/necesidades')) return r.fulfill({ json: listarNecesidades(url, necesidades) })
    const existente = necesidades.find((n) => path.endsWith(n.envejeciente_necesidad_id))
    if (existente) return r.fulfill({ json: { data: existente } })
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto]) })
    if (path.endsWith(adultoId)) return r.fulfill({ json: { data: adulto } })
    return r.fallback()
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/envejecientes`)
  await page.getByRole('button', { name: /Juana Prueba/ }).click()
  const indicadores = page.getByRole('group', { name: 'Indicadores del expediente' })
  await expect(indicadores).toContainText('0 abiertas')
  await page.getByRole('tab', { name: 'Necesidades', exact: true }).click()
  await expect(page.getByText('Sin necesidades que coincidan con los filtros.')).toBeVisible()

  await page.getByRole('button', { name: 'Registrar necesidad' }).click()
  const formulario = page.getByRole('form', { name: 'Registrar necesidad' })
  // Desde el expediente el adulto ya está elegido: no se vuelve a preguntar.
  await expect(formulario.getByLabel('Adulto mayor')).toHaveCount(0)
  await formulario.getByLabel(/^Categoría de la necesidad/).selectOption({ label: 'Medicamentos' })
  await formulario.getByRole('combobox', { name: /^Necesidad/ }).selectOption({ label: 'Medicamentos (general)' })
  await formulario.getByLabel(/^Prioridad/).selectOption({ label: 'Alta' })
  await formulario.getByLabel(/^Descripción de la necesidad/).fill('Se terminó la pastilla de la presión; hay que comprarla esta semana.')
  await formulario.getByRole('button', { name: 'Continuar', exact: true }).click()
  await formulario.getByLabel(/^Nombre del medicamento/).fill('Medicamento sintético')
  await formulario.getByLabel(/^Cantidad indicada/).fill('1')
  await formulario.getByLabel(/^Unidad de medida/).fill('tabletas')
  await formulario.getByLabel(/^Frecuencia indicada de uso/).fill('Una vez al día según indicación')
  await formulario.getByLabel(/^Cuidador responsable/).selectOption({ label: 'Mariana Reyes' })
  await formulario.getByRole('button', { name: 'Continuar', exact: true }).click()
  await formulario.getByLabel(/^Horario 1/).fill('08:00')
  await formulario.getByRole('button', { name: 'Registrar necesidad' }).click()

  // Al registrar se abre el detalle de la necesidad nueva.
  await expect(page.getByRole('heading', { name: 'Medicamentos · Medicamentos (general)', level: 2 })).toBeVisible()
  await expect(page.getByText('Mariana Reyes', { exact: true })).toBeVisible()
  expect(envios).toMatchObject([{ necesidad_id: 4, prioridad_id: 3, descripcion: 'Se terminó la pastilla de la presión; hay que comprarla esta semana.', usuario_responsable_id: marianaId }])
  await page.getByRole('button', { name: 'Volver a necesidades' }).click()
  await expect(page.getByRole('button', { name: /Ver necesidad: Medicamentos \(general\), Juana Prueba/ })).toBeVisible()
  await expect(indicadores).toContainText('1 abierta')

  // La misma necesidad aparece en el módulo Necesidades de la cuenta.
  await page.goto(`${ruta}/necesidades`)
  const tarjeta = page.getByRole('button', { name: /Ver necesidad: Medicamentos \(general\), Juana Prueba/ })
  await expect(tarjeta).toBeVisible()
  await expect(page.getByText('Prioridad alta', { exact: true })).toBeVisible()
  await expect(page.getByRole('listitem').getByText('Pendiente', { exact: true })).toBeVisible()
  await tarjeta.click()
  await expect(page.getByText('Se terminó la pastilla de la presión; hay que comprarla esta semana.')).toBeVisible()
  await expect(page.getByText('Mariana Reyes', { exact: true })).toBeVisible()
  expect(envios).toHaveLength(1)
  await evidencia(page, info, 'CU-N16')
})

test('CU-N17 · Se marca una necesidad como resuelta desde la pestaña Necesidades del expediente y el contador de abiertas baja', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'cuidador',
    permisos: ['adultos:ver', 'necesidades:ver', 'necesidades:actualizar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  await simularCatalogosDeNecesidades(page)
  const medicamentoId = '55555555-5555-4555-8555-555555555555'
  const despensaId = '66666666-6666-4666-8666-666666666666'
  const necesidades = [
    necesidadBase(medicamentoId, { descripcion: 'El medicamento de la presión se agotó.' }),
    necesidadBase(despensaId, { necesidad_id: 7, necesidad_nombre: 'Despensa básica', tipo_necesidad_id: 1, tipo_necesidad_nombre: 'Alimentación',
      prioridad_id: 2, prioridad: 'Media', estado: 'en_proceso', descripcion: 'Falta arroz y habichuelas.' }),
  ]
  const cierres: unknown[] = []
  await page.route(`${backend}/**`, async (r) => {
    const solicitud = r.request()
    const url = new URL(solicitud.url())
    const path = url.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/historial')) return r.fulfill({ json: pagina([]) })
    if (path.endsWith(`${medicamentoId}/estado`)) {
      const cuerpo = solicitud.postDataJSON() as { estado: string; motivo: string }
      cierres.push(cuerpo)
      Object.assign(necesidades[0], { estado: cuerpo.estado, motivo_resolucion: cuerpo.motivo, fecha_resolucion: new Date().toISOString(), fecha_actualizacion: new Date().toISOString() })
      return r.fulfill({ json: { data: necesidades[0] } })
    }
    if (path.endsWith('/necesidades')) return r.fulfill({ json: listarNecesidades(url, necesidades) })
    const existente = necesidades.find((n) => path.endsWith(n.envejeciente_necesidad_id))
    if (existente) return r.fulfill({ json: { data: existente } })
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto]) })
    if (path.endsWith(adultoId)) return r.fulfill({ json: { data: adulto } })
    return r.fallback()
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/envejecientes`)
  await page.getByRole('button', { name: /Juana Prueba/ }).click()
  const indicadores = page.getByRole('group', { name: 'Indicadores del expediente' })
  await expect(indicadores).toContainText('2 abiertas')
  await page.getByRole('tab', { name: 'Necesidades', exact: true }).click()
  await page.getByRole('button', { name: /Ver necesidad: Medicamentos \(general\)/ }).click()
  await page.getByRole('button', { name: 'Cambiar estado' }).click()
  await page.getByRole('radio', { name: 'Resuelta' }).check()
  // Cerrar una necesidad exige explicar el motivo.
  await page.getByRole('button', { name: 'Confirmar estado' }).click()
  expect(cierres).toHaveLength(0)
  await page.getByLabel('Motivo del cierre').fill('Se compró el medicamento en la farmacia del barrio.')
  await page.getByRole('button', { name: 'Confirmar estado' }).click()

  await expect(page.getByRole('heading', { name: 'Motivo de resolución' })).toBeVisible()
  await expect(page.getByText('Se compró el medicamento en la farmacia del barrio.')).toBeVisible()
  expect(cierres).toEqual([{ estado: 'resuelta', motivo: 'Se compró el medicamento en la farmacia del barrio.' }])
  // El contador del encabezado se actualiza sin salir del expediente.
  await expect(indicadores).toContainText('1 abierta')
  await expect(indicadores).not.toContainText('2 abiertas')
  await expect(page.getByRole('button', { name: 'Cambiar estado' })).toHaveCount(0)

  // La resuelta sale de las activas y se encuentra filtrando por «Resuelta».
  await page.getByRole('button', { name: 'Volver a necesidades' }).click()
  await expect(page.getByRole('button', { name: /Ver necesidad: Despensa básica/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Ver necesidad: Medicamentos \(general\)/ })).toHaveCount(0)
  await page.getByRole('group', { name: 'Estado de la necesidad' }).getByRole('button', { name: 'Resueltas' }).click()
  await expect(page.getByRole('button', { name: /Ver necesidad: Medicamentos \(general\)/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Ver necesidad: Despensa básica/ })).toHaveCount(0)
  await expect(indicadores).toContainText('1 abierta')
  await evidencia(page, info, 'CU-N17')
})

test('CU-N18 · El coordinador autoriza la solicitud de visita de un familiar eligiendo adulto y responsable y la visita queda programada', async ({ page }, info) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Hogar de ancianos San José', rol: 'coordinador',
    permisos: ['adultos:ver', 'visitas:ver', 'visitas:autorizar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const fecha = fechaRD(2)
  const otroAdulto = { envejeciente_id: otroAdultoId, nombres: 'Pedro', apellidos: 'Núñez', estado: 'activo' }
  const patricia = { usuario_id: patriciaId, membresia_id: '31', cuidador_id: '1', nombre: 'Patricia Reyes', rol: 'cuidador' }
  const luis = { usuario_id: '88888888-8888-4888-8888-888888888888', membresia_id: '32', cuidador_id: null, nombre: 'Luis Gómez', rol: 'voluntario' }
  const solicitud: Record<string, unknown> = {
    solicitud_visita_id: solicitudId, estado: 'pendiente', tipo_visita: 'personal', visitante: { nombres: 'Ana', apellidos: 'Prueba' },
    persona_a_visitar: 'Juana Prueba', cantidad_visitantes: 1, fecha_propuesta: fecha, hora_propuesta: '09:00', hora_fin_propuesta: '10:00', motivo: 'Visita de su hija',
  }
  const visitas: Array<Record<string, unknown> & { fecha: string; estado: string }> = []
  let autorizacion: unknown
  await page.route(`${backend}/**`, async (r) => {
    const peticion = r.request()
    const url = new URL(peticion.url())
    const path = url.pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/solicitudes-visita')) {
      const estado = url.searchParams.get('filter[estado]')
      return r.fulfill({ json: pagina(!estado || estado === solicitud.estado ? [solicitud] : []) })
    }
    if (path.endsWith('/envejecientes')) return r.fulfill({ json: pagina([adulto, otroAdulto]) })
    if (path.endsWith('/candidatos/visita')) return r.fulfill({ json: pagina([patricia, luis]) })
    if (path.endsWith(`/${solicitudId}/autorizar`)) {
      autorizacion = peticion.postDataJSON()
      const datos = autorizacion as { fecha: string; hora: string }
      solicitud.estado = 'autorizada'
      visitas.push({ visita_id: visitaId, fecha: datos.fecha, hora_programada: datos.hora, estado: 'programada', razon: 'Visita de su hija',
        fecha_actualizacion: new Date().toISOString(), autorizada_por: { usuario_id: sim.usuarioId },
        participantes: [{ usuario_id: patriciaId, nombres: 'Patricia', apellidos: 'Reyes' }], adultos: [adulto] })
      return r.fulfill({ status: 201, json: { data: { visita_id: visitaId } } })
    }
    if (path.endsWith('/visitas')) return r.fulfill({ json: listarVisitas(url, visitas) })
    return r.fallback()
  })

  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/solicitudes-visita`)
  await expect(page.getByRole('heading', { name: 'Juana Prueba', level: 3 })).toBeVisible()
  await expect(page.getByText('Solicita · Ana Prueba')).toBeVisible()
  await expect(page.locator('span').filter({ hasText: /^Pendiente$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Autorizar', exact: true }).click()
  // La solicitud es de un familiar (no institucional): hay que elegir el expediente y quién la atenderá.
  const autorizar = page.getByRole('form', { name: 'Autorizar solicitud' })
  await expect(autorizar.getByLabel(/Persona mayor de la organización/)).toBeVisible()
  await expect(autorizar.getByRole('button', { name: 'Autorizar y programar' })).toBeDisabled()
  await autorizar.getByLabel(/Persona mayor de la organización/).selectOption({ label: 'Juana Prueba' })
  await expect(autorizar.getByRole('button', { name: 'Autorizar y programar' })).toBeEnabled()
  await autorizar.getByLabel(/Responsable de la organización/).selectOption({ label: 'Patricia Reyes' })
  await autorizar.getByRole('button', { name: 'Autorizar y programar' }).click()

  await expect(page.getByText(/Solicitud autorizada y visita programada/)).toBeVisible()
  expect(autorizacion).toEqual({ envejeciente_id: adultoId, participante_id: patriciaId, fecha, hora: '09:00', hora_fin_programada: '10:00' })
  await page.goto(`${ruta}/solicitudes-visita`)
  await page.getByRole('button', { name: 'Autorizadas', exact: true }).click()
  await expect(page.locator('span').filter({ hasText: /^Autorizada$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Autorizar', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Pendientes' }).click()
  await expect(page.getByText('No hay solicitudes en este estado.')).toBeVisible()
  await page.getByRole('button', { name: 'Autorizadas' }).click()
  await expect(page.getByRole('heading', { name: 'Juana Prueba', level: 3 })).toBeVisible()

  // La visita ya está programada: el coordinador la ve en Visitas > Próximas con la fecha propuesta.
  await page.goto(`${ruta}/visitas`)
  await page.getByRole('button', { name: 'Próximas' }).click()
  const proxima = page.getByRole('button', { name: /Visita de su hija.*Juana Prueba.*Programada/ })
  await expect(proxima).toBeVisible()
  await expect(proxima).toContainText('9:00')
  await expect(proxima).toContainText('a. m.')
  await evidencia(page, info, 'CU-N18')
})
