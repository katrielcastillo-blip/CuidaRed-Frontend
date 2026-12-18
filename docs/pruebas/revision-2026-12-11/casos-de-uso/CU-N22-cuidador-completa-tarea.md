# CU-N22 · El cuidador completa una tarea de la agenda y deja de figurar como pendiente

| Campo | Valor |
|---|---|
| Módulo | Agenda de cuidado |
| Actor (rol) | Cuidador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N22 · El cuidador completa una tarea de la agenda y deja de figurar como pendiente» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que el cuidador puede completar una tarea suya sin evidencia obligatoria y que, a partir de ese momento, la tarea figura como completada y ya no aparece al filtrar por «Pendiente». Importa para que la agenda refleje el trabajo realizado.

## Precondiciones
- Sesión iniciada como Laura Díaz, con rol Cuidador en la cuenta «Fundación Manos Amigas» (Organización).
- Permisos `adultos:ver`, `agenda:ver` y `agenda:ejecutar` (no puede crear ni cancelar tareas).
- Hay dos tareas pendientes de hoy.

## Datos de prueba
- Tarea 1: «Tomar la presión», hoy (11/12/2026) 08:00, adulta Juana Prueba, prioridad Media, sin evidencia obligatoria.
- Tarea 2: «Caminata asistida», hoy 10:00, misma adulta y prioridad.

## Pasos
1. Iniciar sesión, abrir Inicio y entrar a «Agenda» desde la barra de navegación.
2. Comprobar que no existe el botón «Nueva tarea» y que hay 2 tareas.
3. Abrir «Ver detalle: Tomar la presión» y pulsar «Completar».
4. Pulsar «Volver a la agenda» y filtrar por Estado «Pendiente».
5. Quitar el filtro de estado.

## Resultado esperado
- El detalle muestra «Pendiente» antes de completar; después, «Completada», sin botones «Completar» ni «Iniciar».
- La API recibe un único `POST /tareas/<id>/completar`.
- Con el filtro «Pendiente» (`filter[estado]=pendiente`) solo queda «Caminata asistida» (1 tarea).
- Sin filtro, «Tomar la presión» aparece con la etiqueta «Completada» y «Caminata asistida» sigue «Pendiente».

## Resultado obtenido
- Se cumplió todo lo esperado.

## Evidencia
![Captura al final del caso](evidencias/CU-N22.png)

## Observaciones
- Se simula la API de la agenda: al recibir `completar`, el servidor simulado cambia la tarea a `completada` y el listado respeta el filtro de estado. Supabase y la sesión también son simulados.
- La captura se toma con el listado desplazado hacia abajo (no de página completa) para que la barra inferior fija no tape las etiquetas de las tarjetas.
- El flujo de evidencia obligatoria (bloqueo de «Completar» sin evidencia validada) ya lo cubre otra prueba y no forma parte de este caso. También pasa en «desktop».
