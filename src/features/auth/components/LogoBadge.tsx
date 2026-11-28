/*
 * LogoBadge.tsx — Logosímbolo blanco sobre círculo navy que corona las pantallas de registro y recuperación.
 * Módulo: auth.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { cn } from '@/lib/cn'

export function LogoBadge({ className }: { className?: string }) {
  return <img className={cn('block size-16 flex-none self-center object-cover object-[50%_58%]', className)} src="/brand/logo-badge.png" width={64} height={64} alt="" />
}
