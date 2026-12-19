/* Agrupación visual de la página autorizada, sin transiciones por arrastre. © 2026 Equipo CuidaRed – INTEC. */
import type { ReactNode } from 'react'
import { Badge, type Tone } from '@/components/ui'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'

export function TableroSeguimiento<T>({ titulo, items, columnas, estado, id, render }: {
  titulo: string; items: T[]; columnas: { codigo: string; nombre: string; tono: Tone }[]
  estado: (item: T) => string; id: (item: T) => string; render: (item: T) => ReactNode
}) {
  return <div className="grid min-w-0 gap-3">
    <p className="text-sm text-muted"><Texto>El tablero muestra los registros de esta página y respeta los filtros seleccionados. Abre un registro para atenderlo.</Texto></p>
    <div aria-label={tr(titulo)} className="grid min-w-0 items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
      {columnas.map(c => { const filas = items.filter(i => estado(i) === c.codigo); return <section key={c.codigo} aria-label={tr(c.nombre)} className="grid min-w-0 gap-3 rounded-card border border-line-soft bg-bg p-3">
        <header className="flex items-center justify-between gap-2 border-b border-line-soft pb-3"><h3 className="text-base font-semibold">{tr(c.nombre)}</h3><Badge tone={c.tono}>{filas.length}</Badge></header>
        <ul className="grid gap-3">{filas.map(item => <li key={id(item)} className="min-w-0">{render(item)}</li>)}</ul>
        {filas.length === 0 && <p className="py-4 text-sm text-muted"><Texto>Sin registros en esta página.</Texto></p>}
      </section> })}
    </div>
  </div>
}
