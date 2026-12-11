# CU-N01 · Crear una cuenta de organización

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · registro de titular |
| Actor (rol) | Persona visitante (sin sesión) que pasa a ser Administrador y titular de la organización |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N01 · Crear una cuenta de organización: registro público completo con el teléfono normalizado» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que una persona sin cuenta puede registrar una organización de punta a punta desde la portada pública (tipo de cuenta, datos personales, contraseña, código del correo y datos de la organización), y que el teléfono institucional escrito como «809-555-1234» llega a la API ya normalizado («8095551234»). Importa porque la base de datos rechaza teléfonos con guiones o espacios.

## Precondiciones
- La persona no tiene sesión abierta ni cuenta previa.
- El registro de cuentas está habilitado en el servicio de autenticación (simulado).
- Los catálogos de categorías, provincias y municipios responden (simulados).

## Datos de prueba
- Cédula: `402-1234567-8` (la pantalla la deja en `40212345678`).
- Nombres y apellidos: Marta · Reyes Santana.
- Correo: `Marta.Reyes@Example.test` (se envía en minúsculas).
- Contraseña: `Esperanza#2026`; código del correo: `482913`.
- Organización: «Fundación Esperanza Viva», tipo «Fundación u ONG», provincia Santiago, municipio Santiago de los Caballeros, dirección «Calle del Sol 15, Los Jardines».
- Teléfono institucional: `809-555-1234`.

## Pasos
1. Abrir la portada (`/`) y pulsar «Crear cuenta» en el pie de página.
2. En «¿Para quién vas a usar CuidaRed?» elegir «Organización» (aparece el texto de la persona administradora) y pulsar «Continuar».
3. En «Tus datos personales» llenar cédula, nombres, apellidos y correo; «Continuar».
4. En «Crea tu contraseña» escribir y confirmar la contraseña, marcar la aceptación de términos y pulsar «Registrarme».
5. En «Confirma tu correo» comprobar que se muestra el correo en minúsculas, escribir el código y pulsar «Verificar correo».
6. En «Datos de la cuenta» llenar nombre, tipo de organización, teléfono institucional, provincia, municipio y dirección; pulsar «Guardar organización».

## Resultado esperado
- La app termina en «Mi perfil» (`/cuenta`) con la organización nueva como cuenta activa («Actual»), el rol «Administrador · titular», la suscripción «Prueba gratuita» y el aviso «La prueba gratuita termina el …».
- El alta de Supabase recibe el correo en minúsculas y los datos del perfil (cédula sin guiones, nombres, apellidos); la verificación recibe el código y el tipo `signup`.
- `POST /cuentas` recibe exactamente: `tipo`, `nombre`, `categoria_cuenta_id` (4), `municipio_cod` (`2501`), `direccion` y `telefono` = `8095551234`, con el token de la sesión del código.

## Resultado obtenido
- Se cumplió todo lo esperado. La pantalla final muestra «Marta Reyes Santana», la cuenta «Fundación Esperanza Viva» marcada como actual, «Administrador · titular», «Prueba gratuita» y la fecha de fin de la prueba.
- `POST /cuentas` llevó `telefono: "8095551234"` y el cuerpo estricto del contrato (sin titular, rol, estado ni plan).

## Evidencia
![Captura al final del caso](evidencias/CU-N01.png)

## Observaciones
- Simulado: Supabase Auth (alta, verificación del código, sesión), la API de cuentas y catálogos, y el perfil devuelto por `GET /me` (se configuró con los datos de Marta). El correo con el código no se envía: el código `482913` lo acepta el simulador.
- No existe una pantalla de «espera» posterior al alta: tras guardar la organización la app abre directamente «Mi perfil» con la cuenta activa y su prueba gratuita. Esa es la pantalla de confirmación que se verifica.
- La fecha de fin de la prueba se calcula a 7 días de la ejecución para que el texto no dependa del día.
