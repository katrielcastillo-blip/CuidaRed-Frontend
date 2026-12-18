/* Formatos que siguen el idioma actual incluso después de cambiarlo. © 2026 Equipo CuidaRed – INTEC. */
import { localeActual } from './preferencias'

export function formatoFecha(options?: Intl.DateTimeFormatOptions) {
  return {
    format: (value?: Date | number) => new Intl.DateTimeFormat(localeActual(), options).format(value),
    formatToParts: (value?: Date | number) => new Intl.DateTimeFormat(localeActual(), options).formatToParts(value),
    resolvedOptions: () => new Intl.DateTimeFormat(localeActual(), options).resolvedOptions(),
  }
}
export function formatoNumero(options?: Intl.NumberFormatOptions) {
  return {
    format: (value: number | bigint) => new Intl.NumberFormat(localeActual(), options).format(value),
    resolvedOptions: () => new Intl.NumberFormat(localeActual(), options).resolvedOptions(),
  }
}
