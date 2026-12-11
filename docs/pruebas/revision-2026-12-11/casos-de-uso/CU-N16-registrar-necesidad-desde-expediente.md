# CU-N16 · Registrar una necesidad desde el expediente y verla en el módulo Necesidades

| Campo | Valor |
|---|---|
| Módulo | Necesidades (expediente del adulto y módulo Necesidades) |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N16 · Se registra una necesidad desde el expediente con tipo, prioridad y responsable y se ve en el módulo Necesidades» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que se puede registrar una necesidad de una persona mayor desde su propio expediente, indicando categoría, prioridad y responsable, y que esa misma necesidad aparece luego en el módulo general de Necesidades de la cuenta con los datos correctos.

## Precondiciones
- Sesión de un Coordinador con permisos `adultos:ver`, `necesidades:ver`, `necesidades:registrar` y `necesidades:actualizar`.
- Existe el adulto Juana Prueba, sin necesidades abiertas.
- Catálogos: categorías Alimentación y Medicamentos; prioridades Baja, Media y Alta; la persona Mariana Reyes puede ser responsable.

## Datos de prueba
- Categoría «Medicamentos», necesidad «Medicamentos (general)», prioridad «Alta».
- Descripción: «Se terminó la pastilla de la presión; hay que comprarla esta semana.»
- Responsable: Mariana Reyes.

## Pasos
1. Abrir «Adultos», entrar al expediente de Juana Prueba y comprobar que el indicador dice «0 abiertas».
2. Abrir la pestaña «Necesidades» y pulsar «Registrar necesidad».
3. Comprobar que el formulario no vuelve a pedir el adulto mayor.
4. Elegir categoría, necesidad del catálogo y prioridad; escribir la descripción.
5. Abrir «Datos opcionales», elegir a Mariana Reyes como responsable y pulsar «Registrar necesidad».
6. Volver a la lista del expediente y revisar el indicador.
7. Ir al módulo «Necesidades» y abrir la necesidad.

## Resultado esperado
- La petición de alta lleva solo los datos elegidos, sin el adulto en el cuerpo (va en la ruta).
- Al registrar se abre el detalle: estado Pendiente, prioridad Alta, responsable Mariana Reyes.
- El indicador del expediente pasa de «0 abiertas» a «1 abierta».
- En el módulo Necesidades aparece la tarjeta «Medicamentos (general)» de Juana Prueba con «Prioridad Alta» y estado Pendiente, y su detalle muestra la descripción y la responsable.

## Resultado obtenido
Coincide con lo esperado. Cuerpo recibido: `{ necesidad_id: 4, prioridad_id: 3, descripcion: 'Se terminó la pastilla de la presión; hay que comprarla esta semana.', usuario_responsable_id: <Mariana> }`, enviado una sola vez. El indicador cambió a «1 abierta» y la necesidad se encontró en el módulo con todos sus datos.

## Evidencia
![Captura al final del caso](evidencias/CU-N16.png)

## Observaciones
- Se simulan la API de necesidades (alta, listado con filtros `envejeciente_id`/`activas`, detalle, historial, candidatos a responsable) y los catálogos; los datos viven en memoria durante la prueba.
- Las validaciones del servidor (permiso sobre el adulto, consentimiento, estado del expediente) no se ejercitan.
- La fecha «Registrada» de la captura es la del reloj de la máquina que ejecutó la prueba.
- También pasa en el proyecto «desktop».
