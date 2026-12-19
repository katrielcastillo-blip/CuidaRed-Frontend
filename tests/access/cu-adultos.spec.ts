/*
 * cu-adultos.spec.ts — Casos de uso de extremo a extremo del Grupo B «Adultos mayores y seguimiento» (CU-N07 a CU-N12).
 * Cada caso recorre la pantalla como lo haría una persona (lista, asistente de tres pasos, expediente con pestañas, contactos,
 * evaluación de riesgo, indicaciones, informe en PDF y cambio de estado) contra una API simulada CON ESTADO: lo que se
 * guarda en una pantalla aparece al consultar la siguiente, y los cuerpos que llegan al servidor se validan con las reglas
 * del contrato (`envejecientes.md`, `seguimiento.md`): cuerpos estrictos, teléfono sin espacios, cuestionario de 100 puntos, etc.
 * Documentación de cada caso: docs/pruebas/revision-2026-12-11/casos-de-uso/CU-N07…CU-N12.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { readFileSync, statSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { API, cuentaActiva, iniciarSesion, simular, type CuentaSim, type Json } from './ayudas-fase2'
import { cuentaId, hoyRD, informeDe, pagina, prefijoApi, ruta } from './ayudas-reportes'

/* ───────────── Cuentas y roles ───────────── */
const COORDINADOR = [
  'adultos:ver', 'adultos:ver-sensible', 'adultos:crear', 'adultos:editar', 'adultos:desactivar', 'adultos:asignar', 'adultos:evaluar',
  'indicaciones:ver', 'indicaciones:gestionar', 'informe:exportar', 'visitas:ver', 'necesidades:ver', 'alertas:ver',
]
// Según el contrato: el Cuidador consulta el riesgo y gestiona indicaciones, pero no evalúa, no edita perfiles ni cambia estados.
const CUIDADOR = ['adultos:ver', 'adultos:ver-sensible', 'indicaciones:ver', 'indicaciones:gestionar', 'informe:exportar', 'visitas:ver', 'visitas:registrar', 'necesidades:ver']
// El Administrador de Organización cambia estados y evalúa, pero no gestiona indicaciones ni exporta informes.
const ADMINISTRADOR = [
  'adultos:ver', 'adultos:ver-sensible', 'adultos:crear', 'adultos:editar', 'adultos:desactivar', 'adultos:asignar', 'adultos:evaluar',
  'indicaciones:ver', 'visitas:ver', 'necesidades:ver', 'alertas:ver', 'resumen:ver', 'reportes:ver', 'usuarios:gestionar', 'organizacion:configurar',
]

const cuentaDe = (nombre: string, tipo: 'familia' | 'organizacion', rol: string, permisos: string[]): CuentaSim =>
  cuentaActiva({ cuenta_id: cuentaId, nombre, tipo, rol, permisos, funcionalidades: [] })

/* ───────────── Datos de ejemplo ───────────── */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const MUNICIPIOS: Record<string, { nombre: string; provincia: string }> = {
  '0101': { nombre: 'Santo Domingo de Guzmán', provincia: '01' },
  '2501': { nombre: 'Santiago de los Caballeros', provincia: '25' },
}

interface Contacto { contacto_id: number; envejeciente_id: string; nombres: string; apellidos: string; parentesco: string; telefono: string; es_principal: boolean }
interface Factor {
  envejeciente_riesgo_id: number; riesgo_id: number; riesgo: string; es_evaluacion: boolean; nivel: 'bajo' | 'medio' | 'alto'
  estado: 'activo' | 'resuelto' | 'reemplazado'; motivo: string; observacion: string | null; fecha_riesgo: string
}
interface Evaluacion { evaluacion_riesgo_id: number; puntaje: number; nivel: 'bajo' | 'medio' | 'alto'; version_cuestionario: 'v1'; fecha: string; factor_id: number }
interface Indicacion {
  indicacion_medica_id: string; envejeciente_id: string; tipo_indicacion_id: number; tipo: string; titulo: string; descripcion: string | null
  frecuencia_horario: string | null; fecha_inicio: string; fecha_fin: string | null; estado: 'activa' | 'suspendida' | 'finalizada'
}
interface Adulto {
  envejeciente_id: string; estado: 'activo' | 'inactivo' | 'fallecido'; nombres: string; apellidos: string; cedula: string; fecha_nacimiento: string; sexo: 'F' | 'M'
  telefono: string | null; municipio_cod: string; zona: string; direccion: string | null
  condicion_general: { autonomia: string; condiciones: string[]; nota: string | null }
  consentimiento: { otorgado: true; otorgado_por: 'adulto' | 'representante'; representante: string | null }
  motivo_estado: string | null; contactos: Contacto[]; factores: Factor[]; evaluaciones: Evaluacion[]; indicaciones: Indicacion[]
}

let siguienteContacto = 1
const contacto = (adultoId: string, nombres: string, apellidos: string, parentesco: string, telefono: string, es_principal: boolean): Contacto =>
  ({ contacto_id: siguienteContacto++, envejeciente_id: adultoId, nombres, apellidos, parentesco, telefono, es_principal })

/** Adulto ya registrado (una fila de la «base» simulada). */
function semilla(n: number, nombres: string, apellidos: string, extra: Partial<Adulto> = {}): Adulto {
  const id = uuid(n)
  return {
    envejeciente_id: id, estado: 'activo', nombres, apellidos, cedula: `0011234${String(5000 + n).padStart(4, '0')}`.slice(0, 11), fecha_nacimiento: '1946-05-06', sexo: 'F',
    telefono: null, municipio_cod: '0101', zona: 'Villa Juana', direccion: null,
    condicion_general: { autonomia: 'independiente', condiciones: [], nota: null },
    consentimiento: { otorgado: true, otorgado_por: 'adulto', representante: null }, motivo_estado: null,
    contactos: [contacto(id, 'Elena', apellidos, 'Hijo/a', '8095550100', true)], factores: [], evaluaciones: [], indicaciones: [], ...extra,
  }
}

/* ───────────── Servidor simulado con estado ───────────── */
const falla = (status: number, code: string) => ({ status, json: { error: { code, message: 'mensaje_privado' }, requestId: 'prueba' } })
const NIVEL: Record<string, number> = { bajo: 1, medio: 2, alto: 3 }
const TELEFONO_VALIDO = /^\+?[0-9]{10,15}$/
const CLAVES_ALTA = ['nombres', 'apellidos', 'cedula', 'fecha_nacimiento', 'sexo', 'telefono', 'municipio_cod', 'zona', 'direccion', 'autonomia', 'condiciones', 'nota_condicion', 'consentimiento', 'contactos']
const CONDICIONES_VALIDAS = ['cronica', 'movilidad', 'cognitivo', 'sensorial', 'vive_solo', 'sin_ingresos', 'vivienda', 'aislamiento']
// Puntos del cuestionario v1 (contrato seguimiento.md): los sí/no son booleanos JSON y las demás son opciones cerradas.
const PUNTOS_SI_NO: Record<string, [number, number]> = {
  ingresos_fijos: [0, 10], vive_solo: [10, 0], cronica: [12, 0], medicamentos: [12, 0], familiares: [0, 10], cuidador: [0, 10],
}
const PUNTOS_OPCION: Record<string, Record<string, number>> = {
  vivienda: { propia: 0, alquilada: 4, cedida: 6, precaria: 10 },
  movilidad: { independiente: 0, apoyo: 5, reducida: 10, encamado: 16 },
  frecuencia: { diaria: 0, semanal: 3, mensual: 6, ocasional: 8, nunca: 10 },
}

interface Llamada { metodo: string; ruta: string; consulta: URLSearchParams; cuerpo: Json }
interface OpcionesApi { informeNombres?: string; informeApellidos?: string }

function nivelVigente(adulto: Adulto) {
  return adulto.factores.filter((f) => f.estado === 'activo').reduce<'bajo' | 'medio' | 'alto' | null>((max, f) => (!max || NIVEL[f.nivel]! > NIVEL[max]! ? f.nivel : max), null)
}

async function montarApi(page: Page, cuenta: CuentaSim, adultos: Adulto[], opciones: OpcionesApi = {}) {
  const llamadas: Llamada[] = []
  const retirados: Array<{ envejeciente_id: string; nombre: string; fecha: string; motivo: string | null; actor: string }> = []
  let siguienteAdulto = 900
  let siguienteFactor = 1
  let siguienteEvaluacion = 1
  let siguienteIndicacion = 7000
  const ahora = () => new Date().toISOString()
  const resumen = (a: Adulto) => ({
    envejeciente_id: a.envejeciente_id, estado: a.estado, nombres: a.nombres, apellidos: a.apellidos, municipio_cod: a.municipio_cod, zona: a.zona,
    fecha_nacimiento: a.fecha_nacimiento, sexo: a.sexo, fecha_creacion: '2026-11-06T12:00:00.000Z',
  })
  const perfil = (a: Adulto) => ({
    ...resumen(a), cedula: a.cedula, telefono: a.telefono, direccion: a.direccion, municipio_nombre: MUNICIPIOS[a.municipio_cod]?.nombre, provincia_cod: MUNICIPIOS[a.municipio_cod]?.provincia,
    contacto_principal: a.contactos.find((c) => c.es_principal) ?? null, contactos: [...a.contactos].sort((x, y) => Number(y.es_principal) - Number(x.es_principal)),
    condicion_general: a.condicion_general, consentimiento: a.consentimiento, motivo_estado: a.motivo_estado, fecha_estado: '2026-11-06T12:00:00.000000Z',
    fecha_actualizacion: ahora(),
  })
  const riesgo = (a: Adulto) => {
    const nivel = nivelVigente(a)
    const ultima = a.evaluaciones.at(-1)
    return {
      nivel_vigente: nivel, texto: nivel ? `Riesgo ${nivel}` : 'Sin evaluación vigente',
      factores_vigentes: a.factores.filter((f) => f.estado === 'activo'), historial: a.factores.filter((f) => f.estado !== 'activo').reverse(),
      ultima_evaluacion: ultima ? { ...ultima, vigente: a.factores.find((f) => f.envejeciente_riesgo_id === ultima.factor_id)?.estado === 'activo' } : null,
    }
  }
  const buscar = (id: string) => adultos.find((a) => a.envejeciente_id === id)
  const porContacto = (id: number) => adultos.flatMap((a) => a.contactos.map((c) => ({ a, c }))).find(({ c }) => c.contacto_id === id)

  await page.route(`${API}/api/v1/catalogos/**`, (req) => {
    const nombre = new URL(req.request().url()).pathname.split('/').pop()
    if (nombre === 'riesgos') {
      return req.fulfill({ json: { data: [{ riesgo_id: 1, nombre: 'Evaluación de riesgo', codigo: 'evaluacion' }, { riesgo_id: 2, nombre: 'Riesgo de caídas', codigo: 'caidas' }, { riesgo_id: 3, nombre: 'Aislamiento social', codigo: 'aislamiento' }] } })
    }
    if (nombre === 'tipos-indicacion') return req.fulfill({ json: { data: [{ tipo_indicacion_id: 1, nombre: 'Medicamento' }, { tipo_indicacion_id: 2, nombre: 'Dieta' }, { tipo_indicacion_id: 3, nombre: 'Cuidado' }] } })
    return req.fallback()
  })

  await page.route(`${API}${prefijoApi}/**`, async (req) => {
    const peticion = req.request()
    const url = new URL(peticion.url())
    const sub = url.pathname.slice(prefijoApi.length)
    const metodo = peticion.method()
    let cuerpo: Json = {}
    if (metodo !== 'GET') { try { cuerpo = (peticion.postDataJSON() ?? {}) as Json } catch { cuerpo = {} } }
    llamadas.push({ metodo, ruta: sub, consulta: url.searchParams, cuerpo })
    const ok = (data: unknown, status = 200) => req.fulfill({ status, json: { data } })
    const filtro = (clave: string) => url.searchParams.get(`filter[${clave}]`)
    const extra = (obj: Json, permitidas: string[]) => Object.keys(obj).filter((k) => !permitidas.includes(k))

    if (sub === '/contexto') return ok(cuenta)

    /* ── Lista y alta ── */
    if (sub === '/envejecientes' && metodo === 'GET') {
      const estado = filtro('estado')
      const filas = adultos.filter((a) => !estado || a.estado === estado)
        .sort((x, y) => `${x.apellidos} ${x.nombres}`.localeCompare(`${y.apellidos} ${y.nombres}`, 'es')).map(resumen)
      return req.fulfill({ json: pagina(filas, url.searchParams) })
    }
    if (sub === '/envejecientes' && metodo === 'POST') {
      const c = cuerpo as Json & { contactos?: Array<Json>; consentimiento?: Json; condiciones?: string[] }
      if (extra(cuerpo, CLAVES_ALTA).length) return req.fulfill(falla(422, 'INVALID_INPUT'))
      if (!c.consentimiento || c.consentimiento.otorgado !== true || !['adulto', 'representante'].includes(String(c.consentimiento.otorgado_por))
        || (c.consentimiento.otorgado_por === 'representante' && !c.consentimiento.representante)) return req.fulfill(falla(422, 'CONSENT_REQUIRED'))
      const contactos = c.contactos ?? []
      if (contactos.length < 1 || contactos.length > 5 || contactos.filter((x) => x.es_principal === true).length !== 1) return req.fulfill(falla(422, 'CONTACT_PRINCIPAL_INVALID'))
      if (!/^[0-9]{11}$/.test(String(c.cedula))) return req.fulfill(falla(422, 'INVALID_INPUT'))
      if (c.telefono !== null && c.telefono !== undefined && !TELEFONO_VALIDO.test(String(c.telefono))) return req.fulfill(falla(422, 'INVALID_INPUT'))
      if (contactos.some((x) => !TELEFONO_VALIDO.test(String(x.telefono)))) return req.fulfill(falla(422, 'INVALID_INPUT'))
      if (!MUNICIPIOS[String(c.municipio_cod)] || (c.condiciones ?? []).some((x) => !CONDICIONES_VALIDAS.includes(x))) return req.fulfill(falla(422, 'INVALID_INPUT'))
      if (adultos.some((a) => a.cedula === c.cedula)) return req.fulfill(falla(409, 'CEDULA_DUPLICATE'))
      const id = uuid(siguienteAdulto++)
      const nuevo: Adulto = {
        envejeciente_id: id, estado: 'activo', nombres: String(c.nombres), apellidos: String(c.apellidos), cedula: String(c.cedula), fecha_nacimiento: String(c.fecha_nacimiento),
        sexo: c.sexo as 'F' | 'M', telefono: (c.telefono as string | null) ?? null, municipio_cod: String(c.municipio_cod), zona: String(c.zona), direccion: (c.direccion as string) || null,
        condicion_general: { autonomia: String(c.autonomia), condiciones: c.condiciones ?? [], nota: (c.nota_condicion as string | null) ?? null },
        consentimiento: { otorgado: true, otorgado_por: c.consentimiento.otorgado_por as 'adulto' | 'representante', representante: (c.consentimiento.representante as string | null) ?? null },
        motivo_estado: null, factores: [], evaluaciones: [], indicaciones: [],
        contactos: contactos.map((x) => contacto(id, String(x.nombres), String(x.apellidos), String(x.parentesco), String(x.telefono), x.es_principal === true)),
      }
      adultos.push(nuevo)
      return ok(perfil(nuevo), 201)
    }
    if (sub === '/consentimientos-retirados') return req.fulfill({ json: pagina(retirados, url.searchParams) })

    /* ── Contactos (rutas de la cuenta) ── */
    const rutaContacto = sub.match(/^\/contactos\/(\d+)(?:\/(principal|eliminar))?$/)
    if (rutaContacto) {
      const hallado = porContacto(Number(rutaContacto[1]))
      if (!hallado) return req.fulfill(falla(404, 'NOT_FOUND'))
      const { a, c } = hallado
      if (rutaContacto[2] === 'principal') {
        a.contactos.forEach((x) => { x.es_principal = x === c })
        return ok(c)
      }
      if (rutaContacto[2] === 'eliminar') {
        if (a.contactos.length === 1) return req.fulfill(falla(409, 'LAST_CONTACT'))
        if (c.es_principal) return req.fulfill(falla(422, 'CONTACT_PRINCIPAL_INVALID'))
        a.contactos = a.contactos.filter((x) => x !== c)
        return req.fulfill({ status: 204 })
      }
      if (metodo === 'PATCH') {
        if (extra(cuerpo, ['nombres', 'apellidos', 'parentesco', 'telefono']).length || (cuerpo.telefono !== undefined && !TELEFONO_VALIDO.test(String(cuerpo.telefono)))) return req.fulfill(falla(422, 'INVALID_INPUT'))
        Object.assign(c, cuerpo)
        return ok(c)
      }
    }

    /* ── Indicaciones (rutas de la cuenta) ── */
    const rutaIndicacion = sub.match(/^\/indicaciones\/([^/]+)(?:\/(estado|evidencias))?$/)
    if (rutaIndicacion) {
      if (rutaIndicacion[2] === 'evidencias') return ok([])
      const indicacion = adultos.flatMap((a) => a.indicaciones).find((i) => i.indicacion_medica_id === rutaIndicacion[1])
      if (!indicacion) return req.fulfill(falla(404, 'NOT_FOUND'))
      if (rutaIndicacion[2] === 'estado') {
        const destino = String(cuerpo.estado)
        // activa ⇄ suspendida; activa | suspendida → finalizada; finalizada es terminal (D10).
        if (extra(cuerpo, ['estado']).length || !['activa', 'suspendida', 'finalizada'].includes(destino)) return req.fulfill(falla(422, 'INVALID_INPUT'))
        if (indicacion.estado === 'finalizada' && destino !== 'finalizada') return req.fulfill(falla(409, 'INVALID_STATE'))
        indicacion.estado = destino as Indicacion['estado']
        return ok(indicacion)
      }
    }

    /* ── Expediente ── */
    const rutaAdulto = sub.match(/^\/envejecientes\/([^/]+)(?:\/(.+))?$/)
    if (rutaAdulto) {
      const adulto = buscar(rutaAdulto[1]!)
      const resto = rutaAdulto[2]
      if (!adulto) return req.fulfill(falla(404, 'NOT_FOUND'))
      if (!resto && metodo === 'GET') return ok(perfil(adulto))
      if (resto === 'contactos' && metodo === 'POST') {
        if (extra(cuerpo, ['nombres', 'apellidos', 'parentesco', 'telefono', 'es_principal']).length || !TELEFONO_VALIDO.test(String(cuerpo.telefono))
          || ['nombres', 'apellidos', 'parentesco'].some((k) => typeof cuerpo[k] !== 'string' || !String(cuerpo[k]).trim())) return req.fulfill(falla(422, 'INVALID_INPUT'))
        if (adulto.contactos.length >= 5) return req.fulfill(falla(409, 'CONTACT_LIMIT_REACHED'))
        const nuevo = contacto(adulto.envejeciente_id, String(cuerpo.nombres), String(cuerpo.apellidos), String(cuerpo.parentesco), String(cuerpo.telefono), adulto.contactos.length === 0)
        adulto.contactos.push(nuevo)
        return ok(nuevo, 201)
      }
      if (resto === 'estado' && metodo === 'POST') {
        const destino = String(cuerpo.estado)
        const motivo = typeof cuerpo.motivo === 'string' ? cuerpo.motivo : null
        if (extra(cuerpo, ['estado', 'motivo']).length || !['activo', 'inactivo', 'fallecido'].includes(destino)) return req.fulfill(falla(422, 'INVALID_INPUT'))
        if (destino === adulto.estado || adulto.estado === 'fallecido') return req.fulfill(falla(409, 'INVALID_STATE'))
        if (destino === 'inactivo' && (!motivo || motivo.length < 3)) return req.fulfill(falla(422, 'INVALID_INPUT'))
        adulto.estado = destino as Adulto['estado']
        adulto.motivo_estado = motivo
        return ok({ envejeciente_id: adulto.envejeciente_id, estado: destino, motivo_estado: motivo, fecha_estado: ahora(), tareas_canceladas: 0, alertas_resueltas: 0, visitas_canceladas: 0 })
      }
      if (resto === 'consentimiento/retirar' && metodo === 'POST') {
        if (extra(cuerpo, ['motivo']).length) return req.fulfill(falla(422, 'INVALID_INPUT'))
        retirados.push({ envejeciente_id: adulto.envejeciente_id, nombre: `${adulto.nombres} ${adulto.apellidos}`, fecha: ahora(), motivo: (cuerpo.motivo as string) ?? null, actor: 'Laura Díaz' })
        adultos.splice(adultos.indexOf(adulto), 1)
        return req.fulfill({ status: 204 })
      }
      if (resto === 'riesgo' && metodo === 'GET') return ok(riesgo(adulto))
      if (resto === 'evaluaciones' && metodo === 'POST') {
        const respuestas = (cuerpo.respuestas ?? {}) as Record<string, unknown>
        const claves = [...Object.keys(PUNTOS_SI_NO), ...Object.keys(PUNTOS_OPCION)]
        if (extra(cuerpo, ['respuestas']).length || Object.keys(respuestas).some((k) => !claves.includes(k))) return req.fulfill(falla(422, 'INVALID_INPUT'))
        if (claves.some((k) => respuestas[k] === undefined || respuestas[k] === null || respuestas[k] === '')) return req.fulfill(falla(422, 'EVALUATION_INCOMPLETE'))
        let puntaje = 0
        for (const [k, [si, no]] of Object.entries(PUNTOS_SI_NO)) {
          if (typeof respuestas[k] !== 'boolean') return req.fulfill(falla(422, 'INVALID_INPUT'))
          puntaje += respuestas[k] ? si : no
        }
        for (const [k, tabla] of Object.entries(PUNTOS_OPCION)) {
          if (!(String(respuestas[k]) in tabla)) return req.fulfill(falla(422, 'INVALID_INPUT'))
          puntaje += tabla[String(respuestas[k])]!
        }
        const nivel = puntaje >= 55 ? 'alto' : puntaje >= 30 ? 'medio' : 'bajo'
        // La evaluación crea el factor «Evaluación de riesgo» activo; el anterior del mismo tipo pasa a «reemplazado».
        adulto.factores.filter((f) => f.es_evaluacion && f.estado === 'activo').forEach((f) => { f.estado = 'reemplazado' })
        const factor: Factor = { envejeciente_riesgo_id: siguienteFactor++, riesgo_id: 1, riesgo: 'Evaluación de riesgo', es_evaluacion: true, nivel, estado: 'activo', motivo: `Evaluación de ${puntaje} puntos`, observacion: null, fecha_riesgo: ahora() }
        adulto.factores.push(factor)
        const evaluacion: Evaluacion = { evaluacion_riesgo_id: siguienteEvaluacion++, puntaje, nivel, version_cuestionario: 'v1', fecha: ahora(), factor_id: factor.envejeciente_riesgo_id }
        adulto.evaluaciones.push(evaluacion)
        return ok({ ...evaluacion, envejeciente_id: adulto.envejeciente_id, factor, nivel_vigente: nivelVigente(adulto) }, 201)
      }
      if (resto === 'riesgos' && metodo === 'POST') {
        const nombres: Record<number, string> = { 2: 'Riesgo de caídas', 3: 'Aislamiento social' }
        if (extra(cuerpo, ['riesgo_id', 'nivel', 'motivo', 'observacion']).length || !nombres[Number(cuerpo.riesgo_id)] || !NIVEL[String(cuerpo.nivel)]
          || String(cuerpo.motivo ?? '').length < 5) return req.fulfill(falla(422, 'INVALID_INPUT'))
        adulto.factores.filter((f) => f.riesgo_id === cuerpo.riesgo_id && f.estado === 'activo').forEach((f) => { f.estado = 'reemplazado' })
        const factor: Factor = { envejeciente_riesgo_id: siguienteFactor++, riesgo_id: Number(cuerpo.riesgo_id), riesgo: nombres[Number(cuerpo.riesgo_id)]!, es_evaluacion: false,
          nivel: cuerpo.nivel as Factor['nivel'], estado: 'activo', motivo: String(cuerpo.motivo), observacion: (cuerpo.observacion as string) ?? null, fecha_riesgo: ahora() }
        adulto.factores.push(factor)
        return ok({ factor, nivel_vigente: nivelVigente(adulto) }, 201)
      }
      if (resto === 'indicaciones' && metodo === 'GET') {
        const estado = filtro('estado')
        return req.fulfill({ json: pagina(adulto.indicaciones.filter((i) => !estado || i.estado === estado).reverse(), url.searchParams) })
      }
      if (resto === 'indicaciones' && metodo === 'POST') {
        const tipos: Record<number, string> = { 1: 'Medicamento', 2: 'Dieta', 3: 'Cuidado' }
        const titulo = String(cuerpo.titulo ?? '')
        if (extra(cuerpo, ['tipo_indicacion_id', 'titulo', 'descripcion', 'frecuencia_horario', 'fecha_inicio', 'fecha_fin']).length || !tipos[Number(cuerpo.tipo_indicacion_id)]
          || titulo.length < 3 || titulo.length > 80 || !/^\d{4}-\d{2}-\d{2}$/.test(String(cuerpo.fecha_inicio))) return req.fulfill(falla(422, 'INVALID_INPUT'))
        const nueva: Indicacion = {
          indicacion_medica_id: uuid(siguienteIndicacion++), envejeciente_id: adulto.envejeciente_id, tipo_indicacion_id: Number(cuerpo.tipo_indicacion_id), tipo: tipos[Number(cuerpo.tipo_indicacion_id)]!,
          titulo, descripcion: (cuerpo.descripcion as string | null) ?? null, frecuencia_horario: (cuerpo.frecuencia_horario as string | null) ?? null,
          fecha_inicio: String(cuerpo.fecha_inicio), fecha_fin: (cuerpo.fecha_fin as string | null) ?? null, estado: 'activa',
        }
        adulto.indicaciones.push(nueva)
        return ok(nueva, 201)
      }
      if (resto === 'asignaciones') return ok({ cuidadores: [], voluntarios: [], familiares: [] })
      if (resto === 'historial') return req.fulfill({ json: pagina([], url.searchParams) })
      if (resto === 'informe-medico') {
        const informe = informeDe([]) as Json & { identificacion: Json }
        informe.identificacion = { ...informe.identificacion, envejeciente_id: adulto.envejeciente_id, nombres: opciones.informeNombres ?? adulto.nombres,
          apellidos: opciones.informeApellidos ?? adulto.apellidos, cedula: adulto.cedula }
        return ok(informe)
      }
    }

    // Visitas, necesidades, alertas, avisos… sin datos: las pantallas que los muestran no son parte de estos casos.
    if (metodo === 'GET' && /^\/(visitas|necesidades|alertas|casos-prioritarios|notificaciones-alerta|solicitudes-visita|tareas)$/.test(sub)) return req.fulfill({ json: pagina([], url.searchParams) })
    return req.fallback()
  })

  return {
    llamadas,
    /** Llamadas recibidas con un método y una ruta (sin el prefijo de la cuenta). */
    de: (metodo: string, patron: RegExp) => llamadas.filter((l) => l.metodo === metodo && patron.test(l.ruta)),
    adultos,
    retirados,
  }
}

/* ───────────── Acciones de pantalla ───────────── */
async function entrarEnAdultos(page: Page, cuenta: CuentaSim, adultos: Adulto[], opciones: OpcionesApi = {}) {
  const sim = await simular(page, { cuentas: [cuenta] })
  const api = await montarApi(page, cuenta, adultos, opciones)
  await iniciarSesion(page, sim.correo)
  await page.goto(`${ruta}/envejecientes`)
  await expect(page.getByRole('heading', { level: 2, name: 'Adultos mayores' })).toBeVisible()
  return api
}

const abrirAdulto = async (page: Page, nombre: string) => {
  await page.getByRole('list', { name: 'Adultos mayores' }).getByRole('button', { name: new RegExp(nombre) }).click()
  await expect(page.getByRole('heading', { level: 2, name: nombre })).toBeVisible()
}
const masAcciones = async (page: Page, accion: string) => {
  await page.getByRole('button', { name: 'Más acciones' }).click()
  await page.getByRole('dialog', { name: 'Más acciones' }).getByRole('button', { name: accion, exact: true }).click()
}
const volver = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Volver' }).click()
const sinDesborde = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
const evidencia = async (page: Page, id: string) => {
  if (process.env.CUIDARED_EVIDENCIAS) await page.screenshot({ path: `docs/pruebas/revision-2026-12-11/casos-de-uso/evidencias/${id}.png`, fullPage: true })
}

/* ═════════════════════════════ CU-N07 ═════════════════════════════ */
test('CU-N07 · Coordinador registra un adulto mayor completo con el asistente de 3 pasos y abre su expediente', async ({ page }) => {
  const cuenta = cuentaDe('Fundación Esperanza', 'organizacion', 'coordinador', COORDINADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(1, 'Juana', 'Prueba')])
  await expect(page.getByText('1 expediente', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Registrar adulto mayor' }).click()
  // Paso 1 · Identificación (la cédula se escribe con guiones y viaja sin ellos).
  await expect(page.getByText('Paso 1 de 3 · Identificación')).toBeVisible()
  await page.getByLabel(/^Nombres/).fill('Rosa María')
  await page.getByLabel(/^Apellidos/).fill('Peña Díaz')
  // O22: el campo no admite más de 11 dígitos (ni escribiendo ni pegando); los guiones se agregan solos.
  const cedulaAdulto = page.getByLabel(/^Cédula del adulto/)
  await cedulaAdulto.pressSequentially('0011234567890123')
  await expect(cedulaAdulto).toHaveValue('001-1234567-8')
  await cedulaAdulto.fill('')
  await cedulaAdulto.pressSequentially('001-1234567-8-99')
  await expect(cedulaAdulto).toHaveValue('001-1234567-8')
  await page.getByLabel(/^Cédula del adulto/).fill('001-1234567-8')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1950-03-15')
  await page.getByRole('radio', { name: 'Femenino' }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  // Paso 2 · Ubicación y cuidado.
  await expect(page.getByText('Paso 2 de 3 · Ubicación y cuidado')).toBeVisible()
  await page.getByLabel(/^Provincia/).selectOption('01')
  await page.getByLabel(/^Municipio/).selectOption('0101')
  await page.getByLabel(/^Sector o zona/).fill('Centro')
  await page.getByLabel(/^Dirección/).fill('Calle 1 #2')
  await page.getByLabel(/^Teléfono del adulto/).fill('809 555 0100')
  await page.getByRole('radio', { name: 'Necesita ayuda parcial' }).check()
  // Las condiciones son casillas con el input oculto: se marcan pulsando su etiqueta.
  await page.getByRole('checkbox', { name: 'Enfermedad crónica', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Movilidad reducida', exact: true }).check()
  await expect(page.getByRole('checkbox', { name: 'Enfermedad crónica' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Movilidad reducida' })).toBeChecked()
  await page.getByLabel(/^Notas sobre la condición/).fill('Usa bastón')
  await page.getByRole('button', { name: 'Continuar' }).click()
  // Paso 3 · Contacto principal y consentimiento (otorgado por su representante).
  await expect(page.getByText('Paso 3 de 3 · Contacto y consentimiento')).toBeVisible()
  await page.getByLabel(/^Nombres del contacto/).fill('Luis')
  await page.getByLabel(/^Apellidos del contacto/).fill('Peña')
  await page.getByRole('combobox', { name: /^Parentesco/ }).selectOption('Hijo/a')
  await page.getByLabel(/^Teléfono del contacto/).fill('829-555-0101')
  await page.getByRole('radio', { name: 'Su representante' }).check()
  await page.getByLabel(/^Nombre del representante/).fill('Luis Peña')
  await page.getByLabel(/Confirmo que se otorgó el consentimiento/).check()
  await page.getByRole('button', { name: 'Registrar adulto mayor', exact: true }).click()

  // Un solo POST, con todos los datos del asistente y los teléfonos y la cédula normalizados.
  await expect.poll(() => api.de('POST', /^\/envejecientes$/).length).toBe(1)
  const alta = api.de('POST', /^\/envejecientes$/)[0]!.cuerpo as Json & { condiciones: string[] }
  expect({ ...alta, condiciones: [...alta.condiciones].sort() }).toEqual({
    nombres: 'Rosa María', apellidos: 'Peña Díaz', cedula: '00112345678', fecha_nacimiento: '1950-03-15', sexo: 'F', telefono: '8095550100',
    municipio_cod: '0101', zona: 'Centro', direccion: 'Calle 1 #2', autonomia: 'parcial', condiciones: ['cronica', 'movilidad'], nota_condicion: 'Usa bastón',
    consentimiento: { otorgado: true, otorgado_por: 'representante', representante: 'Luis Peña' },
    contactos: [{ nombres: 'Luis', apellidos: 'Peña', parentesco: 'Hijo/a', telefono: '8295550101', es_principal: true }],
  })

  // La app abre el expediente recién creado y muestra lo que se envió.
  await expect(page.getByRole('heading', { level: 2, name: 'Rosa María Peña Díaz' })).toBeVisible()
  await volver(page)
  await expect(page.getByText('2 expedientes', { exact: true })).toBeVisible()
  await abrirAdulto(page, 'Rosa María Peña Díaz')

  const resumen = page.getByRole('region', { name: 'Resumen del adulto mayor' })
  await expect(resumen).toContainText('Centro, Santo Domingo de Guzmán')
  await expect(resumen).toContainText('Activo')
  await expect(resumen).toContainText('Sin evaluación vigente')
  const datos = page.getByRole('region', { name: 'Datos personales' })
  await expect(datos).toContainText('001-1234567-8')
  await expect(datos).toContainText('15/03/1950 · Femenino')
  await expect(datos).toContainText('8095550100')
  await expect(datos).toContainText('Centro · Santo Domingo de Guzmán · Calle 1 #2')
  await expect(datos).toContainText('Otorgado por su representante: Luis Peña')
  const emergencia = page.getByRole('region', { name: 'Contacto de emergencia' })
  await expect(emergencia).toContainText('Luis Peña · Hijo/a')
  await expect(emergencia.getByRole('link', { name: 'Llamar a Luis Peña' })).toHaveAttribute('href', 'tel:8295550101')
  await expect(page.getByRole('region', { name: 'Cuidado' })).toContainText('Necesita ayuda parcial · Enfermedad crónica · Movilidad reducida · Usa bastón')
  await sinDesborde(page)
  await evidencia(page, 'CU-N07')
})

/* ═════════════════════════════ CU-N08 ═════════════════════════════ */
test('CU-N08 · Agregar un contacto de emergencia con teléfono escrito con espacios y verlo normalizado en el expediente', async ({ page }) => {
  const cuenta = cuentaDe('Familia Rodríguez', 'familia', 'coordinador', COORDINADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(2, 'Carmen', 'Rodríguez')])
  await abrirAdulto(page, 'Carmen Rodríguez')
  await expect(page.getByRole('region', { name: 'Contacto de emergencia' })).toContainText('Elena Rodríguez · Hijo/a')

  await masAcciones(page, 'Contactos')
  const lista = page.getByRole('region', { name: 'Contactos de emergencia' })
  await expect(lista.getByRole('button', { name: /Editar contacto/ })).toHaveCount(1)
  await lista.getByRole('button', { name: 'Añadir contacto' }).click()
  await page.getByLabel(/^Nombres del contacto/).fill('Mateo')
  await page.getByLabel(/^Apellidos del contacto/).fill('Rodríguez')
  await page.getByRole('combobox', { name: /^Parentesco/ }).selectOption('Nieto/a')
  await page.getByLabel(/^Teléfono del contacto/).fill('829 555 0177')
  await page.getByRole('button', { name: 'Guardar contacto' }).click()

  // El cuerpo llega con el teléfono sin espacios y sin marcar principal (el primero sigue siéndolo).
  await expect.poll(() => api.de('POST', /^\/envejecientes\/[^/]+\/contactos$/).length).toBe(1)
  expect(api.de('POST', /\/contactos$/)[0]!.cuerpo).toEqual({ nombres: 'Mateo', apellidos: 'Rodríguez', parentesco: 'Nieto/a', telefono: '8295550177' })
  const nuevo = lista.getByRole('button', { name: 'Editar contacto Mateo Rodríguez' })
  await expect(nuevo).toContainText('Nieto/a · 8295550177')
  await expect(lista.getByRole('link', { name: 'Llamar a Mateo Rodríguez' })).toHaveAttribute('href', 'tel:8295550177')
  await expect(lista.getByRole('button', { name: /Editar contacto/ })).toHaveCount(2)

  // Se designa al nuevo contacto como principal y el Resumen del expediente lo muestra con el número normalizado.
  await nuevo.click()
  await page.getByRole('button', { name: 'Hacer principal' }).click()
  await page.getByRole('button', { name: 'Confirmar contacto principal' }).click()
  await expect.poll(() => api.de('POST', /\/contactos\/\d+\/principal$/).length).toBe(1)
  await expect(lista.getByRole('button', { name: /Editar contacto/ }).first()).toContainText('Mateo Rodríguez')
  await volver(page)
  const emergencia = page.getByRole('region', { name: 'Contacto de emergencia' })
  await expect(emergencia).toContainText('Mateo Rodríguez · Nieto/a')
  await expect(emergencia).toContainText('8295550177')
  await expect(emergencia.getByRole('link', { name: 'Llamar a Mateo Rodríguez' })).toHaveAttribute('href', 'tel:8295550177')
  await sinDesborde(page)
  await evidencia(page, 'CU-N08')
})

/* ═════════════════════════════ CU-N09 ═════════════════════════════ */
test('CU-N09 · Registrar una evaluación de riesgo con factores y ver el nivel de riesgo actualizado en el perfil', async ({ page }) => {
  const cuenta = cuentaDe('Fundación Esperanza', 'organizacion', 'coordinador', COORDINADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(3, 'Pedro', 'Ramos', { sexo: 'M' })])
  await abrirAdulto(page, 'Pedro Ramos')
  const resumen = page.getByRole('region', { name: 'Resumen del adulto mayor' })
  await expect(resumen).toContainText('Sin evaluación vigente')

  // Evaluación de 100 puntos en tres secciones: todo en «sí» salvo lo que se cambia a propósito.
  await masAcciones(page, 'Evaluar riesgo')
  await expect(page.getByText('Sección 1 de 3 · Situación Socioeconómica')).toBeVisible()
  await page.getByRole('switch', { name: '¿Cuenta con ingresos fijos?' }).click()
  await page.getByLabel(/^Tipo de vivienda/).selectOption('propia')
  await page.getByRole('switch', { name: '¿Vive solo/a?' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('Sección 2 de 3 · Condición de Salud')).toBeVisible()
  await page.getByRole('switch', { name: '¿Tiene alguna condición médica crónica?' }).click()
  await page.getByLabel(/^Nivel de movilidad/).selectOption('apoyo')
  await page.getByRole('switch', { name: '¿Requiere medicamentos permanentes?' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('Sección 3 de 3 · Red de Apoyo')).toBeVisible()
  await page.getByRole('switch', { name: /familiares cercanos/ }).click()
  await page.getByLabel(/^Frecuencia de contacto familiar/).selectOption('semanal')
  await page.getByRole('switch', { name: '¿Cuenta con cuidador asignado?' }).click()
  await page.getByRole('button', { name: 'Guardar evaluación' }).click()

  // Cuestionario v1: el servidor calcula el puntaje (10 + 29 + 3 = 42 → medio); el cliente solo envía respuestas en snake_case.
  await expect.poll(() => api.de('POST', /\/evaluaciones$/).length).toBe(1)
  expect(api.de('POST', /\/evaluaciones$/)[0]!.cuerpo).toEqual({ respuestas: {
    ingresos_fijos: true, vivienda: 'propia', vive_solo: true, cronica: true, movilidad: 'apoyo', medicamentos: true,
    familiares: true, frecuencia: 'semanal', cuidador: true,
  } })
  await expect(resumen).toContainText('Riesgo medio')
  await expect(page.getByRole('region', { name: 'Riesgo social' })).toContainText('42 de 100 puntos en la última evaluación')

  // Factor de riesgo «Riesgo de caídas» en nivel alto: el nivel del adulto es el máximo de los factores vigentes.
  await page.getByRole('button', { name: 'Registrar factor de riesgo' }).click()
  await page.getByRole('radio', { name: 'Riesgo de caídas' }).check()
  await page.getByRole('radio', { name: 'Alto', exact: true }).check()
  await page.getByLabel(/^Motivo/).fill('Se cayó dos veces este mes en el baño.')
  await page.getByRole('button', { name: 'Registrar factor', exact: true }).click()
  await expect.poll(() => api.de('POST', /\/riesgos$/).length).toBe(1)
  expect(api.de('POST', /\/riesgos$/)[0]!.cuerpo).toEqual({ riesgo_id: 2, nivel: 'alto', motivo: 'Se cayó dos veces este mes en el baño.' })

  await expect(resumen).toContainText('Riesgo alto')
  const panel = page.getByRole('region', { name: 'Riesgo social' })
  await expect(panel).toContainText('Nivel de riesgo vigente')
  await expect(panel.getByRole('region', { name: 'Factores de riesgo activos' })).toContainText('Riesgo de caídas')
  await expect(panel.getByRole('region', { name: 'Factores de riesgo activos' })).toContainText('Evaluación de riesgo')
  await expect(panel.getByRole('region', { name: 'Factores de riesgo activos' })).toContainText('Se cayó dos veces este mes en el baño.')
  await sinDesborde(page)
  await evidencia(page, 'CU-N09')
})

/* ═════════════════════════════ CU-N10 ═════════════════════════════ */
test('CU-N10 · Crear indicaciones médicas y luego suspender una y finalizar otra; el estado cambia en su pestaña', async ({ page }) => {
  const cuenta = cuentaDe('Fundación Esperanza', 'organizacion', 'cuidador', CUIDADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(4, 'Juana', 'Pérez Díaz')])
  await abrirAdulto(page, 'Juana Pérez Díaz')
  await expect(page.getByRole('region', { name: 'Cuidado' })).toContainText('Sin indicaciones activas')

  await masAcciones(page, 'Indicaciones')
  const pantalla = page.getByRole('region', { name: 'Indicaciones médicas' })
  const estados = page.getByRole('group', { name: 'Estado de la indicación' })
  await expect(page.getByText('Sin indicaciones', { exact: true })).toBeVisible()

  const registrar = async (tipo: string, titulo: string, descripcion: string, frecuencia: string) => {
    await pantalla.getByRole('button', { name: 'Registrar indicación' }).click()
    await page.getByRole('radio', { name: tipo, exact: true }).check()
    await page.getByLabel(/^Título/).fill(titulo)
    await page.getByLabel(/^Descripción/).fill(descripcion)
    await page.getByLabel(/^Frecuencia u horario/).fill(frecuencia)
    await page.getByRole('button', { name: 'Registrar indicación', exact: true }).click()
    await expect(pantalla.getByRole('article', { name: titulo })).toBeVisible()
  }
  await registrar('Medicamento', 'Losartán 50 mg', 'Una tableta con el desayuno.', 'Diaria, 8:00')
  await registrar('Dieta', 'Dieta baja en sodio', 'Evitar embutidos y enlatados.', 'En todas las comidas')
  const creadas = api.de('POST', /\/indicaciones$/)
  expect(creadas).toHaveLength(2)
  expect(creadas[0]!.cuerpo).toEqual({ tipo_indicacion_id: 1, titulo: 'Losartán 50 mg', descripcion: 'Una tableta con el desayuno.', frecuencia_horario: 'Diaria, 8:00',
    fecha_inicio: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), fecha_fin: null })
  const losartan = pantalla.getByRole('article', { name: 'Losartán 50 mg' })
  const dieta = pantalla.getByRole('article', { name: 'Dieta baja en sodio' })
  await expect(losartan).toContainText('Activa')
  await expect(dieta).toContainText('Activa')

  // Suspender Losartán: sale de «Activas» y aparece en «Suspendidas».
  await losartan.getByRole('button', { name: 'Suspender' }).click()
  await expect(page.getByText('La indicación quedará suspendida hasta que se reactive.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar cambio' }).click()
  await expect.poll(() => api.de('POST', /\/indicaciones\/[^/]+\/estado$/).length).toBe(1)
  expect(api.de('POST', /\/estado$/)[0]!.cuerpo).toEqual({ estado: 'suspendida' })
  await expect(pantalla.getByRole('article', { name: 'Losartán 50 mg' })).toHaveCount(0)
  await expect(dieta).toBeVisible()
  await estados.getByRole('button', { name: 'Suspendidas' }).click()
  await expect(pantalla.getByRole('article', { name: 'Losartán 50 mg' })).toContainText('Suspendida')
  await expect(pantalla.getByRole('article', { name: 'Dieta baja en sodio' })).toHaveCount(0)

  // Finalizar la dieta: queda en «Finalizadas» y ya no admite acciones.
  await estados.getByRole('button', { name: 'Activas' }).click()
  await pantalla.getByRole('article', { name: 'Dieta baja en sodio' }).getByRole('button', { name: 'Finalizar' }).click()
  await expect(page.getByText('Una vez finalizada, la indicación quedará en el historial.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar cambio' }).click()
  await expect.poll(() => api.de('POST', /\/indicaciones\/[^/]+\/estado$/).length).toBe(2)
  expect(api.de('POST', /\/estado$/)[1]!.cuerpo).toEqual({ estado: 'finalizada' })
  await expect(page.getByText('Sin indicaciones', { exact: true })).toBeVisible()
  await estados.getByRole('button', { name: 'Finalizadas' }).click()
  const finalizada = pantalla.getByRole('article', { name: 'Dieta baja en sodio' })
  await expect(finalizada).toContainText('Finalizada')
  await expect(finalizada.getByRole('button', { name: 'Suspender' })).toHaveCount(0)
  await expect(finalizada.getByRole('button', { name: 'Finalizar' })).toHaveCount(0)
  await expect(finalizada.getByRole('button', { name: 'Editar indicación' })).toHaveCount(0)
  await estados.getByRole('button', { name: 'Todas' }).click()
  await expect(pantalla.getByRole('article')).toHaveCount(2)
  await sinDesborde(page)
  await evidencia(page, 'CU-N10')
})

/* ═════════════════════════════ CU-N11 ═════════════════════════════ */
test('CU-N11 · Generar y descargar el informe médico en PDF de un adulto con un nombre muy largo', async ({ page }) => {
  test.setTimeout(90_000)
  const nombres = 'María de los Ángeles Altagracia del Carmen Concepción'
  const apellidos = 'Fernández de la Cruz y Rodríguez-Altagracia de los Santos Ruizdelacruzvalderramaaltagraciaespinal'
  const nombreCompleto = `${nombres} ${apellidos}`
  const cuenta = cuentaDe('Familia Fernández de la Cruz', 'familia', 'coordinador', COORDINADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(5, nombres, apellidos)])
  await abrirAdulto(page, nombreCompleto)
  await sinDesborde(page)

  await masAcciones(page, 'Informe PDF')
  // Hasta que se pide, el informe no se consulta (cada consulta queda auditada).
  expect(api.de('GET', /informe-medico$/)).toHaveLength(0)
  await page.getByRole('button', { name: 'Generar informe médico' }).click()
  const informe = page.getByLabel('Informe médico generado')
  await expect(informe.getByRole('heading', { level: 3, name: `Informe médico de ${nombreCompleto}` })).toBeVisible()
  await expect(informe.getByRole('region', { name: '1. Datos de identificación' })).toContainText('Ruizdelacruzvalderramaaltagraciaespinal')
  await sinDesborde(page)

  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Descargar informe en PDF' }).click()])
  expect(descarga.suggestedFilename()).toBe(`informe-medico-fernandez-de-la-cruz-y-rodriguez-altagracia-de-los-santos-ruizdelacruzvalderramaaltagraciaespinal-maria-de-los-angeles-altagracia-del-carmen-concepcion-${hoyRD()}.pdf`)
  const archivo = (await descarga.path())!
  const bytes = readFileSync(archivo)
  expect(statSync(archivo).size).toBeGreaterThan(3000)
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  expect(bytes.subarray(-1024).toString('latin1')).toContain('%%EOF')
  // El PDF lleva el nombre largo completo: en la cabecera del documento (jsPDF no comprime el texto) y sin cortarse.
  const texto = bytes.toString('latin1')
  expect(texto).toContain('Ruizdelacruzvalderramaaltagraciaespinal')
  expect(texto).toContain('Altagracia del Carmen')
  expect(api.de('GET', /informe-medico$/)).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Descargar informe en PDF' })).toBeEnabled()
  await sinDesborde(page)
  await evidencia(page, 'CU-N11')
})

/* ═════════════════════════════ CU-N12 ═════════════════════════════ */
test('CU-N12 · Dar de baja un adulto (inactivar y retirar su consentimiento) y comprobar que deja de aparecer entre los activos', async ({ page }) => {
  const cuenta = cuentaDe('Fundación Esperanza', 'organizacion', 'administrador', ADMINISTRADOR)
  const api = await entrarEnAdultos(page, cuenta, [semilla(6, 'Ana', 'Beltré'), semilla(7, 'Pedro', 'Ramos', { sexo: 'M' }), semilla(8, 'Carmen', 'Santana')])
  const estado = page.getByRole('group', { name: 'Estado del expediente' })
  const filas = page.getByRole('list', { name: 'Adultos mayores' })
  await estado.getByRole('button', { name: 'Activos', exact: true }).click()
  await expect(filas.getByRole('listitem')).toHaveCount(3)

  // 1) Inactivar a Pedro Ramos con un motivo.
  await abrirAdulto(page, 'Pedro Ramos')
  await masAcciones(page, 'Cambiar estado')
  await page.getByRole('radio', { name: 'Inactivar perfil' }).check()
  await expect(page.getByText('Se cerrarán las tareas, alertas y visitas pendientes que correspondan.')).toBeVisible()
  await page.getByLabel(/^Motivo/).fill('Se mudó con un familiar a Santiago.')
  await page.getByRole('button', { name: 'Confirmar cambio' }).click()
  await expect.poll(() => api.de('POST', /\/estado$/).length).toBe(1)
  expect(api.de('POST', /\/estado$/)[0]!.cuerpo).toEqual({ estado: 'inactivo', motivo: 'Se mudó con un familiar a Santiago.' })
  await expect(page.getByRole('region', { name: 'Resumen del adulto mayor' })).toContainText('Inactivo')
  await volver(page)
  await expect(estado.getByRole('button', { name: 'Activos', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(filas.getByRole('listitem')).toHaveCount(2)
  await expect(filas).not.toContainText('Pedro Ramos')
  await estado.getByRole('button', { name: 'Inactivos', exact: true }).click()
  await expect(filas.getByRole('listitem')).toHaveCount(1)
  await expect(filas).toContainText('Pedro Ramos')

  // 2) Retirar el consentimiento de Carmen Santana: el expediente se bloquea y queda solo la constancia.
  await estado.getByRole('button', { name: 'Activos', exact: true }).click()
  await abrirAdulto(page, 'Carmen Santana')
  await masAcciones(page, 'Registrar retiro del consentimiento')
  await expect(page.getByText('El expediente de Carmen Santana quedará bloqueado.')).toBeVisible()
  await page.getByLabel(/^Motivo del retiro/).fill('La familia decidió cambiar de organización.')
  await page.getByRole('button', { name: 'Confirmar retiro' }).click()
  await expect.poll(() => api.de('POST', /\/consentimiento\/retirar$/).length).toBe(1)
  expect(api.de('POST', /\/consentimiento\/retirar$/)[0]!.cuerpo).toEqual({ motivo: 'La familia decidió cambiar de organización.' })
  await expect(page.getByRole('heading', { level: 2, name: 'Adultos mayores' })).toBeVisible()
  await page.getByRole('button', { name: 'Ver retiros de consentimiento' }).click()
  const retiros = page.getByRole('region', { name: 'Retiros de consentimiento' })
  await expect(retiros).toContainText('Carmen Santana')
  await expect(retiros).toContainText('La familia decidió cambiar de organización.')
  await volver(page)

  // Estado final: en «Activos» solo queda Ana; Carmen no está ni siquiera en «Todos».
  await estado.getByRole('button', { name: 'Activos', exact: true }).click()
  await expect(filas.getByRole('listitem')).toHaveCount(1)
  await expect(filas).toContainText('Ana Beltré')
  await expect(filas).not.toContainText('Pedro Ramos')
  await expect(filas).not.toContainText('Carmen Santana')
  await expect(page.getByText('1 expediente', { exact: true })).toBeVisible()
  await estado.getByRole('button', { name: 'Todos', exact: true }).click()
  await expect(filas.getByRole('listitem')).toHaveCount(2)
  await expect(filas).not.toContainText('Carmen Santana')
  await estado.getByRole('button', { name: 'Activos', exact: true }).click()
  await expect(filas.getByRole('listitem')).toHaveCount(1)
  await sinDesborde(page)
  await evidencia(page, 'CU-N12')
})
