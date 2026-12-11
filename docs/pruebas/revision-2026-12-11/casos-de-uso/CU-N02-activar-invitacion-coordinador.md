# CU-N02 · Activar una invitación de coordinador

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · activación de invitación |
| Actor (rol) | Persona invitada como Coordinador de una organización |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N02 · Activar una invitación de coordinador: código, datos personales, contraseña y entrada a la cuenta» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el recorrido completo de quien recibe una invitación: activar con correo y código, completar sus datos (con el teléfono escrito «(809) 555 1234»), crear una contraseña válida, aceptar la invitación pendiente y terminar dentro del Inicio de la cuenta. Importa porque es la única forma de entrar de las personas invitadas y porque el teléfono debe guardarse normalizado.

## Precondiciones
- Un administrador ya invitó a la persona como Coordinador de «Fundación Esperanza» (membresía pendiente, perfil precargado con la cédula).
- La persona aún no tiene sesión.

## Datos de prueba
- Correo: `laura@example.test`; código de invitación: `123456`.
- Cédula precargada: `00112345678` (solo lectura).
- Nombres y apellidos: Laura María · Díaz Peña.
- Teléfono: `(809) 555 1234`.
- Contraseña: `Coordina#2026`.
- Cuenta: «Fundación Esperanza» (organización, rol Coordinador, prueba gratuita de 5 días, 3 adultos activos).

## Pasos
1. Abrir `/registro` («Confirma tu invitación»), escribir el correo y el código y pulsar «Continuar».
2. En «Tus datos personales» comprobar que la cédula viene de la invitación y no se puede editar; escribir nombres, apellidos y el teléfono; «Continuar».
3. En «Crea tu contraseña» escribir y confirmar la contraseña; comprobar que los cinco requisitos aparecen como cumplidos; marcar los términos y pulsar «Activar cuenta».
4. En «Mi perfil» ver el perfil con el teléfono formateado y la invitación «Te invitaron a Fundación Esperanza como Coordinador»; pulsar «Aceptar».
5. En el resumen de la cuenta pulsar «Abrir cuenta».

## Resultado esperado
- Tras activar, la app abre «Mi perfil» con «Laura María Díaz Peña» y el teléfono «809 555 1234».
- Aceptar la invitación muestra «Aceptaste la invitación a Fundación Esperanza.» y deja la cuenta como actual.
- «Abrir cuenta» lleva a `/operacion/4101/cuenta` (Inicio): título «Fundación Esperanza», saludo «Hola, Laura», «Te quedan 5 días de prueba» y «3 Adultos activos».
- La API recibe un solo `PATCH /me` con `{ nombres, apellidos, telefono: "8095551234" }` (sin rol, estado ni cédula), una sola contraseña guardada, la verificación de tipo `invite` y un solo `POST /me/membresias/41/aceptar`; no hay alta de usuario nueva (`signup`).

## Resultado obtenido
- Se cumplió todo lo esperado en las tres comprobaciones de pantalla y en las de red. El teléfono viajó como `8095551234`.

## Evidencia
![Captura al final del caso](evidencias/CU-N02.png)

## Observaciones
- Simulado: Supabase Auth (verificación del código `invite`, guardado de contraseña, sesión), la API (`/me`, membresías, contexto y conteos de la cuenta) y la edición del perfil (el simulador devuelve lo que se guarda con `PATCH /me`).
- La activación termina en «Mi perfil» y no directamente en Inicio: la invitación sigue pendiente hasta que la persona la acepta, como describe el contrato del backend para personas nuevas. El paso a Inicio se hace con «Abrir cuenta».
