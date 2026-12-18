# CU-N23 · «Días anteriores» muestra las tareas vencidas de la más reciente a la más antigua

| Campo | Valor |
|---|---|
| Módulo | Agenda de cuidado |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Familia |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N23 · «Días anteriores» muestra las tareas vencidas de la más reciente a la más antigua» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el filtro «Período» de la agenda: por omisión solo muestra «Hoy y próximas» y, al elegir «Días anteriores», lista las tareas con fecha anterior a hoy ordenadas de la más reciente a la más antigua, marcando como «Vencida» las que siguen abiertas.

## Precondiciones
- Sesión iniciada como Laura Díaz, coordinadora de la cuenta «Familia Rodríguez» (Familia).
- Permisos `adultos:ver`, `agenda:ver` y `agenda:gestionar`.

## Datos de prueba
Seis tareas, entregadas por el servidor simulado en desorden a propósito (fechas relativas a hoy, 11/12/2026):
- «Control de glucosa»: hace 3 días (08/12/2026) 08:00, pendiente.
- «Curación de la herida»: ayer (10/12/2026) 09:00, pendiente.
- «Revisar la medicación»: ayer (10/12/2026) 14:00, pendiente.
- «Cambio de sábanas»: hace 8 días (03/12/2026), sin hora, completada.
- «Tomar la presión»: hoy 08:00. «Terapia física»: mañana 10:00.

## Pasos
1. Iniciar sesión y abrir la agenda.
2. Observar el listado por omisión.
3. En «Período» elegir «Días anteriores».

## Resultado esperado
- Por omisión (Hoy y próximas) se ven solo 2 tareas (hoy y mañana) y la pista «Las tareas vencidas sin completar están en «Días anteriores».».
- Al elegir «Días anteriores» la app pide `filter[hasta]` = ayer y `sort=-fecha_programada,-hora_programada`, sin `filter[desde]`, y muestra la pista «De la más reciente a la más antigua.» con «4 tareas».
- Orden mostrado: Revisar la medicación (10/12/2026 · 02:00 p.m.), Curación de la herida (10/12/2026 · 09:00 a.m.), Control de glucosa (08/12/2026 · 08:00 a.m.) y Cambio de sábanas (03/12/2026 · Sin hora fija).
- Tres tarjetas llevan la etiqueta «Vencida» (las pendientes); la completada no. No aparecen las tareas de hoy ni de mañana.

## Resultado obtenido
- Se cumplió todo lo esperado, con los parámetros de consulta y el orden indicados.

## Evidencia
![Captura al final del caso](evidencias/CU-N23.png)

## Observaciones
- Se simula la API de la agenda; el servidor simulado ordena según el parámetro `sort` recibido, de modo que el orden visible depende de lo que la app pide, no del orden en que se entregan los datos de prueba.
- Las fechas son relativas al día de ejecución (calendario de Santo Domingo). También pasa en «desktop».
