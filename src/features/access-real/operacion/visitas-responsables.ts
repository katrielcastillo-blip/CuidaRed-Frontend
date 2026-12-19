/* Candidatos para asignar visitas: voluntarios, coordinadores (visitas.md) y cuidadores con perfil de cuidador vigente. © 2026 Equipo CuidaRed – INTEC. */
import type { Candidato } from './visitas'

export function responsablesVisita(candidatos: Candidato[] = []) {
  const disponibles = candidatos.filter(({ rol, cuidador_id }) => rol === 'voluntario' || rol === 'coordinador' || (rol === 'cuidador' && !!cuidador_id))
  return { disponibles, faltanPerfiles: candidatos.some(({ rol, cuidador_id }) => rol === 'cuidador' && !cuidador_id) }
}

export const avisoPerfilCuidador = 'Para asignar a alguien que aún no tiene perfil de cuidador, complétalo en Organización (Configuración en una cuenta familiar) → Perfiles globales de cuidadores.'
