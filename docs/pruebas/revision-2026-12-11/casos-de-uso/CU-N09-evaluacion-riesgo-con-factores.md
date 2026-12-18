# CU-N09 · Registrar una evaluación de riesgo con factores y ver el nivel de riesgo actualizado en el perfil

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · seguimiento y riesgo |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización («Fundación Esperanza») |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N09 · Registrar una evaluación de riesgo con factores y ver el nivel de riesgo actualizado en el perfil» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el flujo completo del riesgo: evaluación de 100 puntos en tres secciones y registro de un factor adicional. El nivel que se muestra en el perfil debe ser el máximo de los factores vigentes (regla D11), no solo el de la última evaluación.

## Precondiciones
- Sesión de Coordinador (tiene `adultos:evaluar` y `adultos:ver-sensible`).
- Pedro Ramos, adulto activo, sin ninguna evaluación: el perfil dice «Sin evaluación vigente».

## Datos de prueba
- Evaluación: ingresos fijos Sí, vivienda Propia, vive solo Sí; condición crónica Sí, movilidad «Necesita apoyo», medicamentos permanentes Sí; familiares que lo visitan Sí, frecuencia Semanal, cuidador asignado Sí. Puntaje esperado: 10 + 29 + 3 = 42, nivel medio.
- Factor: «Riesgo de caídas», nivel Alto, motivo «Se cayó dos veces este mes en el baño.»

## Pasos
1. Abrir el expediente de Pedro Ramos y comprobar «Sin evaluación vigente».
2. «Más acciones» → «Evaluar riesgo»; completar las tres secciones (con «Continuar») y pulsar «Guardar evaluación».
3. En la pestaña Riesgo, pulsar «Registrar factor de riesgo», elegir el factor y el nivel, escribir el motivo y pulsar «Registrar factor».

## Resultado esperado
- La evaluación se envía con las respuestas en snake_case (`ingresos_fijos: true`, `vivienda: "propia"`, …, `frecuencia: "semanal"`, `cuidador: true`) y sin puntaje ni nivel calculados por el cliente.
- Tras la evaluación, el perfil muestra «Riesgo medio» y la pestaña Riesgo «42 de 100 puntos en la última evaluación».
- El factor se envía como `{ riesgo_id: 2, nivel: "alto", motivo: "Se cayó dos veces este mes en el baño." }`.
- Después el perfil muestra «Riesgo alto» y la pestaña Riesgo lista los factores activos «Riesgo de caídas» (con su motivo) y «Evaluación de riesgo».

## Resultado obtenido
- Se cumplió todo lo esperado, en mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N09.png)

## Observaciones
- Simulado: la API. El servidor simulado calcula el puntaje con la tabla del contrato (cuestionario v1), crea el factor «Evaluación de riesgo» y calcula el nivel como máximo de los factores activos.
- Detalle visual (no es un fallo del caso): la barra de puntaje de la pestaña Riesgo se pinta con el nivel global (rojo, «alto») aunque el puntaje que representa (42) corresponde a nivel medio.
