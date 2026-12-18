/* Texto de interfaz reactivo, sin alterar el DOM fuera de React. © 2026 Equipo CuidaRed – INTEC. */
import type { ReactNode } from 'react'
import { usePreferencias } from './preferencias'
import { tr } from './traducir'

export function Texto({ children }: { children: ReactNode }) {
  usePreferencias()
  return <>{typeof children === 'string' ? tr(children) : children}</>
}
