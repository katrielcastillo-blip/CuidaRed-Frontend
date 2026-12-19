# CU-N06 · Persona con dos cuentas

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · cuentas del usuario (cambio de cuenta activa) |
| Actor (rol) | Persona con dos membresías: Administrador en «Fundación Alfa» y Coordinador en «Familia Beta» |
| Tipo de cuenta | Organización y Familia |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N06 · Persona con dos cuentas: al cambiar de cuenta, Inicio muestra solo lo de la nueva» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también ejecutado en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado (tras corregir un fallo) |

## Objetivo
Comprobar que una persona con dos cuentas puede cambiar de cuenta desde «Mi perfil», que la flecha «Volver» la lleva al Inicio de la cuenta elegida y que ese Inicio muestra el nombre, las cifras y el menú de la cuenta nueva, sin rastro de la anterior; que, si no cambia de cuenta, «Volver» sigue regresando a la pantalla desde la que llegó; y que la cuenta activa sigue a la dirección de la página.

## Precondiciones
- La persona tiene sesión y dos membresías activas con datos distintos.

## Datos de prueba
- Fundación Alfa (organización, Administrador y titular): 12 adultos activos, 5 necesidades, 7 alertas abiertas; menú con «Miembros».
- Familia Beta (familia, Coordinador): 2 adultos activos, 1 necesidad, 0 alertas abiertas; prueba gratuita con 4 días.
- Correo: `laura@example.test`.

## Pasos
1. Iniciar sesión: la app abre el Inicio de Fundación Alfa.
2. Pulsar «Mi cuenta» (Mi perfil) y elegir «Familia Beta» en «Mis cuentas».
3. Pulsar la flecha «Volver» de Mi perfil.
4. Sin cambiar de cuenta: abrir «Adultos» en el menú, entrar a Mi perfil y pulsar «Volver».
5. Abrir la primera cuenta por su dirección (`/operacion/4101/cuenta`), entrar a Mi perfil y comprobar cuál figura como actual; volver a elegir Familia Beta y pulsar «Abrir cuenta» en el resumen.

## Resultado esperado
- Inicio de Fundación Alfa: título «Fundación Alfa», 12 adultos activos, 7 alertas abiertas, 5 necesidades y «Miembros» en el menú.
- Al elegir Familia Beta, Mi perfil la marca como actual, el resumen cambia a «Resumen de Familia Beta» y la cuenta recordada pasa a `4102`.
- Al pulsar «Volver» la app abre el Inicio de la cuenta elegida: `/operacion/4102/cuenta`, título «Familia Beta» (el enlace «Volver» apunta justamente a esa dirección), y la cuenta recordada sigue siendo `4102`.
- El Inicio de Familia Beta muestra 2 adultos activos, 0 alertas abiertas, 1 necesidad y «Te quedan 4 días de prueba»; ningún texto de «Fundación Alfa»; y desde que se pulsa «Volver» no se consultan datos de la cuenta anterior.
- Sin cambiar de cuenta, «Volver» de Mi perfil regresa a la pantalla anterior (`/operacion/4102/envejecientes`), no al Inicio.
- Abrir la primera cuenta por su dirección la deja como cuenta actual en Mi perfil; «Abrir cuenta» lleva de nuevo al Inicio de Familia Beta.

## Resultado obtenido
- Se cumplió todo lo esperado, en «mobile» y en «desktop».
- Tras elegir Familia Beta en Mi perfil, la flecha «Volver» abrió `/operacion/4102/cuenta` con el título «Familia Beta», 2 adultos activos, 0 alertas abiertas, 1 necesidad y «Te quedan 4 días de prueba», sin ningún texto de «Fundación Alfa». La cuenta recordada siguió en `4102` y no hubo consultas a `/api/v1/cuentas/4101/…` después de pulsar «Volver».
- Sin cambiar de cuenta, «Volver» desde Mi perfil regresó a la pantalla de Adultos de Familia Beta, como antes.
- Abrir `/operacion/4101/cuenta` dejó a Fundación Alfa como cuenta actual en Mi perfil, y «Abrir cuenta» con Familia Beta elegida volvió a su Inicio. La captura final corresponde a ese último Inicio.

## Evidencia
![Captura al final del caso](evidencias/CU-N06.png)

## Observaciones
- **Fallo encontrado en la primera ejecución (defecto real de la app, no de la prueba).**
  - Pasos: iniciar sesión (abre el Inicio de Fundación Alfa, `/operacion/4101/cuenta`), pulsar «Mi cuenta», elegir «Familia Beta» y pulsar la flecha «Volver».
  - Esperado: abrir `/operacion/4102/cuenta` (Familia Beta), que es la dirección del propio enlace «Volver».
  - Obtenido: la app abrió `/operacion/4101/cuenta` («Fundación Alfa») y la cuenta activa volvió a Fundación Alfa, aunque la persona había elegido Familia Beta. Quien cambiaba de cuenta y volvía con la flecha veía la cuenta anterior sin aviso y perdía su elección; «Abrir cuenta» y la dirección directa sí funcionaban.
  - Causa: en `src/features/access-real/perfil-cuenta.tsx` el «Volver» de la vista principal se declaraba con `historial: true`, así que `EnlaceVolver` (`src/features/access-real/operacion/marco/barras.tsx`) hacía `navigate(-1)` en vez de seguir su enlace. La entrada anterior del historial era el Inicio de la cuenta de antes y, como la cuenta activa sigue a la dirección de la página (`src/features/access-real/connected-app.tsx`), la elección se revertía a Fundación Alfa.
  - En esa ejecución la prueba comprobaba el paso «Volver» con `expect.soft` y seguía por «Abrir cuenta» para revisar el resto; terminó fallida por esas dos aserciones (dirección y título).
- **Corrección aplicada** en `src/features/access-real/perfil-cuenta.tsx`: Mi perfil recuerda con qué cuenta se abrió cada entrada del historial (por su `key`, que se conserva al volver a ella con Atrás). Si la cuenta activa ya no es esa, «Volver» deja de retroceder en el historial (`historial: false`) y sigue su enlace, el Inicio de la cuenta elegida. Si la cuenta no cambió, retrocede como antes a la pantalla de la que se llegó (Inicio, Adultos, «Más»…). Las vistas «Editar mis datos» y «Cambiar contraseña» no cambian: su «Volver» sigue regresando a Mi perfil. `barras.tsx` no se modificó.
- La prueba ahora exige el paso «Volver» con aserciones normales (ya no `expect.soft`), sin el camino alterno, y añade el paso 4 para comprobar que, sin cambio de cuenta, «Volver» sigue usando el historial.
- Simulado: Supabase Auth, la API de cuentas, el contexto y los conteos del Inicio de cada cuenta. En la captura, la barra inferior aparece a media altura porque es una captura de página completa de una pantalla con barra fija.
