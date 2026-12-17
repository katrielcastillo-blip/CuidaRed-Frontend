# CU-N10 · Crear indicaciones médicas y luego suspender una y finalizar otra; el estado cambia en su pestaña

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · indicaciones médicas |
| Actor (rol) | Cuidador |
| Tipo de cuenta | Organización («Fundación Esperanza») |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N10 · Crear indicaciones médicas y luego suspender una y finalizar otra; el estado cambia en su pestaña» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar el ciclo de vida de las indicaciones médicas: se registran como activas, una se suspende y otra se finaliza, y cada una aparece solo en la pestaña de su estado. Una indicación finalizada es terminal y no admite más acciones. El Cuidador gestiona indicaciones según el contrato.

## Precondiciones
- Sesión de Cuidador con `indicaciones:ver` e `indicaciones:gestionar`.
- Juana Pérez Díaz, adulto activo sin indicaciones: el resumen dice «Sin indicaciones activas».

## Datos de prueba
- Indicación A: tipo Medicamento, «Losartán 50 mg», «Una tableta con el desayuno.», «Diaria, 8:00».
- Indicación B: tipo Dieta, «Dieta baja en sodio», «Evitar embutidos y enlatados.», «En todas las comidas».

## Pasos
1. Abrir el expediente de Juana Pérez Díaz → «Más acciones» → «Indicaciones».
2. Registrar las indicaciones A y B con «Registrar indicación».
3. En Losartán pulsar «Suspender» y «Confirmar cambio»; revisar las pestañas Activas y Suspendidas.
4. En Activas, pulsar «Finalizar» en la dieta y «Confirmar cambio»; revisar Activas, Finalizadas y Todas.

## Resultado esperado
- Las altas se envían con `tipo_indicacion_id: 1`, el título, la descripción, la frecuencia, la fecha de inicio de hoy y `fecha_fin: null`; ambas aparecen como «Activa».
- Suspender envía `{ estado: "suspendida" }`; Losartán sale de «Activas» y aparece como «Suspendida» en «Suspendidas».
- Finalizar envía `{ estado: "finalizada" }`; la dieta deja «Activas» (queda «Sin indicaciones»), aparece como «Finalizada» en «Finalizadas» y ya no ofrece Suspender, Finalizar ni Editar.
- «Todas» muestra las dos indicaciones.

## Resultado obtenido
- Se cumplió todo lo esperado, en mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N10.png)

## Observaciones
- Simulado: la API, con las transiciones del contrato (activa ⇄ suspendida, activa o suspendida → finalizada, finalizada terminal).
- La captura final muestra la pestaña «Todas»: la dieta finalizada (sin acciones) y Losartán suspendido (con Reactivar y Finalizar).
