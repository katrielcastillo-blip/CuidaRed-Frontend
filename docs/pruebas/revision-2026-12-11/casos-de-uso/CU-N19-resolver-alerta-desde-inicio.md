# CU-N19 · El coordinador abre una alerta pendiente desde Inicio, la pone en atención y la resuelve con una nota

| Campo | Valor |
|---|---|
| Módulo | Alertas (Inicio y bandeja de alertas) |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N19 · El coordinador abre una alerta pendiente desde Inicio, la pone en atención y la resuelve con una nota» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el recorrido completo de una alerta: la coordinadora la ve entre las «Alertas activas» de Inicio, la abre, la pasa a «En atención» y la cierra con una nota de la acción tomada. Importa porque es la forma principal de atender un caso de riesgo, y la alerta resuelta no debe seguir apareciendo como pendiente ni contarse como abierta.

## Precondiciones
- Sesión iniciada como Laura Díaz, coordinadora de la cuenta «Fundación Manos Amigas» (Organización) con acceso operativo.
- La cuenta tiene los permisos `adultos:ver`, `alertas:ver` y `alertas:gestionar`.
- Hay dos alertas pendientes y ninguna resuelta.

## Datos de prueba
- Alerta 1: «Riesgo alto», adulta Juana Prueba, prioridad Alta, «Presión arterial alta en dos controles seguidos.», registrada hace 2 horas.
- Alerta 2: «Seguimiento familiar», adulto Pedro Ejemplo, prioridad Media, «Lleva 16 días sin recibir una visita.», registrada hace 30 horas.
- Nota de resolución: «Llamé a la hija, ajustamos la medicación con el médico y confirmó que Juana está estable.»

## Pasos
1. Iniciar sesión y abrir Inicio de la cuenta.
2. Revisar el bloque «Alertas activas» y la tarjeta «Alertas abiertas».
3. Tocar la alerta de Juana Prueba.
4. Pulsar «Iniciar atención» y luego «Confirmar inicio».
5. Pulsar «Resolver alerta», escribir la nota en «Acción tomada» y pulsar «Confirmar resolución».
6. Volver a Inicio con la pestaña «Inicio».

## Resultado esperado
- Inicio lista las dos alertas pendientes (la de Juana primero, la más reciente) y «Alertas abiertas» muestra 2.
- Tocar la alerta abre su detalle en `/alertas?alerta=<id>` con estado «Pendiente».
- Tras «Confirmar inicio» aparece «Alerta en atención.», el estado pasa a «En atención» y desaparece «Iniciar atención».
- Tras «Confirmar resolución» aparece «Alerta resuelta.», el estado es «Resuelta», se ve la nota y desaparece «Resolver alerta».
- La API recibe `POST …/en-atencion` con cuerpo `{}` y después `POST …/resolver` con `{ "accion_tomada": "<nota>" }`, en ese orden.
- En Inicio solo queda la alerta de Pedro Ejemplo entre las activas y «Alertas abiertas» baja a 1.

## Resultado obtenido
- Se cumplió todo lo esperado: las dos llamadas llegaron en orden con los cuerpos indicados, la alerta de Juana quedó «resuelta» y en Inicio quedó solo la de Pedro, con «Alertas abiertas» en 1.

## Evidencia
![Captura al final del caso](evidencias/CU-N19.png)

## Observaciones
- Se simula toda la API: la lista de alertas (con filtro por estado y orden), el detalle y las acciones de atención y resolución cambian el estado en memoria; el inicio de sesión de Supabase y la sesión del navegador también son simulados.
- La captura muestra el final del caso: Inicio con una sola alerta activa (Pedro Ejemplo) y el contador en 1.
- El mismo caso también pasa en el proyecto «desktop».
