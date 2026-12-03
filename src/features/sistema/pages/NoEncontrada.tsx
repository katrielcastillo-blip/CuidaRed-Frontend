import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * NoEncontrada.tsx — Página inexistente dentro del área del rol (en lugar de expulsar al usuario a la portada).
 * Módulo: sistema.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { SearchX } from '@/components/icons'
import { ButtonLink } from '@/components/ui'
import { Page, useShell } from '@/layouts/AppShell'

export default function NoEncontrada() {
  const { base } = useShell()
  return (
    <Page title={tr("Página no encontrada")} back>
      <div className="flex flex-col items-center gap-4 py-10 text-center" data-testid="no-encontrada">
        <span className="grid place-items-center size-20 rounded-full bg-surface-2 text-ink-2">
          <SearchX size={40} aria-hidden />
        </span>
        <h2 className="text-2xl font-bold"><Texto>{"No encontramos esta página"}</Texto></h2>
        <p className="text-ink-2 max-w-md"><Texto>{"La dirección no existe o no está disponible para tu rol."}</Texto></p>
        <ButtonLink to={base} replace><Texto>{"Ir a mi inicio"}</Texto></ButtonLink>
      </div>
    </Page>
  )
}
