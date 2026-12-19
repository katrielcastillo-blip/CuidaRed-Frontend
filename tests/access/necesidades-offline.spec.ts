/* RF-10 / CP-044: catálogo precargado, persistencia, aislamiento y confirmación de sincronización. Datos sintéticos. */
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const adulto = '11111111-1111-4111-8111-111111111111'
const cuenta = cuentaActiva({ cuenta_id: '25', nombre: 'Cuenta offline de prueba', rol: 'coordinador', permisos: ['adultos:ver', 'necesidades:ver', 'necesidades:registrar', 'necesidades:actualizar', 'sync:usar'] })
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } })
const texto = 'Apoyo alimentario sintético pendiente de sincronizar.'
const leer = (page: Page) => page.evaluate(() => new Promise<Array<{ usuarioId: string; operacion: { id_cliente: string; datos: Record<string, unknown> } }>>((resolve, reject) => {
  const r = indexedDB.open('cuidared-capturas-visita', 1)
  r.onerror = () => reject(r.error)
  r.onsuccess = () => { const t = r.result.transaction('capturas'); const q = t.objectStore('capturas').getAll(); t.oncomplete = () => { r.result.close(); resolve(q.result) }; t.onabort = () => reject(t.error) }
}))

test('CP-044: conserva la necesidad al cerrar la pestaña y sincroniza la misma operación sin mezclar usuarios', async ({ page, context }, info) => {
  const sim = await simular(page, { cuentas: [cuenta] })
  let confirmar = false
  const enviadas: Array<{ id_cliente: string; entidad: string; datos: Record<string, unknown> }> = []
  await context.route(`${API}/api/v1/catalogos/**`, r => {
    const p = new URL(r.request().url()).pathname
    if (p.endsWith('/necesidades')) return r.fulfill({ json: { data: [{ necesidad_id: 4, tipo_necesidad_id: 2, nombre: 'Alimentación general' }] } })
    if (p.endsWith('/prioridades')) return r.fulfill({ json: { data: [{ prioridad_id: 1, nombre: 'Alta' }] } })
    return r.fallback()
  })
  await context.route(`${API}/api/v1/cuentas/25/**`, r => {
    const p = new URL(r.request().url()).pathname
    if (p.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (p.endsWith('/envejecientes')) return r.fulfill({ json: pagina([{ envejeciente_id: adulto, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }]) })
    if (p.endsWith('/cuidados/tipos-necesidad')) return r.fulfill({ json: { data: [{ tipo_necesidad_id: 2, nombre: 'Alimentación', codigo: 'alimentacion', medicamento: false }] } })
    if (p.includes('/cuidados/responsables/')) return r.fulfill({ json: { data: [] } })
    if (p.endsWith('/sync')) {
      const ops = r.request().postDataJSON().operaciones
      enviadas.push(...ops)
      return confirmar ? r.fulfill({ json: { data: { resultados: ops.map((o: { id_cliente: string }) => ({ id_cliente: o.id_cliente, resultado: 'aplicada' })) } } })
        : r.fulfill({ status: 503, json: { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Servidor temporalmente no disponible.' } } })
    }
    return r.fulfill({ json: pagina([]) })
  })
  await iniciarSesion(page, sim.correo)
  await page.goto('/operacion/25/necesidades')
  await expect(page.getByRole('button', { name: 'Registrar necesidad', exact: true })).toBeEnabled()
  // Comprueba que una fila de otra identidad no aparece ni se envía con la sesión actual.
  await expect.poll(async () => { try { await leer(page); return true } catch { return false } }).toBe(true)
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const r = indexedDB.open('cuidared-capturas-visita', 1)
    r.onsuccess = () => { const t = r.result.transaction('capturas', 'readwrite'); t.objectStore('capturas').put({ usuarioId: 'otro-usuario', cuentaId: '25', operacion: { entidad: 'necesidad', tipo: 'registrar', id_cliente: 'ajena', registro_id: 'ajena', datos: { descripcion: 'No pertenece a esta sesión' }, actualizado_en: new Date().toISOString() } }); t.oncomplete = () => { r.result.close(); resolve() }; t.onabort = () => reject(t.error) }
    r.onerror = () => reject(r.error)
  }))
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Registrar necesidad', exact: true }).click()
  await page.getByLabel(/^Adulto mayor/).selectOption(adulto)
  await page.getByLabel(/^Categoría de la necesidad/).selectOption('2')
  await page.getByLabel(/^Necesidad del catálogo/).selectOption('4')
  await page.getByRole('form', { name: 'Registrar necesidad', exact: true }).getByLabel(/^Prioridad/).selectOption('1')
  await page.getByLabel(/^Descripción de la necesidad/).fill(texto)
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Registrar necesidad', exact: true }).click()
  await expect(page.getByText(/1 necesidad\(es\) pendiente\(s\)/)).toBeVisible()
  const guardadas = await leer(page), propia = guardadas.find(c => c.usuarioId === sim.usuarioId)!
  expect(guardadas).toHaveLength(2)
  expect(propia.operacion.datos.descripcion).toBe(texto)
  expect(enviadas).toHaveLength(0)
  await page.screenshot({ path: info.outputPath('necesidad-offline-persistida.png'), fullPage: true })
  await page.close()
  await context.setOffline(false)
  const reabierta = await context.newPage()
  await reabierta.goto('/operacion/25/necesidades')
  await expect(reabierta.getByText(/1 necesidad\(es\) pendiente\(s\)/)).toBeVisible()
  await expect.poll(() => enviadas.length).toBeGreaterThan(0)
  expect((await leer(reabierta)).filter(c => c.usuarioId === sim.usuarioId)).toHaveLength(1)
  confirmar = true
  await reabierta.getByRole('button', { name: 'Reintentar sincronización', exact: true }).click()
  await expect.poll(async () => (await leer(reabierta)).filter(c => c.usuarioId === sim.usuarioId).length).toBe(0)
  expect(new Set(enviadas.map(o => o.id_cliente))).toEqual(new Set([propia.operacion.id_cliente]))
  expect(enviadas.every(o => o.entidad === 'necesidad' && o.datos.descripcion === texto)).toBe(true)
  expect((await leer(reabierta)).map(c => c.usuarioId)).toEqual(['otro-usuario'])
})
