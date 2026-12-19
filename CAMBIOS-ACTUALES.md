# Cambios actuales

## 18/12/2026 — Observaciones de la revisión del frontend

- Se aplicaron las observaciones del documento «Revisiones frontend – corregido»: 27 hechas, 7 ya resueltas en la versión actual, 1 en parte y 1 pendiente de decisión (fotos de perfil). Detalle en el PDF «Respuesta a las revisiones del frontend».
- Criterios comunes: flecha de volver solo con ícono, un único título por pantalla (`TituloPantalla`), botones de 48 px con texto de 16 px, listas con una estructura base (fila completa con flecha y estado con punto) y filtros como pastillas.
- Páginas públicas: el logo lleva a la portada, cada página abre desde arriba (`RestauracionScroll`) y los enlaces van subrayados.
- Marco: logo del menú en negativo, barra con «persona · rol», accesos rápidos compactos en escritorio y «Plan y pago» también con la cuenta vencida.
- Módulos: expediente del adulto más espaciado, detalle de visita en dos columnas, «Hoy» junto a la fecha en la agenda, Miembros con menos espacio vacío y Configuración con acceso a «Plan y suscripción».
- Suscripción: aviso de cancelación programada y botón «Reanudar renovación» (nueva ruta del backend).
- Correcciones: al autorizar solicitudes y programar visitas ya aparecen voluntarios y coordinadores; la agenda revisa hasta 100 candidatos; el logo del PDF usa la variante para fondo claro.
- Pruebas: entorno de componentes con almacenamiento en memoria cuando Node no trae `localStorage`. Pasaron la comprobación de tipos, el lint, 286 pruebas de componentes, la compilación y la suite de acceso completa (739 pasan, 0 fallan).

## 16/12/2026 — Integración de la rama de desarrollo en el PR #12

- Se resuelven los conflictos con `Katriel-Cuidared-Desarrollo` (base `d4fb74f`) conservando el rediseño y las correcciones de sesión, datos consultados, agenda y captura sin conexión.
- Se mantienen el asistente conversacional privado, una sola Ayuda flotante, los catálogos dinámicos, los planes de cuidados, las evidencias y los permisos por identidad y cuenta.
- Se combinan las nuevas filas, asistentes de formularios y pantallas secundarias con el registro de visitantes individuales/institucionales, el horario completo, la confirmación de realización, los calendarios y tableros y la asignación de adultos al familiar invitado. Miembros sigue integrado en el marco del Portal y Auditoría conserva su tabla con filtros.
- Se conserva la recuperación en pasos sin volver a pedir el correo y se incorpora el cierre completo de una sesión existente al cambiar su contraseña. Se restablecen confirmaciones temporales sin duplicar el aviso del guardado sin conexión.
- Se ajustan pruebas y respuestas simuladas al flujo combinado: etiquetas actuales, invitaciones de tres pasos, calendario, campos obligatorios y espera tras HTTP 429, sin omitir los escenarios ni cambiar permisos.
- Verificación local: tipos correctos, lint sin errores, 284 pruebas de componentes y 101 pruebas del dominio aprobadas; compilación y presupuesto de caché correctos (4,10 MB de 50 MB). Navegador: 804 variantes en móvil y escritorio, con 715 aprobadas y 88 omitidas por la configuración existente. Una expectativa anterior exigía otro título de Miembros; se adaptó al marco integrado y las cuatro pruebas de ese archivo pasaron al repetirlas. Total: 716 escenarios comprobados, sin presentar la primera ejecución como completamente limpia.

## 11/12/2026 — Rediseño de Figma, fase 3 (módulos restantes)

- Miembros, Alertas, Visitas, Necesidades, Agenda, Reportes (con Auditoría y Resumen de casos) y Organización y plan siguen el diseño de Natasha en Figma, con la misma funcionalidad, permisos y trabajo sin conexión. El Inicio del rol familiar ya coincidía.
- Nuevas pantallas: Roles y permisos y Catálogos (solo lectura) en Organización; el asistente de nueva tarea en Agenda y la vista «Por validar».
- Cambios de comportamiento: Agenda muestra «Atrasadas» y una tira con la semana; Necesidades abre por prioridad; Alertas abre en la lista y «Casos prioritarios» es una pestaña; las filas de chips pasan a otra línea en pantallas estrechas.
- Se corrigió una tarea que podía aparecer duplicada en «Atrasadas» y se ajustaron objetivos táctiles y desbordes a 320 px.
- Diferencias con el Figma por falta de soporte del backend: editar datos de un miembro, asignar adultos al invitar, necesidades de la organización y pago por transferencia o efectivo.
- Pasaron la comprobación de tipos, el lint (0 errores), 244 pruebas de componentes, la compilación y la suite de acceso completa (546 pasan, 0 fallan).

## 11/12/2026 — Revisión completa, correcciones y 30 casos de uso nuevos

- Revisión del modo conectado por áreas (API y contrato con el backend, acceso, marco, módulos, PWA y pruebas): 37 fallos confirmados, 36 corregidos y 1 corregido en parte. Detalle en `docs/pruebas/revision-2026-12-11/INFORME-FALLOS-CORREGIDOS.md`.
- Lo más importante: las pantallas ya no se borran (ni se pierde lo escrito) cuando falla un refresco o se renueva la sesión; el teléfono con guiones se normaliza; las visitas sin conexión conservan su hora real y no se pierden con una conexión «muerta»; las capturas de cuentas sin acceso se pueden descartar; las solicitudes institucionales se pueden autorizar; menos consultas en segundo plano; opción «Instalar la app».
- 30 casos de uso nuevos (CU-N01 a CU-N30) automatizados en `tests/access/cu-*.spec.ts` y documentados uno por uno en `docs/pruebas/revision-2026-12-11/casos-de-uso/`. CU-N06 encontró un fallo («Volver» en Mi perfil regresaba a la cuenta anterior), ya corregido.
- `dev-dist/` deja de versionarse y CI ejecuta `verificar:cache` después del build.
- Pasaron la comprobación de tipos, el lint (0 errores), 244 pruebas de componentes, la compilación de producción y la suite de acceso completa en móvil y escritorio (531 pasan, 0 fallan).
## 08/12/2026 — Limpieza de material generado e histórico

- Se retiran las 172 capturas históricas de `capturas/`, tres salidas generadas de `dev-dist/` y los documentos de diseño `MEJORAS-VISTAS-PWA.md` y `REDISENO-PWA.md`. Sus referencias históricas enlazan al contenido conservado en Git. No los consume la aplicación ni el manual vigente.
- Se limpian resultados locales antiguos de Playwright de Frontend y Backoffice. `.gitignore` ya evita publicar nuevas capturas de revisión, resultados y salidas de desarrollo. Los iconos/capturas de instalación de `public/`, imágenes del manual y originales de `Imagenes/` se conservan.
- Las suites y configuración utilizadas por CI, contratos vigentes, licencias y migraciones se mantienen como parte del mantenimiento del proyecto.
- Limpieza local: 1.424 archivos retirados, unos 252,22 MiB; 177 archivos versionados y el resto resultados regenerables ignorados. Compilación de producción y `verificar:cache` correctos después de retirarlos (4,01 MB de 50 MB); sin cambios en código funcional ni recursos servidos por la PWA. Se conserva la advertencia previa de tamaño de fragmentos.

## 07/12/2026 — Envío del chat y Ayuda en pantallas secundarias

- `asistente.tsx` utiliza un botón circular de envío de 48 × 48 px, sin los mínimos ni rellenos del botón genérico de formularios. Campo, icono y botón quedan centrados; se conservan envío por Enter, teclado móvil, estado ocupado, desconexión y etiquetas accesibles.
- `portal.tsx` mantiene una sola Ayuda flotante por cuenta en módulos, formularios, detalles, suscripción y pantallas de ayuda. Su posición respeta la presencia de la barra inferior y se reserva espacio al final del contenido. Perfil ya utiliza el mismo componente fuera del Portal. Se conserva el reinicio de conversación al cambiar identidad/cuenta/rol/permisos.
- `.gitignore` excluye nuevas capturas de revisión, salidas del Service Worker de desarrollo, cobertura y caché TypeScript. Las pruebas fuente se conservan porque forman parte del CI; los recursos PWA, manuales y migraciones no son archivos descartables.
- Validación visual del envío en móvil/escritorio, dimensiones y centrado del icono, navegación de Ayuda por quince pantallas y el formulario de necesidad; 36 recorridos dirigidos aprobados tras ajustar una expectativa de prueba al radio calculado de Tailwind 4. Tipos, lint sin errores, 236 pruebas de componentes, compilación y presupuesto de caché correctos (4,01 MB de 50 MB).
- Regresión de acceso conectado: 670 variantes, con 580 aprobadas y 83 omitidas por la configuración de las suites en la ejecución completa. Seis expectativas previas exigían ocultar Ayuda; se actualizaron al comportamiento solicitado y sus seis reejecuciones pasaron. La actualización de marca falló una vez en paralelo y pasó al repetirla aislada, sin cambiar su implementación ni su prueba. Total: 587 escenarios comprobados, con esa intermitencia de marca documentada.

## 07/12/2026 — Seguimientos naturales dentro del chat

- El chat conserva filtros mínimos devueltos por el servidor para preguntas como «¿Y la semana pasada?». Una pregunta nueva no arrastra silenciosamente al adulto anterior; la selección, tarjetas antiguas y paginación mantienen el contexto de su propio intercambio. Cuenta/rol/permisos siguen desmontando la conversación efímera.
- Aclaración y paginación de cuidadores dentro del diálogo, sin un selector permanente ni cambios en el modelo de Gemini. Se mantienen las consultas rápidas, enlaces autorizados, español/English y aviso médico. Las notas se muestran también ante cero coincidencias para explicar fechas ausentes y el alcance de los totales.
- Pruebas nuevas de escritura libre, cambio de período, selección de cuidador, ausencia de registros y limpieza por cuenta/rol/permisos. Contrato y reglas en `CuidaRed-Backend/docs/ASISTENTE-CONSULTAS-Y-SEGUIMIENTO.md`.
- Verificación: 24 recorridos del chat móvil/escritorio y 236 pruebas de componentes aprobados; tipos, lint sin errores, compilación y caché PWA correctos (4,01 MB de 50 MB). Se conservan advertencias previas de lint y tamaño de fragmentos. Seis consultas adicionales desde la PWA se conectaron a Express real con Auth/RPC/Gemini sintéticos, sin servicios externos ni datos reales. No se repitió la batería completa de acceso conectado en esta entrega.

## 05/12/2026 — Verificación para publicar la integración

- Batería completa de acceso conectado: 571 recorridos aprobados en móvil/escritorio y 83 variantes omitidas según las reglas de las suites, sin fallos. Se verifican catálogos publicados, persistencia offline, recuperación de límites HTTP, Ayuda, acceso, visitas, agenda, soporte y suscripciones con servicios interceptados.
- Aprobadas 236 pruebas de componentes y 101 pruebas de dominio. Tipos, lint sin errores, compilación de producción y presupuesto de caché PWA correctos: 4,01 MB de 50 MB. Se conservan las advertencias previas de lint/compilación.
- Publicación coordinada con CuidaRed-Backend #13 (CUIDARED-021/022, catálogos y sesiones) y el backoffice en main. No se incluyen credenciales, entornos, resultados de pruebas ni originales de imágenes sin referencias; no se certifica entrega real de correo/push mediante las pruebas simuladas.

## 05/12/2026 — Catálogos administrables en formularios conectados

- Necesidades obtiene sugerencias de unidades desde `/catalogos/unidades`; los contactos consultan `/catalogos/parentescos` y el expediente utiliza `/catalogos/condiciones-generales`. Las opciones editables llegan de la API sin sustituir fallos por listas escritas en el código. Unidades y parentescos conservan su contrato de texto; las condiciones conservan el código estable. La opción de describir otra condición mantiene su funcionamiento.
- `useDatos` renueva los catálogos y los tipos de necesidades enriquecidos al volver a la pestaña, recuperar la conexión y cada treinta segundos mientras la pantalla esté visible y conectada. La renovación conserva el formulario, su texto y las selecciones; ante un fallo temporal conserva la última copia recibida de ese formulario. No añade consultas periódicas a las entidades operativas ni vacía capturas offline.
- Los desplegables del formulario conservan una opción ya elegida si deja de estar publicada durante la edición. El servidor mantiene la validación final de vigencia y permisos; no se inventan nuevas opciones ni se cambia la cuenta del usuario.
- Validación: 236 pruebas de componentes aprobadas, incluidos cuatro escenarios nuevos de renovación/borradores/offline; 36 recorridos de expedientes, visitas, agenda y configuración aprobados en móvil/escritorio, incluidos los dos nuevos de catálogos publicados. Tipos, compilación Vite/PWA y presupuesto de caché correctos; lint sin errores (advertencias previas de exportaciones de Fast Refresh). API y Auth simuladas, sin altas remotas.

## 05/12/2026 — Espera recuperable ante límites de la API

- `client.ts` interpreta HTTP 429 y `Retry-After` en segundos o fecha HTTP. Solo pausa toda la API cuando el servidor declara `X-RateLimit-Scope: api`; sin esa cabecera, la espera afecta únicamente a la ruta limitada, sin sus filtros. Una cuota del asistente o de invitaciones no bloquea cuidados. La pausa es efímera por pestaña, no persiste datos ni reenvía automáticamente creaciones, ediciones o eliminaciones; el usuario conserva el reintento explícito. Una cabecera ausente o inválida usa sesenta segundos.
- El mensaje de `RATE_LIMITED` indica que hay que esperar, en lugar de atribuir el fallo a la conexión o a invitaciones que quizá no se hicieron. Se reutiliza su traducción existente al inglés.
- El seguimiento de Soporte comparte el cliente y la señal de cancelación; su reconexión espera el plazo indicado por el servidor cuando recibe 429, sin insistir cada cinco segundos. Se mantienen el formulario y sus mensajes.
- Pruebas dirigidas: diez escenarios con reloj y transporte simulados verifican espera numérica/fecha, aislamiento entre APIs y rutas, pausa global por IP aunque cambie la identidad, respuestas concurrentes, caducidad, mensajes y ausencia de reenvío/eventos de éxito de escrituras rechazadas.
- Validación: 232 pruebas de componentes y 12 recorridos de API/Soporte en móvil y escritorio aprobados; comprobación de tipos y lint de los archivos modificados sin errores. Las regresiones de navegador interceptan los servicios externos y no crean solicitudes reales.

## 05/12/2026 — Menú de Ayuda móvil

- Panel sólido con acciones del mismo ancho y controles táctiles; abre sobre la barra inferior y desplaza solo la lista en pantallas de poca altura. El botón/logo cerrado queda visualmente oculto mientras se usa el menú o el chat, con retorno del foco al cerrar.
- Preguntas frecuentes se abre dentro de Aprende a usar CuidaRed y regresa a esa pantalla; se mantienen sus rutas, búsqueda y respuestas. Asistente operativo utiliza Material Symbols smart_toy y Soporte conserva support_agent; SVG local, sin dependencias nuevas.
- Pruebas de navegación, tamaños 320/390/768/1280, zoom de texto, movimiento reducido y conversación operativa incluidas en la revisión.

## 05/12/2026 — Correcciones aprobadas de registro offline y ajuste adaptable

- Necesidades reutiliza el catálogo enriquecido ya cargado; alta offline y cambios de estado se guardan por identidad en IndexedDB antes del aviso de éxito local. Reabrir conserva el UUID y los rechazos/reintentos; solo se elimina la operación confirmada o descartada. La cola de Visitas conserva su formato y aislamiento.
- Visitas, Solicitudes y Agenda ajustan sus contenedores y textos largos a pantallas de 320 a 1440 px, con botones y segmentos sin desborde. Se restaura la activación de avisos push en la pantalla nueva de notificaciones.
- Se conserva la sección de retorno de la portada al salir de Crear cuenta y se compactan los formularios de acceso en escritorio manteniendo campos táctiles y texto legible. Pruebas anteriores actualizadas a las vistas y al formulario de necesidad por pasos vigentes.
- Las verificaciones y capturas de la revisión quedan en la matriz actualizada y su paquete de evidencias. Servicios externos se simulan en pruebas de navegador; no se certifica aquí recepción real de correo/push ni instalación física.

## 03/12/2026 — Asistente con interacción de conversación

- Mensajes propios a la derecha y respuestas a la izquierda con el logo CuidaRed, escritura libre, indicador de respuesta y consultas rápidas desplegables. Se retiran el selector permanente de contexto y el texto técnico de Gemini del panel.
- El adulto se solicita dentro de la conversación solo cuando hace falta; la selección explícita inicia la consulta, se recuerda durante el intercambio y se puede cambiar escribiendo otra persona o toda la cuenta. Las prioridades registradas se destacan con texto y color. No se conceden permisos nuevos.
- Cabecera compacta, controles táctiles de 48 px y desplazamiento que conserva la pregunta ante respuestas extensas. Se mantienen minimizar, foco, navegación, errores recuperables, español/English y modo oscuro. Las consultas POST del asistente no emiten el evento de cambio de datos de cuenta.
- Validación: 10 escenarios del chat en navegador móvil/escritorio y 14 regresiones de Ayuda aprobados; 222 pruebas de componentes, compilación y caché PWA correctas. Se actualizan dos pruebas antiguas de Ayuda que aún esperaban English y oscuro deshabilitados; 14 variantes móviles de esa suite se omiten por su configuración existente. Se revisan capturas a 320/360 px y escritorio. Manuales actualizados con el flujo vigente.

## 02/12/2026 — Asistente operativo integrado en Ayuda Flotante

- Nueva opción Asistente operativo dentro de la ayuda existente, conservando sus seis enlaces. Panel con marca oficial, aviso médico obligatorio, consultas rápidas por rol/permisos del servidor, filtro de adulto y tarjetas/enlaces a los módulos autorizados.
- Minimizar/reabrir conserva el historial efímero de esa vista; Nueva conversación lo borra. Cuenta, usuario, rol o permisos distintos desmontan el historial. No se guardan mensajes en localStorage, IndexedDB o la caché PWA; no se encolan preguntas offline.
- Modo privado confirmado: Gemini solo recibe temas generales; las respuestas con datos se construyen en el backend con las consultas autorizadas. No se habilita subida de imágenes médicas al chat; se mantienen las evidencias en los expedientes existentes.
- Diseño móvil/escritorio con panel nativo, foco contenido, Escape, retorno del foco, controles táctiles, prevención de doble envío, reintento sin perder texto y soporte de English/oscuro. La clave queda exclusivamente en Backend; el cliente solo utiliza la API autenticada.

## 30/11/2026 — Legibilidad del tablero de necesidades y publicación

- Las tarjetas del tablero colocan la acción debajo del contenido en todos los anchos; el bloque de texto utiliza el espacio disponible sin competir con el botón. El listado conserva su composición horizontal cuando corresponde. No se alteran filtros, estados ni acciones de seguimiento.
- Prueba de regresión con medidas de texto y posición del botón a 320, 390, 1280, 1536 y 1920 px; capturas revisadas en móvil y escritorio. Los 12 escenarios de calendarios/tableros y las 222 pruebas de componentes pasan. Se mantiene la comprobación de apertura y cambio de estado desde la tarjeta.
- Publicación coordinada en los PR existentes: frontend #12 y backend #13 (contrato y prueba SQL multicuenta). Se excluyen entornos, credenciales, imágenes originales sin uso, resultados de pruebas, propuestas SQL ajenas y las eliminaciones locales de documentación histórica. Backoffice no tiene cambios pendientes.

## 30/11/2026 — Calendarios y tableros de seguimiento

- Visitas expone Listado/Calendario junto a sus acciones existentes. Día, semana y mes comparten navegación, fecha y filtro por estado; las citas simultáneas tienen carriles independientes y abren el detalle existente. El retorno conserva período, vista y filtro. Resumen más compacto sin alterar los indicadores del servidor.
- Agenda mantiene el filtro de adulto común y las cuatro pestañas. Tareas y cuidados incorporan calendario además de listado y tablero; necesidades y alertas incorporan tablero por estado. Los filtros, las paginaciones, los permisos y las operaciones existentes se conservan. Las necesidades y alertas sin programación no reciben horarios inventados.
- El calendario usa fechas civiles y convierte las ocurrencias UTC al horario dominicano. Tareas sin hora en una fila específica; eventos sin fin conservan solo la hora real de inicio. Conteos explícitos de página/período y navegación de páginas para no presentar un calendario parcial como si fuera el total.
- El cuidado seleccionado abre un diálogo nativo accesible con indicación, responsable, imágenes, registro de constancia y revisión. Se conserva el control del servidor por ocurrencia, la disponibilidad por hora, la idempotencia y las reglas de evidencias. No se modifican API, migraciones ni captura offline de visitas.
- Presentación adaptable a móvil/escritorio con desplazamiento local para semana/mes, tokens de color existentes, Material Symbols, English y modo oscuro. Manual de usuario ampliado con las vistas, los filtros y la atención de pendientes.
- Verificación: 52 escenarios de navegador y 11 pruebas de componentes aprobados. Incluyen apertura/retorno al detalle, filtros por adulto y estado, conversión UTC, superposición de citas, constancia por ocurrencia, resolución de alertas, series de tareas, bloqueo por evidencia no validada y restauración/sincronización offline. Capturas revisadas en móvil, escritorio y English/oscuro a 320 px. Compilación y caché PWA aprobadas (3,98 MB); lint de los archivos modificados sin avisos. Se actualizaron selectores de pruebas antiguas para las pestañas y controles actuales; se mantienen las verificaciones funcionales. API/Auth interceptadas, sin crear registros reales ni enviar correos.

## 30/11/2026 — Modal de invitaciones y consulta de visitas familiares

- Las invitaciones personales se muestran automáticamente en un diálogo centrado, con animación local, cuenta/tipo/rol reales, Aceptar, Rechazar y cierre de 48 px. Cerrar conserva la solicitud; Ver invitaciones permite reabrirla desde Inicio/Mi cuenta. Los cierres se mantienen al navegar dentro de la sesión y se separan por usuario.
- Diálogo nativo con fondo inerte, foco contenido, Escape y retorno del foco; cierre y acciones bloqueados durante la petición. Conserva errores en el modal para reintentar y atiende varias invitaciones sucesivamente, sin repetir una respuesta ya confirmada mientras se actualiza el listado.
- Animación proporcionada por el usuario extraída sin cambios del dotLottie a `src/assets/animaciones/invitacion-cuenta.json`. Reproducción automática en bucle, sin iframe/controles; fotograma estable con movimiento reducido, pausa de renderizado al ocultar pestaña y respaldo de correo si falla. Añadida explícitamente al precache; sin dependencias nuevas.
- Familiar responsable de Organización: opción Consultar mi visita siempre visible antes de solicitar otra. Reutiliza la consulta pública por código y permite volver a las visitas de la cuenta. Al consultar después del envío, precarga el código mediante estado de navegación, sin incluirlo en la URL ni persistirlo en almacenamiento de la aplicación.
- Revisadas capturas en móvil, escritorio, oscuro y English a 320 px. Pruebas interceptadas de aceptación/rechazo/error, cierre/reapertura, solicitud familiar, consulta de una cita existente y retorno a su organización. Compilación y caché PWA correctas (3,97 MB); lint sin errores, con avisos preexistentes. No se crean usuarios, invitaciones, visitas ni correos reales en estas pruebas.

## 30/11/2026 — Invitación a varias cuentas y aceptación visible en Inicio

- El formulario aclara que se puede usar un correo registrado en otras cuentas y que debe coincidir su cédula de Mi perfil. `IDENTITY_MISMATCH` muestra una sola explicación con el siguiente paso y conserva lo escrito, sin exponer datos del perfil ni respuestas privadas del proveedor. Textos en español/English.
- Inicio operativo muestra las invitaciones personales pendientes incluso cuando la persona ya tiene una cuenta activa y entra directamente al panel. Reutiliza la aceptación/rechazo existentes; al aceptar se actualizan Mis cuentas e invitaciones. Cada cuenta sigue consultando su contexto y permisos del servidor.
- Verificados seis escenarios nuevos en móvil/escritorio (invitación existente, error de identidad y aceptación/cambio Familia-Cuidador ↔ Organización-Coordinador), además de los 22 escenarios previos de miembros. Auth/API interceptadas; prueba SQL real de funciones de negocio en base local desechable. Tipos y lint sin errores, con avisos preexistentes del repositorio. Captura del formulario móvil revisada sin desbordamiento horizontal.
- Manual de usuario actualizado con invitación, aceptación y cambio de cuenta. La comprobación de registros remotos no crea usuarios, membresías ni correos reales. No se requiere otra migración para este flujo.

## 30/11/2026 — Publicación para revisión de cuidados, acceso y preferencias

- Preparada una rama de PR sobre la integración local de `Katriel-Cuidared-Desarrollo`, conservando los antecedentes de visitas y rediseño pendientes de integración. Backend coordinado: https://github.com/cyberwarrior8/CuidaRed-Backend/pull/13.
- Verificados nuevamente lint, 222 pruebas de componentes, compilación de producción y caché PWA de 3,85 MB. La suite ampliada de acceso también detecta discrepancias de navegación, notificaciones, formularios y medidas de registro: se documentan para revisión de compatibilidad en el PR y no se declara aprobada toda la suite.
- Se publican código, recursos utilizados y pruebas; los originales de `Imagenes/`, entornos, credenciales y artefactos locales quedan fuera. Las nuevas funciones requieren el backend coordinado y CUIDARED-020, ya aplicada con aprobación.

## 30/11/2026 — Activación de CUIDARED-020

- El esquema que requieren cuidados, evidencias privadas, invitaciones con adultos y solicitud familiar ya está aplicado en Supabase: versión `20261130101256`. Se verificaron funciones, permisos, almacenamiento privado y programación de recurrencias; el registro de despliegue está en `CuidaRed-Backend/docs/CAMBIOS-SCHEMA-CUIDARED-020.md`.
- Iniciar backend y frontend actualizados, volver a iniciar sesión y recargar la PWA para probar los flujos. La sesión anterior ya no estaba vigente durante la comprobación; no se ha dado por validado un recorrido autenticado real con esa sesión.

## 30/11/2026 — Necesidades, cuidados por horario, familiares y auditoría

- Formulario de necesidad en tres pasos: catálogo ampliable desde la API, detalle de medicamento, cantidad/unidad obligatorias, frecuencia transcrita, cuidador asignado, indicación existente y foto privada. Mantiene campos al volver y permite reintentar una foto sin duplicar el alta. Recurrencias diaria/semanal/por intervalo, con inicio, horarios y fin por fecha/cantidad/sin fin. No se proponen fármacos ni dosis.
- Agenda conectada reúne cuidados programados, tareas, necesidades y alertas, con selección de adulto. Cada administración se registra individualmente y coordinación la revisa después; completar una no cierra la necesidad. Se conservan las vistas y reglas de evidencia de las tareas existentes y los enlaces directos. El filtro del adulto permite también registrar su necesidad desde la agenda.
- Indicador de pendientes al ingresar para cuidadores y campana de avisos; los conteos vienen de la API y se actualizan tras cambios, al recuperar foco y por sondeo. Alertas con adulto, necesidad/medicamento y descripción; imágenes privadas al registrar atención. Errores en línea y confirmaciones temporales evitan avisos duplicados.
- Invitación familiar con adultos autorizados. Se reutiliza la identidad registrada en otra cuenta y se mantienen roles por membresía. El familiar de una Organización solicita una visita futura con correo obligatorio y código; no ejecuta ni autoriza visitas. Las cuentas Familia siguen sin módulo operativo de Visitas.
- Auditoría de Organización con filtros de fecha, acción, entidad y actor, tabla detallada, referencia y paginación. Los filtros de reportes aclaran su fecha y eliminan la categoría al salir de Necesidades. Encabezado PDF claro con logo oficial legible, comprobado mediante render.
- Textos de los nuevos controles y errores incorporados a English; se conservan datos personales, valores canónicos y preferencias. Agenda revisada a 320 px en oscuro/English y retorno a español, y formularios revisados en móvil/escritorio sin desbordamiento horizontal. Iconos Material Symbols, tipografías y tokens existentes.
- Validación: 222 pruebas de componentes y 144 escenarios conectados de navegador aprobados; producción y verificador de caché PWA aprobados (3,85 MB). Las pruebas interceptan API/Auth: no envían correos ni guardan pacientes reales. Un conflicto de otro servidor en 5174 se resolvió para la validación utilizando 5198, sin alterar el servidor del usuario.
- Activación completada el 30/11/2026: el backend incorpora CUIDARED-020 y la migración remota quedó aplicada con autorización explícita; consultar la entrada de activación anterior.


## 29/11/2026 — Registro del adulto, English y modo oscuro

- La cédula del adulto muestra `000-0000000-0`, admite pegar el número, elimina caracteres ajenos y exige 11 dígitos. La API sigue recibiendo solo los dígitos. Esta mejora valida el formato; no consulta identidad ante la JCE.
- Ubicación y cuidado incorpora Otro con descripción obligatoria de 3 a 200 caracteres. Se conserva en la nota existente con el prefijo `Otra condición: `, junto a las notas adicionales (máximo conjunto de 500). Se restaura al editar y al volver de paso, sin enviar un valor nuevo al catálogo cerrado de condiciones ni requerir una migración.
- Ayuda flotante activa Español/English y Claro/Oscuro/Según el sistema. Las preferencias se guardan por navegador, sincronizan pestañas, sobreviven al cierre de sesión y se aplican a la portada y al acceso. Cambiarlas no remonta el formulario abierto. El catálogo inglés se distribuye localmente con la PWA, sin llamadas de traducción ni claves externas.
- Se localizan textos de interfaz, ayudas, avisos de resultado, errores, validación nativa, fechas de presentación, menús y metadatos de gráficos. Los nombres, lugares y notas conservan su contenido; las opciones que representan datos se marcan con `traducir: false`. Los valores de controles, roles, identificadores, fechas ISO y contratos de la API permanecen canónicos. Los correos del servidor constituyen un flujo independiente.
- El tema oscuro adapta superficies, texto, bordes, controles, avisos, focos, colores de riesgo, sombras y gráficos; los logos conservan el archivo oficial con una base blanca cuando hace falta. Los pares principales de texto/estado verifican contraste AA de 4,5:1 o superior. El tema Sistema responde a los cambios del dispositivo.
- Verificación funcional: 46 pruebas de navegador aprobadas para preferencias, registro, miembros y seguimiento de visitas; otras 6 aprobadas para gráficos, tipos de reporte y análisis avanzado. Las pruebas de componentes y la compilación de producción pasan. La PWA compilada abre acceso, creación, activación y recuperación sin conexión, conserva English/oscuro y vuelve a español/claro sin conexión; cero errores de página y ninguna respuesta de API guardada en caché. Precache: 3,80 MB de 50 MB.
- La revisión ampliada de acceso, distribución y soporte obtuvo 51 aprobadas, una omitida y seis fallos de distribución de registro, invitación y recuperación (ancho de tarjeta y altura). No se eliminan ni se flexibilizan esas pruebas; la regresión general conserva pendientes de los diseños integrados previamente.
- Guía de uso: sección 11 de `docs/MANUAL-USUARIO.md`. Mantenimiento y compatibilidad de los datos: sección Idiomas y apariencia de `README.md`.

## 29/11/2026 — Soporte desde Ayuda y confirmaciones de acciones

- El contacto general de soporte se abre desde Ayuda flotante; Miembros conserva la solicitud contextual de eliminación para un integrante inactivo. Se mantienen los permisos, seguimiento y respuestas del servicio existente.
- Los cambios completados muestran avisos temporales con los colores de información, éxito, advertencia y error del sistema. Los formularios esperan la respuesta del servidor; los pasos intermedios no anuncian un guardado y las capturas pendientes explican su estado sin afirmar que ya se sincronizaron.
- Los errores que ya tienen una explicación dentro del formulario conservan ese único mensaje. Login, envío público de solicitudes, observaciones del visitante y confirmación de soporte evitan avisos duplicados. Los avisos temporales se cierran automáticamente, permiten cierre manual y pausan el tiempo al recibir foco o pasar el ratón.
- Los círculos del login móvil son más grandes y permanecen en los bordes, sin cubrir el logo ni los campos. Se conserva la distribución adaptable y la tipografía del proyecto.
- Verificación: 202 pruebas de componentes aprobadas; 13 pruebas centradas en acceso, soporte y distribución aprobadas y una omisión exclusiva de escritorio. La comprobación final añade 14 casos correctos de suscripción, soporte y observaciones en móvil y escritorio. Compilación y revisión de diferencias correctas.
- La regresión amplia no está certificada: 277 casos aprobados, 27 omitidos y 24 fallidos. Quedan por revisar expectativas del rediseño y problemas de adaptación en operación, navegación de registro/reportes y el acceso a preferencias Push desde la nueva bandeja. No se ocultan ni se eliminan esas pruebas. La compilación y las pruebas focalizadas no sustituyen esta revisión pendiente.

## 29/11/2026 — Comprobación de Checkout y guía de Sandbox

- El Checkout facilitado abre en Stripe, permite seleccionar tarjeta y escribir el número de prueba en una ventana de 390 px. Esto no reproduce la emulación táctil de Opera ni certifica su comportamiento en un teléfono real; la causa específica del bloqueo sigue sin confirmar.
- El manual de usuario incluye los datos oficiales para simular una suscripción aprobada, el regreso a CuidaRed y las comprobaciones de emulación. No se cambia la integración de pagos ni se completa una transacción durante esta revisión.

## 28/11/2026 — Distribución adaptable del login

- El logo, título y formulario se centran en el espacio disponible en móvil, mientras Términos y Privacidad ocupan el pie. Los espacios entre grupos se ajustan a la altura de la pantalla y las opciones de cuenta mantienen sus iconos en una fila separada.
- El acceso de escritorio utiliza una tarjeta de 480 px como máximo, márgenes interiores proporcionados, borde sutil y sombra suave. Las demás pantallas conservan sus medidas. Los campos y botones mantienen sus tamaños táctiles.
- Verificación: cinco pruebas de navegador aprobadas y un caso exclusivo de teclado móvil omitido en escritorio. Se revisan móviles de 320 a 428 px, escritorio de 768 a 1920 px, áreas seguras, entrada de datos, errores y una ventana móvil reducida a 340 px de altura. Compilación correcta.

## 28/11/2026 — Animación Lottie para la pantalla sin cuentas activas

- Sustituido el sticker por la animación proporcionada de LottieFiles, conservando la flecha de portada y las acciones de cuenta. Se reproduce automáticamente y en bucle continuo, sin controles visibles de reproducción, pausa o reanudación.
- Integración SVG local mediante `lottie-web` 5.13.0 (versión fijada y carga diferida del reproductor ligero). Se utiliza el JSON original contenido en el archivo dotLottie, sin modificar su diseño. El archivo y el reproductor están precacheados: no se consulta LottieFiles desde la aplicación ni se incrusta un iframe.
- Se respeta movimiento reducido mostrando un fotograma estático, se pausa cuando la pestaña se oculta y se libera el reproductor al salir. Si la carga falla se conserva la ilustración de respaldo y todas las acciones.
- La verificación de la caché incluye el archivo de animación; ambos recursos se recuperaron correctamente con la red del navegador desconectada. La caché completa permanece por debajo del límite de la PWA.
- Validación final sin controles: ocho pruebas aprobadas en móvil y escritorio, incluyendo reproducción automática, regreso y creación de cuenta, movimiento reducido e imagen de respaldo. Diseño revisado en 320, 360 y 1280 px de ancho.

## 28/11/2026 — Regreso a portada y recuperación en tres pasos

- Inicio sin membresías incorpora una flecha superior que abre la portada manteniendo la sesión. La navegación explícita a la portada evita el rebote inmediato hacia Inicio. El sticker utiliza únicamente un zoom de 1 a 1,035, con dos ciclos suaves de 2,4 segundos y sin movimiento con la preferencia de movimiento reducido.
- Recuperación solicita el correo una sola vez y avanza automáticamente a la verificación del código. El correo se conserva en el estado de navegación, incluso al recargar; Cambiar correo permite corregirlo. Solo después de verificar el código se pide la nueva contraseña.
- Se mantienen el reenvío, las respuestas genéricas del proveedor, los enlaces con token de recuperación, los errores junto al campo y el cierre global de sesiones después del cambio. Un fallo al guardar la contraseña permite reintentar sin consumir nuevamente el código. Los formularios conectados se separan en `recuperacion-cuenta.tsx`.
- Verificación: dieciocho pruebas de navegador aprobadas con servicios simulados, incluyendo vuelta a portada sin cerrar sesión, recuperación normal, errores, corrección del correo y enlaces directos. Compilación de producción correcta; el código conserva la sesión de recuperación solo en memoria.

## 28/11/2026 — Usuarios sin cuentas activas y regreso al origen

- Inicio explica la ausencia de membresías activas sin confundirla con la eliminación del perfil. Conserva Crear una cuenta, Mi cuenta y Cerrar sesión, con tamaños táctiles uniformes e iconos Material. Las invitaciones pendientes siguen disponibles.
- El registro conserva la pantalla de origen: la flecha inicial y Cancelar regresan a Inicio cuando se abrió desde allí, o a Mi cuenta cuando se abrió desde el perfil. La creación correcta mantiene su recorrido existente.
- Se incorpora el sticker de acompañamiento proporcionado en `Imagenes/Stickers`, con entrada suave y un movimiento breve de dos ciclos; se respeta movimiento reducido y el recurso se incluye en la caché de la PWA.
- Verificación: doce pruebas de navegador aprobadas con servicios simulados para acceso, navegación, creación con sesión y ausencia de membresías; las seis pruebas de esta última pantalla se repiten tras el ajuste final de espacio. Las tres acciones caben en 320 y 360 px de ancho. Compilación y revisión de caché correctas.

## 28/11/2026 — Acceso móvil y navegación del registro

- Login móvil con el logo centrado y separado de los campos; los círculos decorativos se sitúan en los bordes para conservar la legibilidad. Activar cuenta y Crear cuenta comparten una fila con iconos de la familia Material y áreas táctiles de 48 px.
- Crear cuenta elimina el enlace inferior repetido a la portada y el botón de texto Volver. La flecha superior regresa al paso anterior con una etiqueta accesible y conserva los datos introducidos.
- Verificación: compilación de producción correcta y seis pruebas de navegador aprobadas en móvil y escritorio. Se comprueba el login en 320, 360 y 390 px de ancho y en dos tamaños de escritorio, además del regreso entre pasos y la conservación de los datos ante el registro deshabilitado. Los servicios de las pruebas son simulados.

## 28/11/2026 — Actualización e integración del rediseño del equipo

- Descargado `origin/Katriel-Cuidared-Desarrollo` hasta `3bce74f` y actualizada su referencia local. La rama `integracion-actualizacion-20261128` combina esa revisión con `0818e4d`; `feat/redisenio-pwa` conserva la revisión anterior sin modificaciones.
- Incorporados el nuevo kit visual, marco operativo, perfil, inicio y pantallas de personas mayores. Se conservan la solicitud pública, programación personal e institucional, horarios de inicio y fin, confirmación posterior, aportes, evidencias, calendario de equipo y tablero de tareas de nuestra rama.
- Conservados Miembros dentro del marco, los submenús de Visitas/Reportes y el soporte conectado al backoffice. El formulario compartido mantiene `tamanoAccion`; las ediciones de perfil utilizan el nuevo formulario. Los enlaces anteriores de notificaciones abren la nueva bandeja y el login conserva una variante compacta con regreso a portada mediante icono.
- Sincronizadas dependencias con `npm ci`. Tipos, compilación y 196 pruebas de componentes correctos tras los ajustes finales; 50 pruebas de navegador correctas: visitas, soporte, marca, invitaciones, campana y dos comprobaciones de login compacto. Precache verificado: 2,75 MB de 50 MB.
- La batería completa no queda certificada: el barrido de interfaz detectó expectativas de la versión anterior en `login-layout.spec.ts` y `mejoras-vistas.spec.ts`, incluyendo ancho/altura de registro y recuperación y el acceso a edición del perfil. Se mantienen visibles para revisión; no se omiten ni se eliminan. No se ejecutan pruebas con datos o mensajes reales.
- Los archivos privados y las imágenes locales no se incluyen en la integración. No se publica esta rama ni se modifican el backend, el backoffice o la base de datos como parte de esta actualización.

## 25/11/2026 — Activación, calendario, tareas y navegación integrada

- Activación con correo/código y contraseñas alineados, conservando la verificación y los datos de la invitación.
- Calendario de visitas por día/semana, con carriles para citas simultáneas; agenda con listado y tablero sobre los registros y filtros existentes.
- Miembros dentro del marco operativo, sin perder el menú. Solicitudes se agrupa bajo Visitas y Resumen bajo Reportes, respetando los permisos de cada módulo.
- Perfil de consulta con edición explícita y accesos reales de seguridad; avisos de alertas agrupados por fecha con filtros, contadores y lectura.
- Alcance de la API y validación conservados en el [registro histórico de vistas](https://github.com/selinefeliz/CuidaRed-Frontend/blob/48ab1b3a5d92351112e054d1f4314372c4d81813/docs/MEJORAS-VISTAS-PWA.md). No se crean notificaciones ficticias de otros módulos.
- Validación final: 383 pruebas de navegador y 168 de componentes aprobadas; 1 omisión de teclado móvil en escritorio. Compilación, comprobación de tipos y arranque sin conexión correctos. Precache PWA: 2,63 MB.

## 25/11/2026 — Rediseño visual de la PWA

- Inicio operativo con identidad de la cuenta, datos reales, indicadores por permiso, pendientes y casos prioritarios; se conservan los módulos y acciones existentes. Familias no recibe funciones de visitas.
- Sistema visual compartido con Montserrat/Open Sans autoalojadas, Material Symbols optimizados, superficies blancas, contrastes y tipografía legible. Se adaptan perfil y expedientes a móvil y escritorio.
- Ayuda flotante con seis opciones de diseño deshabilitadas: aprendizaje, preguntas frecuentes, idioma, soporte, modo claro/oscuro y accesibilidad. Únicamente abrir y cerrar el panel tiene comportamiento.
- Decisiones, límites de consulta de Figma y validación conservados en el [registro histórico del rediseño](https://github.com/selinefeliz/CuidaRed-Frontend/blob/48ab1b3a5d92351112e054d1f4314372c4d81813/docs/REDISENO-PWA.md). Sin cambios de contratos HTTP, base de datos ni variables privadas.
- Verificación: 371 pruebas de navegador correctas y 1 omitida; 168 de componentes correctas. Los retoques finales pasan además 42 pruebas de operación/rediseño y 10 comprobaciones del diseño final. Compilación, arranque sin conexión y caché PWA (2,61 MB) correctos.

## 25/11/2026 — Integración reciente y preparación del PR de visitas

- Actualizada la base desde `origin/Integracion` hasta `bbe2ff4`, con suscripciones y pagos de prueba. El formulario compartido conserva los nuevos controles y el tamaño de acciones de visitas; la ayuda de pruebas conserva la lectura de origen de la versión remota.
- Se restauraron visitas, acceso móvil, identidad visual, soporte e imágenes desde el respaldo local. El PR de visitas selecciona solo sus pantallas, validaciones, pruebas y documentación; los demás cambios siguen conservados localmente. El entorno privado no se modifica.
- Verificación: 168 pruebas de componentes, 88 pruebas de navegador de visitas/operación/suscripciones en móvil y escritorio, compilación y caché de PWA correctas (2,62 MB). La copia exacta del PR también se comprueba por tipos. No se envían correos ni se procesan pagos reales.

## 25/11/2026 — Revisión de suscripciones y pagos

- En `src/features/access-real/operacion/suscripcion.tsx`, las tarjetas muestran los términos de un pago iniciado, distinguen la oferta nueva del contrato vigente y permiten actualizar los planes. Los mensajes de cotización y pago aparecen junto a su oferta y las acciones esperan a que termine la actualización de los datos.
- La vista explica cómo retomar un pago al salir de Stripe y cómo proceder ante un intento vencido. El estado y los cupos usan etiquetas accesibles y un diseño adaptable a pantallas estrechas.
- Pasaron las 36 pruebas de Suscripción con servicios simulados en móvil y escritorio. También pasaron la comprobación de tipos, el lint de los archivos modificados y la compilación de producción.

## 24/11/2026 — Contratación de planes de Organización

- `src/features/access-real/operacion/suscripcion.tsx` ofrece Operación Base por tarifa publicada y muestra precio y cupos por ciclo para Gestión Comunitaria Avanzada. CuidaRed envía la versión revisada y refresca los términos si la cotización cambió.
- Pasaron 30 pruebas de Suscripción en móvil y escritorio con servicios simulados y la comprobación de tipos.

## 24/11/2026 — Reportes avanzados en Cuidado Integral

- La pantalla de Suscripción muestra «Análisis avanzado y exportación a Excel» cuando la funcionalidad figura en el catálogo del servidor. Las pruebas de Reportes cubren la descarga de Excel en Cuidado Integral y la exclusión de Visitas en Familia.
- Pasaron ocho pruebas de Reportes y Suscripción en móvil y escritorio, además de la comprobación de tipos.

## 22/11/2026 — Catálogo dinámico de planes

- Suscripción consulta límites, beneficios y precios de referencia desde la API en `suscripcion.tsx`. La pantalla vuelve a consultar al recuperar visibilidad y cada 30 segundos mientras permanece visible.
- Básico Familiar muestra el cupo de cuidadores configurado en Backoffice. Cuidado Integral muestra cuidadores sin límite. El selector de periodicidad conserva su selección durante la actualización.
- Pasaron las 28 pruebas de Suscripción en móvil y escritorio y la compilación de producción.

## 22/11/2026 — Fase 8 · Suscripción y pagos de prueba

- El resumen de la cuenta y el aviso de plan de Reportes abren Suscripción y pagos. La vista conserva el acceso de los roles autorizados cuando la cuenta vence.
- La vista consulta ofertas compatibles y el historial paginado. Solo la persona titular puede iniciar Stripe Checkout en Sandbox. El retorno consulta el estado del servidor y reconoce los pagos que CuidaRed ya recibió de Stripe.
- La persona titular puede retomar Checkout, solicitar una cotización de Organización, confirmar un cambio de plan o cancelar la renovación al final del período. Las fechas y operaciones pendientes provienen del servidor.
- Pasaron 22 pruebas de suscripción y 10 de regresión en móvil y escritorio con Supabase, CuidaRed y Stripe interceptados. Los precios y límites de los planes se consultan al servidor. La pantalla simulada conserva sus flujos de demostración.
- La pantalla conectada de Suscripción muestra una tarjeta por plan con alcance, beneficios y selector mensual o anual. Las cotizaciones de Organización se muestran en la tarjeta del plan y conservan su propio estado por ciclo.
- Familia puede consultar Básico Familiar y Cuidado Integral antes de la publicación de tarifas. La pantalla distingue los precios iniciales de referencia de los importes publicados. Solo una oferta del servidor habilita un pago.
- La consulta manual se ofrece mientras hay un pago o cambio inmediato por confirmar. La pantalla informa cuándo terminó la consulta y conserva la actualización automática temporal.
- Validación del rediseño en `suscripcion.tsx` y `suscripcion-planes.ts`. Pasaron las 26 pruebas de suscripción en móvil y escritorio, la revisión de tipos y la compilación.

## 23/11/2026 — Seguimiento de visitas por rol y aportes públicos

- La programación organizativa identifica persona o grupo y contacto externo, con correo obligatorio, sin crear un usuario visitante. Se separan contacto y horario en dos pasos y se conserva la selección al editar. La revisión de solicitudes precarga inicio y fin; Historial ofrece solicitudes rechazadas.
- `src/features/access-real/operacion/confirmar-visita.tsx` permite a Administrador/Coordinador confirmar el resultado después del horario que valida el servidor. Las actividades grupales identifican los adultos que realmente asistieron; una cancelación no se muestra como realización verificada. El registro de campo queda pendiente de esa confirmación.
- `visitas-publicas.tsx` habilita observación y hasta tres fotografías desde el inicio de la visita autorizada, mediante código. Se conserva la selección ante errores de carga, se consulta el estado periódicamente y se respeta movimiento reducido. Los aportes se muestran al equipo separados del informe interno en `visitas-aportes.tsx`.
- Formulario público con correo e inicio/fin obligatorios; portada, guías y manual explican el nuevo recorrido. Una cuenta Familia no recibe acceso a Visitas. Iconos Lucide, fuente y tokens existentes, áreas táctiles de 48 px; selector de archivos acotado al ancho móvil para no cubrir el botón de adjuntar.
- Los botones de programación, revisión y confirmación usan tamaño de texto de 16 px y objetivo táctil de 48 px. `controles.tsx` admite ese tamaño sin alterar el predeterminado de otras pantallas. Coordinar personalmente no muestra el aviso contradictorio de ausencia de responsables.
- Validación: 168 pruebas de componentes, 52 pruebas de navegador móvil/escritorio con API y Auth interceptados, compilación y tipos correctos. Caché de la PWA comprobada (2,60 MB); oxlint de las pantallas sin nuevos avisos, con los avisos históricos de exportaciones de Fast Refresh en `controles.tsx`. La prueba SQL del backend verifica la migración real aplicada. El envío real de correos sigue pendiente de la [contraseña de aplicación del propietario](../CuidaRed-Backend/docs/ACTIVAR-CORREO-PROYECTO.md); no se enviaron correos ni se usaron identidades reales durante las pruebas.

## 23/11/2026 — Actualización local desde Integracion

- Se dejó activa `Integracion` y se actualizó por avance directo hasta `bce7395`. Incluye el trabajo de `Katriel-Cuidared-Desarrollo` y las correcciones más recientes de filtros, visitas y exportaciones de reportes.
- Se restauraron los cambios locales de acceso, marca y soporte, las imágenes y las pruebas nuevas. El historial conserva las entradas de ambas versiones, y el respaldo previo permanece en el stash local `respaldo-local-antes-pull-integracion-2026-11-23`.
- Verificación: 168 pruebas de componentes aprobadas, compilación de producción correcta y verificación de caché de la PWA correcta. No se modificó el `.env`, no se crearon commits de desarrollo ni se hizo push.

## 22/11/2026 — Contactar a soporte desde Miembros

- Administrador de Organización dispone de **Contactar soporte** y de **Solicitar eliminación a soporte** en la ficha de un miembro inactivo. El formulario selecciona miembros reales, recoge tipo, asunto y descripción, y conserva un código de seguimiento.
- `src/features/access-real/soporte.tsx` muestra los estados, la conversación y la respuesta del equipo con señales SSE y reconexión. Enviar la solicitud no elimina al usuario. Familia y otros roles no reciben este acceso de Organización.
- `api/soporte.ts` comparte el transporte HTTP existente, exportado sin modificar su política de errores. Las pruebas interceptan Auth, API y eventos: no envían mensajes ni eliminan usuarios reales. [Guía de seguimiento y eliminación](../CuidaRed-Backoffice/docs/SOPORTE-Y-USUARIOS.md).

## 21/11/2026 — Marca publicada desde el backoffice

- `src/features/auth/components/BienvenidaPresentacion.tsx` utiliza la marca vigente en la cabecera y el pie de la portada. El acceso conserva su consumidor dinámico existente, sin modificar el diseño móvil aprobado.
- `src/lib/marca.ts` conserva la última referencia válida por proyecto, limita las imágenes al bucket público de marca del Supabase configurado, ignora respuestas antiguas y admite eventos SSE con ambos finales de línea. Restaurar el logo predeterminado elimina la referencia guardada.
- `tests/access/marca.spec.ts` verifica publicación/restauración en portada y login, desconexión y rechazo de URLs externas. Validación junto con las regresiones de acceso, registro y visitas: 69 pruebas aprobadas y una comprobación móvil omitida en escritorio; build, verificación de caché y oxlint de los archivos de esta entrega correctos. Auth, API y eventos se simulan; no se envían correos reales.

## 21/11/2026 — Ajuste de las pantallas de acceso y registro

- El login conserva el panel informativo original, el logo y el fondo de círculos, sin fotografías. La navegación a la portada muestra solo la flecha, con nombre accesible.
- «Activar cuenta» y «Crear cuenta» comparten una fila como enlaces con iconos Lucide, sin los dos recuadros delineados. Cada acción conserva un área táctil de 48 px y un divisor la separa del acceso principal.
- Acceso, autorregistro, activación y recuperación conservan el mismo ancho máximo de 460 px en escritorio. Las cabeceras de los formularios son más compactas; los pasos con varios campos aprovechan dos columnas en escritorio y una en móvil. Se mantienen los controles táctiles de al menos 48 px y los campos con letra de 16 px.
- El login móvil sube el logo y el formulario y se ve completo desde 320×640. Los círculos decorativos se ajustan a las esquinas para dejar libre el logo. Se respetan las áreas seguras de la PWA y se permite el desplazamiento al abrir el teclado o mostrar contenido adicional.
- Crear cuenta tiene una sola flecha en la cabecera: vuelve al paso anterior o al punto de la portada desde el que se entró. El consentimiento separa la casilla de los enlaces legales para evitar saltos y espacios excesivos en móvil.
- Validación: 63 pruebas Playwright de acceso, registro, visitas públicas y regreso a la portada superadas con Auth y API simulados. La revisión de diseño cubre los cinco pasos de Familia y Organización, la invitación y la recuperación: escritorio de 768 a 1920 px de ancho y móvil de 320 a 428 px. Se comprueban el teclado con la ventana reducida y las áreas seguras; esa comprobación se omite en el proyecto de escritorio. Compilación de producción y comprobación de tipos correctas; sin avisos de oxlint en los archivos revisados.

## 21/11/2026 — Ajustes de la fase 7

- Los filtros de Resumen y Reportes cargan municipios, sectores y personal autorizado según el módulo. Un período invertido suspende la consulta, el análisis avanzado y las exportaciones hasta que se corrija.
- La tabla, los indicadores y el gráfico de visitas distinguen las institucionales sin expediente. Familia deja de mostrar los controles, estados e indicadores de seguimiento por ausencia de visitas.
- El informe médico describe como fuera de vigencia las indicaciones omitidas. La verificación del inicio y el fin se hace en el backend al generar el informe.
- Los gráficos conservan sus tablas accesibles si se interrumpe la descarga del componente. La pantalla mantiene los datos y vuelve a habilitar las exportaciones al recuperar la conexión. El PDF puede descargarse con las tablas si el módulo de gráficos sigue inaccesible.
- Validación: 168 pruebas de componentes, 148 pruebas de navegador y compilación correctas. Tras el ajuste final del PDF se repitieron seis pruebas de exportación y reconexión en móvil y escritorio.
- Supabase CuidaRed tiene aplicada la migración de Reportes CUIDARED-012 (`20261121064256`) desde el 21/11/2026, con aprobación del usuario. Falta probar el recorrido conectado con una sesión real.

## 20/11/2026 — Cierre de la fase 6 y fase 7 (reportes) en modo conectado

- Alertas (fase 6): la campana con contador solo aparece a quien recibe avisos (Coordinador y Administrador de Organización). Se quitó el filtro «Archivadas», se añadió el filtro por adulto mayor en Alertas y el botón «Ver alertas de este adulto» en el expediente, y una alerta que cambió de estado muestra un mensaje propio. Pruebas en `tests/access/alertas.spec.ts`. Actualizados el manual (§6.2) y la RTM (CU-09 y CU-10).
- Resumen de casos y reportes (fase 7): nuevas pantallas `resumen-casos.tsx` (ruta `/operacion/:cuentaId/resumen`, permiso `resumen:ver`) y `reportes.tsx` (ruta `/operacion/:cuentaId/reportes`, permiso `reportes:ver` y plan con `dashboard_metricas`), con `resumen-datos.ts`, `reportes-modelo.ts`, `reportes-errores.ts` y `api/reportes.ts`. Los cuatro reportes son adultos registrados, visitas realizadas (solo Organización), necesidades y casos prioritarios. El CSV lo entrega el servidor; el PDF y el Excel se generan en el navegador después de registrar la exportación; el Excel y el análisis avanzado requieren `reportes_avanzados`.
- Informe médico (fase 7): botón en el expediente para Coordinador y Cuidador con alcance. El PDF se arma en el navegador (`informe-medico.tsx`, `informe-medico-pdf.ts`, `informe-medico-datos.ts`). No está disponible sin conexión.
- Demo separado: `src/features/gestion/lib/reportes-comun.ts` reúne el modelo y las utilidades de descarga sin el almacén del prototipo, así que el modo conectado ya no carga el almacén demo (`lib/reportes.ts` lo reexporta). `client.ts` incorpora `apiDescarga` para bajar el CSV con la sesión. Auditoría muestra la acción «Exportación» y las entidades «Reporte exportado» e «Informe médico».
- Validación: typecheck correcto; vitest, 169 pruebas en 8 archivos; test:access, 284 pruebas superadas; oxlint sin advertencias nuevas; build correcto.
- En modo conectado la salida de impresión es el PDF.
- Pendiente tras la revisión independiente (sin bloqueantes):
  - Si el archivo falla después de registrar la exportación, el mensaje no lo dice y un reintento crea otro registro.
  - Accesibilidad: la región `aria-live` cubre todo el reporte y el selector de tipo no se maneja con flechas.
  - El aviso de exportación sigue visible al cambiar filtros. Algunos 403 pierden su mensaje específico.
  - En el PDF del informe, el sexo sale como `F`/`M`, la nota final puede pisar el pie y un estado general vacío se explica como restricción de rol.
  - Faltan pruebas del error de CSV y del contenido de PDF/Excel.

## 19/11/2026 — Integración de visitas y acceso conectado

- La portada, las solicitudes de visita y el calendario conviven con Backoffice, la recuperación de sesión al abrir avisos y Web Push. Se conservan la programación recurrente, la revisión de evidencias y la sincronización de necesidades.
- Visitas y Solicitudes se muestran solo en Organización. Las capturas de visitas se guardan por usuario en IndexedDB y vuelven a la cola al abrir CuidaRed en el mismo navegador. Las necesidades pendientes se conservan en la pestaña.
- Las pruebas en móvil y escritorio verifican acceso, alertas, visitas y captura sin conexión. La compilación comprueba el arranque de la PWA y la exclusión de las respuestas de la API de la caché.

## 17/11/2026 — Integración de la PWA con Backoffice

- La PWA combina la marca dinámica y la telemetría de Backoffice con Web Push y la recuperación de sesión vigente. Mantiene los avisos de cuenta o usuario deshabilitado.
- La cola por pestaña conserva las visitas y las necesidades rechazadas si Backoffice deshabilita su cuenta. El usuario puede reintentar la misma captura o descartarla.

## 17/11/2026 — Acceso al abrir una notificación

- `src/features/access-real/` recupera la sesión vigente mediante una cookie protegida y vuelve a la bandeja al abrir un aviso desde otra pestaña. El cierre manual borra la cookie y revoca los avisos del navegador.
- Las pruebas de acceso verificaron en móvil y escritorio recuperar la sesión después de cerrar la pestaña, volver a iniciar sesión si vence y mantener el destino de la notificación.

## 17/11/2026 — Prueba local de Web Push

- `npm run dev:web-push` habilita el service worker en `localhost` para probar la entrega real con la API local. El desarrollo normal mantiene su configuración.

## 16/11/2026 — Entrega Web Push y cierre de sesión

- El worker agrupa repeticiones del mismo aviso mediante su UUID. La sesión vencida por inactividad conserva la suscripción. Cerrar sesión manualmente retira la suscripción de ese navegador y se comprueba la propiedad al volver a iniciar sesión.

## 16/11/2026 — Inicio de Web Push

- La bandeja de notificaciones integra la activación y desactivación voluntarias por dispositivo mediante el contrato de Web Push. Las suscripciones existentes se pueden desactivar mientras el envío esté pausado.
- La PWA conserva la caché y agrega el manejo de avisos genéricos del sistema. Al tocar un aviso, la bandeja de esa cuenta se abre por una ruta protegida y conserva el destino si es necesario iniciar sesión.
- Pasaron la compilación de producción, la validación de caché y las pruebas del worker y de suscripción simulada en móvil y escritorio.

## 15/11/2026 — Indicador de notificaciones

- La cabecera del portal muestra una campana con la cantidad de avisos personales sin leer y abre directamente su bandeja. El contador usa los permisos y la cuenta activa, se actualiza al marcar un aviso como leído y se consulta cada 30 segundos mientras la pestaña está visible.

## 15/11/2026 — Asignación de cuidadores desde Envejecientes

- Los gestores con permiso pueden abrir **Asignar cuidador** desde las acciones rápidas de un expediente activo. En Familia se muestra el selector de cuidadores y en Organización sigue disponible la asignación de voluntarios.
- Cuando no hay candidatos elegibles, el formulario explica cómo habilitar al cuidador y ofrece ir a Miembros a quienes tienen permiso.

## 15/11/2026 — Titularidad en Configuración

- La transferencia de titularidad se movió de Inicio a Configuración. Se mantiene el acceso del titular autorizado y la confirmación del nuevo titular.

## 15/11/2026 — Corrección del formulario de Necesidades

- El selector de Responsable y el de Indicación médica mantienen identidades distintas por expediente. Al registrar una necesidad solo aparece un campo de cada tipo y se conserva la selección al editar la cantidad.
- La unidad aparece junto a la cantidad y se exige si se llena ese campo. Si se intenta enviar con una unidad pendiente, se abren los datos opcionales para que el campo sea visible.
- El cliente muestra un mensaje en español cuando se pierde la conexión con la API. Si el registro queda sin confirmación, el formulario conserva los datos y no reenvía la solicitud automáticamente.

## 15/11/2026 — Revisión de Necesidades y Alertas

- `operacion/necesidades.tsx` bloquea cambios en expedientes inactivos y evita recuperar un detalle de la lista tras un rechazo del servidor. La captura sin conexión conserva la versión de origen para resolver conflictos.
- `operacion/cola-operaciones.ts` conserva las operaciones sin confirmación válida. Informa cuando se agotó el cupo del plan y reintenta con el mismo identificador de operación, por cuenta y módulo.
- `operacion/alertas.tsx` presenta la fuente, la fecha de lectura, quién atendió la alerta y si el cierre fue automático. Conserva el filtro y la página al regresar del detalle. Los filtros coinciden con los estados de la API.
- Los detalles y formularios gestionan el foco al abrir y volver. Las pruebas Playwright cubren navegación móvil a 320 px, lectura de avisos, atención y resolución de alertas, y sincronización de altas y cierres.
- Verificación local con compilación de producción y 116 recorridos Playwright del portal con Auth y API simulados. La regresión de alta offline comprueba que el reintento conserva el decimal `0.004` y una unidad de 64 caracteres.

## 15/11/2026 — Necesidades y Alertas

- El portal incluye **Necesidades** para consultar ocurrencias abiertas, registrar, priorizar, asignar responsables y gestionar el estado según permisos. El expediente muestra la lista e historial asociados.
- La cola en memoria de la pestaña permite registrar necesidades y cambiar su estado con los expedientes y catálogos ya consultados. Al recuperar conexión se muestran rechazos y conflictos.
- **Alertas** agrupa casos prioritarios por adulto, conserva los detalles y abre una bandeja de avisos con lectura individual. Los controles de atención y resolución siguen los permisos de cuenta.
- Validación local: compilación, 113 pruebas de componentes y 112 recorridos de navegador con la API simulada. La captura de necesidades se verificó en móvil y escritorio.

## 13/11/2026 — Correcciones de las fases 2 a 4

- `src/features/access-real/`: Inicio recupera la cuenta elegida aunque quede fuera de la página actual. Miembros permite reenviar una invitación y la edición del Cuidador puede conservar su empleador global.
- `operacion/`: conservar el tipo al editar una indicación, abrir adjuntos privados, retirar el consentimiento y consultar la constancia. Auditoría y solicitudes de visita se muestran según el permiso de la cuenta.
- Preparar series autorizadas desde **Programar visita** cuando el plan lo permite. Se pueden abrir desde el listado las capturas autorizadas que están en memoria al perder la conexión. El reintento queda limitado a la cuenta activa.
- Validación local con compilación, 113 pruebas de componentes y 104 recorridos Playwright con Auth y API simulados. Se volvió a comprobar en móvil y escritorio la bandeja con selección de responsable.

## 09/11/2026 — Interfaz conectada de las fases 2 a 4

- Al iniciar sesión se abre el Inicio de la cuenta activa. Si no hay cuenta disponible, Inicio muestra las opciones de cuenta e invitaciones. El perfil se edita desde **Mi cuenta**.
- Se distingue el correo del perfil, el logotipo lateral abre Inicio y el botón Volver solo aparece en las pantallas interiores. Se alinean la flecha de configuración y las tarjetas de Inicio y Más. Los filtros de envejecientes se apilan en móvil para mostrar la opción completa.
- El registro distingue la creación de una cuenta Familia u Organización de la activación por invitación. **Miembros → Agregar miembro** permite elegir el rol autorizado, incluido Cuidador, y separa la invitación del listado y del perfil.
- El formulario muestra un solo aviso si las invitaciones a personas nuevas no están habilitadas.
- La navegación operativa usa barra inferior en móvil y menú lateral en escritorio. Configuración de cuenta utiliza catálogos dependientes de provincia y municipio, campos numéricos e interruptores según el tipo de preferencia.
- El registro de adultos se divide en datos personales, ubicación y contacto con consentimiento. El expediente separa el historial, el riesgo, las indicaciones y los permisos.
- El selector de personas en Asignaciones ocupa el ancho disponible para que se lean el nombre y el rol.
- Visitas separa hoy, próximas e historial. Agenda distingue listado, detalle y edición, y muestra una vista previa de la recurrencia. Ambos flujos conservan las reglas de autorización y acceso a evidencias privadas.
- Los catálogos locales y el cálculo de recurrencias se reutilizan sin cargar el almacén del prototipo en el acceso conectado.
- Verificación local: compilación de producción, 113 pruebas de componentes y 100 casos de navegador en móvil y escritorio con servicios simulados.

## 07/11/2026 — Integración de fases 2 a 4

- Perfil y autenticación independientes de cuentas e invitaciones. Listado CR-162, vigencia de la prueba, datos de cuenta y gestión según el rol confirmado por la API.
- Desde **Mi cuenta → Abrir cuenta** se accede al portal conectado de expedientes, visitas y agenda. Los recorridos usan las API reales y el bucket privado para evidencias.
- La captura offline de visitas autorizadas permanece en memoria durante la sesión de la pestaña. Se reintenta al volver la conexión. Las solicitudes externas siguen separadas y sin acceso público.
- Verificar con `npm run typecheck`, `npm run build` y `npm run test:access`. Los recorridos de navegador simulan Auth y API.
