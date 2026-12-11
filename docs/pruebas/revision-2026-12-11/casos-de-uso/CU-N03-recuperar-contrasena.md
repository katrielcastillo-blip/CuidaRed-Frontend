# CU-N03 · Recuperar la contraseña

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · recuperación de contraseña |
| Actor (rol) | Persona con cuenta que olvidó su contraseña (Coordinador de una organización) |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N03 · Recuperar la contraseña: pedir el código, crear la nueva y entrar con ella» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que quien olvidó su contraseña puede pedir un código, crear una contraseña nueva, ver el aviso «Contraseña actualizada», y que desde ese momento solo la contraseña nueva inicia sesión (la anterior se rechaza). Importa porque es la única salida para quien no puede entrar.

## Precondiciones
- Existe una cuenta con sesión cerrada, y el servicio de autenticación responde.

## Datos de prueba
- Correo: `laura@example.test`.
- Contraseña anterior: `Fuerte123!`; contraseña nueva: `Cuidado#2026`.
- Código de recuperación: `654321`.
- Cuenta: «Fundación Esperanza» (8 adultos activos).

## Pasos
1. Abrir `/inicio` y pulsar «¿Olvidaste tu contraseña?».
2. Escribir el correo y pulsar «Enviar código»; leer el aviso genérico y pulsar «Ingresar el código».
3. En «Restablecer contraseña» escribir correo, código, contraseña nueva y su confirmación; pulsar «Guardar nueva contraseña».
4. Ver el aviso en el acceso e intentar iniciar sesión con la contraseña anterior.
5. Iniciar sesión con la contraseña nueva.

## Resultado esperado
- Tras pedir el código aparece «Si el correo pertenece a una cuenta, recibirás un código para restablecer tu contraseña.» (no revela si el correo existe).
- Al guardar, la app vuelve a `/inicio` con «Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña.», sin sesión abierta y tras un cierre global de sesiones.
- Con la contraseña anterior: «Correo o contraseña incorrectos.»
- Con la nueva: entra al Inicio de la cuenta (`/operacion/4101/cuenta`) con «Fundación Esperanza» y «8 Adultos activos».
- Supabase recibe la verificación de tipo `recovery` con el código y el correo, y exactamente un cambio de contraseña a `Cuidado#2026`.

## Resultado obtenido
- Se cumplió todo lo esperado, incluido el rechazo de la contraseña anterior y el acceso con la nueva.

## Evidencia
![Captura al final del caso](evidencias/CU-N03.png)

## Observaciones
- Simulado: Supabase Auth completo (solicitud del código, verificación, cambio de contraseña y cierre de sesiones). Para que el caso tenga valor se simuló una contraseña «viva»: solo la última guardada con `PUT /user` permite iniciar sesión, como haría Supabase. El correo con el código no se envía.
- El acceso con la nueva contraseña verifica que el cambio se aplicó, no el correo real.
