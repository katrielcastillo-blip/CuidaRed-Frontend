# CU-N08 · Agregar un contacto de emergencia con teléfono escrito con espacios y verlo normalizado en el expediente

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · contactos de emergencia |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Familia («Familia Rodríguez») |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N08 · Agregar un contacto de emergencia con teléfono escrito con espacios y verlo normalizado en el expediente» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que un teléfono escrito con espacios («829 555 0177») viaja al servidor normalizado («8295550177»), que el contacto aparece en el expediente con ese número y que puede designarse como contacto principal. Una normalización incorrecta haría que el servidor rechazara el contacto y que el enlace de llamada fallara.

## Precondiciones
- Sesión iniciada como Coordinador de una cuenta de Familia.
- Carmen Rodríguez tiene un único contacto, Elena Rodríguez (Hijo/a), que es el principal.

## Datos de prueba
- Nuevo contacto: Mateo Rodríguez, parentesco «Nieto/a», teléfono escrito «829 555 0177».

## Pasos
1. Abrir Adultos y el expediente de Carmen Rodríguez; el contacto de emergencia es Elena.
2. Abrir «Más acciones» → «Contactos» y pulsar «Añadir contacto».
3. Completar nombres, apellidos, parentesco y teléfono con espacios; pulsar «Guardar contacto».
4. Pulsar sobre Mateo en la lista, «Hacer principal» y «Confirmar contacto principal».
5. Volver al expediente y revisar «Contacto de emergencia».

## Resultado esperado
- El cuerpo enviado es exactamente `{ nombres: "Mateo", apellidos: "Rodríguez", parentesco: "Nieto/a", telefono: "8295550177" }` (sin espacios y sin marcar principal).
- La lista de contactos pasa de 1 a 2 y muestra «Nieto/a · 8295550177» con enlace `tel:8295550177`.
- Tras hacerlo principal se envía una sola petición de cambio de principal, Mateo queda primero en la lista y el Resumen del expediente muestra «Mateo Rodríguez · Nieto/a», «8295550177» y el enlace de llamada `tel:8295550177`.

## Resultado obtenido
- Se cumplió todo lo esperado, en mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N08.png)

## Observaciones
- Simulado: la API. El servidor simulado rechaza con 422 cualquier teléfono que no cumpla `^\+?[0-9]{10,15}$`, como el contrato, de modo que el caso falla si la normalización se pierde.
- El Resumen solo muestra al contacto principal; por eso el caso añade el paso de hacerlo principal para ver al contacto nuevo «en el expediente».
