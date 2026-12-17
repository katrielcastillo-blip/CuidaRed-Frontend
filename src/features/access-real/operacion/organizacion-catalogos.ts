/*
 * organizacion-catalogos.ts — Listas de referencia que se pueden consultar desde Configuración (Figma «Catálogos»).
 * © 2026 Equipo CuidaRed – INTEC.
 */
import type { NombreIcono } from '@/components/ui'

export interface DefinicionCatalogo { id: string; titulo: string; icono: NombreIcono }

/** `id` es el nombre del catálogo en GET /catalogos/:catalogo (cuentas.md). */
export const CATALOGOS: DefinicionCatalogo[] = [
  { id: 'tipos-necesidad', titulo: 'Categorías de necesidad', icono: 'volunteer_activism' },
  { id: 'tipos-alerta', titulo: 'Tipos de alerta', icono: 'notifications' },
  { id: 'riesgos', titulo: 'Factores de riesgo', icono: 'monitoring' },
  { id: 'tipos-vinculo', titulo: 'Parentescos', icono: 'group' },
  { id: 'provincias', titulo: 'Provincias y municipios', icono: 'location_on' },
  { id: 'prioridades', titulo: 'Prioridades', icono: 'format_list_numbered' },
]
