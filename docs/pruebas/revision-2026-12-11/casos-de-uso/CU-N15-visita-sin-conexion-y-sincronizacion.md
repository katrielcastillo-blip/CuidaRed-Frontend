# CU-N15 · Registrar una visita sin conexión y verla sincronizarse en «Conexión y sincronización»

| Campo | Valor |
|---|---|
| Módulo | Visitas sin conexión y pantalla «Conexión y sincronización» |
| Actor (rol) | Cuidador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N15 · La cuidadora registra una visita sin conexión, ve la captura pendiente en Conexión y sincronización y se envía al volver la red» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route`; la pérdida de red se simula con `context.setOffline` |
| Resultado | Aprobado |

## Objetivo
La app debe servir en visitas de campo sin señal. El caso comprueba que una visita iniciada y registrada sin conexión queda guardada en el teléfono, que la pantalla «Conexión y sincronización» lo muestra como pendiente y que, al volver la red, se envía sola y la pantalla pasa a «En línea» sin pendientes.

## Precondiciones
- Sesión de una persona con rol Cuidador y permisos `visitas:ver`, `visitas:registrar` y `sync:usar`.
- Visita de hoy «Control mensual de bienestar», programada y autorizada, con la cuidadora como participante y Juana Prueba como adulto.
- La visita ya está abierta en pantalla con conexión (así hay datos en memoria antes de quedarse sin red).

## Datos de prueba
- Estado en la visita: «Requiere atención».
- Observación: «Dice tener poco apetito; se avisó a la familia.»
- Aspecto verificado: «Estado de ánimo».

## Pasos
1. Con la visita abierta, cortar la red.
2. Pulsar «Iniciar visita»; aparece «1 pendiente(s) en esta cuenta».
3. Pulsar «Registrar realización», elegir «Requiere atención», escribir la observación, marcar «Estado de ánimo» y pulsar «Registrar visita»; aparece «2 pendiente(s) en esta cuenta».
4. Pulsar el icono de nube del encabezado («Conexión y sincronización: sin conexión»).
5. Restablecer la red y esperar.

## Resultado esperado
- Sin red no sale ninguna petición al servidor y quedan 2 capturas guardadas en el teléfono.
- «Conexión y sincronización» muestra «Sin conexión», «Guardado solo en este teléfono · 2», las capturas «Inicio de visita» y «Visita» como «Pendiente de sincronización» y el botón «Sincronizar ahora» desactivado.
- Al volver la red se envían las dos operaciones en orden (iniciar y luego registrar) y la pantalla muestra «En línea», «Todo está sincronizado…», sin la sección de pendientes.

## Resultado obtenido
Coincide con lo esperado. Se enviaron 2 operaciones: `iniciar` con `datos: {}` y `registrar` con `detalles: [{ envejeciente_id, estado_general: 'requiere_atencion', observacion }]`, `checklist: ['animo']` y las horas reales `hora_inicio` y `hora_fin` en formato HH:MM (las horas del dispositivo, no las del momento de la sincronización). Las claves de ambas operaciones son distintas y, tras sincronizar, no queda ninguna captura en IndexedDB.

## Evidencia
![Captura al final del caso](evidencias/CU-N15.png)

## Observaciones
- Se simulan la API de visitas y el endpoint `/sync` (responde «aplicada» a cada operación). La red se corta con `context.setOffline`, que reproduce el evento «offline/online» del navegador, no una zona real sin cobertura.
- La captura se toma al final, cuando ya se sincronizó; el estado «Sin conexión» con las dos capturas pendientes se verifica durante la prueba pero no queda en la imagen.
- Ya existen pruebas de la cola para las horas reales y para una conexión muerta; este caso las combina en un recorrido completo que incluye la pantalla de Conexión.
- También pasa en el proyecto «desktop».
