/*
 * g3-cola-offline.spec.ts — Regresiones de la cola sin conexión (RF-10): horas reales de una visita capturada sin red,
 * paso a la cola cuando el servidor no responde aunque el navegador diga «en línea», y capturas de una cuenta a la que
 * ya no se tiene acceso (rechazo definitivo y descarte desde «Conexión y sincronización»).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const cuentaId = '9007199254740993'
const otraCuenta = '9007199254740995'
const adultoId = '11111111-1111-4111-8111-111111111111'
const visitaId = '22222222-2222-4222-8222-222222222222'
const necesidadId = '55555555-5555-4555-8555-555555555555'
const ruta = `/operacion/${cuentaId}`
const backend = `${API}/api/v1/cuentas/${cuentaId}`
const adulto = { envejeciente_id: adultoId, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })
const fechaRD = (instante: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo' }).format(instante)
type Operacion = { id_cliente: string; registro_id: string; entidad: string; tipo: string; datos: Record<string, unknown>; base_actualizado_en?: string }

function visitaAutorizada(usuarioId: string, fecha: string) {
  return {
    visita_id: visitaId, razon: 'Visita autorizada', fecha, hora_programada: '08:00', estado: 'programada',
    fecha_actualizacion: '2026-11-07T12:00:00Z', autorizada_por: { usuario_id: adultoId },
    participantes: [{ usuario_id: usuarioId }], adultos: [adulto],
  }
}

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

test('RF-10: la visita capturada sin conexión conserva las horas de inicio y registro, no la de sincronización', async ({ page, context }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta sintética', rol: 'voluntario', permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  // Un día ya pasado en República Dominicana: la visita es de ese día y el reloj del navegador se fija en sus horas.
  const ayer = fechaRD(new Date(Date.now() - 24 * 60 * 60 * 1000))
  const a = (hora: string) => new Date(`${ayer}T${hora}:00-04:00`)
  const visita = visitaAutorizada(sim.usuarioId, ayer)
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
      return r.fulfill({ json: { data: { resultados: lote.map((c) => ({ id_cliente: c.id_cliente, resultado: 'aplicada' })) } } })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas?visita=${visitaId}`)
  await expect(page.getByRole('heading', { name: 'Visita', exact: true, level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Iniciar visita', exact: true })).toBeVisible()
  await context.setOffline(true)
  try {
    await page.clock.setFixedTime(a('09:00'))
    await page.getByRole('button', { name: 'Iniciar visita', exact: true }).click()
    await expect(page.getByText(/1 pendiente\(s\) en esta cuenta/)).toBeVisible()
    await page.clock.setFixedTime(a('10:30'))
    await page.getByRole('button', { name: 'Registrar realización', exact: true }).click()
    await page.getByLabel(/Observación de Juana Prueba/).fill('Observación sintética')
    await page.getByRole('button', { name: 'Registrar visita', exact: true }).click()
    await expect(page.getByText(/2 pendiente\(s\) en esta cuenta/)).toBeVisible()
    expect(operaciones).toHaveLength(0)
    // La sincronización llega horas después.
    await page.clock.setFixedTime(a('14:00'))
  } finally {
    await context.setOffline(false)
  }
  await expect.poll(() => operaciones.length).toBe(2)
  expect(operaciones[0]).toMatchObject({ registro_id: visitaId, tipo: 'iniciar', datos: {} })
  expect(operaciones[1]).toMatchObject({ registro_id: visitaId, tipo: 'registrar', datos: {
    detalles: [{ envejeciente_id: adultoId, observacion: 'Observación sintética' }], hora_inicio: '09:00', hora_fin: '10:30',
  } })
  await expect(page.getByText(/0 pendiente\(s\) en esta cuenta/)).toBeVisible()
})

test('RF-10: si el servidor no responde estando «en línea», el inicio de la visita pasa a la cola y se sincroniza', async ({ page, context }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta sintética', rol: 'voluntario', permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const visita = visitaAutorizada(sim.usuarioId, fechaRD(new Date()))
  const operaciones: Operacion[] = []
  let intentosEnLinea = 0
  let liberar = () => {}
  const sincronizacion = new Promise<void>((resolver) => { liberar = resolver })
  await context.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([visita]) })
    if (path.endsWith(visitaId)) return r.fulfill({ json: { data: visita } })
    if (path.endsWith('/evidencias')) return r.fulfill({ json: { data: [] } })
    // Conexión muerta: el navegador sigue «en línea», pero la petición no obtiene respuesta.
    if (path.endsWith('/iniciar')) { intentosEnLinea++; return r.abort('timedout') }
    if (path.endsWith('/sync')) {
      await sincronizacion
      const lote = r.request().postDataJSON().operaciones as Operacion[]
      operaciones.push(...lote)
      // El primer envío sí había llegado: el servidor lo resuelve por la visita, sin duplicarlo.
      return r.fulfill({ json: { data: { resultados: lote.map((c) => ({ id_cliente: c.id_cliente, resultado: 'duplicada', motivo: 'YA_INICIADA' })) } } })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas?visita=${visitaId}`)
  await page.getByRole('button', { name: 'Iniciar visita', exact: true }).click()
  await expect(page.getByText(/No se pudo confirmar con el servidor\. La captura quedó guardada en este dispositivo/)).toBeVisible()
  await expect(page.getByText(/1 pendiente\(s\) en esta cuenta/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Registrar realización', exact: true })).toBeVisible()
  expect(intentosEnLinea).toBe(1)
  expect(await capturasGuardadas(page)).toHaveLength(1)
  liberar()
  await expect.poll(() => operaciones.length).toBe(1)
  expect(operaciones[0]).toMatchObject({ registro_id: visitaId, entidad: 'visita', tipo: 'iniciar', datos: {},
    base_actualizado_en: '2026-11-07T12:00:00.000Z' })
  await expect(page.getByText(/0 pendiente\(s\) en esta cuenta/)).toBeVisible()
  expect(await capturasGuardadas(page)).toHaveLength(0)
})

test('RF-10: si el servidor no responde, el cambio de estado de una necesidad pasa a la cola', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta de prueba', rol: 'cuidador',
    permisos: ['necesidades:ver', 'necesidades:actualizar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const fecha = '2026-11-14T14:15:00Z'
  const necesidad = {
    envejeciente_necesidad_id: necesidadId, envejeciente_id: adultoId, envejeciente_nombre: 'Juana Prueba', envejeciente_estado: 'activo',
    necesidad_id: 4, necesidad_nombre: 'Medicamento recetado', tipo_necesidad_id: 2, tipo_necesidad_nombre: 'Medicamentos',
    prioridad_id: 3, prioridad: 'Alta', descripcion: 'El medicamento se agotó.', estado: 'pendiente', fecha_necesidad: fecha,
    fecha_actualizacion: fecha, cantidad: null, unidad_medida: null, usuario_responsable_id: null, responsable: null,
    indicacion_medica_id: null, fecha_resolucion: null, motivo_resolucion: null, es_recurrente: false,
  }
  const operaciones: Operacion[] = []
  let liberar = () => {}
  const sincronizacion = new Promise<void>((resolver) => { liberar = resolver })
  await page.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/historial')) return r.fulfill({ json: pagina([]) })
    if (path.endsWith('/estado')) return r.abort('timedout')
    if (path.endsWith('/necesidades')) return r.fulfill({ json: pagina([necesidad]) })
    if (path.endsWith(necesidadId)) return r.fulfill({ json: { data: necesidad } })
    if (path.endsWith('/sync')) {
      await sincronizacion
      const lote = r.request().postDataJSON().operaciones as Operacion[]
      operaciones.push(...lote)
      return r.fulfill({ json: { data: { resultados: lote.map((c) => ({ id_cliente: c.id_cliente, resultado: 'aplicada' })) } } })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/necesidades`)
  await page.getByRole('button', { name: /Ver necesidad: Medicamento recetado/ }).click()
  await page.getByRole('button', { name: 'Cambiar estado' }).click()
  await page.getByRole('radio', { name: 'En proceso' }).check()
  await page.getByRole('button', { name: 'Confirmar estado' }).click()
  await expect(page.getByText(/No se pudo confirmar el cambio con el servidor\. Quedó pendiente/)).toBeVisible()
  await expect(page.getByText(/1 necesidad\(es\) pendiente/)).toBeVisible()
  liberar()
  await expect.poll(() => operaciones.length).toBe(1)
  expect(operaciones[0]).toMatchObject({ registro_id: necesidadId, entidad: 'necesidad', tipo: 'cambiar_estado',
    base_actualizado_en: '2026-11-14T14:15:00.000Z', datos: { estado: 'en_proceso' } })
  await expect(page.getByText(/0 necesidad\(es\) pendiente/)).toBeVisible()
})

test('RF-10: la captura de una cuenta sin acceso se rechaza una vez y se descarta desde Conexión', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta actual', rol: 'cuidador', permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  let envios = 0
  await page.route(`${backend}/contexto`, (r) => r.fulfill({ json: { data: cuenta } }))
  // Sin membresía activa la cuenta «no existe» para el usuario (404 de requireCuenta).
  await page.route(`${API}/api/v1/cuentas/${otraCuenta}/sync`, (r) => {
    envios++
    return r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Recurso no encontrado.' } } })
  })
  await page.goto('/inicio')
  // Captura que quedó en este teléfono para una cuenta de la que la persona salió.
  await page.evaluate(({ usuarioId, cuenta: cuentaAjena, visita }) => new Promise<void>((resolve, reject) => {
    const abrir = indexedDB.open('cuidared-capturas-visita', 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('capturas', { keyPath: ['usuarioId', 'operacion.id_cliente'] }).createIndex('porUsuario', 'usuarioId')
    abrir.onerror = () => reject(abrir.error)
    abrir.onsuccess = () => {
      const tx = abrir.result.transaction('capturas', 'readwrite')
      tx.objectStore('capturas').put({ usuarioId, cuentaId: cuentaAjena, operacion: {
        id_cliente: 'c0000000-0000-4000-8000-000000000001', entidad: 'visita', tipo: 'registrar', registro_id: visita,
        datos: { detalles: [] }, actualizado_en: '2026-11-07T15:00:00.000Z', base_actualizado_en: '2026-11-07T12:00:00.000Z',
      } })
      tx.oncomplete = () => { abrir.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }), { usuarioId: sim.usuarioId, cuenta: otraCuenta, visita: visitaId })
  await iniciarSesion(page, sim.correo)
  await expect.poll(() => envios).toBe(1)
  // El rechazo queda guardado en el dispositivo: al recargar no se vuelve a enviar.
  await expect.poll(async () => capturasGuardadas(page)).toEqual([expect.objectContaining({ rechazada: true, motivo: 'SIN_ACCESO' })])
  await page.goto(`${ruta}/conexion`)
  const otras = page.getByRole('list', { name: 'Capturas de otras cuentas' })
  await expect(page.getByRole('heading', { name: 'De otras cuentas · 1' })).toBeVisible()
  await expect(otras.getByText('Rechazada', { exact: true })).toBeVisible()
  await expect(otras.getByText('Ya no tienes acceso a esta cuenta o a su sincronización.')).toBeVisible()
  // Rechazada: ni al volver la conexión ni al forzar el envío se reintenta sola.
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('button', { name: 'Sincronizar ahora' })).toBeDisabled()
  expect(envios).toBe(1)
  await page.getByRole('button', { name: 'Descartar las rechazadas de otras cuentas' }).click()
  await expect(page.getByRole('heading', { name: /De otras cuentas/ })).toHaveCount(0)
  expect(await capturasGuardadas(page)).toEqual([])
  expect(envios).toBe(1)
})

test('RF-10: «Reintentar» corrige un rechazo por reloj adelantado con una marca nueva y la misma clave', async ({ page, context }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta de prueba', rol: 'cuidador',
    permisos: ['necesidades:ver', 'necesidades:actualizar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const fecha = '2026-11-14T14:15:00Z'
  const necesidad = {
    envejeciente_necesidad_id: necesidadId, envejeciente_id: adultoId, envejeciente_nombre: 'Juana Prueba', envejeciente_estado: 'activo',
    necesidad_id: 4, necesidad_nombre: 'Medicamento recetado', tipo_necesidad_id: 2, tipo_necesidad_nombre: 'Medicamentos',
    prioridad_id: 3, prioridad: 'Alta', descripcion: 'El medicamento se agotó.', estado: 'pendiente', fecha_necesidad: fecha,
    fecha_actualizacion: fecha, cantidad: null, unidad_medida: null, usuario_responsable_id: null, responsable: null,
    indicacion_medica_id: null, fecha_resolucion: null, motivo_resolucion: null, es_recurrente: false,
  }
  const operaciones: Array<Operacion & { actualizado_en: string }> = []
  await page.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/historial')) return r.fulfill({ json: pagina([]) })
    if (path.endsWith('/necesidades')) return r.fulfill({ json: pagina([necesidad]) })
    if (path.endsWith(necesidadId)) return r.fulfill({ json: { data: necesidad } })
    if (path.endsWith('/sync')) {
      const lote = r.request().postDataJSON().operaciones as typeof operaciones
      const primero = operaciones.length === 0
      operaciones.push(...lote)
      return r.fulfill({ json: { data: { resultados: lote.map((c) => ({ id_cliente: c.id_cliente,
        ...(primero ? { resultado: 'rechazada', motivo: 'RELOJ_INVALIDO' } : { resultado: 'aplicada' }) })) } } })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/necesidades`)
  const ver = page.getByRole('button', { name: /Ver necesidad: Medicamento recetado/ })
  await expect(ver).toBeVisible()
  const ahora = Date.now()
  await context.setOffline(true)
  try {
    // El teléfono va 10 minutos adelantado al capturar.
    await page.clock.setFixedTime(new Date(ahora + 10 * 60 * 1000))
    await ver.click()
    await page.getByRole('button', { name: 'Cambiar estado' }).click()
    await page.getByRole('radio', { name: 'En proceso' }).check()
    await page.getByRole('button', { name: 'Confirmar estado' }).click()
    await expect(page.getByText(/1 necesidad\(es\) pendiente/)).toBeVisible()
    await page.clock.setFixedTime(new Date(ahora))
  } finally {
    await context.setOffline(false)
  }
  await expect(page.getByText(/La fecha u hora de este teléfono está adelantada/)).toBeVisible()
  await page.getByRole('button', { name: 'Reintentar sincronización' }).click()
  await expect(page.getByText(/0 necesidad\(es\) pendiente/)).toBeVisible()
  expect(operaciones).toHaveLength(2)
  expect(operaciones[1].id_cliente).toBe(operaciones[0].id_cliente)
  expect(operaciones[1].base_actualizado_en).toBe(operaciones[0].base_actualizado_en)
  expect(Date.parse(operaciones[0].actualizado_en)).toBeGreaterThan(ahora + 5 * 60 * 1000)
  expect(Date.parse(operaciones[1].actualizado_en)).toBeLessThanOrEqual(ahora + 60 * 1000)
})

test('RF-10: si el almacenamiento de visitas falla al abrir, avisa y vuelve a intentarlo', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta sintética', rol: 'voluntario', permisos: ['visitas:ver', 'visitas:registrar', 'sync:usar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  // La primera apertura de la base de capturas falla (p. ej. un error pasajero de IndexedDB).
  await page.addInitScript(() => {
    const abrir = indexedDB.open.bind(indexedDB)
    let fallos = 1
    indexedDB.open = (nombre: string, version?: number) => {
      if (nombre === 'cuidared-capturas-visita' && fallos-- > 0) throw new Error('Fallo simulado de IndexedDB')
      return abrir(nombre, version)
    }
  })
  await page.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([]) })
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas`)
  const aviso = page.getByText(/No pudimos abrir el almacenamiento de este teléfono/)
  await expect(aviso).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(aviso).toHaveCount(0)
})
