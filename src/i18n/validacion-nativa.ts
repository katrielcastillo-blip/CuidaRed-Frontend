/* Mensajes nativos de formulario en el idioma elegido, no en el idioma del navegador. */
import type { FormEvent } from 'react'
import { idiomaActual } from './preferencias'

type Entrada = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
const entrada = (target: EventTarget | null): target is Entrada => target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement
export function localizarValidacion(event: FormEvent) {
  const target = event.target
  if (!entrada(target)) return
  const en = idiomaActual() === 'en'
  const state = target.validity
  const texto = state.valueMissing
    ? en ? 'Complete this field.' : 'Completa este campo.'
    : state.typeMismatch
      ? en ? 'Enter a valid email address or URL.' : 'Escribe un correo o una dirección válidos.'
      : state.patternMismatch && target.name === 'cedula'
        ? en ? 'Enter the 11 digits of the ID number: 000-0000000-0.' : 'Escribe los 11 dígitos de la cédula: 000-0000000-0.'
        : state.tooShort && 'minLength' in target
          ? en ? `Use at least ${target.minLength} characters.` : `Usa al menos ${target.minLength} caracteres.`
          : en ? 'Check this field and use the requested format.' : 'Revisa este campo y utiliza el formato indicado.'
  target.setCustomValidity(texto)
}
export function limpiarValidacion(event: FormEvent) {
  if (entrada(event.target)) event.target.setCustomValidity('')
}
