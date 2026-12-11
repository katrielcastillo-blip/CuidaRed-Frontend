# Revisión completa del frontend: fallos encontrados y corregidos

- **Fecha:** 11 de diciembre de 2026
- **Rama:** `Katriel-Cuidared-Desarrollo` (punto de partida: commit `3bce74f`, rediseño de Figma fase 2)
- **Alcance:** modo conectado (`src/features/access-real/**`) y lo que importa: kit de UI, marco de la app, PWA, configuración, CI y pruebas. El modo demo solo existe en desarrollo y quedó fuera, salvo los archivos que el modo conectado reutiliza.
- **Método:**
  - Seis revisores leyeron el código por áreas y contrastaron cada llamada con el backend (`CuidaRed-Backend`: contratos, validadores y SQL). Las áreas fueron API y contrato, acceso y cuentas, marco y kit de UI, Adultos/Visitas/Necesidades, Alertas/Agenda/Reportes/Administración, y build/PWA/seguridad/pruebas.
  - Cuatro correctores verificaron cada hallazgo antes de tocar nada y corrigieron solo los confirmados. Cada corrector trabajó en archivos distintos.
  - Cada corrección importante tiene su prueba de regresión.

## Resumen

| | Cantidad |
|---|---|
| Fallos confirmados | 37 (36 en la revisión de código y 1 al probar los casos de uso nuevos) |
| Corregidos | 36 |
| Corregidos en parte (con decisión de diseño) | 1 (agenda, ver F31) |
| No corregidos: dependen de una decisión o del backend | 5 (ver la sección final) |

| Severidad | Fallos |
|---|---|
| Alta | 3 |
| Media | 12 |
| Baja | 22 |

### Verificación final (con todos los cambios juntos)

| Verificación | Antes | Después |
|---|---|---|
| Typecheck (`tsc -b`) | sin errores | sin errores |
| Lint (`oxlint`) | 0 errores | 0 errores |
| Pruebas de componentes (Vitest) | 196 / 196 | **244 / 244** |
| Suite de acceso (Playwright, móvil + escritorio) | 417 pasan · 0 fallan | **531 pasan · 0 fallan** (87 omitidas por proyecto, como antes; incluye las pruebas de regresión y los 30 casos de uso nuevos en ambos proyectos) |
| Build de producción | correcto | correcto |
| `verificar:cache` (RS-018, límite 50 MB) | no se ejecutaba en CI | OK, precache de 2,75 MB, y ahora corre en CI |

---

## 1. Datos y marco de la app

### F01 · Alta · La pantalla se borraba al fallar un refresco o al renovarse la sesión
- **Qué pasaba:** el Portal vuelve a consultar `/contexto` cada 30 s y al volver a la app.
  - Si esa consulta fallaba (señal débil, 5xx, tiempo de espera), los datos ya cargados se descartaban y todo el módulo abierto se desmontaba. Lo mismo ocurría cada hora al renovarse el token de acceso.
  - Se perdía lo que la persona estaba escribiendo: el registro de una visita, el alta de un adulto, una tarea de la agenda.
- **Corrección:**
  - Las consultas conservan los últimos datos válidos mientras la ruta y los filtros sean los mismos. Un fallo posterior solo muestra la línea discreta «No se pudo actualizar. Se muestran los últimos datos consultados.», con «Reintentar».
  - Los datos se descartan si el servidor responde 401, 403 o 404 (acceso retirado).
  - También se ajustaron Reportes, Resumen, Agenda, Configuración y el expediente, para que no oculten datos válidos ni bloqueen el guardado.
- **Archivos:** `operacion/controles.tsx`, `portal.tsx`, `estado-consulta.tsx`, `agenda.tsx`, `gestion-cuenta.tsx`, `envejecientes.tsx`
- **Pruebas:** `tests/componentes/g1-consulta.test.tsx`, `tests/access/g1-datos-marco.spec.ts` (un formulario a medio llenar sobrevive a un 503 y a la pérdida de red).

### F02 · Media · La hoja «Más» y el menú de ayuda quedaban abiertos al volver atrás
- **Qué pasaba:** con el gesto Atrás de Android o el botón del navegador, la hoja seguía abierta encima de otra pantalla, o reaparecía sola.
- **Corrección:** ambas se cierran cuando cambia la ubicación.
- **Archivos:** `operacion/portal.tsx`, `operacion/marco/ayuda.tsx`

### F03 · Media · Las hojas inferiores (Sheet) robaban el foco y no lo atrapaban
- **Qué pasaba:** cada vez que la pantalla de fondo se actualizaba, el foco saltaba de nuevo al diálogo, y con Tab se podía salir a la página de atrás. Afectaba a quien usa teclado o lector de pantalla.
- **Corrección:** el foco solo se mueve al abrir. Tab y Mayús+Tab quedan dentro de la hoja, y Escape devuelve el foco al botón que la abrió.
- **Archivo:** `src/components/ui/Overlay.tsx` · **Prueba:** `tests/componentes/g1-sheet.test.tsx`

### F04 · Baja · Miembros perdía el menú lateral en escritorio
- **Corrección:** Miembros se dibuja dentro del mismo marco que el resto, así que el menú lateral aparece en tablet y escritorio. En teléfono la pantalla no cambia.
- **Archivos:** `operacion/portal.tsx`, `miembros.tsx`

### F05 · Media · Demasiadas consultas en segundo plano frente al límite del backend
- **Qué pasaba:** una pestaña visible hacía unas 25 solicitudes por minuto, y el backend admite 120 por minuto por IP. Una oficina con varias personas detrás del mismo router, o un proxy sin `TRUST_PROXY_HOPS`, podía recibir 429 en todo: guardar, sincronizar, renovar la sesión.
- **Corrección:**
  - El temporizador de 30 s solo refresca `/contexto` y el contador de avisos.
  - El panel de Inicio se refresca cada 2 min, al entrar en él o al volver a la app.
  - La lista de cuentas y las invitaciones se cargan al entrar al portal y luego cada 2 min fuera de él.
  - Se eliminó la consulta duplicada de `/contexto`.
  - La renovación de la sesión tiene su propio temporizador, 60 s antes de vencer.
- **Archivos:** `operacion/portal.tsx`, `connected-app.tsx`

### F06 · Media · No había forma de instalar la app en el modo conectado
- **Qué pasaba:** `public/pwa-instalacion.js` evita el aviso nativo del navegador para mostrar un botón propio, pero ese botón solo existía en el modo demo.
- **Corrección:** el botón de ayuda muestra «Instalar la app» cuando el navegador lo permite, o en iPhone y iPad con los pasos de Safari. La opción lleva a una pantalla propia, `/operacion/:id/instalar`.
- **Archivos:** `operacion/marco/ayuda.tsx`, `datos-ayuda.ts`, `modulos.ts`, `pantallas-ayuda.tsx`, `src/components/pwa/InstalarApp.tsx` · **Prueba:** `tests/componentes/g1-instalar.test.tsx`

---

## 2. Acceso, cuentas y perfil

### F07 · Alta · El teléfono con guiones o espacios daba un error genérico
- **Qué pasaba:** en «Activar mi cuenta» y en «Editar mis datos», un número como «809-555-1234» llegaba tal cual a la base de datos. La restricción `^\+?[0-9]{10,15}$` lo rechazaba y solo aparecía «Revisa los datos del formulario.».
- **Corrección:** hay un normalizador y un validador comunes (`normalizarTelefono` / `telefonoError`), usados también en el registro. El error se muestra junto al campo y se envía el número limpio.
- **Archivos:** `client.ts`, `forms.tsx`, `perfil-cuenta.tsx`, `registro-cuenta.tsx`

### F08 · Alta · Al activar una invitación, un reintento fallaba con «misma contraseña»
- **Qué pasaba:** la contraseña se guardaba antes que el perfil. Si el perfil fallaba, por ejemplo por F07, el reintento con la misma contraseña era rechazado por Supabase con un mensaje confuso.
- **Corrección:** primero se guarda el perfil y después la contraseña. Si la contraseña ya quedó guardada, no se vuelve a enviar.
- **Archivo:** `forms.tsx`

### F09 · Media · La lista de requisitos de la contraseña no coincidía con la validación
- **Qué pasaba:** «Ñandú2024!» aparecía con todos los requisitos en verde, pero se rechazaba al enviar. «Contraseña1» pasaba sin tener un símbolo real.
- **Corrección:** una sola regla para la lista y para el envío, y la misma en Mi perfil. Cuenta como letra solo A–Z / a–z, porque así valida Supabase, y la lista ahora lo dice.
- **Archivos:** `src/domain/seguridad.ts`, `client.ts`, `perfil-cuenta.tsx`

### F10 · Media · Errores de red o de límite se mostraban como «contraseña o código incorrecto»
- **Qué pasaba:** sin conexión, con 429 o con un 5xx, el inicio de sesión decía «Correo o contraseña incorrectos» y los códigos decían «no es válido o ha vencido». Un correo sin confirmar también se mostraba como contraseña incorrecta.
- **Corrección:** hay mensajes distintos para sin conexión, demasiados intentos, servicio no disponible, correo sin confirmar, misma contraseña y contraseña débil. Se usan en el inicio de sesión, la invitación, la recuperación, el registro y el cambio de contraseña.
- **Archivos:** `errores.ts`, `forms.tsx`, `perfil-cuenta.tsx`, `registro-cuenta.tsx`

### F11 · Baja · Cualquier límite de solicitudes decía «demasiadas invitaciones»
- **Corrección:** el mensaje general es «Hiciste muchas solicitudes seguidas…». El texto sobre invitaciones queda solo al invitar o reenviar una invitación.
- **Archivos:** `errores.ts`, `miembros.tsx`

### F12 · Baja · Volver al paso 1 de «Activar cuenta» borraba lo editado en el paso 2
- **Corrección:** los datos del perfil se precargan una sola vez.
- **Archivo:** `forms.tsx`

### F13 · Baja · Restablecer la contraseña con la sesión abierta dejaba una sesión inválida
- **Corrección:** después de restablecer, la sesión se cierra correctamente y aparece «Contraseña actualizada» en el inicio de sesión.
- **Archivos:** `forms.tsx`, `client.ts`

### F14 · Baja · La cuenta activa no seguía la cuenta de la URL
- **Qué pasaba:** al abrir `/operacion/B/...` desde un aviso push o desde el retorno de Stripe, Mi perfil, «Volver» y la ayuda usaban la cuenta A.
- **Corrección:** si la URL nombra una cuenta a la que la persona pertenece, esa pasa a ser la activa. Una cuenta ajena nunca la reemplaza.
- **Archivo:** `connected-app.tsx`

### F15 · Baja · Se perdía el destino al iniciar sesión o al vencer la sesión
- **Corrección:** tras iniciar sesión, la persona vuelve a la pantalla donde estaba. Solo se aceptan rutas internas conocidas, así que no hay redirecciones abiertas.
- **Archivo:** `connected-app.tsx`

### F16 · Baja · Una prueba de la portada no podía fallar
- **Corrección:** la comprobación de que el formulario público no guarda datos personales en el navegador ahora se hace con el formulario lleno y antes de enviar.
- **Archivo:** `tests/access/portada-visitas.spec.ts`

**Pruebas de esta sección:** `tests/access/g2-acceso-cuentas.spec.ts` (9 casos × 2 proyectos), `tests/componentes/g2-reglas-acceso.test.tsx`, `formulario-perfil.test.tsx` y `permisos-seguridad.spec.ts` actualizadas.

---

## 3. Visitas, necesidades y trabajo sin conexión

### F17 · Media · Las visitas capturadas sin conexión se guardaban con la hora de sincronización
- **Qué pasaba:** una visita iniciada a las 09:00 y registrada a las 10:30 sin señal, y sincronizada a las 14:00, quedaba como 14:00–14:00. Si se sincronizaba al día siguiente, quedaba sin hora de fin.
- **Corrección:** el dispositivo guarda la hora real, en hora de Santo Domingo, al tocar «Iniciar» y «Registrar», y la envía al registrar la visita. El backend ya aceptaba esos campos.
- **Archivos:** `visitas.tsx`, `visitas-fechas.ts`

### F18 · Media · Con una conexión «muerta» se perdía la captura
- **Qué pasaba:** solo se guardaba en la cola cuando el navegador decía que no había red. Con señal débil o un portal cautivo, la petición vencía a los 15 s y la visita o el cambio de estado de una necesidad se perdían.
- **Corrección:** si el servidor no responde, la acción pasa a la cola de sincronización y se avisa a la persona.
- **Archivos:** `visitas.tsx`, `necesidades.tsx`

### F19 · Media · Capturas de una cuenta sin acceso se reintentaban para siempre
- **Qué pasaba:** si a la persona le retiraban el acceso, la cola reintentaba cada 30 s sin fin y los datos del adulto quedaban en el teléfono sin poder borrarse.
- **Corrección:**
  - Un 404 o un 403 (salvo una suscripción inactiva) marca las capturas como rechazadas, con el motivo.
  - La pantalla Conexión muestra el motivo y tiene una sección «De otras cuentas» para descartarlas.
- **Archivos:** `cola-operaciones.ts`, `capturas-visita-db.ts`, `marco/conexion.tsx`

### F20 · Baja · «Reintentar» no podía corregir un rechazo por reloj adelantado
- **Corrección:** al reintentar se renueva la marca de tiempo y se avisa que el reloj del teléfono estaba adelantado.
- **Archivo:** `cola-operaciones.ts`

### F21 · Baja · Un fallo al leer el almacenamiento local desactivaba la captura sin conexión toda la sesión
- **Corrección:** se reintenta al recuperar la red, al volver a la app y cada 30 s. Mientras tanto se muestra un aviso en Visitas y en Conexión.
- **Archivo:** `cola-operaciones.ts`

### F22 · Media · Las solicitudes de visita institucionales no se podían autorizar
- **Qué pasaba:** la pantalla «Solicitudes» exigía elegir un adulto y lo enviaba siempre, y el backend lo rechaza para las visitas institucionales.
- **Corrección:** se muestra «Visita institucional · entidad», con visitantes y aporte, y el formulario no pide ni envía adulto en ese caso.
- **Archivo:** `solicitudes-visita.tsx`

### F23 · Baja · El contador «N abiertas» del expediente no se actualizaba
- **Corrección:** se refresca al registrar o resolver una necesidad desde la pestaña y al sincronizar la cola.
- **Archivos:** `envejecientes.tsx`, `necesidades.tsx`

### F24 · Baja · La búsqueda de adultos solo miraba la página actual sin decirlo
- **Corrección:** el mensaje vacío dice «Sin coincidencias en esta página» y explica el alcance. El backend no tiene búsqueda por nombre (ver pendientes).
- **Archivo:** `envejecientes.tsx`

### F25 · Baja · Las fotos del teléfono de más de 5 MB se rechazaban
- **Corrección:** las imágenes que el navegador puede leer se reducen a 1600 px y se guardan como JPEG antes de subirlas. Las que no puede leer, como HEIC en Chrome, muestran un error claro.
- **Archivo:** `visitas-evidencias.tsx`

### F27 · Baja · Un alta que vencía por tiempo podía duplicarse con un segundo toque
- **Corrección:** se avisa «Puede que se haya guardado: revisa … antes de volver a intentarlo». Aplica al alta de adulto, contacto, visita o serie, evaluación, factor de riesgo, indicación y tarea.
- **Archivos:** `envejecientes.tsx`, `seguimiento.tsx`, `visitas.tsx`, `agenda.tsx`

**Pruebas de esta sección:** `tests/access/g3-cola-offline.spec.ts` (con reloj simulado 09:00 / 10:30 / 14:00) y `tests/access/g3-solicitudes-evidencias.spec.ts`.

---

## 4. Reportes, agenda, suscripción y configuración

### F26 · Baja · Clases de color inexistentes en Tailwind
- **Qué pasaba:** `text-danger-700` y `bg-blue-200` no existen en la configuración. Los mensajes de error de Suscripción, Reportes y Evidencias salían sin color de error.
- **Corrección:** se usan los tokens existentes (`text-danger`, etc.).
- **Archivos:** `suscripcion.tsx`, `reportes.tsx`, `visitas-evidencias.tsx`, `visitas.tsx`

### F28 · Media · Tras una actualización de la app, exportar registraba exportaciones de más
- **Qué pasaba:** al publicarse una versión nueva, el service worker borra los archivos viejos. «Exportar PDF» registraba la exportación en el servidor antes de cargar el generador, que ya no existía, y cada reintento creaba otro registro de auditoría.
- **Corrección:**
  - Primero se carga el generador y después se registra la exportación.
  - Ante un archivo viejo inexistente (`vite:preloadError`), la app se recarga una sola vez, con protección contra bucles.
- **Archivos:** `reportes.tsx`, `src/main.tsx`

### F29 · Baja · «Hoy» quedaba congelado en Reportes
- **Corrección:** la fecha se recalcula al volver a la app, al cambiar de visibilidad y cada minuto.
- **Archivo:** `reportes.tsx`

### F30 · Baja · El análisis avanzado sin datos generaba un archivo vacío
- **Corrección:** el PDF y el Excel muestran «No existen datos disponibles…», igual que el reporte normal.
- **Archivos:** `reportes-modelo.ts`, `reportes.tsx`

### F31 · Baja · La agenda abría con las tareas más antiguas (corregido en parte)
- **Qué pasaba:** con más de 20 tareas, las de hoy quedaban en la página 2 o después.
- **Corrección:** un filtro «Período» que abre en «Hoy y próximas». Las demás opciones son «Días anteriores», «Un día» y «Todas las fechas».
- **Decisión a revisar:** el backend no permite pedir «vencidas o próximas» en una sola consulta, así que las tareas vencidas se ven en «Días anteriores».
- **Archivo:** `agenda.tsx`

### F32 · Baja · El interruptor de notificaciones push desaparecía sin aviso
- **Corrección:** si la consulta falla, se muestra «No se pudo comprobar las notificaciones…» con «Reintentar».
- **Archivo:** `notificaciones-push.tsx`

### F33 · Baja · El logo podía faltar en el PDF de reportes
- **Qué pasaba:** el logo de la organización se guardaba en la caché de una forma que el generador del PDF no podía leer.
- **Corrección:** el generador pide el logo con una URL propia, que obtiene su propia respuesta. No cambian las reglas de caché (RS-018).
- **Archivo:** `src/lib/marca.ts`

### F34 · Baja · Textos largos se cortaban en el PDF del informe médico
- **Corrección:** el nombre del adulto, el nombre de la cuenta y la línea «Generado el … por …» hacen salto de línea. También se corrigió el aviso final, que se medía en un grosor de letra y se dibujaba en otro.
- **Archivo:** `informe-medico-pdf.ts` · **Prueba:** `tests/componentes/g4-informe-medico-pdf.test.ts`

### F35 · Baja · CI no comprobaba la caché de la PWA
- **Corrección:** `npm run verificar:cache` corre después del build: nada de `/api/` en Cache Storage y un máximo de 50 MB.
- **Archivo:** `.github/workflows/ci.yml`

### F36 · Baja · `dev-dist/` estaba versionado y desactualizado
- **Corrección:** la carpeta se quitó del repositorio y se agregó a `.gitignore`. La salida se genera en cada `npm run dev:web-push`.

**Pruebas de esta sección:** `tests/access/g4-reportes.spec.ts`, `tests/access/g4-pwa-agenda-push.spec.ts`, `tests/componentes/g4-informe-medico-pdf.test.ts`, `reportes-modelo.test.ts`.

---

## 5. Fallo encontrado al probar los 30 casos de uso nuevos

### F37 · Media · Al cambiar de cuenta en «Mi perfil», «Volver» regresaba a la cuenta anterior
- **Qué pasaba:**
  - Una persona con dos cuentas entraba a «Mi perfil» desde el Inicio de la cuenta A, elegía la cuenta B y pulsaba la flecha «Volver».
  - Llegaba al Inicio de A en vez de al de B, y la cuenta activa se revertía a A.
  - La flecha usaba el historial del navegador (`navigate(-1)`). Como la cuenta activa sigue a la URL (F14), volver a la URL anterior deshacía la elección.
  - Lo detectó el caso CU-N06.
- **Corrección:** se recuerda qué cuenta estaba activa al abrir cada entrada de «Mi perfil». Si la persona cambió de cuenta, «Volver» lleva al Inicio de la cuenta elegida. Si no la cambió, vuelve a la pantalla de origen como antes, por ejemplo a Adultos.
- **Archivo:** `src/features/access-real/perfil-cuenta.tsx` · **Prueba:** `tests/access/cu-acceso.spec.ts` › CU-N06. Se comprobó que falla sin la corrección.

Los 30 casos de uso están documentados en [`casos-de-uso/README.md`](casos-de-uso/README.md).

---

## Pendientes que no se corrigieron (requieren una decisión o un cambio en el backend)

1. **Abrir la app sin red con la sesión cerrada.** Si la PWA se abre en frío sin conexión, no puede restaurar la sesión y no se puede entrar, aunque haya capturas pendientes en el teléfono. El trabajo sin conexión funciona solo con la app ya abierta. Hay que decidir si se acepta así (y se documenta) o si se implementa un modo de captura sin sesión.
2. **Backend: `TRUST_PROXY_HOPS` en producción.** Sin esa variable, detrás de un proxy todas las personas comparten la misma IP para el límite de 120 solicitudes por minuto. El frontend ya consulta mucho menos (F05).
3. **Backend: búsqueda de adultos por nombre.** `/envejecientes` no tiene filtro por nombre. Mientras no exista, la búsqueda del frontend solo cubre la página actual (F24).
4. **Backend: clave de idempotencia en las altas.** Un `Idempotency-Key` evitaría de raíz los duplicados tras un tiempo de espera. Por ahora el frontend avisa (F27).
5. **Confirmar en Supabase la política de contraseñas** (minúsculas, mayúsculas, dígitos y símbolos), que es la que ahora aplica el frontend (F09). Los atributos de la cookie de sesión (`HttpOnly`, `Secure`, `SameSite`) deberían probarse en el backend, porque desde el frontend solo se ve el mock.

También quedan dos puntos menores: los E2E del modo demo (`tests/e2e`) no corren en CI, y durante la suite con datos simulados aparece dos veces una advertencia de React («unique key») en una lista desplegable; falta localizar qué pantalla la produce.
