# CU-N29 · Plan y pago: de la prueba gratuita a un plan de pago con Stripe de prueba

| Campo | Valor |
|---|---|
| Módulo | Suscripción y pagos |
| Actor (rol) | Administrador titular de la cuenta |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N29 · Plan y pago: ver los días de prueba, iniciar el cambio a un plan de pago en Stripe de prueba y volver con el retorno de Stripe» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en el proyecto «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar el recorrido del titular de una cuenta en prueba gratuita: ver cuántos días le quedan, abrir los planes, iniciar el pago (Checkout de Stripe en modo de prueba), volver desde Stripe y ver el estado correcto antes y después de que llegue la confirmación del pago.

## Precondiciones
- El administrador es titular de «Fundación Esperanza», que está en prueba gratuita con acceso operativo y le quedan 5 días.
- Los pagos de prueba están disponibles y hay una oferta publicada: Operación Base mensual, USD 99.00 por mes.

## Datos de prueba
- Oferta elegida: `operacion_base_mensual`.
- Dirección de Stripe simulada: `https://checkout.stripe.com/c/pay/cs_test_plan_de_pago`.
- Retorno: `/operacion/<cuenta>/suscripcion?checkout=retorno`.

## Pasos
1. Entrar a Inicio y leer el aviso de prueba; pulsar «Ver planes».
2. En «Suscripción y pagos», revisar el estado y la oferta.
3. Pulsar «Elegir Operación Base (mensual)».
4. Volver desde Stripe a la dirección de retorno y pulsar «Consultar estado del pago» (el servidor aún no confirma).
5. El servidor confirma el pago; pulsar de nuevo «Consultar estado del pago».
6. Volver a Inicio.

## Resultado esperado
- Paso 1: «Te quedan 5 días de prueba».
- Paso 2: estado «Prueba gratuita», acceso «Operativo», «Aún no hay pagos de prueba registrados.» y la oferta «USD 99.00 por mes».
- Paso 3: una petición `POST …/suscripcion/checkout` con `{ oferta: "operacion_base_mensual" }` y sesión `Bearer`; el navegador llega a la página de Stripe simulada.
- Paso 4: mensaje «Volviste de Stripe. El estado y el historial se actualizan cuando CuidaRed recibe la confirmación del pago.»; sigue «Prueba gratuita», sin pagos «Completado» y aviso «Estado consultado. Todavía esperamos…».
- Paso 5: estado «Plan activo», «Plan contratado: Operación Base · USD 99.00 por mes», pago «Completado» en el historial, tarjeta marcada «Plan actual» y sin botón «Elegir».
- Paso 6: Inicio ya no muestra el aviso de días de prueba; el Checkout se pidió una sola vez.

## Resultado obtenido
- Se cumplió todo lo esperado en ambos proyectos.

## Evidencia
![Captura al final del caso](evidencias/CU-N29.png)

## Observaciones
- Se simulan Supabase Auth, la API de suscripción y la página de Stripe (una página con el texto «Pago de prueba simulado»). No se contacta a Stripe ni se cobra nada. La confirmación del pago se simula cambiando el estado del servidor de pruebas, como haría el webhook real.
- La fecha de fin de la prueba se calcula a partir de la hora de la ejecución para que siempre queden 5 días.
- La captura se toma en el estado final de pago (paso 5), antes de volver a Inicio (paso 6); es la pantalla que muestra el resultado del caso.
