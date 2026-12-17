# CU-N17 · Marcar una necesidad como resuelta y ver bajar el contador de abiertas

| Campo | Valor |
|---|---|
| Módulo | Necesidades (pestaña del expediente) |
| Actor (rol) | Cuidador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N17 · Se marca una necesidad como resuelta desde la pestaña Necesidades del expediente y el contador de abiertas baja» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que al resolver una necesidad desde el expediente se exige el motivo del cierre, se envía el cambio de estado correcto y el contador «N abiertas» del encabezado del expediente se actualiza al instante, sin recargar. Es una de las correcciones recientes: antes el contador quedaba desactualizado.

## Precondiciones
- Sesión de un Cuidador con permisos `adultos:ver`, `necesidades:ver`, `necesidades:actualizar` y `sync:usar`; hay conexión.
- Juana Prueba tiene dos necesidades abiertas: «Medicamentos (general)» (pendiente, prioridad Alta) y «Despensa básica» (en proceso, prioridad Media).

## Datos de prueba
- Nuevo estado: «Resuelta».
- Motivo del cierre: «Se compró el medicamento en la farmacia del barrio.»

## Pasos
1. Abrir el expediente de Juana Prueba; el indicador dice «2 abiertas».
2. Abrir la pestaña «Necesidades» y entrar a «Medicamentos (general)».
3. Pulsar «Cambiar estado» y elegir «Resuelta».
4. Pulsar «Confirmar estado» sin motivo: no se envía nada.
5. Escribir el motivo y pulsar «Confirmar estado».
6. Mirar el indicador del encabezado y volver a la lista de necesidades.
7. Filtrar el estado por «Resuelta».

## Resultado esperado
- Sin motivo no se envía la petición.
- Con motivo se envía `{ estado: 'resuelta', motivo }` una sola vez; el detalle muestra «Motivo de resolución» y desaparece el botón «Cambiar estado».
- El indicador pasa de «2 abiertas» a «1 abierta» sin salir del expediente.
- La lista de activas solo conserva «Despensa básica»; la resuelta aparece al filtrar por «Resuelta».

## Resultado obtenido
Coincide con lo esperado. El cuerpo recibido fue `{ estado: 'resuelta', motivo: 'Se compró el medicamento en la farmacia del barrio.' }`, sin envíos previos al intentar confirmar sin motivo. El contador bajó a «1 abierta» y se mantuvo así tras filtrar.

## Evidencia
![Captura al final del caso](evidencias/CU-N17.png)

## Observaciones
- Se simula la API de necesidades con un estado en memoria: el listado con `filter[activas]=true` cuenta solo pendientes y en proceso, de modo que el contador refleja lo que haría el servidor.
- En esta prueba el cambio va directo al servidor (en línea); el camino con cola sin conexión lo cubren las pruebas de `g3-cola-offline.spec.ts`.
- La captura muestra el final del recorrido: expediente con «1 abierta» y el listado filtrado por «Resuelta».
- También pasa en el proyecto «desktop».
