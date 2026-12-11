# CU-N12 · Dar de baja un adulto (inactivar y retirar su consentimiento) y comprobar que deja de aparecer entre los activos

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · estado del expediente |
| Actor (rol) | Administrador |
| Tipo de cuenta | Organización («Fundación Esperanza») |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N12 · Dar de baja un adulto (inactivar y retirar su consentimiento) y comprobar que deja de aparecer entre los activos» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
La app ofrece dos formas de dar de baja a un adulto: cambiar su estado a inactivo (con motivo) y registrar el retiro del consentimiento. El caso comprueba ambas y que, tras cada una, la persona ya no aparece en la lista de activos.

## Precondiciones
- Sesión de Administrador con `adultos:desactivar`.
- Tres adultos activos: Ana Beltré, Pedro Ramos y Carmen Santana.

## Datos de prueba
- Inactivar a Pedro Ramos con el motivo «Se mudó con un familiar a Santiago.»
- Retiro de consentimiento de Carmen Santana con el motivo «La familia decidió cambiar de organización.»

## Pasos
1. En Adultos, filtrar por «Activos»: aparecen 3.
2. Abrir a Pedro Ramos → «Más acciones» → «Cambiar estado» → «Inactivar perfil», escribir el motivo y «Confirmar cambio».
3. Volver a la lista (sigue filtrada por «Activos») y revisar también «Inactivos».
4. Abrir a Carmen Santana → «Más acciones» → «Registrar retiro del consentimiento», escribir el motivo y «Confirmar retiro».
5. Abrir «Ver retiros de consentimiento», volver y revisar los filtros «Activos» y «Todos».

## Resultado esperado
- Inactivar envía `{ estado: "inactivo", motivo: "Se mudó con un familiar a Santiago." }`; el perfil muestra «Inactivo»; en «Activos» quedan 2 y Pedro aparece en «Inactivos».
- El retiro envía `{ motivo: "La familia decidió cambiar de organización." }`, regresa a la lista y la constancia muestra a Carmen Santana con su motivo.
- Estado final: «Activos» muestra solo a Ana Beltré («1 expediente»); Pedro no está; Carmen no aparece ni en «Todos» (que muestra 2).

## Resultado obtenido
- Se cumplió todo lo esperado, en mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N12.png)

## Observaciones
- Simulado: la API. Al retirar el consentimiento el servidor simulado saca el expediente de la lista y lo añade a las constancias, según el contrato; la cascada real (cancelar tareas, alertas y visitas pendientes) no se simula.
- Fallecimiento es otra baja posible («Registrar fallecimiento»); no se cubre en este caso.
