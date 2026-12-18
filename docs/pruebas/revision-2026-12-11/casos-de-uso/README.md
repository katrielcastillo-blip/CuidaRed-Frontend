# Casos de uso nuevos (CU-N01 a CU-N30)

Pruebas de extremo a extremo hechas el 11 de diciembre de 2026, después de la revisión y las correcciones descritas en [`../INFORME-FALLOS-CORREGIDOS.md`](../INFORME-FALLOS-CORREGIDOS.md). Son 30 recorridos que las suites anteriores no cubrían. Cada uno tiene su documento (objetivo, precondiciones, datos, pasos, resultado esperado y obtenido, evidencia) y su prueba automatizada.

## Resultado

| | |
|---|---|
| Casos ejecutados | 30 |
| Aprobados en la primera ejecución | 29 |
| Fallo real de la app encontrado | 1 (CU-N06), corregido y aprobado en la segunda ejecución |
| Proyectos | `mobile` (360×640) y `desktop`: cada caso corre en ambos |

## Entorno y alcance
- **Pruebas:** Playwright con Chromium sobre la app en modo conectado (`playwright.access.config.ts`).
- **Simulación:** el backend (`/api`) y Supabase se simulan con `page.route`. Los simuladores aplican las reglas de los contratos de `CuidaRed-Backend/docs/contratos` (cuerpos estrictos, formatos, transiciones de estado), así que un cuerpo mal formado hace fallar el caso.
- **Qué no comprueban:** no tocan la base de datos real ni el proyecto de Supabase, así que no prueban el backend real, la base de datos ni el correo.
- **Evidencias:** cada caso guarda una captura al final, solo en el proyecto `mobile` y solo cuando se pide (variable `CUIDARED_EVIDENCIAS`).

Para repetirlos:

```bash
# Ejecutar los 30 casos (móvil y escritorio)
npx playwright test --config playwright.access.config.ts tests/access/cu-*.spec.ts

# Regenerar las capturas de evidencia
CUIDARED_EVIDENCIAS=1 npx playwright test --config playwright.access.config.ts tests/access/cu-*.spec.ts --project=mobile
```

## Índice

| Caso | Módulo | Actor | Resultado |
|---|---|---|---|
| [CU-N01 · Crear una cuenta de organización](CU-N01-crear-organizacion.md) | Acceso · registro | Visitante que pasa a titular | Aprobado |
| [CU-N02 · Activar una invitación de coordinador](CU-N02-activar-invitacion-coordinador.md) | Acceso · activación | Coordinador invitado | Aprobado |
| [CU-N03 · Recuperar la contraseña](CU-N03-recuperar-contrasena.md) | Acceso · recuperación | Coordinador | Aprobado |
| [CU-N04 · Iniciar sesión con el servicio de autenticación caído](CU-N04-login-servicio-caido.md) | Acceso · inicio de sesión | Coordinador | Aprobado |
| [CU-N05 · Mi perfil: editar datos y cambiar la contraseña](CU-N05-mi-perfil.md) | Mi perfil | Administrador | Aprobado |
| [CU-N06 · Persona con dos cuentas](CU-N06-persona-con-dos-cuentas.md) | Cuentas · cambio de cuenta activa | Administrador / Coordinador | Aprobado tras corregir un fallo |
| [CU-N07 · Registrar un adulto mayor con el asistente de 3 pasos](CU-N07-registrar-adulto-asistente-3-pasos.md) | Adultos · alta | Coordinador | Aprobado |
| [CU-N08 · Contacto de emergencia con teléfono normalizado](CU-N08-contacto-emergencia-telefono-normalizado.md) | Adultos · contactos | Coordinador | Aprobado |
| [CU-N09 · Evaluación de riesgo con factores](CU-N09-evaluacion-riesgo-con-factores.md) | Adultos · riesgo | Coordinador | Aprobado |
| [CU-N10 · Suspender y finalizar indicaciones médicas](CU-N10-indicaciones-suspender-finalizar.md) | Adultos · indicaciones | Cuidador | Aprobado |
| [CU-N11 · Informe médico en PDF con nombre muy largo](CU-N11-informe-medico-pdf-nombre-largo.md) | Adultos · informe médico | Coordinador | Aprobado |
| [CU-N12 · Dar de baja a un adulto](CU-N12-baja-adulto-no-aparece-en-activos.md) | Adultos · estado | Administrador | Aprobado |
| [CU-N13 · Programar una visita para mañana](CU-N13-programar-visita-manana.md) | Visitas · programación | Coordinador | Aprobado |
| [CU-N14 · Registrar una visita en línea con foto](CU-N14-registrar-visita-en-linea.md) | Visitas · registro | Cuidador | Aprobado |
| [CU-N15 · Visita sin conexión y sincronización](CU-N15-visita-sin-conexion-y-sincronizacion.md) | Visitas · sin conexión | Cuidador | Aprobado |
| [CU-N16 · Registrar una necesidad desde el expediente](CU-N16-registrar-necesidad-desde-expediente.md) | Necesidades | Coordinador | Aprobado |
| [CU-N17 · Resolver una necesidad y ver bajar el contador](CU-N17-resolver-necesidad-contador.md) | Necesidades | Cuidador | Aprobado |
| [CU-N18 · Autorizar la solicitud de visita de un familiar](CU-N18-autorizar-solicitud-de-familiar.md) | Solicitudes de visita | Coordinador | Aprobado |
| [CU-N19 · Resolver una alerta desde Inicio](CU-N19-resolver-alerta-desde-inicio.md) | Alertas | Coordinador | Aprobado |
| [CU-N20 · Campana de avisos sin leer](CU-N20-campana-avisos-sin-leer.md) | Notificaciones | Coordinador | Aprobado |
| [CU-N21 · Tarea semanal en «Hoy y próximas»](CU-N21-tarea-semanal-hoy.md) | Agenda | Coordinador | Aprobado |
| [CU-N22 · El cuidador completa una tarea](CU-N22-cuidador-completa-tarea.md) | Agenda | Cuidador | Aprobado |
| [CU-N23 · Tareas vencidas en «Días anteriores»](CU-N23-dias-anteriores-vencidas.md) | Agenda | Coordinador | Aprobado |
| [CU-N24 · Activar y desactivar notificaciones push](CU-N24-activar-desactivar-push.md) | Notificaciones push | Coordinador | Aprobado |
| [CU-N25 · Invitar a un voluntario y reenviar la invitación](CU-N25-invitar-voluntario-y-reenviar.md) | Miembros | Administrador | Aprobado |
| [CU-N26 · Cambiar el rol de un miembro y desactivarlo](CU-N26-cambiar-rol-y-desactivar-miembro.md) | Miembros | Administrador | Aprobado |
| [CU-N27 · Umbral de días sin visita en Configuración](CU-N27-configuracion-organizacion-umbral.md) | Configuración | Administrador | Aprobado |
| [CU-N28 · Reporte por municipio exportado en CSV](CU-N28-reporte-municipio-csv.md) | Reportes | Administrador | Aprobado |
| [CU-N29 · De la prueba gratuita a un plan de pago](CU-N29-plan-de-prueba-a-plan-de-pago.md) | Suscripción | Administrador titular | Aprobado |
| [CU-N30 · Ayuda, accesibilidad y preguntas frecuentes](CU-N30-ayuda-accesibilidad-y-preguntas.md) | Marco de la app | Administrador | Aprobado |

## Pruebas automatizadas

| Archivo | Casos |
|---|---|
| `tests/access/cu-acceso.spec.ts` | CU-N01 a CU-N06 |
| `tests/access/cu-adultos.spec.ts` | CU-N07 a CU-N12 |
| `tests/access/cu-visitas.spec.ts` | CU-N13 a CU-N18 |
| `tests/access/cu-alertas-agenda.spec.ts` | CU-N19 a CU-N24 |
| `tests/access/cu-administracion.spec.ts` | CU-N25 a CU-N30 |

## Observaciones de los casos
- **CU-N06:** al cambiar de cuenta en «Mi perfil», la flecha «Volver» regresaba a la cuenta anterior. Se corrigió; los detalles están en su documento.
- **CU-N09:** la barra de puntaje de la pestaña Riesgo toma el color del nivel global vigente, no el de la última evaluación (42 puntos, nivel medio, se ve en rojo si el nivel global es alto). Puede ser intencional; queda anotado para revisarlo con diseño.
- **Capturas de página completa:** en algunas, la barra inferior fija aparece encima del contenido. Es un efecto de la captura, no de la app.
