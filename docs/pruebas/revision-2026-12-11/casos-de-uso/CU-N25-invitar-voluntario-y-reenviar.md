# CU-N25 · El administrador invita a un voluntario y reenvía la invitación

| Campo | Valor |
|---|---|
| Módulo | Miembros de la cuenta (invitaciones) |
| Actor (rol) | Administrador (titular) de una organización |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N25 · El administrador invita a un voluntario y reenvía la invitación desde la lista de miembros» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en el proyecto «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que la persona administradora puede invitar a una persona nueva como Voluntario con correo, cédula, nombres, apellidos y rol, que la invitación aparece en la lista como pendiente, y que puede reenviar el código desde el perfil de esa persona. Incluye el caso en que el servidor limita los envíos seguidos (RATE_LIMITED), que debe mostrar el texto propio de invitaciones y permitir reintentar.

## Precondiciones
- La administradora Laura Díaz inició sesión y es titular de la cuenta «Fundación Esperanza» (organización) con el permiso para gestionar usuarios.
- La cuenta ya tiene 12 miembros (activos, uno inactivo y uno con invitación pendiente: Hugo Pendiente).

## Datos de prueba
- Correo: `Valeria.Gomez@Example.test` (la app lo envía en minúsculas)
- Cédula: `00311223344`
- Nombres y apellidos: Valeria Gómez
- Rol: Voluntario
- Reenvío: el primer intento recibe el error 429 `RATE_LIMITED`; el segundo recibe `{ resultado: "enviada" }`.

## Pasos
1. Entrar en Mi cuenta → Miembros de la cuenta. La lista indica «12 personas · Página 1 de 2».
2. Pulsar «Agregar miembros» y llenar correo, cédula, nombres, apellidos y rol «Voluntario».
3. Pulsar «Guardar y enviar invitación».
4. Filtrar la lista por estado «Invitación pendiente».
5. Abrir el perfil de Valeria Gómez (botón «Ver más») y pulsar «Reenviar invitación».
6. En la hoja «Reenviar la invitación a Valeria Gómez», pulsar «Reenviar código» (primer intento).
7. Pulsar «Reenviar código» otra vez (segundo intento).

## Resultado esperado
- Tras el paso 3: mensaje «Invitación enviada a valeria.gomez@example.test. Recibirá un código por correo para activar su cuenta.» y una sola petición `POST /cuentas/org-a/miembros` con el cuerpo `{ correo: "valeria.gomez@example.test", cedula: "00311223344", nombres: "Valeria", apellidos: "Gómez", rol: "voluntario" }` y la sesión del usuario (`Bearer`).
- La lista pasa a «13 personas»; con el filtro aparecen Hugo Pendiente y Valeria Gómez, ella con el rol Voluntario e «Invitación pendiente».
- Paso 6: alerta «Hiciste demasiadas invitaciones seguidas. Espera unos minutos e intenta de nuevo.», sin mostrar texto técnico del servidor.
- Paso 7: la hoja se cierra y la lista muestra «Se reenvió el código de invitación a Valeria Gómez.».
- Dos peticiones `POST /cuentas/org-a/miembros/500/reenviar-invitacion` con cuerpo vacío; el reenvío no crea una segunda invitación.

## Resultado obtenido
- Se cumplió todo lo esperado. El cuerpo enviado coincide exactamente con el contrato, el texto de límite de envíos es el específico de invitaciones y el reenvío funciona al reintentar.

## Evidencia
![Captura al final del caso](evidencias/CU-N25.png)

## Observaciones
- Se simulan Supabase Auth y toda la API de CuidaRed. El simulador base no conoce la ruta de reenvío, por lo que la prueba la simula: responde 429 la primera vez y «enviada» la segunda. No se envía ningún correo real.
- La captura muestra la lista filtrada por «Invitación pendiente» con el mensaje de reenvío.
