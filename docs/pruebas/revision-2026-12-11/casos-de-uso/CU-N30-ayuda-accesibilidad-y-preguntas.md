# CU-N30 · Ayuda y accesibilidad: texto muy grande, Adultos sin desplazamiento horizontal y Preguntas frecuentes

| Campo | Valor |
|---|---|
| Módulo | Marco de la app (ayuda flotante, Accesibilidad, Preguntas frecuentes) |
| Actor (rol) | Administrador |
| Tipo de cuenta | Organización |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N30 · Ayuda y accesibilidad: elegir el texto más grande, ver Adultos a 390 px sin desplazamiento horizontal y abrir Preguntas frecuentes» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyectos «mobile» y «desktop», con la ventana fijada en 390×844 durante el caso; backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que, con el tamaño de letra más grande, la app sigue siendo utilizable en un teléfono de 390 px de ancho: el botón de ayuda ofrece sus opciones, Accesibilidad aplica y recuerda el tamaño, la lista de Adultos no se desborda horizontalmente y Preguntas frecuentes se abre y funciona.

## Precondiciones
- El administrador de «Cuenta de prueba» inició sesión; la cuenta tiene una lista de adultos con nombres largos (para forzar el desbordamiento si lo hubiera).
- El tamaño de texto empieza en «Normal» (16 px).

## Datos de prueba
- Ancho de pantalla: 390 px (alto 844 px).
- Tamaño de letra elegido: «Muy grande» (20 px, guardado como `muy-grande`).
- Pregunta abierta: «No veo a una persona que visito.».

## Pasos
1. En Inicio, pulsar el botón flotante «Ayuda» y comprobar las seis opciones.
2. Abrir «Accesibilidad» y elegir «Muy grande».
3. Volver a Inicio y abrir Adultos desde la barra inferior.
4. Medir el ancho del contenido.
5. Abrir otra vez «Ayuda» → «Preguntas frecuentes» y desplegar «No veo a una persona que visito.».

## Resultado esperado
- Paso 1: aparecen Aprende a usar CuidaRed, Preguntas frecuentes, Cambiar idioma, Contactar soporte, Modo claro u oscuro y Accesibilidad.
- Paso 2: «Normal» está seleccionado al inicio; al elegir «Muy grande» el tamaño base del documento pasa de 16 px a 20 px y queda guardado en el navegador.
- Pasos 3 y 4: Adultos conserva los 20 px y `document.documentElement.scrollWidth <= innerWidth` (sin desplazamiento horizontal) con `innerWidth` = 390.
- Paso 5: la pregunta se expande y muestra «Pide al coordinador que te la asigne.»; el tamaño sigue en 20 px y tampoco hay desplazamiento horizontal.

## Resultado obtenido
- Se cumplió todo lo esperado en ambos proyectos.

## Evidencia
![Captura al final del caso](evidencias/CU-N30.png)

## Observaciones
- Se simulan Supabase Auth y la API de la cuenta (adultos y demás módulos con datos de ejemplo). Ningún dato es real.
- El botón «Instalar la app» solo se ofrece cuando el navegador lo permite; en esta prueba no se dispara el evento de instalación, por lo que se verifican las seis opciones fijas.
- La captura muestra Preguntas frecuentes con el texto muy grande, que es el estado final del caso.
