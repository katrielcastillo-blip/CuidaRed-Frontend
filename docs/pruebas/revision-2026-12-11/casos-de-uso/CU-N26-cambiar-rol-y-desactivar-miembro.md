# CU-N26 · El administrador cambia el rol de un miembro y después lo desactiva

| Campo | Valor |
|---|---|
| Módulo | Miembros de la cuenta (cambio de rol y baja) |
| Actor (rol) | Administrador (titular) de una organización |
| Tipo de cuenta | Organización |
| Prioridad | Alta |
| Prueba automatizada | `tests/access/cu-administracion.spec.ts` › «CU-N26 · El administrador cambia el rol de un miembro activo y después lo desactiva; la lista refleja ambos cambios» |
| Fecha de ejecución | 2026-12-11 |
| Entorno | Chromium (Playwright), proyecto «mobile» 360×640 (también pasa en el proyecto «desktop»), backend y Supabase simulados con `page.route` |
| Resultado | Aprobado |

## Objetivo
Verificar un flujo completo de gestión de una persona del equipo: primero se le cambia el rol y la lista lo refleja (también al filtrar por rol); después se le quita el acceso y la lista la muestra como inactiva conservando el rol nuevo.

## Precondiciones
- Laura Díaz (Administrador, titular) inició sesión en «Fundación Esperanza».
- Existe el miembro activo Diego Cuidador con rol Cuidador; también hay otra coordinadora (Elena Coordina) y una voluntaria inactiva (Gloria Voluntaria).

## Datos de prueba
- Miembro: Diego Cuidador (membresía 2), de Cuidador a Coordinador.
- Cuerpo esperado del cambio: `{ rol: "coordinador" }`; de la baja: `{}`.

## Pasos
1. Abrir Miembros de la cuenta y comprobar que Diego figura como Cuidador, Activa.
2. Abrir su perfil → «Cambiar rol» → elegir «Coordinador» → «Cambiar rol».
3. Filtrar la lista por rol «Coordinador» y luego quitar el filtro.
4. Abrir de nuevo su perfil → «Desactivar miembro» → confirmar con «Desactivar».
5. Filtrar la lista por estado «Inactiva».
6. Abrir su perfil de nuevo y volver a la lista.

## Resultado esperado
- Paso 2: mensaje «Se cambió el rol de Diego Cuidador a Coordinador.» y una petición `PATCH /cuentas/org-a/miembros/2` con `{ rol: "coordinador" }`. La fila de Diego muestra Coordinador.
- Paso 3: el filtro por Coordinador devuelve 2 personas (Elena y Diego); sin filtro vuelven a verse las 10 de la primera página.
- Paso 4: la hoja avisa que Diego «perderá el acceso a Fundación Esperanza de inmediato»; al confirmar aparece «Diego Cuidador ya no tiene acceso a la cuenta.» con una sola petición `POST …/miembros/2/desactivar`.
- Paso 5: la lista conserva a Diego como Coordinador e Inactiva, junto a Gloria Voluntaria (2 personas).
- Paso 6: el perfil solo ofrece «Reactivar miembro» (no «Cambiar rol» ni «Desactivar miembro»).
- Las escrituras ocurren en orden: primero el cambio de rol y luego la baja.

## Resultado obtenido
- Se cumplió todo lo esperado en ambos proyectos.

## Evidencia
![Captura al final del caso](evidencias/CU-N26.png)

## Observaciones
- Se simulan Supabase Auth y la API de miembros, con las mismas reglas del contrato (protección del titular, de la propia membresía y del último gestor; estas no se activan en este caso porque Diego no es titular ni único gestor). El simulador mantiene la misma membresía al cambiar el rol, mientras que el servidor real crea una nueva; la pantalla se comporta igual.
- La captura muestra la lista filtrada por estado «Inactiva».
