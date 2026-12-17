# CU-N04 · Iniciar sesión cuando el servicio de autenticación no responde

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · inicio de sesión |
| Actor (rol) | Persona con cuenta (Coordinador de una organización) |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N04 · Iniciar sesión cuando el servicio de autenticación no responde: aviso de conexión y reintento» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que, si el servicio de autenticación no responde, el primer intento de inicio de sesión muestra un aviso de conexión (no «contraseña incorrecta»), no deja una sesión a medias, y que al volver el servicio la misma pantalla permite reintentar y lleva a la página privada que la persona había pedido. Importa para no hacer dudar a la gente de su contraseña cuando el fallo es de red.

## Precondiciones
- La persona tiene una cuenta y no tiene sesión.
- Va a abrir directamente una dirección privada (`/operacion/4101/aprende`).

## Datos de prueba
- Correo: `laura@example.test`; contraseña correcta: `Fuerte123!`.
- Dirección pedida: `/operacion/4101/aprende` («Aprende a usar CuidaRed»).
- Primer intento: la petición a Supabase se corta por completo (sin respuesta); segundo intento: el servicio responde.

## Pasos
1. Abrir `/operacion/4101/aprende` sin sesión: la app envía a `/inicio`.
2. Escribir correo y contraseña y pulsar «Iniciar sesión» (el servicio no responde).
3. Revisar el aviso, los campos y el estado de la pantalla.
4. Con el servicio de vuelta, escribir de nuevo la contraseña y pulsar «Iniciar sesión».

## Resultado esperado
- Primer intento: aviso «No se pudo conectar con CuidaRed. Revisa tu conexión e intenta de nuevo.», sin el texto «Correo o contraseña incorrectos»; sigue en `/inicio`, el correo conserva su valor, la contraseña queda vacía, el botón vuelve a estar activo, no se pide sesión de navegador y no queda sesión guardada.
- Segundo intento: entra y llega a la dirección pedida al principio, con el título «Aprende a usar CuidaRed» y sin el aviso de conexión.
- Se hicieron exactamente dos intentos contra Supabase: uno sin respuesta y uno correcto.

## Resultado obtenido
- Se cumplió todo lo esperado. La captura final muestra la pantalla «Aprende a usar CuidaRed» a la que llegó tras el reintento.

## Evidencia
![Captura al final del caso](evidencias/CU-N04.png)

## Observaciones
- Simulado: el corte de red se reproduce abortando la petición de inicio de sesión de Supabase (`internetdisconnected`); la API y la cuenta también son simuladas. Otros fallos del servicio (límite de intentos, servicio caído, correo sin confirmar) ya están cubiertos por la prueba de regresión `g2-acceso-cuentas.spec.ts`; este caso añade el reintento exitoso y el regreso a la página pedida.
- La captura final no muestra el aviso de conexión (se verifica durante el caso): muestra el estado final tras el reintento.
