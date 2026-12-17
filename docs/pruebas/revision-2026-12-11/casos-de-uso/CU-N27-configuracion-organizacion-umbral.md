# CU-N27 · Configuración de la organización: umbral de días sin visita

| Campo | Valor |
|---|---|
| Módulo | Configuración de la organización (preferencias de la cuenta) |
| Actor (rol) | Administrador (titular) |
| Tipo de cuenta | Organización |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N27 · Configuración de la organización: cambiar el umbral de días sin visita, guardar y ver que persiste al volver a entrar» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en el proyecto «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que un parámetro de la organización (días sin visita para generar alerta) se puede cambiar y guardar, que la app confirma el guardado y que el valor sigue siendo el nuevo al salir y volver a entrar, y también tras recargar la aplicación.

## Precondiciones
- La persona administradora y titular de «Fundación Esperanza» inició sesión y tiene el permiso de configurar la organización.
- El servidor simulado devuelve «Días sin visita para generar alerta» = 15 y «Notificar casos prioritarios» activado.

## Datos de prueba
- Valor inicial: 15 días. Valor nuevo: 20 días.
- Cuerpo esperado: `{ valores: { dias_sin_visita_alerta: "20" } }`.

## Pasos
1. Desde Inicio, abrir la configuración (en el teléfono, Más → Organización; en pantallas anchas, menú lateral → Configuración).
2. Comprobar que el campo muestra 15 y que «Guardar preferencias» está desactivado.
3. Escribir 20 en «Días sin visita para generar alerta» y pulsar «Guardar preferencias».
4. Ir a Inicio y volver a abrir la configuración.
5. Recargar la página completa.

## Resultado esperado
- Paso 2: valor 15 y botón desactivado (no hay cambios).
- Paso 3: mensaje «Preferencias guardadas.», una única petición `PATCH …/configuracion` con solo el parámetro modificado, el campo conserva 20 y el botón vuelve a desactivarse.
- Pasos 4 y 5: el campo muestra 20 (el servidor lo devuelve guardado) y no se hace un segundo guardado.

## Resultado obtenido
- Se cumplió todo lo esperado en ambos proyectos.

## Evidencia
![Captura al final del caso](evidencias/CU-N27.png)

## Observaciones
- Se simulan Supabase Auth y la API; el servidor de la prueba tiene memoria: lo que recibe por PATCH es lo que devuelve en el siguiente GET, para comprobar la persistencia desde el punto de vista de la app. No se valida el almacenamiento real en base de datos.
- La captura se toma tras recargar la página, por eso ya no se ve el mensaje de éxito; muestra el valor 20 persistido.
- El módulo se llama «Organización» en la hoja «Más» del teléfono y «Configuración» en el menú lateral de escritorio.
