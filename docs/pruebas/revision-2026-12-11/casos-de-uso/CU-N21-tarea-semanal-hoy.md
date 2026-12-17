# CU-N21 · El coordinador crea una tarea semanal que empieza hoy y la ve en «Hoy y próximas»

| Campo | Valor |
|---|---|
| Módulo | Agenda de cuidado |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Familia |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N21 · El coordinador crea una tarea semanal que empieza hoy y la ve en «Hoy y próximas»» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que se puede programar una tarea de cuidado para hoy con repetición semanal, que la app envía a la API el cuerpo correcto (incluida la recurrencia) y que las ocurrencias creadas aparecen en el período por omisión «Hoy y próximas».

## Precondiciones
- Sesión iniciada como Laura Díaz, coordinadora de la cuenta «Familia Rodríguez» (Familia).
- Permisos `adultos:ver`, `agenda:ver` y `agenda:gestionar`.
- La agenda está vacía; hay un adulto activo (Juana Prueba) con una cuidadora asignada (Patricia Prueba, perfil 12).

## Datos de prueba
- Título: «Medir la presión arterial»; prioridad Media (id 2); adulta Juana Prueba; cuidadora Patricia Prueba.
- Fecha programada: hoy (11/12/2026, viernes); hora 08:00.
- Repetición semanal, solo el día de hoy de la semana (viernes, día ISO 5), hasta 14 días después (25/12/2026): 3 ocurrencias (11/12, 18/12 y 25/12).
- Sin evidencia obligatoria.

## Pasos
1. Iniciar sesión, abrir Inicio y pulsar «Ver agenda».
2. Comprobar que el período es «Hoy y próximas» y que no hay tareas.
3. Pulsar «Nueva tarea» y completar título, prioridad, adulto mayor y cuidador asignado.
4. Dejar la fecha en hoy, escribir la hora 08:00, elegir «Semanal», marcar el día de hoy y poner «Se repite hasta» 14 días después.
5. Comprobar la vista previa («Se crearán 3 tareas») y pulsar «Crear tarea».
6. Pulsar «Volver a la agenda».

## Resultado esperado
- La API recibe un único `POST /tareas` con este cuerpo exacto: `titulo`, `cuidador_id: "12"`, `prioridad_id: 2`, `hora_programada: "08:00"`, `requiere_evidencia: false`, `envejeciente_id`, `fecha_programada: <hoy>` y `repeticion: { frecuencia: "semanal", hasta: <hoy + 14 días>, dias_semana: [5] }`.
- Se muestra «3 tareas guardadas en la agenda.».
- Al volver, el período sigue en «Hoy y próximas», el listado consulta con `filter[desde]` = hoy y sin `filter[hasta]`, y muestra «3 tareas» con fechas 11/12/2026, 18/12/2026 y 25/12/2026 a las 08:00 a.m., todas «Pendiente» y «Repetitiva».

## Resultado obtenido
- Se cumplió todo lo esperado: el cuerpo enviado coincidió exactamente con el esperado y el listado mostró las tres ocurrencias.

## Evidencia
![Captura al final del caso](evidencias/CU-N21.png)

## Observaciones
- Se simula la API de la agenda: el servidor simulado genera una tarea por cada ocurrencia entre la fecha inicial y «hasta» (como indica el contrato) y aplica los filtros `desde`, `hasta` y `estado`. Los catálogos, adultos y cuidadores también son simulados, igual que Supabase.
- Las fechas se calculan a partir del día de ejecución (calendario de Santo Domingo), por lo que la prueba no depende de una fecha fija; los valores de este documento corresponden al 11/12/2026.
- El caso también pasa en «desktop».
