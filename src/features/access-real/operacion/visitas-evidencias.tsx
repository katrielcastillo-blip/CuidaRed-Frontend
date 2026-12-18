import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Evidencias privadas de visitas y tareas conectadas · RF-02, RF-16, RS-013.
 * © 2026 Equipo CuidaRed – INTEC.
 */
import { Badge,Button,Icono,TextareaField,type Tone } from '@/components/ui'
import { useId,useState } from 'react'
import { api,getClient } from '../client'
import { campo,Estado,Formulario,useConexionReal,useDatos } from './controles'

const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MAX_BYTES = 5 * 1024 * 1024
const LADO_MAXIMO = 1600
const CALIDAD_JPEG = 0.8

/**
 * Las fotos del teléfono suelen pasar de 5 MB (o llegar en un formato que la API no admite, como HEIC). Si el navegador
 * puede decodificarlas, se reducen a 1600 px por lado y se vuelven a codificar en JPEG antes de subirlas. Un archivo
 * permitido y dentro del límite se envía tal cual; lo que no se puede leer vuelve sin cambios y lo frena la validación.
 */
async function prepararArchivo(archivo: File): Promise<File> {
  if ((TIPOS.includes(archivo.type) && archivo.size <= MAX_BYTES) || !archivo.type.startsWith('image/')
    || typeof createImageBitmap !== 'function') return archivo
  let imagen: ImageBitmap
  try {
    imagen = await createImageBitmap(archivo)
  } catch {
    return archivo
  }
  try {
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height))
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.max(1, Math.round(imagen.width * escala))
    lienzo.height = Math.max(1, Math.round(imagen.height * escala))
    const contexto = lienzo.getContext('2d')
    if (!contexto) return archivo
    // JPEG no tiene transparencia: el fondo blanco evita que un PNG transparente salga negro.
    contexto.fillStyle = '#ffffff'
    contexto.fillRect(0, 0, lienzo.width, lienzo.height)
    contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
    const reducida = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/jpeg', CALIDAD_JPEG))
    if (!reducida) return archivo
    const nombre = `${(archivo.name.replace(/\.[^.]*$/, '') || 'foto').slice(0, 140)}.jpg`
    return new File([reducida], nombre, { type: 'image/jpeg', lastModified: archivo.lastModified })
  } finally {
    imagen.close()
  }
}

const ESTADOS: Record<string, { texto: string; tono: Tone }> = {
  pendiente: { texto: 'Por validar', tono: 'warning' },
  validada: { texto: 'Validada', tono: 'success' },
  rechazada: { texto: 'Rechazada', tono: 'danger' },
}

interface Evidencia {
  evidencia_id: string
  nombre_archivo: string | null
  estado_validacion?: string
  motivo_rechazo?: string | null
  observacion?: string | null
  es_historica?: boolean
  url_descarga: string | null
}

export function Evidencias({ ruta, token, puedeAdjuntar, tarea = false, validar, revision, refrescar, enVisita }: {
  ruta: string
  token: string
  puedeAdjuntar: boolean
  tarea?: boolean
  validar?: (id: string, aceptar: boolean, motivo?: string) => Promise<void>
  revision: number
  refrescar: () => void
  /** Evidencia de una visita (Figma «Registrar visita»): el botón dice «Adjuntar foto o archivo». */
  enVisita?: boolean
}) {
  const enLinea = useConexionReal()
  const consulta = useDatos<Evidencia[]>(`${ruta}/evidencias`, token, revision)
  const [mostrarCarga, setMostrarCarga] = useState(false)
  const [rechazar, setRechazar] = useState<string>()
  const idArchivo = useId()
  const adjuntar = async (datos: FormData) => {
    const elegido = datos.get('archivo')
    if (!(elegido instanceof File) || elegido.size < 1) throw new Error('Elige un archivo JPG, PNG, WebP o PDF de hasta 5 MB.')
    const archivo = await prepararArchivo(elegido)
    if (archivo.size > MAX_BYTES || !TIPOS.includes(archivo.type)) {
      throw new Error(elegido.type.startsWith('image/')
        ? 'No pudimos procesar esta foto en este navegador (por ejemplo, una foto HEIC). Elige una foto JPG, PNG o WebP, o un PDF de hasta 5 MB.'
        : 'Elige un archivo JPG, PNG, WebP o PDF de hasta 5 MB.')
    }
    const meta = { nombre_archivo: archivo.name, tipo_mime: archivo.type, tamano_bytes: archivo.size }
    const destino = await api<{ ruta: string; bucket: string; token?: string }>(`${ruta}/evidencias/subida`, token, 'POST', meta)
    const storage = getClient(token).storage.from(destino.bucket)
    const opciones = { contentType: archivo.type, upsert: false }
    const subida = tarea && destino.token
      ? await storage.uploadToSignedUrl(destino.ruta, destino.token, archivo, opciones)
      : await storage.upload(destino.ruta, archivo, opciones)
    if (subida.error) throw new Error('No se pudo subir el archivo. Comprueba tu conexión e intenta otra vez.')
    const observacion = tarea ? campo(datos, 'observacion') : ''
    await api(`${ruta}/evidencias`, token, 'POST', { ...meta, ruta: destino.ruta, ...(observacion ? { observacion } : {}) })
    setMostrarCarga(false)
    refrescar()
  }
  return (
    <section className="grid min-w-0 grid-cols-1 gap-3" aria-label={tr("Evidencias privadas")}>
      <h3 className="text-seccion text-ink wrap-anywhere">{enVisita ? 'Evidencia (opcional)' : 'Evidencias'}</h3>
      {puedeAdjuntar && !mostrarCarga && (
        <button type="button" disabled={!enLinea} onClick={() => setMostrarCarga(true)}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-principal bg-surface px-4 py-3 text-cuerpo font-semibold text-blue-principal transition hover:bg-blue-100/50 disabled:cursor-not-allowed disabled:opacity-55">
          <Icono nombre="add_a_photo" tamano={24} className="flex-none" /> <span>{enVisita ? 'Adjuntar foto o archivo' : 'Adjuntar evidencia'}</span>
        </button>
      )}
      {puedeAdjuntar && !enLinea && <p className="text-ayuda text-muted wrap-anywhere">{tr("Conéctate a internet para adjuntar archivos.")}</p>}
      {puedeAdjuntar && mostrarCarga && (
        <Formulario titulo={tr("Adjuntar evidencia privada")} campos={[]} accion="Adjuntar archivo" exito="Evidencia adjuntada. Queda pendiente de validación." enviar={adjuntar} disabled={!enLinea}
          cancelar={() => setMostrarCarga(false)}>
          <div className="grid grid-cols-1 gap-4 md:col-span-2">
            <label className="grid grid-cols-1 gap-2 text-cuerpo font-semibold text-ink" htmlFor={idArchivo}>
              {tr("Archivo")}<input id={idArchivo} name="archivo" type="file" accept={TIPOS.join(',')} required aria-describedby={`${idArchivo}-ayuda`}
                className="min-h-[52px] w-full min-w-0 rounded-md border border-line bg-surface p-2 text-ayuda font-normal file:mr-2 file:rounded-sm file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:font-semibold file:text-navy" />
            </label>
            <p id={`${idArchivo}-ayuda`} className="text-ayuda text-muted">{tr("JPG, PNG, WebP o PDF. Máximo 5 MB por archivo; las fotos más grandes se reducen antes de subirlas.")}</p>
            {tarea && <TextareaField label={tr("Observación (opcional)")} name="observacion" maxLength={300} rows={3} />}
          </div>
        </Formulario>
      )}
      <Estado consulta={consulta} vacio={consulta.datos?.length === 0 ? 'Aún no hay evidencias adjuntas.' : undefined} />
      {!!consulta.datos?.length && <ul className="grid grid-cols-1 gap-3">
        {consulta.datos.map((archivo) => {
          const estado = ESTADOS[archivo.estado_validacion ?? '']
          const puedeValidar = validar && !archivo.es_historica && archivo.estado_validacion === 'pendiente'
          return <li key={archivo.evidencia_id} className="min-w-0">
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-surface-2 bg-surface p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden className="grid size-10 flex-none place-items-center rounded-md bg-blue-100 text-navy"><Icono nombre="image" tamano={22} /></span>
                <p className="min-w-0 flex-1 text-cuerpo font-semibold text-ink wrap-anywhere">{archivo.nombre_archivo || 'Evidencia histórica'}</p>
                {estado && <Badge tone={estado.tono}>{estado.texto}</Badge>}
              </div>
              {archivo.observacion && <p className="text-cuerpo text-ink-2 whitespace-pre-line wrap-anywhere">{archivo.observacion}</p>}
              {archivo.motivo_rechazo && <p className="text-ayuda text-danger wrap-anywhere">{tr("Motivo de rechazo: ")}{archivo.motivo_rechazo}</p>}
              {archivo.url_descarga
                ? <a href={archivo.url_descarga} rel="noreferrer" target="_blank" className="inline-flex min-h-12 items-center gap-2 self-start text-ayuda font-semibold text-navy underline underline-offset-4">
                    {tr("Abrir archivo privado")}</a>
                : <p className="text-ayuda text-muted wrap-anywhere">{archivo.es_historica ? 'Archivo histórico disponible para consulta de sus datos.' : 'El archivo no está disponible para abrir.'}</p>}
              {puedeValidar && <>
                <Formulario titulo={tr("Revisar evidencia")} campos={[]} accion="Validar" disabled={!enLinea}
                  exito="Evidencia validada." enviar={() => validar(archivo.evidencia_id, true)}>
                  <Button variant="danger-soft" size="sm" disabled={!enLinea} onClick={() => setRechazar(archivo.evidencia_id)}><Texto>{"Rechazar evidencia"}</Texto></Button>
                </Formulario>
                {rechazar === archivo.evidencia_id && <Formulario titulo={tr("Motivo de rechazo")} accion="Confirmar rechazo" disabled={!enLinea}
                  cancelar={() => setRechazar(undefined)}
                  campos={[{ name: 'motivo', label: 'Motivo', type: 'textarea', min: 5, max: 200 }]}
                  exito="Evidencia rechazada con el motivo registrado." enviar={async (datos) => {
                    const motivo = campo(datos, 'motivo')
                    if (motivo.length < 5) throw new Error('Describe el motivo con al menos 5 caracteres.')
                    await validar(archivo.evidencia_id, false, motivo)
                    setRechazar(undefined)
                  }} />}
              </>}
            </div>
          </li>
        })}
      </ul>}
    </section>
  )
}
