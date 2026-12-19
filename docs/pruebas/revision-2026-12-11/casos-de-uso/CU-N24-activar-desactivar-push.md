# CU-N24 · Activar las notificaciones push del dispositivo, con permiso concedido, y luego desactivarlas

| Campo | Valor |
|---|---|
| Módulo | Alertas · Notificaciones (avisos Web Push) |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-alertas-agenda.spec.ts` › «CU-N24 · Activar las notificaciones push del dispositivo, con permiso concedido, y luego desactivarlas» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640, backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que desde la bandeja «Notificaciones» se puede activar el aviso del sistema en este dispositivo (la app pide el permiso al navegador, registra la suscripción en el servidor) y desactivarlo después (el servidor revoca el dispositivo y el navegador cancela la suscripción).

## Precondiciones
- Sesión iniciada como Laura Díaz, coordinadora de la cuenta «Fundación Manos Amigas» (Organización), con `alertas:ver` y `alertas:gestionar`.
- El servidor tiene los avisos push habilitados y entrega una clave pública válida.
- El navegador (simulado) es compatible y su permiso de notificaciones está sin decidir («default»).

## Datos de prueba
- Dispositivo: endpoint `https://fcm.googleapis.com/fcm/send/telefono-de-laura`, claves `p256dh: publica-prueba` y `auth: auth-prueba`.
- Sin notificaciones de alertas en la bandeja.

## Pasos
1. Iniciar sesión, abrir Inicio, entrar a «Alertas» y elegir la bandeja «Notificaciones».
2. Leer el panel «Avisos en este dispositivo» y pulsar «Activar notificaciones».
3. Pulsar «Desactivar notificaciones».
4. Recargar la página.

## Resultado esperado
- Antes de activar, el panel dice «Activa los avisos para recibirlos aunque CuidaRed esté cerrada.», el permiso del navegador es «default» y el servidor no tiene suscripciones.
- Al activar, el navegador recibe la solicitud de suscripción con el permiso aún sin decidir, lo concede, y el servidor recibe `POST /notificaciones-push/suscripciones` con `{ endpoint, keys: { p256dh, auth } }`. Se muestra «Notificaciones activadas para este dispositivo.», el texto «Los avisos están activos para este dispositivo.» y el botón «Desactivar notificaciones». El permiso queda en «granted».
- Al desactivar, el servidor recibe `POST /notificaciones-push/suscripciones/revocar` con `{ endpoint }`, el navegador cancela su suscripción, se muestra «Notificaciones de este dispositivo desactivadas.» y vuelve el botón «Activar notificaciones». El permiso del navegador se mantiene «granted».
- Tras recargar, el dispositivo sigue sin suscripción activa y puede activarse de nuevo.

## Resultado obtenido
- Se cumplió todo lo esperado, incluida la secuencia de eventos del navegador (suscribir, luego cancelar) y las dos llamadas al servidor con los cuerpos indicados.

## Evidencia
![Captura al final del caso](evidencias/CU-N24.png)

## Observaciones
- Se simula el navegador: `Notification` (permiso «default» que pasa a «granted» al suscribirse, como si la persona aceptara el aviso), `PushManager` y el service worker (`navigator.serviceWorker.getRegistration`) se reemplazan con un script de inicio, y la suscripción se guarda en `localStorage`. No se envía ninguna notificación real ni se usa un servicio push externo.
- También se simulan los endpoints `/notificaciones-push/configuracion`, `/suscripciones`, `/suscripciones/estado` y `/suscripciones/revocar`, además de Supabase y la API de alertas.
- La captura es el final del caso: la bandeja tras recargar, con el botón «Activar notificaciones» de nuevo disponible. También pasa en «desktop».
