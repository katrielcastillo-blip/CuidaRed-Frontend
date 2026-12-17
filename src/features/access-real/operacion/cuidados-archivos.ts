/* Subida privada de imágenes con reintentos en memoria. © 2026 Equipo CuidaRed – INTEC. */
import { api, getClient } from '../client'
import { idRuta } from './controles'
export type FuenteAdjunto = 'necesidad' | 'alerta' | 'administracion'
interface ReservaImagen { adjunto_id: string; ruta: string; bucket: string; token: string }
// Solo memoria: los reintentos del mismo archivo reutilizan la reserva sin almacenar imágenes ni tokens en la PWA.
const intentosImagen = new WeakMap<File, Map<string, { reserva: ReservaImagen; subida: boolean; creada: number }>>()
export function validarImagenCuidado(archivo: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size < 1 || archivo.size > 5 * 1024 * 1024) throw new Error('Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.')
}
export async function subirImagenCuidado(base: string, token: string, tipo: FuenteAdjunto, referencia: string, archivo: File) {
  validarImagenCuidado(archivo)
  const ruta = `${base}/cuidados/${tipo}/${idRuta(referencia)}/adjuntos`
  const meta = { nombre_archivo: archivo.name, tipo_mime: archivo.type, tamano_bytes: archivo.size }
  const clave = `${token}:${ruta}`
  const intentos = intentosImagen.get(archivo) ?? new Map()
  intentosImagen.set(archivo, intentos)
  let intento = intentos.get(clave)
  if (!intento || Date.now() - intento.creada >= 7_000_000) {
    intento = { reserva: await api<ReservaImagen>(`${ruta}/subida`, token, 'POST', meta), subida: false, creada: Date.now() }
    intentos.set(clave, intento)
  }
  const { reserva } = intento
  if (!intento.subida) {
    const resultado = await getClient(token).storage.from(reserva.bucket).uploadToSignedUrl(reserva.ruta, reserva.token, archivo, { contentType: archivo.type, upsert: false })
    // Un 409 puede ser una subida que llegó antes de perder la respuesta: la RPC confirma tamaño y MIME reales.
    if (resultado.error && (!('statusCode' in resultado.error) || String(resultado.error.statusCode) !== '409')) throw new Error('No se pudo subir la imagen. Conserva el formulario e intenta de nuevo.')
    intento.subida = true
  }
  await api(ruta, token, 'POST', { ...meta, adjunto_id: reserva.adjunto_id, ruta: reserva.ruta })
  intentos.delete(clave)
  return reserva.adjunto_id
}
