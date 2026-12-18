/* Catálogo local sin solicitudes de traducción en ejecución. © 2026 Equipo CuidaRed – INTEC. */
import ingles from './en.json'
import { idiomaActual } from './preferencias'

const normalizar = (texto: string) => texto.replace(/\s+/g, ' ').trim()
const catalogo: Record<string, string> = ingles
const porMinusculas = new Map(Object.entries(catalogo).filter(([key]) => !key.includes('{{')).map(([key, value]) => [key.toLocaleLowerCase('es'), value]))
const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const plantillas = Object.entries(catalogo).filter(([key]) => /\{\{\d+\}\}/.test(key) && key.replace(/\{\{\d+\}\}/g, '').trim().length >= 5)
  .sort(([a], [b]) => b.replace(/\{\{\d+\}\}/g, '').length - a.replace(/\{\{\d+\}\}/g, '').length)
  .map(([key, value]) => {
    const indices: string[] = []
    const partes = key.split(/(\{\{\d+\}\})/)
    const expresion = partes.map((parte) => {
      if (/^\{\{\d+\}\}$/.test(parte)) { indices.push(parte); return '([\\s\\S]*?)' }
      return escapar(parte)
    }).join('')
    return { regex: new RegExp(`^${expresion}$`), indices, value }
  })

/** Traduce únicamente textos del catálogo; nunca altera valores de formularios ni datos persistidos. */
export function tr<T>(valor: T): T | string {
  if (idiomaActual() !== 'en' || typeof valor !== 'string' || !valor.trim()) return valor
  const texto = normalizar(valor)
  let resultado = Object.hasOwn(catalogo, texto) ? catalogo[texto] : undefined
  if (!resultado) {
    resultado = porMinusculas.get(texto.toLocaleLowerCase('es'))
    if (resultado && texto === texto.toLocaleUpperCase('es')) resultado = resultado.toLocaleUpperCase('en')
  }
  if (!resultado && texto.length <= 2000) {
    for (const plantilla of plantillas) {
      const matches = plantilla.regex.exec(texto)
      if (!matches) continue
      resultado = plantilla.value.replace(/\{\{\d+\}\}/g, (token) => {
        const i = plantilla.indices.indexOf(token)
        return i >= 0 ? matches[i + 1] ?? '' : token
      })
      break
    }
  }
  return resultado ? valor.replace(valor.trim(), resultado) : valor
}
