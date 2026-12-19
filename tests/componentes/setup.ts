/*
 * setup.ts — Preparación de las pruebas de componentes (Vitest + jsdom): matchers de jest-dom, limpieza del DOM y
 * del almacenamiento entre pruebas, y APIs del navegador que jsdom no trae (matchMedia, crypto.subtle ya existe).
 * Módulo: pruebas (CR-188).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList
}

if (!window.scrollTo) window.scrollTo = () => undefined

// Node 22+ trae un localStorage propio (experimental) que, sin --localstorage-file, no tiene métodos y tapa el de jsdom.
// En ese caso se usa un almacenamiento en memoria con la misma interfaz que el del navegador.
if (typeof globalThis.localStorage?.getItem !== 'function') {
  const datos = new Map<string, string>()
  const memoria: Storage = {
    get length() { return datos.size },
    clear: () => datos.clear(),
    getItem: (clave) => datos.get(String(clave)) ?? null,
    key: (indice) => [...datos.keys()][indice] ?? null,
    removeItem: (clave) => { datos.delete(String(clave)) },
    setItem: (clave, valor) => { datos.set(String(clave), String(valor)) },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: memoria, configurable: true, writable: true })
}
