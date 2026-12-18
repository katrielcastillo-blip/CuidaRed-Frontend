/* Refresco de indicadores tras una mutación confirmada, sin datos personales en el evento. © 2026 Equipo CuidaRed – INTEC. */
export const EVENTO_CAMBIO_CUENTA = 'cuidared:cuenta-actualizada'
export function avisarCambioCuenta(path: string) {
  const cuentaId = /\/cuentas\/([1-9]\d*)(?:\/|$)/.exec(path)?.[1]
  if (cuentaId && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENTO_CAMBIO_CUENTA, { detail: { cuentaId } }))
}
export const ERRORES_CUIDADOS: Record<string, string> = {
  MEDICATION_DETAILS_REQUIRED: 'Completa el medicamento, cantidad, unidad, frecuencia y horario.',
  ASSIGNED_CAREGIVER_REQUIRED: 'Asigna un cuidador vigente a este adulto antes de programar el cuidado.',
  INVALID_CARE_SCHEDULE: 'Revisa los horarios, la fecha de inicio y el fin de la recurrencia.',
  CARE_ASSIGNEE_REQUIRED: 'Solo el cuidador responsable puede registrar esta administración.',
  CARE_ALREADY_RECORDED: 'Esta administración ya tiene una constancia. Actualiza la agenda para consultarla.',
  CARE_NOT_DUE: 'La hora de este cuidado todavía no ha llegado.',
  INVALID_CARE_ATTACHMENT: 'Revisa el archivo. Usa una imagen JPG, PNG o WebP de hasta 5 MB.',
  FAMILY_AUTHORIZATION_REVIEW_REQUIRED: 'La organización debe revisar el vínculo familiar antes de activar esta invitación.',
}
