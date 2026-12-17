# CU-N13 · Programar una visita para mañana y asignar un cuidador

| Campo | Valor |
|---|---|
| Módulo | Visitas (programación, listado «Próximas» y calendario de visitas) |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N13 · El coordinador programa una visita para mañana, asigna a una cuidadora y la ve en Próximas y en el calendario» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que quien coordina una organización puede programar una visita para el día siguiente, asignarle una persona responsable y encontrarla después, con la fecha y la persona correctas, en el listado «Próximas» y en el calendario de visitas. Importa porque una visita mal programada (fecha u hora equivocada, o sin responsable) no llega a realizarse.

## Precondiciones
- Cuenta de tipo Organización («Hogar de ancianos San José») con sesión iniciada por un usuario con rol Coordinador y permisos `visitas:ver`, `visitas:programar` y `visitas:autorizar`.
- Existe un adulto mayor activo (Juana Prueba) y dos personas que pueden atender visitas: Patricia Reyes (cuidadora con perfil de cuidador) y Marcos Peña (voluntario).
- Todavía no hay visitas programadas.

## Datos de prueba
- Fecha: mañana (fecha de República Dominicana), de 14:00 a 15:30.
- Motivo: «Control mensual de bienestar». Notas: «Llevar la tensión arterial anotada.»
- Adulto: Juana Prueba. Responsable: Patricia Reyes.

## Pasos
1. Iniciar sesión y abrir «Visitas»; el listado indica «No hay visitas en este período.».
2. Pulsar «Programar visita».
3. Escribir la fecha de mañana, la hora de inicio 14:00, la hora de fin 15:30, el motivo y las notas.
4. Comprobar que «Guardar visita pendiente» sigue desactivado hasta elegir adulto y responsable.
5. Marcar a Juana Prueba y a Patricia Reyes, y pulsar «Guardar visita pendiente».
6. Ver el detalle («Visita programada y pendiente de autorización.») y pulsar «Volver a visitas».
7. Revisar el listado «Próximas» y abrir «Calendario de visitas» en la fecha de mañana.

## Resultado esperado
- El servidor recibe una sola petición de alta con la fecha de mañana, 14:00–15:30, `autorizar: false`, el motivo, las notas, el adulto y la responsable.
- Se muestra el detalle de la visita con el aviso de «pendiente de autorización».
- En «Próximas» aparece la tarjeta «Juana Prueba · 02:00 p.m. · fecha de mañana», con la etiqueta «Pendiente de autorización».
- En el calendario del día aparece «02:00 p.m. – 03:30 p.m. · Patricia Reyes · Por autorizar».

## Resultado obtenido
Coincide con lo esperado. El cuerpo enviado fue exactamente `{ fecha: <mañana>, hora_programada: '14:00', hora_fin_programada: '15:30', autorizar: false, razon: 'Control mensual de bienestar', notas: 'Llevar la tensión arterial anotada.', envejeciente_ids: [Juana], participante_ids: [Patricia] }`. El listado y el calendario muestran la fecha, el horario y la responsable correctos.

## Evidencia
![Captura al final del caso](evidencias/CU-N13.png)

## Observaciones
- Se simula toda la API (`/visitas`, `/envejecientes`, `/candidatos/visita`) con un estado en memoria que guarda la visita al crearla y la devuelve en el listado según los filtros de fecha y estado.
- No se ejecuta la base de datos real: reglas como el solape de horarios de la responsable o el permiso `adultos:asignar` las valida el backend y no se prueban aquí.
- La visita queda pendiente de autorización porque el cliente envía `autorizar: false`; la autorización posterior ya la cubre otra prueba existente.
- También pasa en el proyecto «desktop».
