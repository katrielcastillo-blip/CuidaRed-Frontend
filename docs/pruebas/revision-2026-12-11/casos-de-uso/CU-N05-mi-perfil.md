# CU-N05 · Mi perfil: editar datos y cambiar la contraseña

| Campo | Valor |
|---|---|
| Módulo | Acceso público y cuenta · Mi perfil |
| Actor (rol) | Administrador de una organización con sesión abierta |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-acceso.spec.ts` › «CU-N05 · Mi perfil: editar nombre y teléfono y cambiar la contraseña con la política ASCII» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Comprobar que la persona puede cambiar su nombre y teléfono en «Mi perfil» (el teléfono se guarda normalizado) y cambiar su contraseña, y que la regla de contraseña es la misma en la lista de requisitos en vivo y al enviar: «Ñandú2024!» no cumple (la Ñ no cuenta como mayúscula) y «Cuidado#2026» sí.

## Precondiciones
- La persona tiene sesión abierta, un perfil sin teléfono y una cuenta activa.

## Datos de prueba
- Correo: `laura@example.test`; contraseña actual: `Fuerte123!`.
- Perfil inicial: Laura Díaz, teléfono sin registrar. Perfil nuevo: Laura Elena · Díaz Mena, teléfono `809-555-0142`.
- Contraseña rechazada: `Ñandú2024!`; contraseña aceptada: `Cuidado#2026`.

## Pasos
1. Iniciar sesión y abrir «Mi cuenta» (Mi perfil).
2. Pulsar «Editar perfil», cambiar nombres, apellidos y teléfono, y pulsar «Guardar cambios».
3. Abrir «Cambiar contraseña», escribir la actual y `Ñandú2024!` (con su confirmación); revisar la lista de requisitos y pulsar «Guardar contraseña».
4. Cambiar la contraseña nueva por `Cuidado#2026` (con su confirmación), revisar la lista y pulsar «Guardar contraseña».

## Resultado esperado
- Tras guardar: «Cambios guardados.», título «Laura Elena Díaz Mena» y teléfono «809 555 0142»; la API recibe `telefono: "8095550142"`.
- Con `Ñandú2024!`: «Una letra mayúscula (A-Z)» queda pendiente y los otros cuatro requisitos cumplidos; al enviar aparece «Usa al menos 8 caracteres con mayúscula, minúscula, número y símbolo.» y no se llama a Supabase para cambiar la contraseña (ni siquiera se comprueba la actual).
- Con `Cuidado#2026`: los cinco requisitos y «Ambas contraseñas coinciden» aparecen cumplidos; vuelve a «Mi perfil» con «Contraseña actualizada.» y Supabase guarda exactamente `Cuidado#2026`.
- La sesión sigue abierta (no hay cierre de sesión) y el perfil conserva lo editado.

## Resultado obtenido
- Se cumplió todo lo esperado en ambos recorridos. La captura final muestra «Mi perfil» con el aviso «Contraseña actualizada.», «Laura Elena Díaz Mena» y el teléfono «809 555 0142».

## Evidencia
![Captura al final del caso](evidencias/CU-N05.png)

## Observaciones
- Simulado: Supabase Auth (comprobación de la contraseña actual, guardado de la nueva) y la API del perfil; el simulador devuelve lo que se guarda con `PATCH /me` para que «Mi perfil» refleje la edición. La política de «Ñ no es mayúscula» es la misma de Supabase (solo ASCII); aquí se verifica la pantalla, no el servidor real.
- La cédula que muestra la captura (001-1234567-8) y la fecha de la prueba gratuita son datos del simulador.
