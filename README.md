<p align="center">
  <img src="public/brand/logo.png" alt="CuidaRed · Seguimiento Comunitario" width="280" />
</p>

# CuidaRed: frontend (PWA) · v1.0.0

**CuidaRed** es una Aplicación Web Progresiva (PWA) *mobile-first* para el **seguimiento comunitario de adultos mayores vulnerables** en la República Dominicana. Permite a organizaciones comunitarias, iglesias, fundaciones, juntas de vecinos, voluntarios y familiares responsables registrar perfiles, gestionar visitas, registrar necesidades pendientes, recibir alertas sobre casos prioritarios, consultar un resumen del seguimiento y emitir reportes, con control de acceso por rol y funcionamiento sin conexión.

> CuidaRed no sustituye servicios médicos, instituciones públicas ni organismos de emergencia.

Proyecto académico del curso **IDS352-01 Anteproyecto de Grado**, Instituto Tecnológico de Santo Domingo (**INTEC**), 2026. Especificación: *SRS CuidaRed, Sprint 7*.

## Estado de integración del backend

El contrato de errores, paginación, orden y filtros está definido en [Convenciones de API — CR-162](../CuidaRed-Backend/docs/CONVENCIONES-API.md), aprobado por el usuario el 31/10/2026. El cliente conectado distingue 401/403/404 y dispone de `apiPage` para los listados que se integren en las siguientes fases.

El acceso conectado es el modo predeterminado. Incluye activación de invitaciones con códigos de Supabase, inicio de sesión, recuperación y perfil propio. Desde **Mi cuenta → Abrir cuenta** se accede a las pantallas conectadas de cuentas, expedientes, visitas y agenda. Para probar los cambios de `Edgardo-CuidaRed-Desarrollo` se necesita la API de esa misma rama y sus propuestas de persistencia aprobadas. Las capturas offline de visitas autorizadas se conservan en la pestaña de la sesión. El prototipo sigue separado.

`Edgardo-CuidaRed-Desarrollo` y `Katriel-Cuidared-Desarrollo` son las ramas de trabajo en paralelo. Sus cambios se revisan y prueban en `integracion/fases-2-4` antes de pasar a la rama principal.

La persistencia de fase 1 fue aprobada y aplicada el 25/10/2026; consultar [su verificación](../CuidaRed-Backend/docs/VERIFICACION-FASE-1-SUPABASE.md). Quedan pendientes configuración Auth y pruebas con usuarios reales, que requieren revisión aparte. El esquema no se crea al iniciar la aplicación. V2 prevalece sobre el SRS donde exista contradicción; la descripción histórica siguiente corresponde al prototipo y no define las reglas del backend.

## Alcance del prototipo local (SRS)

| Requisito | Dónde |
|---|---|
| RF-01 Perfiles de adultos mayores (identificación, condición general, riesgo social, consentimiento) | `src/features/gestion` · `src/domain/api/adultos.ts` |
| RF-02 Visitas comunitarias (fecha, responsable, observaciones, checklist, historial) | `src/features/visitas` · `src/domain/api/visitas.ts` |
| RF-03 Necesidades pendientes (registro, estado, historial) | `src/features/visitas` · `src/domain/api/necesidades.ts` |
| RF-04 Alertas de caso prioritario (riesgo "Alto" o medicamentos pendientes, sin duplicados) | `src/domain/reglas.ts` |
| RF-05 Alerta de seguimiento familiar (> 15 días calendario sin visita, umbral configurable) | `src/domain/reglas.ts` |
| RF-06 Formularios móviles (≤ 5 campos de texto, listas/casillas, abreviaturas, objetivos de 48 px) | `src/components/ui` · formularios |
| RF-07 Módulo de resumen (orden por prioridad, estado, última visita o riesgo) | `src/features/gestion` (ruta `resumen`) |
| RF-08 Reportes estadísticos (adultos, visitas, necesidades frecuentes, casos prioritarios; CSV/PDF) | `src/features/gestion` (ruta `reportes`) |
| RF-09 Control de acceso por roles (Administrador, Coordinador, Voluntario, Familiar responsable) | `src/domain/permisos.ts` · `src/app/guards.tsx` |
| RF-10 Registro sin conexión y sincronización automática con Last-Write-Wins (UTC) | `src/domain/sync.ts` · `src/domain/conectividad.ts` |
| Auditoría, sesiones seguras, contraseñas con hash, recuperación con código | `src/domain/auditoria.ts` · `auth.ts` · `seguridad.ts` · `sesion.ts` |
| Identidad, ayuda en línea, "Acerca de", avisos legales y de privacidad | `src/layouts` · `src/features/sistema` · `src/features/auth` |

### Alineación con la base de datos (modelo V3.0)

El modelo de datos del frontend reproduce **todas las tablas y columnas** del diseño de BD del equipo («2026.09.25 Normalización BD CuidaRed», modelo final V3.0): Cuenta, Configuracion_Cuenta, Parametros, Plan, Pago, Usuario, Membresia, Rol, Cuidador, Notificacion, Envejeciente, Contacto_emergencia, Vinculo, Env_Riesgo, Indicacion_Medica, Visita, RegistroVisita, DetalleVisita, Env_Necesidad, AlertaEnvejeciente, Tarea_agenda, Evidencias y todos sus catálogos. Cada tabla tiene su pantalla para capturarse y consultarse según el rol. El mapeo tabla ↔ tipo ↔ pantalla, los datos que exige el SRS y la BD aún no tiene, y las observaciones sobre el diseño están en [`docs/MAPEO-BD.md`](docs/MAPEO-BD.md).

Los módulos de la BD que van más allá del SRS se pueden usar, pero sin lógica que el SRS excluya:
- **Plan y suscripción:** informativo, sin cobros (SRS §8.1).
- **Indicaciones médicas:** acceso restringido; solo se transcribe lo indicado por personal de salud.
- **Agenda de cuidado con evidencias** y **perfiles de cuidador**.

La trazabilidad completa requisito → caso de uso → pantalla → prueba está en [`docs/RTM.md`](docs/RTM.md). El manual de usuario para coordinadores y voluntarios está en [`docs/MANUAL-USUARIO.md`](docs/MANUAL-USUARIO.md).

## Tecnologías

React 19 · TypeScript · Vite 8 · **Tailwind CSS 4** (tema en `tailwind.config.ts`) · React Router 7 · vite-plugin-pwa (Service Worker + Web App Manifest) · lucide-react · Playwright (pruebas). Licencias de terceros: [`LICENSES.md`](LICENSES.md).

## Instalación y ejecución local

Requisitos de la integración actual: Node.js 24.19+ de la rama 24 y npm.

```bash
npm ci
cp .env.example .env.local   # completar URL API y configuración publicable de Supabase
npm run dev                  # http://localhost:5173 (también accesible desde el teléfono: http://<IP-del-PC>:5173)
npm run build                # compilación de producción + Service Worker (dist/)
npm run preview              # sirve dist/ para probar la instalación como app y el modo sin conexión
```

## Variables de entorno

Ver [`.env.example`](.env.example). El acceso real necesita las variables siguientes. Express usa una cookie protegida para recuperar la sesión vigente al reabrir la aplicación. El frontend conserva el token de acceso en memoria. En desarrollo, usa `localhost` tanto para la aplicación como para la API. Si falla la conexión, se muestra el estado del servicio.

| Variable | Uso |
|---|---|
| `VITE_API_URL` | URL de la API REST (Node.js + Express). Desarrollo `http://localhost:3000`; producción solo HTTPS. |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` | Proyecto de Supabase y clave `sb_publishable_...`; nunca secret/service_role. |
| `VITE_AUTH_MODE` | `supabase` por defecto. `demo` permite revisar el prototipo solo en desarrollo; producción lo excluye. |
| `VITE_CONTACTO_EMAIL` | Correo público de soporte para «Contáctanos». Opcional. |

La portada `/` y `/solicitar-visita` muestran el formulario cuando Express habilita la ruta pública. El envío requiere al menos una organización operativa. La consulta `/solicitud-visita` usa el código entregado al enviar y habilita la observación cuando el equipo registra la visita como realizada. El formulario público conserva los campos en memoria durante la sesión de uso y adapta las columnas a su ancho disponible. Las pantallas de acceso y creación de cuenta incluyen «Volver a la portada». El manual `/guias` explica el flujo público y el operativo. Las fotografías optimizadas de `public/portada/` entran en la caché de la PWA. Para habilitar el servicio, consulta «Solicitudes públicas de visita» en el README de CuidaRed-Backend.

### Integración progresiva

La API Express en `../CuidaRed-Backend/` valida tokens y sesión actual. Usa RPC propias en `cuidared_api`, sin conceder acceso directo a las tablas internas. La persistencia implementa límites de 30 minutos sin interacción y 12 horas desde la sesión original; falta validarlos con identidades reales autorizadas. Quien invita debe proporcionar cédula, nombres y apellidos; el invitado confirma ese perfil. No se ofrece autorregistro ni se asignan permisos desde el navegador.

Pruebas del acceso conectado: `npx playwright test --config playwright.access.config.ts`. Se interceptan Auth y API; no se envían correos ni se modifica una base real. Para instalar el navegador de pruebas: `npx playwright install chromium --only-shell`.

La Ayuda flotante permanece disponible en los módulos, formularios y pantallas secundarias de la cuenta, además del perfil. El asistente conserva preguntas escritas, sugerencias, tarjetas y enlaces según los permisos actuales. Los seguimientos de alertas/cuidados se calculan en el backend, con contexto efímero por cuenta/rol y sin enviar mensajes ni datos operativos a Gemini. Consulta el [contrato del asistente](../CuidaRed-Backend/docs/ASISTENTE-CONSULTAS-Y-SEGUIMIENTO.md).

Las suites de `tests/` y su configuración son parte del CI y se conservan como código de mantenimiento. Los resultados de navegador, cobertura, capturas de revisión y salidas de desarrollo se generan localmente y están excluidos mediante `.gitignore`; no deben confundirse con los iconos, fotografías, animaciones ni capturas de instalación servidos desde `public/`. Las capturas históricas de revisión y los documentos de diseño retirados se conservan en el historial de Git.

## Cuentas de demostración (contraseña `Demo1234`)

Se muestran únicamente con `VITE_AUTH_MODE=demo` durante desarrollo. Sus datos y contraseñas son simulados y no se migran a la identidad real. La configuración Playwright histórica habilita este modo explícitamente; no reutilizar un servidor ya iniciado en otro modo.

Hay dos cuentas (Reglas de Negocio V2): la Organización **Fundación Esperanza** (plan Gestión Comunitaria Avanzada) y la Familia **Familia Méndez** (prueba gratuita de 7 días).

| Rol | Correo | Cuenta |
|---|---|---|
| Administrador | admin@cuidared.do | Fundación Esperanza |
| Coordinador | coordinador@cuidared.do | Fundación Esperanza |
| Cuidador | cuidador@cuidared.do | Fundación Esperanza y Familia Méndez (selector de cuenta) |
| Voluntario | voluntario@cuidared.do | Fundación Esperanza |
| Familiar responsable | familiar@cuidared.do | Fundación Esperanza y Familia Méndez |
| Coordinador (titular de la familia) | familia@cuidared.do | Familia Méndez |

Solicitud de visita de ejemplo para un visitante externo: código `VIS-DEMO-2026` en «Consultar mi solicitud».

En la pantalla de inicio, «Cuentas de demostración» rellena el formulario. Para volver al estado inicial: Mi perfil → «Restablecer datos de demostración».

**Probar el modo sin conexión:** apaga la red del dispositivo, o en Conexión y sincronización activa «Simular sin conexión en este dispositivo». Las visitas y necesidades quedan «Pendientes de sincronización» y se envían solas al volver la conexión. Cada pestaña del navegador actúa como un dispositivo distinto (útil para provocar conflictos *Last-Write-Wins*).

## Estructura

```
src/
  domain/        Modelo (types.ts, alineado con la BD V3.0), datos maestros (datosMaestros.ts), relaciones,
                 permisos (RBAC por vínculos), motor de alertas, auditoría, sesión, seguridad,
                 sincronización offline y capa de servicios (api/) que hace de "backend" local.
  components/ui/ Kit de componentes accesibles (objetivos de 48 px, ayuda en línea, abreviaturas).
  layouts/       AppShell responsive: barra superior (logo, usuario y rol, conexión, notificaciones), menú y pie.
  features/      Pantallas por rol (admin, coordinador, voluntario, familiar) y módulos compartidos
                 (auth, perfil, gestion, visitas, agenda, sistema).
tests/           Pruebas unitarias del dominio y suites E2E por caso de uso (RTM).
docs/            RTM, mapeo con la BD (MAPEO-BD.md), manual de usuario y guía para desarrolladores (AGENTES.md).
```

## Pruebas

```bash
npm run typecheck                    # tipos
npm run lint                         # análisis estático
npm run test:componentes             # componentes y guards por rol (Vitest + Testing Library)
npm run test:access                  # acceso conectado con Auth/API interceptados
npm run build && npm run verificar:cache   # precache ≤ 50 MB (RNF-5.2)
npx playwright install chromium      # una sola vez
npm run test:e2e                     # unitarias + E2E (móvil 360×640 y escritorio)
npx playwright test --project=unit   # solo las unitarias del dominio
node scripts/smoke.mjs               # recorrido de todas las rutas × 4 roles × 3 anchos
```

## Idiomas y apariencia

La interfaz conectada permite español e inglés desde Ayuda flotante. `src/i18n/en.json` contiene el catálogo inglés local; el texto español es la copia de origen. `Texto` localiza texto fijo y `tr()` localiza etiquetas o mensajes al renderizar. Las claves con `{{0}}` conservan los valores variables. Al añadir texto de interfaz, incorpora su traducción al catálogo y mantén separados los datos escritos por las personas: no traduzcas nombres, notas, direcciones, valores de controles, códigos, rutas ni cuerpos enviados a la API. Los componentes de datos personales muestran el valor recibido sin traducirlo. Los correos enviados por el backend son un flujo independiente.

`src/i18n/preferencias.ts` administra idioma y tema en `cuidared.preferencias.v1` del almacenamiento local. Actualiza `html.lang`, `data-tema`, el esquema nativo y el color de la PWA; sincroniza pestañas y escucha la apariencia del dispositivo cuando se elige Sistema. `formatos.ts` consulta el idioma vigente en cada formato de visualización. Las fechas ISO operativas y la zona `America/Santo_Domingo` se conservan.

Los colores están en `src/styles/tokens.css` y los componentes usan colores semánticos de Tailwind. En oscuro se adaptan superficies, texto, bordes, estados, controles nativos y gráficos. El catálogo está incluido en el compilado y en la caché de la PWA: cambiar idioma no requiere un proveedor externo de traducción ni una clave API.

El alta del adulto mantiene el contrato del backend: la cédula se envía con 11 dígitos, sin guiones. La opción Otro conserva la descripción en `nota_condicion` con el prefijo `Otra condición: `, seguido de las notas separadas por una línea en blanco. El formulario restaura ese formato al editar; `condiciones` sigue conteniendo solo los valores admitidos por el servidor. La nota completa admite como máximo 500 caracteres. No requiere una migración de base de datos.

Pruebas específicas: `tests/componentes/preferencias.test.tsx` y `tests/access/preferencias-registro.spec.ts`.

## Equipo

Equipo CuidaRed (Equipo de Trabajo #5), INTEC, 2026:

- Edgardo Santos
- Giselle Ventura
- Katriel Castillo
- Natasha Torres
- Seline Feliz

## Licencia

© 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados. Software académico (MVP) sin licencia de explotación comercial; uso restringido a pilotos controlados con organizaciones seleccionadas (SRS §12). Dependencias de código abierto bajo sus licencias (MIT, ISC, Apache 2.0, OFL): ver [`LICENSES.md`](LICENSES.md).
