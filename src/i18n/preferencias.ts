/* Preferencias locales de idioma y apariencia. © 2026 Equipo CuidaRed – INTEC. */
import { useSyncExternalStore } from 'react'

export type Idioma = 'es' | 'en'
export type Tema = 'claro' | 'oscuro' | 'sistema'
const clave = 'cuidared.preferencias.v1'
const oyentes = new Set<() => void>()
const leer = () => { try { return JSON.parse(localStorage.getItem(clave) ?? '{}') as Record<string, unknown> } catch { return {} } }
const guardado = leer()
let preferencias = {
  idioma: (guardado.idioma === 'en' ? 'en' : 'es') as Idioma,
  tema: (['claro', 'oscuro', 'sistema'].includes(String(guardado.tema)) ? guardado.tema : 'claro') as Tema,
}
const media = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null
const suscribir = (fn: () => void) => { oyentes.add(fn); return () => { oyentes.delete(fn) } }
export const leerPreferencias = () => preferencias
export const idiomaActual = () => preferencias.idioma
export const localeActual = () => preferencias.idioma === 'en' ? 'en-US' : 'es-DO'
export const esOscuro = () => preferencias.tema === 'oscuro' || (preferencias.tema === 'sistema' && !!media?.matches)
export const usePreferencias = () => useSyncExternalStore(suscribir, leerPreferencias, leerPreferencias)

export function aplicarPreferencias() {
  if (typeof document === 'undefined') return
  const oscuro = esOscuro()
  document.documentElement.lang = preferencias.idioma === 'en' ? 'en' : 'es-DO'
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
  document.documentElement.style.colorScheme = oscuro ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#111d2c' : '#0c3b6e')
}

export function guardarPreferencias(cambio: Partial<{ idioma: Idioma; tema: Tema }>) {
  preferencias = { ...preferencias, ...cambio }
  try { localStorage.setItem(clave, JSON.stringify(preferencias)) } catch { /* También funciona sin almacenamiento disponible. */ }
  aplicarPreferencias()
  oyentes.forEach((fn) => fn())
}
media?.addEventListener('change', () => {
  if (preferencias.tema !== 'sistema') return
  preferencias = { ...preferencias }
  aplicarPreferencias()
  oyentes.forEach((fn) => fn())
})
if (typeof window !== 'undefined') window.addEventListener('storage', (event) => {
  if (event.key !== clave) return
  const value = leer()
  preferencias = { idioma: value.idioma === 'en' ? 'en' : 'es', tema: ['claro', 'oscuro', 'sistema'].includes(String(value.tema)) ? value.tema as Tema : 'claro' }
  aplicarPreferencias()
  oyentes.forEach((fn) => fn())
})
