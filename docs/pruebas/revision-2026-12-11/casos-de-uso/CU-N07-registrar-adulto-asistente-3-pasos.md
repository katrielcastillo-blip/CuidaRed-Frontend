# CU-N07 · Coordinador registra un adulto mayor completo con el asistente de 3 pasos y abre su expediente

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · alta y expediente |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Organización («Fundación Esperanza») |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N07 · Coordinador registra un adulto mayor completo con el asistente de 3 pasos y abre su expediente» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que el asistente de tres pasos (Identificación, Ubicación y cuidado, Contacto y consentimiento) envía al servidor todos los datos capturados, con la cédula y los teléfonos ya normalizados, y que el expediente que se abre después muestra exactamente lo registrado. Es el alta de un adulto mayor, la operación central de la plataforma.

## Precondiciones
- Sesión iniciada como Coordinador con permisos de alta, edición y consulta sensible.
- La cuenta ya tiene un adulto registrado (Juana Prueba), por lo que la lista indica «1 expediente».

## Datos de prueba
- Paso 1: nombres «Rosa María», apellidos «Peña Díaz», cédula escrita «001-1234567-8», nacimiento 15/03/1950, sexo Femenino.
- Paso 2: provincia Distrito Nacional, municipio Santo Domingo de Guzmán, sector «Centro», dirección «Calle 1 #2», teléfono escrito «809 555 0100», autonomía «Necesita ayuda parcial», condiciones «Enfermedad crónica» y «Movilidad reducida», nota «Usa bastón».
- Paso 3: contacto principal Luis Peña (Hijo/a), teléfono escrito «829-555-0101»; consentimiento otorgado por su representante, «Luis Peña».

## Pasos
1. Abrir Adultos y comprobar que la lista muestra «1 expediente».
2. Pulsar «Registrar adulto mayor» y completar el paso 1; pulsar «Continuar».
3. Completar el paso 2 (marcando las condiciones) y pulsar «Continuar».
4. Completar el paso 3, elegir «Su representante», escribir su nombre, confirmar el consentimiento y pulsar «Registrar adulto mayor».
5. Volver a la lista, comprobar «2 expedientes» y abrir «Rosa María Peña Díaz».

## Resultado esperado
- Se envía una sola petición de alta con este cuerpo: cédula «00112345678», teléfono «8095550100», contacto con teléfono «8295550101» y `es_principal: true`, consentimiento `{ otorgado: true, otorgado_por: "representante", representante: "Luis Peña" }`, condiciones «cronica» y «movilidad».
- Al terminar se abre el expediente; la lista pasa a «2 expedientes».
- El expediente muestra: nombre, «Centro, Santo Domingo de Guzmán», estado «Activo», «Sin evaluación vigente», cédula «001-1234567-8», «15/03/1950 · Femenino», teléfono, ubicación con dirección, «Otorgado por su representante: Luis Peña», contacto de emergencia «Luis Peña · Hijo/a» con enlace de llamada `tel:8295550101` y condición general «Necesita ayuda parcial · Enfermedad crónica · Movilidad reducida · Usa bastón».
- La pantalla no se desborda horizontalmente.

## Resultado obtenido
- Se cumplió todo lo esperado, en los proyectos mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N07.png)

## Observaciones
- Simulado: la API de la cuenta y Supabase. El servidor simulado es con estado y aplica las reglas del contrato (cuerpo estricto, cédula de 11 dígitos, teléfonos `^\+?[0-9]{10,15}$`, un solo contacto principal, consentimiento obligatorio); un cuerpo mal formado habría devuelto 422 y el caso habría fallado.
- La edad (76 años) depende de la fecha del equipo y por eso no se verifica con un valor fijo.
- Las condiciones son casillas con el campo oculto: la prueba las marca pulsando su etiqueta.
