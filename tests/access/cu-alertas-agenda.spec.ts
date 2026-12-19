/*
 * cu-alertas-agenda.spec.ts — Casos de uso CU-N19..CU-N24 (grupo D: alertas, agenda y notificaciones) del modo conectado.
 * Cada caso es un recorrido completo de una persona con su rol; la API y Supabase están simulados con `page.route`.
 * Con CUIDARED_EVIDENCIAS=1 cada caso guarda una captura final en docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { expect, test, type Page, type Route } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular, type CuentaSim, type Json } from './ayudas-fase2'

const cuentaId = '9007199254740993'
const raiz = `/operacion/${cuentaId}`
const backend = `${API}/api/v1/cuentas/${cuentaId}`
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const juana = { envejeciente_id: '11111111-1111-4111-8111-111111111111', nombres: 'Juana', apellidos: 'Prueba', estado: 'activo' }
const pedro = { envejeciente_id: '22222222-2222-4222-8222-222222222222', nombres: 'Pedro', apellidos: 'Ejemplo', estado: 'activo' }

/** Día del calendario de Santo Domingo, con un desplazamiento en días (misma regla que la app). */
const diaRD = (desplazamiento = 0) => {
  const base = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo', dateStyle: 'short' }).format(new Date())
  const fecha = new Date(`${base}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + desplazamiento)
  return fecha.toISOString().slice(0, 10)
}
/** Día de la semana ISO 8601 (1 = lunes … 7 = domingo) de una fecha AAAA-MM-DD. */
const diaIso = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay() || 7
const NOMBRE_DIA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

const paginar = (items: unknown[], consulta: URLSearchParams) => {
  const page = Number(consulta.get('page') ?? 1)
  const limit = Number(consulta.get('limit') ?? 20)
  return { data: items.slice((page - 1) * limit, page * limit), meta: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) } }
}
const errorApi = (route: Route, status: number, code: string) =>
  route.fulfill({ status, json: { error: { code, message: 'mensaje_privado' }, requestId: 'prueba' } })

/** La captura de los documentos es la del proyecto «mobile» (360×640); en escritorio no se guarda para no pisarla. */
const evidencia = async (page: Page, nombre: string, paginaCompleta = true) => {
  if (process.env.CUIDARED_EVIDENCIAS && (page.viewportSize()?.width ?? 0) <= 500) {
    await page.screenshot({ path: `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/${nombre}.png`, fullPage: paginaCompleta })
  }
}

/* ───────────── Alertas y avisos (CU-N19, CU-N20) ───────────── */

interface Alerta extends Json {
  alerta_envejeciente_id: string
  envejeciente_id: string
  nombres: string
  apellidos: string
  tipo: { codigo: string; nombre: string }
  estado: 'pendiente' | 'en_proceso' | 'resuelta'
  fecha_alerta: string
}
interface Aviso extends Json {
  notificacion_id: string
  alerta_envejeciente_id: string
  estado: 'no_leida' | 'leida'
}
interface Llamada { metodo: string; ruta: string; consulta: URLSearchParams; cuerpo: Json | null }

const TIPOS = {
  riesgo_alto: { codigo: 'riesgo_alto', nombre: 'Riesgo alto' },
  ausencia_visitas: { codigo: 'ausencia_visitas', nombre: 'Seguimiento familiar' },
}
const haceHoras = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString()

const crearAlerta = (numero: number, adulto: typeof juana, tipo: { codigo: string; nombre: string }, descripcion: string, horas: number): Alerta => ({
  alerta_envejeciente_id: uuid(8000 + numero),
  envejeciente_id: adulto.envejeciente_id,
  nombres: adulto.nombres,
  apellidos: adulto.apellidos,
  tipo,
  prioridad: { nombre: tipo === TIPOS.riesgo_alto ? 'Alta' : 'Media', orden: tipo === TIPOS.riesgo_alto ? 1 : 2 },
  descripcion,
  origen: 'sistema',
  estado: 'pendiente',
  fecha_alerta: haceHoras(horas),
  fecha_atencion: null,
  atendida_por: null,
  cierre_automatico: false,
  accion_tomada: null,
  fuente: { tipo: 'riesgo', referencia_id: '1' },
  es_prioritaria: tipo === TIPOS.riesgo_alto,
})

/** Simula las rutas de alertas, avisos y adultos de la cuenta con el formato de la API; devuelve el registro de llamadas. */
async function montarAlertas(page: Page, cuenta: CuentaSim, alertas: Alerta[], avisos: Aviso[] = []) {
  const llamadas: Llamada[] = []
  await page.route(`${API}/api/v1/catalogos/tipos-alerta`, (r) => r.fulfill({ json: { data: Object.values(TIPOS) } }))
  await page.route(`${backend}/**`, async (r) => {
    const peticion = r.request()
    const url = new URL(peticion.url())
    const sub = url.pathname.slice(`/api/v1/cuentas/${cuentaId}`.length)
    const metodo = peticion.method()
    llamadas.push({ metodo, ruta: sub, consulta: url.searchParams, cuerpo: metodo === 'GET' ? null : (peticion.postDataJSON() as Json | null) })
    if (sub === '/contexto') return r.fulfill({ json: { data: cuenta } })
    if (sub === '/envejecientes') return r.fulfill({ json: paginar([juana, pedro].filter((a) => !url.searchParams.get('filter[estado]') || a.estado === url.searchParams.get('filter[estado]')), url.searchParams) })
    if (sub === '/casos-prioritarios') return r.fulfill({ json: paginar([], url.searchParams) })
    if (sub === '/notificaciones-alerta') {
      const estado = url.searchParams.get('filter[estado]')
      const lista = avisos.filter((a) => !estado || a.estado === estado)
      return r.fulfill({ json: paginar(lista, url.searchParams) })
    }
    const leer = sub.match(/^\/notificaciones-alerta\/([^/]+)\/leer$/)
    if (leer) {
      const aviso = avisos.find((a) => a.notificacion_id === leer[1])
      if (!aviso) return errorApi(r, 404, 'NOT_FOUND')
      Object.assign(aviso, { estado: 'leida', fecha_lectura: new Date().toISOString() })
      return r.fulfill({ json: { data: aviso } })
    }
    if (sub === '/alertas') {
      const estado = url.searchParams.get('filter[estado]')
      const filtradas = alertas.filter((a) => !estado || a.estado === estado)
        .sort((a, b) => (url.searchParams.get('sort') === '-fecha_alerta' ? b.fecha_alerta.localeCompare(a.fecha_alerta) : 0))
      return r.fulfill({ json: paginar(filtradas, url.searchParams) })
    }
    const accion = sub.match(/^\/alertas\/([^/]+)(?:\/(resolver|en-atencion))?$/)
    if (accion) {
      const alerta = alertas.find((a) => a.alerta_envejeciente_id === accion[1])
      if (!alerta) return errorApi(r, 404, 'NOT_FOUND')
      if (metodo === 'POST' && accion[2] === 'en-atencion') {
        Object.assign(alerta, { estado: 'en_proceso', fecha_atencion: new Date().toISOString(), atendida_por: 'Laura Díaz' })
      } else if (metodo === 'POST') {
        Object.assign(alerta, { estado: 'resuelta', fecha_atencion: new Date().toISOString(), atendida_por: 'Laura Díaz',
          accion_tomada: (peticion.postDataJSON() as Json).accion_tomada })
      }
      return r.fulfill({ json: { data: alerta } })
    }
    return r.fallback()
  })
  const posts = (patron: RegExp) => llamadas.filter((l) => l.metodo === 'POST' && patron.test(l.ruta))
  return { llamadas, posts }
}

test('CU-N19 · El coordinador abre una alerta pendiente desde Inicio, la pone en atención y la resuelve con una nota', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Fundación Manos Amigas', tipo: 'organizacion', rol: 'coordinador',
    permisos: ['adultos:ver', 'alertas:ver', 'alertas:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const alertas = [
    crearAlerta(1, juana, TIPOS.riesgo_alto, 'Presión arterial alta en dos controles seguidos.', 2),
    crearAlerta(2, pedro, TIPOS.ausencia_visitas, 'Lleva 16 días sin recibir una visita.', 30),
  ]
  const { posts, llamadas } = await montarAlertas(page, cuenta, alertas)

  // Inicio: dos alertas abiertas, las dos pendientes y listadas de la más reciente a la más antigua.
  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/cuenta`)
  const activas = page.getByRole('region', { name: 'Alertas activas' })
  const filas = activas.getByRole('list').getByRole('link')
  await expect(filas).toHaveCount(2)
  await expect(filas.first()).toContainText('Juana Prueba')
  await expect(filas.last()).toContainText('Pedro Ejemplo')
  await expect(page.getByRole('link', { name: /Alertas abiertas/ })).toContainText('2')

  // La alerta se abre desde Inicio con el enlace profundo ?alerta=<id>.
  await activas.getByRole('link', { name: /Juana Prueba/ }).click()
  await expect(page).toHaveURL(`${raiz}/alertas?alerta=${alertas[0]!.alerta_envejeciente_id}`)
  await expect(page.getByRole('heading', { level: 2, name: 'Riesgo alto' })).toBeVisible()
  await expect(page.getByRole('region', { name: '¿Qué pasó?' }).getByText('Presión arterial alta en dos controles seguidos.')).toBeVisible()
  await expect(page.getByText('Pendiente', { exact: true }).filter({ visible: true })).toBeVisible()

  // Primero se pone en atención…
  await page.getByRole('button', { name: 'Iniciar atención' }).click()
  await page.getByRole('button', { name: 'Confirmar inicio' }).click()
  await expect(page.getByText('Alerta en atención.')).toBeVisible()
  await expect(page.getByText('En atención', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Iniciar atención' })).toHaveCount(0)

  // …y después se resuelve con una nota de la acción tomada.
  const nota = 'Llamé a la hija, ajustamos la medicación con el médico y confirmó que Juana está estable.'
  await page.getByRole('button', { name: 'Resolver alerta' }).click()
  await page.getByLabel('Acción tomada').fill(nota)
  await page.getByRole('button', { name: 'Confirmar resolución' }).click()
  await expect(page.getByText('Alerta resuelta.')).toBeVisible()
  await expect(page.getByText('Resuelta', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText(nota)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resolver alerta' })).toHaveCount(0)
  expect(posts(/\/en-atencion$/).map((l) => l.cuerpo)).toEqual([{}])
  expect(posts(/\/resolver$/).map((l) => l.cuerpo)).toEqual([{ accion_tomada: nota }])
  expect(posts(/./).map((l) => l.ruta.split('/').at(-1))).toEqual(['en-atencion', 'resolver'])

  // Rediseño: el detalle es una pantalla secundaria; Volver lleva a la bandeja y desde ahí a Inicio.
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(page.getByRole('region', { name: 'Listado de alertas' })).toBeVisible()
  // De vuelta en Inicio, la alerta resuelta ya no figura entre las pendientes y el contador baja.
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  await expect(page).toHaveURL(`${raiz}/cuenta`)
  await expect(filas).toHaveCount(1)
  await expect(filas).toContainText('Pedro Ejemplo')
  await expect(activas.getByText('Juana Prueba')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Alertas abiertas/ })).toContainText('1')
  expect(alertas.map((a) => a.estado)).toEqual(['resuelta', 'pendiente'])
  const pendientes = llamadas.filter((l) => l.metodo === 'GET' && l.ruta === '/alertas' && l.consulta.get('filter[estado]') === 'pendiente')
  expect(pendientes.length).toBeGreaterThan(1)
  await evidencia(page, 'CU-N19')
})

test('CU-N20 · La campana muestra los avisos sin leer; al abrirlos se llega a cada alerta y el contador baja hasta cero', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Familia Rodríguez', tipo: 'familia', rol: 'coordinador',
    permisos: ['adultos:ver', 'alertas:ver', 'alertas:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const alertas = [
    crearAlerta(1, juana, TIPOS.riesgo_alto, 'Presión arterial alta en dos controles seguidos.', 2),
    crearAlerta(2, pedro, TIPOS.ausencia_visitas, 'Lleva 16 días sin recibir una visita.', 5),
  ]
  const avisos: Aviso[] = [
    { notificacion_id: uuid(9001), alerta_envejeciente_id: alertas[0]!.alerta_envejeciente_id, estado: 'no_leida', fecha_lectura: null,
      mensaje: 'Alerta de riesgo alto\nJuana Prueba necesita revisión hoy.', fecha_notificacion: haceHoras(2) },
    { notificacion_id: uuid(9002), alerta_envejeciente_id: alertas[1]!.alerta_envejeciente_id, estado: 'no_leida', fecha_lectura: null,
      mensaje: 'Seguimiento familiar\nPedro Ejemplo lleva 16 días sin visita.', fecha_notificacion: haceHoras(5) },
    { notificacion_id: uuid(9003), alerta_envejeciente_id: alertas[0]!.alerta_envejeciente_id, estado: 'leida', fecha_lectura: haceHoras(20),
      mensaje: 'Alerta registrada\nSe registró el riesgo de Juana Prueba.', fecha_notificacion: haceHoras(23) },
  ]
  const { posts } = await montarAlertas(page, cuenta, alertas, avisos)

  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/cuenta`)
  const campana = page.getByRole('banner').getByRole('link', { name: /^Notificaciones/ })
  await expect(campana).toHaveAccessibleName('Notificaciones, 2 sin leer')

  // La campana abre la bandeja: dos avisos sin leer y uno leído.
  await campana.click()
  await expect(page).toHaveURL(`${raiz}/notificaciones`)
  const bandeja = page.getByRole('region', { name: 'Notificaciones de alertas' })
  await expect(bandeja.getByRole('button', { name: /Sin leer \(2\)/ })).toBeVisible()
  await expect(bandeja.getByText('Sin leer', { exact: true })).toHaveCount(2)

  // Abrir el primer aviso marca la lectura y lleva a su alerta.
  await bandeja.getByRole('button', { name: /Alerta de riesgo alto/ }).click()
  await expect(page).toHaveURL(`${raiz}/alertas?alerta=${alertas[0]!.alerta_envejeciente_id}`)
  await expect(page.getByRole('heading', { level: 2, name: 'Riesgo alto' })).toBeVisible()
  await expect(page.getByRole('region', { name: '¿Qué pasó?' }).getByText('Presión arterial alta en dos controles seguidos.')).toBeVisible()
  // El detalle es una pantalla secundaria (sin campana): se vuelve a la bandeja para ver el contador.
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(campana).toHaveAccessibleName('Notificaciones, 1 sin leer')
  expect(posts(/\/leer$/).map((l) => l.ruta)).toEqual([`/notificaciones-alerta/${avisos[0]!.notificacion_id}/leer`])

  // El aviso restante lleva a la otra alerta y deja la campana sin contador.
  await campana.click()
  await expect(bandeja.getByRole('button', { name: /Sin leer \(1\)/ })).toBeVisible()
  await expect(bandeja.getByText('Sin leer', { exact: true })).toHaveCount(1)
  await bandeja.getByRole('button', { name: /Seguimiento familiar/ }).click()
  await expect(page).toHaveURL(`${raiz}/alertas?alerta=${alertas[1]!.alerta_envejeciente_id}`)
  await expect(page.getByRole('heading', { level: 2, name: 'Seguimiento familiar' })).toBeVisible()
  await expect(page.getByRole('region', { name: '¿Qué pasó?' }).getByText('Lleva 16 días sin recibir una visita.')).toBeVisible()
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(campana).toHaveAccessibleName('Notificaciones')
  expect(posts(/\/leer$/).map((l) => l.ruta.split('/').at(-2))).toEqual([avisos[0]!.notificacion_id, avisos[1]!.notificacion_id])
  expect(avisos.map((a) => a.estado)).toEqual(['leida', 'leida', 'leida'])
  await evidencia(page, 'CU-N20')
})

/* ───────────── Agenda (CU-N21, CU-N22, CU-N23) ───────────── */

interface Tarea extends Json {
  tarea_id: string
  titulo: string
  fecha_programada: string
  hora_programada: string | null
  estado: 'pendiente' | 'en_progreso' | 'completada' | 'cancelada'
}

const cuidadora = { usuario_id: 'c0a80101-0000-4000-8000-0000000000aa', cuidador_id: '12', nombre: 'Patricia Prueba' }

const crearTarea = (numero: number, titulo: string, fecha: string, hora: string | null, extra: Json = {}): Tarea => ({
  tarea_id: uuid(6000 + numero),
  envejeciente_id: juana.envejeciente_id,
  envejeciente_nombre: 'Juana Prueba',
  cuidador_id: '12',
  cuidador_nombre: 'Patricia Prueba',
  prioridad_id: 2,
  prioridad: 'Media',
  titulo,
  fecha_programada: fecha,
  hora_programada: hora,
  estado: 'pendiente',
  requiere_evidencia: false,
  es_repetitiva: false,
  serie_id: null,
  evidencias: { validadas: 0, pendientes: 0, rechazadas: 0 },
  ...extra,
})

/** Ordena como `GET /tareas`: por `sort` (prefijo «-» = descendente) o, sin él, por fecha y hora ascendentes. */
function ordenarTareas(tareas: Tarea[], sort: string | null) {
  const criterios = (sort ?? 'fecha_programada,hora_programada').split(',')
  return [...tareas].sort((a, b) => {
    for (const criterio of criterios) {
      const campo = criterio.replace(/^-/, '')
      const x = String(a[campo] ?? '')
      const y = String(b[campo] ?? '')
      if (x !== y) return (x < y ? -1 : 1) * (criterio.startsWith('-') ? -1 : 1)
    }
    return 0
  })
}

/** Simula la agenda: listado con filtros y orden, detalle, alta con repetición, completar y evidencias. */
async function montarAgenda(page: Page, cuenta: CuentaSim, tareas: Tarea[]) {
  const llamadas: Llamada[] = []
  await page.route(`${API}/api/v1/catalogos/prioridades`, (r) => r.fulfill({ json: { data: [{ prioridad_id: 2, nombre: 'Media' }] } }))
  await page.route(`${backend}/**`, async (r) => {
    const peticion = r.request()
    const url = new URL(peticion.url())
    const sub = url.pathname.slice(`/api/v1/cuentas/${cuentaId}`.length)
    const metodo = peticion.method()
    const texto = metodo === 'GET' ? null : peticion.postData()
    llamadas.push({ metodo, ruta: sub, consulta: url.searchParams, cuerpo: texto ? (JSON.parse(texto) as Json) : null })
    if (sub === '/contexto') return r.fulfill({ json: { data: cuenta } })
    if (sub === '/envejecientes') return r.fulfill({ json: paginar([juana], url.searchParams) })
    if (sub === '/visitas') return r.fulfill({ json: paginar([], url.searchParams) })
    if (sub === `/envejecientes/${juana.envejeciente_id}/asignaciones`) return r.fulfill({ json: { data: { cuidadores: [{ usuario_id: cuidadora.usuario_id }] } } })
    if (sub === '/candidatos/agenda') return r.fulfill({ json: paginar([cuidadora], url.searchParams) })
    if (sub === '/tareas' && metodo === 'POST') {
      const cuerpo = JSON.parse(texto ?? '{}') as Json & { fecha_programada: string; hora_programada: string | null; repeticion?: { dias_semana: number[]; hasta: string } }
      const fechas: string[] = []
      for (let dia = cuerpo.fecha_programada; cuerpo.repeticion ? dia <= cuerpo.repeticion.hasta : dia === cuerpo.fecha_programada; dia = new Date(Date.parse(`${dia}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
        if (!cuerpo.repeticion || cuerpo.repeticion.dias_semana.includes(diaIso(dia))) fechas.push(dia)
      }
      const serie = cuerpo.repeticion ? uuid(6900) : null
      const creadas = fechas.map((fecha, i) => crearTarea(100 + i, String(cuerpo.titulo), fecha, cuerpo.hora_programada, { es_repetitiva: !!serie, serie_id: serie }))
      tareas.push(...creadas)
      return r.fulfill({ status: 201, json: { data: { serie_id: serie, tareas: creadas } } })
    }
    if (sub === '/tareas') {
      const { searchParams: q } = url
      const filtradas = tareas.filter((t) => (!q.get('filter[desde]') || t.fecha_programada >= q.get('filter[desde]')!)
        && (!q.get('filter[hasta]') || t.fecha_programada <= q.get('filter[hasta]')!)
        && (!q.get('filter[estado]') || t.estado === q.get('filter[estado]')))
      return r.fulfill({ json: paginar(ordenarTareas(filtradas, q.get('sort')), q) })
    }
    const detalle = sub.match(/^\/tareas\/([^/]+)(?:\/(completar|iniciar|evidencias))?$/)
    if (detalle) {
      const tarea = tareas.find((t) => t.tarea_id === detalle[1])
      if (!tarea) return errorApi(r, 404, 'NOT_FOUND')
      if (detalle[2] === 'evidencias') return r.fulfill({ json: { data: [] } })
      if (metodo === 'POST' && detalle[2] === 'completar') {
        Object.assign(tarea, { estado: 'completada', fecha_completada: new Date().toISOString() })
      } else if (metodo === 'POST' && detalle[2] === 'iniciar') {
        tarea.estado = 'en_progreso'
      }
      return r.fulfill({ json: { data: tarea } })
    }
    return r.fallback()
  })
  /** Última consulta al listado, como objeto. */
  // Además del listado (20 por página) la pantalla hace consultas de apoyo (semana, atrasadas, cifras) con otro límite.
  const ultimaConsulta = () => Object.fromEntries(llamadas.filter((l) => l.metodo === 'GET' && l.ruta === '/tareas' && l.consulta.get('limit') === '20').at(-1)?.consulta ?? [])
  return { llamadas, ultimaConsulta }
}

/** Filas de tareas de todas las listas de la agenda (atrasadas, del día y por fecha). */
const filas = (page: Page) => page.locator('main ul[aria-label] > li')
const abrirFiltros = async (page: Page) => page.getByRole('button', { name: /^Filtros/ }).click()
const cerrarFiltros = async (page: Page) => page.getByRole('button', { name: 'Listo' }).click()

test('CU-N21 · El coordinador crea una tarea semanal que empieza hoy y la ve en «Hoy y próximas»', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Familia Rodríguez', tipo: 'familia', rol: 'coordinador',
    permisos: ['adultos:ver', 'agenda:ver', 'agenda:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const tareas: Tarea[] = []
  const { llamadas, ultimaConsulta } = await montarAgenda(page, cuenta, tareas)
  const hoy = diaRD()
  const hasta = diaRD(14)
  const dia = diaIso(hoy)

  // Desde Inicio se llega a la agenda y de ahí al formulario de nueva tarea.
  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/cuenta`)
  await page.getByRole('link', { name: 'Ver agenda' }).click()
  await expect(page).toHaveURL(`${raiz}/agenda`)
  await expect(page.getByRole('button', { name: 'Filtros', exact: true })).toBeVisible()
  await expect(page.getByText('No hay tareas de hoy en adelante con estos filtros.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Nueva tarea' }).click()

  // Nueva tarea: paso 1 (adulto y cuidador), paso 2 (fecha y prioridad) y paso 3 (repetición).
  await page.getByLabel(/^Título de la tarea/).fill('Medir la presión arterial')
  await page.getByRole('combobox', { name: /^Adulto mayor/ }).selectOption(juana.envejeciente_id)
  await page.getByRole('combobox', { name: /^Cuidador asignado/ }).selectOption('12')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByLabel(/^Fecha programada/)).toHaveValue(hoy)
  await page.getByLabel(/^Hora \(opcional\)/).fill('08:00')
  await page.getByRole('radio', { name: 'Media' }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('radio', { name: 'Semanal' }).check()
  await page.getByRole('checkbox', { name: NOMBRE_DIA[dia - 1]! }).check()
  await page.getByLabel(/^Se repite hasta/).fill(hasta)
  await expect(page.getByText(/Se crearán 3 tareas/)).toBeVisible()
  await page.getByRole('button', { name: 'Crear tarea' }).click()

  // La API recibe la tarea con su recurrencia semanal (día ISO de hoy, hasta dentro de 14 días).
  await expect(page.getByText('3 tareas guardadas en la agenda.')).toBeVisible()
  const altas = llamadas.filter((l) => l.metodo === 'POST' && l.ruta === '/tareas')
  expect(altas).toHaveLength(1)
  expect(altas[0]!.cuerpo).toEqual({
    titulo: 'Medir la presión arterial', cuidador_id: '12', prioridad_id: 2, hora_programada: '08:00', requiere_evidencia: false,
    envejeciente_id: juana.envejeciente_id, fecha_programada: hoy,
    repeticion: { frecuencia: 'semanal', hasta, dias_semana: [dia] },
  })

  // Al volver, el período por omisión «Hoy y próximas» lista las tres ocurrencias, desde hoy.
  await page.getByRole('link', { name: 'Volver' }).click()
  await expect(page.getByRole('button', { name: 'Filtros', exact: true })).toBeVisible()
  await expect(filas(page)).toHaveCount(3)
  await expect(page.getByRole('status').filter({ hasText: /^3 tareas$/ })).toBeVisible()
  expect(ultimaConsulta()['filter[desde]']).toBe(hoy)
  expect(ultimaConsulta()['filter[hasta]']).toBeUndefined()
  // Cada ocurrencia va en su día (un encabezado por fecha) y a las 8:00 a. m.
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(3)
  await expect(page.getByRole('heading', { level: 4 }).first()).toContainText('Hoy')
  for (let i = 0; i < 3; i++) {
    await expect(filas(page).nth(i)).toContainText('Medir la presión arterial')
    await expect(filas(page).nth(i)).toContainText('8:00')
  }
  await expect(filas(page).getByText('Repetitiva', { exact: true })).toHaveCount(3)
  await expect(filas(page).getByText('Pendiente', { exact: true })).toHaveCount(3)
  expect(tareas.map((t) => t.fecha_programada)).toEqual([hoy, diaRD(7), diaRD(14)])
  await evidencia(page, 'CU-N21')
})

test('CU-N22 · El cuidador completa una tarea de la agenda y deja de figurar como pendiente', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Fundación Manos Amigas', tipo: 'organizacion', rol: 'cuidador',
    permisos: ['adultos:ver', 'agenda:ver', 'agenda:ejecutar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const hoy = diaRD()
  const tareas = [
    crearTarea(1, 'Tomar la presión', hoy, '08:00'),
    crearTarea(2, 'Caminata asistida', hoy, '10:00'),
  ]
  const { llamadas, ultimaConsulta } = await montarAgenda(page, cuenta, tareas)

  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/cuenta`)
  // En escritorio «Agenda» está en el menú lateral y en los accesos rápidos de Inicio: se usa el primero.
  await page.getByRole('link', { name: 'Agenda', exact: true }).first().click()
  await expect(page).toHaveURL(`${raiz}/agenda`)
  await page.getByRole('tab', { name: 'Tareas', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Nueva tarea' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Tareas', exact: true }).click()
  await expect(filas(page)).toHaveCount(2)

  // Abre la tarea y la completa (no requiere evidencia).
  await page.getByRole('button', { name: /Tomar la presión/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Tomar la presión' })).toBeVisible()
  await expect(page.getByText('Pendiente', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Completar', exact: true }).click()
  const completadas = llamadas.filter((l) => l.metodo === 'POST' && l.ruta === `/tareas/${tareas[0]!.tarea_id}/completar`)
  await expect(page.getByText('Completada', { exact: true })).toBeVisible()
  expect(completadas).toHaveLength(1)
  await expect(page.getByText('Pendiente', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Completar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Iniciar', exact: true })).toHaveCount(0)

  // En el listado, el filtro «Pendiente» ya no la incluye; sin filtro figura como completada.
  await page.getByRole('link', { name: 'Volver' }).click()
  await abrirFiltros(page)
  await page.getByRole('combobox', { name: /^Estado/ }).selectOption('pendiente')
  await expect.poll(() => ultimaConsulta()['filter[estado]']).toBe('pendiente')
  await cerrarFiltros(page)
  await expect(filas(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Caminata asistida/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tomar la presión/ })).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: /^1 tarea$/ })).toBeVisible()

  await abrirFiltros(page)
  await page.getByRole('combobox', { name: /^Estado/ }).selectOption('')
  await cerrarFiltros(page)
  await expect(filas(page)).toHaveCount(2)
  await expect(filas(page).filter({ hasText: 'Tomar la presión' }).getByText('Completada', { exact: true })).toBeVisible()
  expect(tareas.map((t) => t.estado)).toEqual(['completada', 'pendiente'])
  await expect(filas(page).getByText('Pendiente', { exact: true })).toHaveCount(1)
  // La barra inferior es fija: se sube la lista para que no tape las etiquetas de las filas en la captura.
  await filas(page).first().evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await evidencia(page, 'CU-N22', false)
})

test('CU-N23 · «Días anteriores» muestra las tareas vencidas de la más reciente a la más antigua', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Familia Rodríguez', tipo: 'familia', rol: 'coordinador',
    permisos: ['adultos:ver', 'agenda:ver', 'agenda:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const ayer = diaRD(-1)
  const tareas = [
    // Desordenadas a propósito: el orden lo debe pedir la pantalla al servidor.
    crearTarea(1, 'Control de glucosa', diaRD(-3), '08:00'),
    crearTarea(2, 'Curación de la herida', ayer, '09:00'),
    crearTarea(3, 'Revisar la medicación', ayer, '14:00'),
    crearTarea(4, 'Cambio de sábanas', diaRD(-8), null, { estado: 'completada' }),
    crearTarea(5, 'Tomar la presión', diaRD(), '08:00'),
    crearTarea(6, 'Terapia física', diaRD(1), '10:00'),
  ]
  const { ultimaConsulta } = await montarAgenda(page, cuenta, tareas)

  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/agenda`)
  await expect(page.getByRole('heading', { name: 'Agenda de cuidado' })).toBeVisible()
  // Por omisión el listado es de hoy en adelante y las tareas abiertas de días anteriores salen arriba, en «Atrasadas».
  const atrasadas = page.getByRole('list', { name: 'Tareas atrasadas' })
  await expect(atrasadas.getByRole('listitem')).toHaveCount(3)
  await expect(atrasadas.getByRole('button', { name: /Control de glucosa/ })).toBeVisible()
  await expect(atrasadas.getByText('Atrasada hace 3 días')).toBeVisible()
  await expect(atrasadas.getByRole('button', { name: /Cambio de sábanas/ })).toHaveCount(0)
  await expect(filas(page)).toHaveCount(5)
  expect(ultimaConsulta()['filter[hasta]']).toBeUndefined()
  await abrirFiltros(page)
  await expect(page.getByText('Las tareas atrasadas sin completar aparecen arriba, en «Atrasadas».')).toBeVisible()

  await page.getByRole('combobox', { name: /^Período/ }).selectOption('anteriores')
  await expect.poll(() => ultimaConsulta()['filter[hasta]']).toBe(ayer)
  expect(ultimaConsulta().sort).toBe('-fecha_programada,-hora_programada')
  expect(ultimaConsulta()['filter[desde]']).toBeUndefined()
  await expect(page.getByText('De la más reciente a la más antigua.')).toBeVisible()
  await cerrarFiltros(page)
  await expect(filas(page)).toHaveCount(4)
  await expect(page.getByRole('status').filter({ hasText: /^4 tareas$/ })).toBeVisible()

  // Orden: ayer 14:00, ayer 09:00, hace 3 días y hace 8 días (con su hora, o «Sin hora fija»).
  const textos = await filas(page).allInnerTexts()
  const titulos = ['Revisar la medicación', 'Curación de la herida', 'Control de glucosa', 'Cambio de sábanas']
  expect(textos.map((texto) => titulos.find((titulo) => texto.includes(titulo)))).toEqual(titulos)
  for (const [i, hora] of ['2:00', '9:00', '8:00', 'Sin hora fija'].entries()) expect(textos[i]).toContain(hora)
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(3)
  await expect(page.getByRole('heading', { level: 4 }).first()).toContainText('Ayer')

  // Las abiertas llevan «Atrasada»; la ya completada, no.
  await expect(filas(page).getByText(/^Atrasada/)).toHaveCount(3)
  await expect(filas(page).getByText('Completada', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Tomar la presión/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Terapia física/ })).toHaveCount(0)
  await evidencia(page, 'CU-N23')
})

/* ───────────── Notificaciones push (CU-N24) ───────────── */

test('CU-N24 · Activar las notificaciones push del dispositivo, con permiso concedido, y luego desactivarlas', async ({ page }) => {
  const cuenta = cuentaActiva({ cuenta_id: cuentaId, nombre: 'Fundación Manos Amigas', tipo: 'organizacion', rol: 'coordinador',
    permisos: ['adultos:ver', 'alertas:ver', 'alertas:gestionar'] })
  const sim = await simular(page, { cuentas: [cuenta] })
  const endpoint = 'https://fcm.googleapis.com/fcm/send/telefono-de-laura'
  const push = `${API}/api/v1/notificaciones-push`
  const servidor: Array<{ ruta: string; cuerpo: unknown }> = []

  // Navegador simulado: permiso «default» que pasa a «granted» cuando el usuario acepta el aviso al suscribirse.
  await page.addInitScript((endpointFicticio) => {
    const clave = 'cuidaRedPruebaSuscripcion'
    const registro = (window as unknown as { eventosPush: string[] })
    registro.eventosPush = []
    const permiso = { actual: localStorage.getItem('cuidaRedPruebaPermiso') ?? 'default' }
    const suscripcion = {
      endpoint: endpointFicticio,
      toJSON: () => ({ keys: { p256dh: 'publica-prueba', auth: 'auth-prueba' } }),
      unsubscribe: () => { registro.eventosPush.push('unsubscribe'); localStorage.removeItem(clave); return Promise.resolve(true) },
    }
    const pushManager = {
      getSubscription: () => Promise.resolve(localStorage.getItem(clave) ? suscripcion : null),
      subscribe: (opciones: PushSubscriptionOptionsInit) => {
        if (opciones.userVisibleOnly !== true || (opciones.applicationServerKey as Uint8Array)[0] !== 4) throw new Error('Opciones de suscripción incorrectas.')
        registro.eventosPush.push(`subscribe(permiso=${permiso.actual})`)
        permiso.actual = 'granted'
        localStorage.setItem('cuidaRedPruebaPermiso', 'granted')
        localStorage.setItem(clave, '1')
        return Promise.resolve(suscripcion)
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: () => Promise.resolve({ active: {}, pushManager }) } })
    Object.defineProperty(window, 'PushManager', { value: Object })
    Object.defineProperty(window, 'Notification', { value: { get permission() { return permiso.actual } } })
  }, endpoint)
  await page.route(`${push}/configuracion`, (r) => r.fulfill({ json: {
    data: { habilitado: true, clave_publica: Buffer.from([4, ...Array<number>(64).fill(1)]).toString('base64url') },
  } }))
  await page.route(`${push}/suscripciones`, (r) => { servidor.push({ ruta: 'suscripciones', cuerpo: r.request().postDataJSON() }); return r.fulfill({ status: 204 }) })
  await page.route(`${push}/suscripciones/revocar`, (r) => { servidor.push({ ruta: 'revocar', cuerpo: r.request().postDataJSON() }); return r.fulfill({ status: 204 }) })
  await page.route(`${push}/suscripciones/estado`, (r) => {
    const activa = servidor.filter((p) => p.ruta !== 'estado').at(-1)?.ruta === 'suscripciones'
    servidor.push({ ruta: 'estado', cuerpo: r.request().postDataJSON() })
    return r.fulfill({ json: { data: { activa } } })
  })
  await montarAlertas(page, cuenta, [])

  await iniciarSesion(page, sim.correo)
  await page.goto(`${raiz}/cuenta`)
  await page.getByRole('link', { name: 'Alertas', exact: true }).click()
  await page.getByRole('group', { name: 'Bandeja de alertas' }).getByRole('button', { name: 'Notificaciones', exact: true }).click()
  await expect(page).toHaveURL(`${raiz}/alertas?bandeja=avisos`)

  // Antes de activar: el permiso sigue sin decidir y no hay suscripción en el servidor.
  const panel = page.getByRole('region', { name: 'Notificaciones en este dispositivo' })
  await expect(panel.getByText('Activa los avisos para recibirlos aunque CuidaRed esté cerrada.')).toBeVisible()
  expect(await page.evaluate(() => Notification.permission)).toBe('default')
  expect(servidor.filter((p) => p.ruta === 'suscripciones')).toEqual([])

  // Activar: el navegador pide el permiso, se concede y el dispositivo queda registrado.
  await panel.getByRole('button', { name: 'Activar notificaciones', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Notificaciones activadas para este dispositivo.' })).toBeVisible()
  await expect(panel.getByText('Los avisos están activos para este dispositivo.')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Desactivar notificaciones' })).toBeVisible()
  expect(await page.evaluate(() => Notification.permission)).toBe('granted')
  expect(servidor.filter((p) => p.ruta === 'suscripciones').map((p) => p.cuerpo)).toEqual([{ endpoint, keys: { p256dh: 'publica-prueba', auth: 'auth-prueba' } }])
  expect(await page.evaluate(() => (window as unknown as { eventosPush: string[] }).eventosPush)).toEqual(['subscribe(permiso=default)'])

  // Desactivar: el servidor revoca el dispositivo y el navegador cancela su suscripción; el permiso del navegador no cambia.
  await panel.getByRole('button', { name: 'Desactivar notificaciones' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Notificaciones de este dispositivo desactivadas.' })).toBeVisible()
  await expect(panel.getByText('Activa los avisos para recibirlos aunque CuidaRed esté cerrada.')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Activar notificaciones', exact: true })).toBeVisible()
  expect(servidor.filter((p) => p.ruta === 'revocar').map((p) => p.cuerpo)).toEqual([{ endpoint }])
  expect(await page.evaluate(() => (window as unknown as { eventosPush: string[] }).eventosPush)).toEqual(['subscribe(permiso=default)', 'unsubscribe'])
  expect(await page.evaluate(() => localStorage.getItem('cuidaRedPruebaSuscripcion'))).toBeNull()
  expect(await page.evaluate(() => Notification.permission)).toBe('granted')

  // Tras recargar, el dispositivo sigue sin suscripción activa y puede volver a activarse.
  await page.reload()
  await expect(page.getByRole('region', { name: 'Notificaciones en este dispositivo' }).getByRole('button', { name: 'Activar notificaciones', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desactivar notificaciones' })).toHaveCount(0)
  await evidencia(page, 'CU-N24')
})
