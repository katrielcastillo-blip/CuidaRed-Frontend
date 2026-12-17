# CU-N18 · Autorizar la solicitud de visita de un familiar eligiendo adulto y responsable

| Campo | Valor |
|---|---|
| Módulo | Solicitudes de visita (bandeja interna) y Visitas |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-visitas.spec.ts` › «CU-N18 · El coordinador autoriza la solicitud de visita de un familiar eligiendo adulto y responsable y la visita queda programada» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que una solicitud de visita de una persona externa (un familiar, no una institución) se puede autorizar eligiendo el expediente del adulto y el responsable, que la solicitud pasa a «Autorizada» y que la visita resultante queda programada y visible en Visitas.

## Precondiciones
- Sesión de un Coordinador de una Organización con permisos `adultos:ver`, `visitas:ver` y `visitas:autorizar`.
- Hay una solicitud pendiente de Ana Prueba para visitar a «Juana Prueba», dentro de dos días a las 09:00, motivo «Visita de su hija» (tipo personal).
- Hay dos adultos activos (Juana Prueba y Pedro Núñez) y dos posibles responsables (Patricia Reyes, cuidadora, y Luis Gómez, voluntario).

## Datos de prueba
- Expediente elegido: Juana Prueba. Responsable: Patricia Reyes.
- Fecha y hora autorizadas: las propuestas (pasado mañana, 09:00).

## Pasos
1. Abrir el módulo «Solicitudes» y comprobar que muestra la solicitud pendiente de Ana Prueba.
2. Pulsar «Autorizar».
3. Comprobar que, al ser una solicitud de familiar, se pide el expediente del adulto y que «Autorizar y programar» está desactivado.
4. Elegir el expediente de Juana Prueba; el botón sigue desactivado hasta elegir responsable.
5. Elegir a Patricia Reyes y pulsar «Autorizar y programar».
6. Filtrar por «Pendiente» y luego por «Autorizada».
7. Abrir «Visitas» y la pestaña «Próximas».

## Resultado esperado
- Aparece «Solicitud autorizada y visita programada.» y la tarjeta pasa a «Autorizada», sin botón «Autorizar».
- La petición lleva el expediente, el responsable, la fecha y la hora.
- «Pendiente» queda vacío («Sin solicitudes en este estado.») y «Autorizada» contiene la solicitud.
- En Visitas > Próximas figura «Juana Prueba · 09:00 a.m. · fecha propuesta».

## Resultado obtenido
Coincide con lo esperado. Cuerpo recibido: `{ envejeciente_id: <Juana>, participante_id: <Patricia>, fecha: <pasado mañana>, hora: '09:00' }`. La solicitud quedó autorizada y la visita aparece en «Próximas» con el contador de visitas próximas en 1.

## Evidencia
![Captura al final del caso](evidencias/CU-N18.png)

## Observaciones
- Se simula la API de solicitudes y de visitas con un estado en memoria: al autorizar, la solicitud cambia a «autorizada» y se crea la visita programada que luego devuelve el listado de visitas.
- La solicitud se carga ya hecha; no se recorre el formulario público de la portada (lo cubre `portada-visitas.spec.ts`).
- En la captura, la tarjeta de la visita queda parcialmente tapada por la barra inferior de navegación: es un efecto de la captura de página completa con elementos fijos, no un fallo de la pantalla.
- También pasa en el proyecto «desktop».
