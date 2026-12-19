# CU-N11 · Generar y descargar el informe médico en PDF de un adulto con un nombre muy largo

| Campo | Valor |
|---|---|
| Módulo | Adultos mayores · informe médico |
| Actor (rol) | Coordinador |
| Tipo de cuenta | Familia («Familia Fernández de la Cruz») |
| Prioridad | Media |
| Prueba automatizada | `tests/access/cu-adultos.spec.ts` › «CU-N11 · Generar y descargar el informe médico en PDF de un adulto con un nombre muy largo» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que el informe médico se genera y se descarga como un PDF válido aunque el nombre del adulto sea muy largo (corrección reciente del ajuste de texto largo), tanto en pantalla como en el archivo.

## Precondiciones
- Sesión de Coordinador con `informe:exportar`.
- El adulto tiene nombres «María de los Ángeles Altagracia del Carmen Concepción» y apellidos «Fernández de la Cruz y Rodríguez-Altagracia de los Santos Ruizdelacruzvalderramaaltagraciaespinal» (incluye una palabra de 39 letras sin espacios).

## Datos de prueba
- Informe devuelto por el servidor simulado: indicación «Losartán 50 mg», riesgo alto («Riesgo de caída»), una visita reciente y la constancia 9a3c5e10-… .

## Pasos
1. Abrir el expediente del adulto; comprobar que la pantalla no se desborda.
2. «Más acciones» → «Informe PDF»; comprobar que aún no se consultó el informe.
3. Pulsar «Generar informe médico» y revisar el encabezado y la identificación.
4. Pulsar «Descargar informe en PDF».

## Resultado esperado
- Hasta pulsar «Generar» no hay ninguna consulta del informe (cada consulta queda auditada); después hay exactamente una.
- El informe en pantalla muestra el nombre completo y no se desborda horizontalmente.
- Se descarga un archivo llamado `informe-medico-<apellidos>-<nombres>-<fecha de hoy>.pdf` (sin acentos ni signos), de más de 3 000 bytes, que empieza con `%PDF-` y termina con `%%EOF`.
- El texto del PDF contiene «Ruizdelacruzvalderramaaltagraciaespinal» y «Altagracia del Carmen», es decir, el nombre no se pierde ni se recorta.

## Resultado obtenido
- Se cumplió todo lo esperado, en mobile y desktop, en dos ejecuciones seguidas.

## Evidencia
![Captura al final del caso](evidencias/CU-N11.png)

## Observaciones
- Simulado: la respuesta del informe (servidor). El PDF se arma de verdad en el navegador con jsPDF a partir de esos datos.
- La verificación del contenido se hace sobre el texto del archivo (jsPDF no comprime el texto); no se inspecciona visualmente el PDF página por página.
- La tabla «Historial de riesgos» del informe en pantalla se desplaza horizontalmente dentro de su propio recuadro; es el comportamiento previsto.
