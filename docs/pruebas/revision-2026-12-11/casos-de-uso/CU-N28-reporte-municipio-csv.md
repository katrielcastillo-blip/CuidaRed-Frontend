# CU-N28 · Reportes: filtrar por municipio y exportar en CSV

| Campo | Valor |
|---|---|
| Módulo | Reportes y estadísticas (exportación CSV) |
| Actor (rol) | Administrador |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N28 · Reportes: filtrar por municipio y exportar en CSV; el archivo trae el nombre y las columnas esperadas y se registra una sola vez» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en el proyecto «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar que el reporte de adultos mayores se puede filtrar por municipio y descargar en CSV: el archivo debe llevar el nombre acordado, el filtro aplicado, las columnas del contrato y solo las filas del municipio, y la exportación debe quedar registrada una única vez.

## Precondiciones
- El administrador de «Fundación Esperanza» inició sesión, tiene permiso de reportes y el plan incluye el panel de métricas.
- Hoy es 2026-12-11.

## Datos de prueba
- Municipio filtrado: Santiago de los Caballeros (código `2501`).
- Adultos del servidor simulado: Juana Pérez Díaz (0101), Pedro Ramos y Rosa Núñez Peña (ambos 2501).

## Pasos
1. Abrir Reportes, con «Adultos mayores registrados» seleccionado.
2. En «Municipio» elegir «Santiago de los Caballeros».
3. Pulsar «Descargar CSV» una sola vez.
4. Abrir el archivo descargado.

## Resultado esperado
- Paso 2: la consulta del reporte lleva solo `filter[municipio_cod]=2501` y el resumen muestra «Municipio: Santiago de los Caballeros».
- Paso 3: aviso «Reporte descargado en formato CSV».
- Archivo: nombre `reporte-adultos-2026-12-11.csv`; empieza con la marca BOM UTF-8; primera línea «Reporte CuidaRed,Adultos mayores registrados»; incluye «Municipio,2501» y «Registrados,2»; encabezado del detalle `Apellidos,Nombres,Municipio,Sector,Edad,Sexo,Riesgo vigente,Estado,Fecha de alta,Personal asignado`; solo las filas de Pedro Ramos y Rosa Núñez Peña (sin Juana).
- Registro: una sola petición `GET …/reportes/adultos/exportacion?formato=csv&filter[municipio_cod]=2501` y ninguna petición `POST …/reportes/exportaciones` (el CSV lo audita el servidor al servirlo; ese POST es solo para PDF y Excel).

## Resultado obtenido
- Se cumplió todo lo esperado en ambos proyectos: nombre, contenido, columnas y conteo de llamadas (1 consulta de CSV, 0 registros duplicados).

## Evidencia
![Captura al final del caso](evidencias/CU-N28.png)

## Observaciones
- Se simulan Supabase Auth y toda la API de reportes. El contenido del CSV lo genera el simulador de la prueba siguiendo la estructura del contrato (`reportes.md`), filtrando por el municipio recibido; lo que se verifica es que la app pida el archivo correcto, lo descargue con el nombre del servidor y no lo registre dos veces.
- Interpretación de «se registra una sola vez»: en el diseño actual el CSV se audita en el propio servidor al entregar el archivo, así que el registro equivale a la única consulta de exportación.
