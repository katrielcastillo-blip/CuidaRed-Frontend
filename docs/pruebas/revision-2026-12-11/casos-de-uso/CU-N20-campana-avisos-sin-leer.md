# CU-N20 · La campana muestra los avisos sin leer; al abrirlos se llega a cada alerta y el contador baja hasta cero

| Campo | Valor |
|---|---|
| Módulo | Notificaciones de alertas (campana del marco) |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Familia |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N20 · La campana muestra los avisos sin leer; al abrirlos se llega a cada alerta y el contador baja hasta cero» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que la campana de la barra superior avisa de las notificaciones sin leer, que tocar una notificación abre directamente la alerta correspondiente (enlace `?alerta=`) y que el contador baja a medida que se leen. Importa porque es la vía para enterarse de una alerta sin buscarla.

## Precondiciones
- Sesión iniciada como Laura Díaz, coordinadora de la cuenta «Familia Rodríguez» (Familia).
- Permisos `adultos:ver`, `alertas:ver` y `alertas:gestionar`; este rol recibe avisos de alertas, por eso ve la campana.

## Datos de prueba
- Alerta A: «Riesgo alto» de Juana Prueba. Alerta B: «Seguimiento familiar» de Pedro Ejemplo.
- Tres notificaciones: «Alerta de riesgo alto» (sin leer, alerta A), «Seguimiento familiar» (sin leer, alerta B) y «Alerta registrada» (ya leída).

## Pasos
1. Iniciar sesión y abrir Inicio.
2. Mirar la campana de la barra superior.
3. Tocar la campana para abrir «Notificaciones».
4. Tocar la notificación «Alerta de riesgo alto».
5. Mirar de nuevo la campana, tocarla y abrir la notificación «Seguimiento familiar».
6. Mirar la campana por última vez.

## Resultado esperado
- La campana se anuncia como «Notificaciones, 2 sin leer» y la bandeja muestra «Sin leer (2)».
- Al tocar la primera notificación se abre `/alertas?alerta=<alerta A>` con el detalle «Riesgo alto», y la campana pasa a «Notificaciones, 1 sin leer».
- La segunda notificación abre `/alertas?alerta=<alerta B>` con el detalle «Seguimiento familiar» y la campana queda como «Notificaciones», sin contador.
- La API recibe un `POST …/notificaciones-alerta/<id>/leer` por cada notificación abierta, en orden.

## Resultado obtenido
- Se cumplió todo lo esperado, incluidos los dos `POST …/leer` en orden y el contador 2 → 1 → sin contador.

## Evidencia
![Captura al final del caso](evidencias/CU-N20.png)

## Observaciones
- Se simula la API de notificaciones (listado con filtro «no leída», conteo y marca de lectura) y la de alertas; Supabase y la sesión del navegador también.
- La captura es el final del caso: el detalle de la alerta de Pedro Ejemplo con la campana ya sin contador. La barra inferior es fija y tapa parte del detalle en la imagen de página completa.
- El caso se hizo con el rol Coordinador porque en móvil «Alertas» es una pestaña de su barra inferior y la campana sigue visible al abrir la alerta. También pasa en «desktop».
