/*
 * g3-solicitudes-evidencias.spec.ts — Regresiones de la bandeja interna de solicitudes (solicitud institucional sin
 * expediente) y de las evidencias de visita (fotos grandes reducidas en el navegador; HEIC ilegible con aviso claro).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { expect, test } from '@playwright/test'
import { API, AUTH, cuentaActiva, iniciarSesion, simular } from './ayudas-fase2'

const cuentaId = '9007199254740993'
const adultoId = '11111111-1111-4111-8111-111111111111'
const visitaId = '22222222-2222-4222-8222-222222222222'
const solicitudId = '44444444-4444-4444-8444-444444444444'
const ruta = `/operacion/${cuentaId}`
const backend = `${API}/api/v1/cuentas/${cuentaId}`
const adulto = { envejeciente_id: adultoId, nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: data.length ? 1 : 0 } })

test('ID04: la bandeja interna muestra la entidad y autoriza una solicitud institucional sin expediente', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Organización sintética', permisos: ['visitas:autorizar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const fecha = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10)
  let autorizacion: unknown
  let consultasAdultos = 0
  await page.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/solicitudes-visita')) return r.fulfill({ json: pagina([{
      solicitud_visita_id: solicitudId, estado: autorizacion ? 'autorizada' : 'pendiente', tipo_visita: 'institucional',
      entidad_visitante: 'Fundación de prueba', cantidad_visitantes: 12, aporte_previsto: 'Actividad musical',
      visitante: { nombres: 'Ana', apellidos: 'Prueba' }, persona_a_visitar: null, fecha_propuesta: fecha, hora_propuesta: '09:00', hora_fin_propuesta: '10:00',
      motivo: 'Jornada recreativa',
    }]) })
    if (path.endsWith('/envejecientes')) { consultasAdultos++; return r.fulfill({ json: pagina([adulto]) }) }
    if (path.endsWith('/candidatos/visita')) return r.fulfill({ json: pagina([{ usuario_id: sim.usuarioId, nombre: 'Responsable de campo' }]) })
    if (path.endsWith(`/${solicitudId}/autorizar`)) {
      autorizacion = r.request().postDataJSON()
      return r.fulfill({ status: 201, json: { data: { visita_id: visitaId } } })
    }
    return r.fallback()
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/solicitudes-visita`)
  await expect(page.getByRole('heading', { name: 'Fundación de prueba', level: 3 })).toBeVisible()
  await expect(page.getByText('12 visitante(s)')).toBeVisible()
  await expect(page.getByText('Aporte previsto · Actividad musical')).toBeVisible()
  await page.getByRole('button', { name: 'Autorizar', exact: true }).click()
  await expect(page.getByLabel(/Persona mayor de la organización/)).toHaveCount(0)
  await expect(page.getByText(/sin un expediente concreto/)).toBeVisible()
  await page.getByLabel(/Responsable de la organización/).selectOption(sim.usuarioId)
  await page.getByRole('button', { name: 'Autorizar y programar' }).click()
  await expect(page.getByText(/Solicitud autorizada y visita programada/)).toBeVisible()
  expect(autorizacion).toEqual({ participante_id: sim.usuarioId, fecha, hora: '09:00', hora_fin_programada: '10:00' })
  expect(consultasAdultos).toBe(0)
})

test('RF-02: una foto de más de 5 MB se reduce a JPEG antes de subirla y una HEIC ilegible muestra un aviso claro', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Cuenta sintética', rol: 'cuidador', permisos: ['visitas:ver', 'visitas:registrar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const visita = {
    visita_id: visitaId, razon: 'Visita autorizada', fecha: '2026-11-07', hora_programada: '09:00', estado: 'en_curso',
    fecha_actualizacion: '2026-11-07T12:00:00Z', autorizada_por: { usuario_id: adultoId },
    participantes: [{ usuario_id: sim.usuarioId }], adultos: [adulto],
  }
  const preparadas: Array<{ nombre_archivo: string; tipo_mime: string; tamano_bytes: number }> = []
  const registradas: unknown[] = []
  const subidas: Array<{ jpeg: boolean; bytes: number }> = []
  await page.route(`${backend}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname
    const metodo = r.request().method()
    if (path.endsWith('/contexto')) return r.fulfill({ json: { data: cuenta } })
    if (path.endsWith('/evidencias/subida')) {
      preparadas.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, json: { data: { ruta: `visitas/${visitaId}/foto.jpg`, bucket: 'evidencias' } } })
    }
    if (path.endsWith('/evidencias') && metodo === 'POST') {
      registradas.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, json: { data: { evidencia_id: '1' } } })
    }
    if (path.endsWith('/evidencias')) return r.fulfill({ json: { data: [] } })
    if (path.endsWith('/visitas')) return r.fulfill({ json: pagina([visita]) })
    if (path.endsWith(visitaId)) return r.fulfill({ json: { data: visita } })
    return r.fallback()
  })
  // Storage recibe el archivo en un multipart: se comprueba la parte JPEG y su tamaño.
  await page.route(`${AUTH}/storage/v1/object/**`, (r) => {
    const cuerpo = r.request().postDataBuffer() ?? Buffer.alloc(0)
    subidas.push({ jpeg: cuerpo.toString('latin1').includes('image/jpeg'), bytes: cuerpo.length })
    return r.fulfill({ json: { Key: `evidencias/visitas/${visitaId}/foto.jpg`, Id: 'objeto-1' } })
  })
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/visitas?visita=${visitaId}`)
  await page.getByRole('button', { name: 'Adjuntar foto o archivo' }).click()
  const formulario = page.getByRole('form', { name: 'Adjuntar evidencia privada' })
  const elegir = (crear: string) => page.evaluate(async (tipo) => {
    let archivo: File
    if (tipo === 'heic') {
      archivo = new File([new Uint8Array(2048).fill(7)], 'IMG_0001.HEIC', { type: 'image/heic' })
    } else {
      // Ruido aleatorio: el PNG no se comprime y supera los 5 MB, como la foto de una cámara de teléfono.
      const lienzo = document.createElement('canvas')
      lienzo.width = 2400
      lienzo.height = 1800
      const contexto = lienzo.getContext('2d')!
      const pixeles = contexto.createImageData(lienzo.width, lienzo.height)
      for (let i = 0; i < pixeles.data.length; i += 65536) crypto.getRandomValues(pixeles.data.subarray(i, i + 65536))
      for (let i = 3; i < pixeles.data.length; i += 4) pixeles.data[i] = 255
      contexto.putImageData(pixeles, 0, 0)
      const png = await new Promise<Blob>((resolver) => lienzo.toBlob((blob) => resolver(blob!), 'image/png'))
      archivo = new File([png], 'foto-grande.png', { type: 'image/png' })
    }
    const entrada = document.querySelector<HTMLInputElement>('input[type="file"][name="archivo"]')!
    const transferencia = new DataTransfer()
    transferencia.items.add(archivo)
    entrada.files = transferencia.files
    return archivo.size
  }, crear)

  await elegir('heic')
  await formulario.getByRole('button', { name: 'Adjuntar archivo' }).click()
  await expect(formulario.getByText(/No pudimos procesar esta foto en este navegador/)).toBeVisible()
  expect(preparadas).toHaveLength(0)

  const original = await elegir('png')
  expect(original).toBeGreaterThan(5 * 1024 * 1024)
  await formulario.getByRole('button', { name: 'Adjuntar archivo' }).click()
  await expect(formulario).toHaveCount(0)
  expect(preparadas).toHaveLength(1)
  expect(preparadas[0]).toMatchObject({ nombre_archivo: 'foto-grande.jpg', tipo_mime: 'image/jpeg' })
  expect(preparadas[0].tamano_bytes).toBeLessThanOrEqual(5 * 1024 * 1024)
  expect(subidas).toEqual([{ jpeg: true, bytes: expect.any(Number) }])
  expect(subidas[0].bytes).toBeGreaterThanOrEqual(preparadas[0].tamano_bytes)
  expect(subidas[0].bytes).toBeLessThan(original)
  expect(registradas).toEqual([{ nombre_archivo: 'foto-grande.jpg', tipo_mime: 'image/jpeg', tamano_bytes: preparadas[0].tamano_bytes,
    ruta: `visitas/${visitaId}/foto.jpg` }])
})
