/* Estados de resultado de acciones explícitas: mantienen el error en contexto y notifican temporalmente. © 2026 Equipo CuidaRed – INTEC. */
import { useCallback, useState } from 'react'
import { avisar } from '@/domain/avisos'

/** Para resultados de acciones, nunca para consultas automáticas o carga inicial de datos. */
export function useMensajeAccion<T extends { texto: string; error: boolean }>() {
  const [mensaje, guardar] = useState<T>()
  const actualizar = useCallback((resultado: T | undefined) => {
    guardar(resultado?.error ? resultado : undefined)
    if (resultado?.texto && !resultado.error) avisar(resultado.texto)
  }, [])
  return [mensaje, actualizar] as const
}
