# CU-N14 · Iniciar y registrar una visita en línea con observaciones y una foto

| Campo | Valor |
|---|---|
| Módulo | Visitas (inicio, registro de realización y evidencias) |
| Actor (rol) | Cuidador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N14 · La cuidadora inicia y registra una visita en línea con observaciones y una foto, y la visita queda completada» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el flujo normal de campo con conexión: la cuidadora inicia una visita que le fue autorizada, adjunta una foto pequeña como evidencia, registra el estado de la persona mayor con su observación y deja la visita completada. Se verifican los cuerpos exactos que viajan al servidor y que, estando en línea, no se usa la cola de sincronización.

## Precondiciones
- Sesión iniciada por una persona con rol Cuidador, permisos `visitas:ver`, `visitas:registrar` y `sync:usar`.
- Visita «Control mensual de bienestar» de hoy, 09:00–10:00, en estado programada, autorizada, con la cuidadora como participante y Juana Prueba como adulto.
- Hay conexión.

## Datos de prueba
- Foto: `foto-visita.png`, imagen PNG de 1×1 píxel (unos 70 bytes), muy por debajo del límite de 5 MB.
- Estado en la visita: «Estable».
- Observación: «Se mostró animada, almorzó completo y tomó sus medicamentos.»
- Aspectos verificados: «Alimentación adecuada» y «Toma de medicamentos».

## Pasos
1. Abrir «Visitas» y tocar la visita «Control mensual de bienestar» en el listado.
2. Pulsar «Iniciar visita»; la etiqueta pasa a «En curso».
3. Pulsar «Registrar realización», elegir «Estable», escribir la observación y marcar los dos aspectos verificados.
4. En la misma pantalla, pulsar «Adjuntar foto o archivo» y elegir `foto-visita.png`; subir la foto no envía el registro ni borra lo escrito.
5. Pulsar «Registrar visita».

## Resultado esperado
- Iniciar envía un cuerpo vacío al servidor.
- La foto se prepara con su nombre, tipo y tamaño reales, se sube al almacenamiento y se registra con su ruta; aparece en la lista de evidencias como «Por validar».
- El registro envía el adulto, el estado general, la observación y la lista de aspectos verificados.
- La visita queda «Completada» con la observación, los aspectos verificados y la evidencia visibles.
- No se usa la cola: ninguna petición a `/sync` y nada guardado en el teléfono.

## Resultado obtenido
Coincide con lo esperado. Cuerpos recibidos: iniciar `{}`; solicitud de subida `{ nombre_archivo: 'foto-visita.png', tipo_mime: 'image/png', tamano_bytes: <tamaño del archivo> }`; registro de la evidencia con los mismos datos más `ruta: visitas/<id>/foto-visita.png`; registrar `{ detalles: [{ envejeciente_id, estado_general: 'estable', observacion }], checklist: ['alimentacion', 'medicamentos'] }`. Hubo una sola subida al almacenamiento, ninguna llamada a `/sync` y cero capturas en IndexedDB.

## Evidencia
![Captura al final del caso](evidencias/CU-N14.png)

## Observaciones
- Se simulan la API de visitas (con una pequeña máquina de estados programada → en curso → completada), la preparación de la subida y el almacenamiento de archivos de Supabase; el archivo no llega a ningún bucket real.
- Las horas de inicio (09:04) y fin (09:50) que aparecen en la captura las inventa el simulador; en línea es el servidor quien las asigna.
- La reducción de fotos grandes tiene su propia prueba (`g3-solicitudes-evidencias.spec.ts`); aquí se cubre el caso de una foto pequeña que se envía sin cambios.
- También pasa en el proyecto «desktop».
- Actualizado tras el rediseño de Visitas (fase 3, 11/12/2026): la foto se adjunta dentro de «Registrar visita», como en el Figma, y la prueba marca las opciones por su nombre accesible.
