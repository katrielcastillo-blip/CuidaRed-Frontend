import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * NoEncontrado.tsx — Respuesta única cuando el registro de la URL no existe o la persona no tiene permiso para
 * consultarlo en la cuenta activa: no revela cuál de los dos casos ocurre (Seguridad §4 · SRS §8.2.2.3.4 c ·
 * RF-09).
 * Módulo: familiar.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { SearchX } from '@/components/icons'
import { Page, useShell } from '@/layouts/AppShell'
import { ButtonLink, EmptyState } from '@/components/ui'

export function NoEncontrado({ titulo }: { titulo: string }) {
  const { base } = useShell()
  return (
    <Page title={tr(titulo)} back={base}>
      <div className="flex flex-col items-center gap-2 pt-6">
        <span className="grid place-items-center size-16 rounded-full bg-surface-2 text-muted">
          <SearchX size={32} aria-hidden />
        </span>
        <EmptyState
          title={tr("No encontrado o sin permiso")}
          text="Este registro no existe o no tienes autorización para consultarlo en esta cuenta. Solo puedes ver a los adultos mayores para los que recibiste permiso."
          action={
            <div className="mt-3">
              <ButtonLink to={base}><Texto>{"Volver al inicio"}</Texto></ButtonLink>
            </div>
          }
        />
      </div>
    </Page>
  )
}
