import { tr } from '@/i18n/traducir'
/*
 * Placeholder.tsx — Marcador temporal mientras se implementa una pantalla. Debe desaparecer al terminar.
 * Módulo: app.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Page } from '@/layouts/AppShell'
import { EmptyState } from '@/components/ui'

/** Marcador temporal mientras se implementa una pantalla. Debe desaparecer al terminar. */
export function Placeholder({ name, inShell = true }: { name: string; inShell?: boolean }) {
  const body = <EmptyState title={tr(name)} text="Pantalla en construcción" />
  return inShell ? <Page title={tr(name)}>{tr(body)}</Page> : body
}
