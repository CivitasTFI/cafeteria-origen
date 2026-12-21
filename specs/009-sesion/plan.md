# Plan 009 — Sesión y autenticación

**Estado** — APROBADO EN PR DOCUMENTAL; GREEN PENDIENTE.

**Entrada** — [spec.md](spec.md).

**Dependencias** — [001 Contratos comunes](../001-contratos-comunes/spec.md), [002 Transporte GraphQL](../002-endpoint/spec.md), [026 Abuso de alias y límite de login](../026-alias-y-login/spec.md). Confirmar su estado y acuerdos vigentes antes de implementar.

## Resumen

Incorporar `login`, `yo` y `logout` al servidor GraphQL. Reutilizar el servicio de autenticación, el middleware y la política de sesión seguros del TP4; el contexto de cada petición debe reflejar la cookie vigente. Mantener el contrato SDL de 001 y las reglas HTTP de origen/CSRF de 002. La protección de intentos y alias debe integrarse con 026.

## Contexto técnico observado

- `src/routes/auth.routes.ts` contiene actualmente las rutas REST de login, logout e identidad.
- `src/services/usuarios.service.ts` contiene autenticación y operaciones de usuario.
- `src/middleware/sesion.ts` administra cookies y sesiones; la duración configurada actualmente es de ocho horas y el identificador es aleatorio.
- `src/middleware/csrf.ts` protege las mutaciones REST y contiene una excepción para login. La excepción GraphQL y la detección de campos raíz quedan bajo la responsabilidad de 002.
- El SDL de referencia en 001 define `login(usuario, contrasena): Usuario!`, `logout: Boolean!` y `yo: Usuario`.

## Revisión de constitución y contratos

- Mantener TypeScript estricto y el SDL como fuente de verdad; regenerar tipos con Codegen cuando se modifique el SDL.
- Resolver delgado: validar entradas, aplicar controles de acceso/seguridad y delegar autenticación o revocación al servicio de usuarios/sesiones.
- No duplicar ni debilitar los controles de TP4: hash de contraseñas, rotación de identificador, cookie `HttpOnly`, `SameSite`, `Secure` en producción, expiración, revocación servidor y protección contra CSRF.
- Crear el contexto de usuario una vez por petición HTTP desde la cookie, y no confiar en datos de identidad o rol enviados por el cliente.
- Errores previstos en castellano y con `extensions.code`; los fallos internos se enmascaran.
- 026 debe definir el presupuesto y conteo de login. 009 integra su contrato, no crea un contador alternativo.

## Diseño propuesto

1. Extender el SDL ejecutable sólo según las firmas aprobadas en 001.
2. Añadir resolvers de `Query.yo`, `Mutation.login` y `Mutation.logout` en los módulos de identidad GraphQL previstos por la estructura actual. Validar `usuario` y `contrasena` con Zod y con las reglas aprobadas.
3. Delegar verificación de credenciales en `usuarios.service.ts`; ante éxito crear/rotar la sesión y establecer la cookie a través de la capa HTTP disponible en el contexto.
4. Resolver `yo` desde el usuario autenticado del contexto. Si no existe sesión válida, devolver `null`. Verificar que el contexto consulta o invalida la identidad de manera que no conserve permisos obsoletos tras cambios de rol, revocación o expiración.
5. En `logout`, revocar en el almacén del servidor la sesión asociada a la petición, revocar sus tokens CSRF según el contrato común y limpiar la cookie. Si no hay sesión, devolver `true` sin crear otra.
6. Aplicar las reglas de 002 antes del resolver: `login` sólo puede ser la operación raíz admitida sin token CSRF, origen validado; `logout` requiere origen y CSRF válidos. El resolver no debe duplicar estos controles.
7. Emitir `UNAUTHENTICATED` genérico ante credenciales no válidas, `TOO_MANY_REQUESTS` conforme a 026, `BAD_USER_INPUT` para entrada inválida y `INTERNAL_SERVER_ERROR` genérico ante errores inesperados.

Los nombres finales de archivos y firmas de los servicios se ajustarán a la estructura GraphQL existente tras revisar las specs aprobadas y evitar solapamientos con 002/026.

## Archivos previstos

- `src/graphql/schema.graphql` — operaciones de identidad si aún no están integradas.
- `src/graphql/resolvers/auth.ts` — resolvers de `login`, `yo`, `logout` y la proyección pública de `Usuario`.
- `src/graphql/contexto.ts` — reutilizar el usuario de sesión y los métodos HTTP ya disponibles, sin duplicar el contexto de 002.
- `src/graphql/transporte.ts` — limitar intentos de login y rechazar operaciones raíz compuestas antes de Apollo, manteniendo el rechazo de batching.
- `src/services/usuarios.service.ts` y `src/middleware/sesion.ts` — reutilización o ajustes puntuales, conservando compatibilidad REST durante la migración.
- `tests/graphql/auth.test.ts` — pruebas HTTP de autenticación, CSRF, revocación y presupuesto.
- `src/graphql/generado/resolvers.ts` y `codegen.ts` — mapeo generado para el tipo `Usuario`.
- `src/public/admin.html`, `src/public/js/admin.js`, `src/public/js/graphql.js` y `README.md` — acceso GraphQL del panel y ayuda de contraseñas.

## Estrategia de pruebas por CA

| CA | Cobertura prevista |
|---|---|
| CA-1 | Resolver y HTTP: login válido devuelve identidad, establece cookie y una petición posterior identifica usuario. |
| CA-2 | Credenciales incorrectas y usuario desconocido producen el mismo código y mensaje; no se emite sesión autenticada. |
| CA-3 | Entradas inválidas se rechazan antes del servicio; no se refleja información sensible. |
| CA-4 | Origen inválido se rechaza antes del resolver y no genera cookie de autenticación. |
| CA-5 | Operación con login más campos raíz/alias fuera del contrato se rechaza antes de autenticación; coordinar con 026 y 029. |
| CA-6 | Prueba focal de nueve intentos admitidos y rechazo del siguiente; el umbral se hereda provisionalmente de REST y requiere ratificación en 026. |
| CA-7 | Cookie válida carga identidad actual desde el contexto. |
| CA-8 | Sin cookie, cookie inválida, expirada y revocada: `yo` devuelve `null`. |
| CA-9 | Cambio de rol, baja o revocación no deja permisos obsoletos; los escenarios de estado de cuenta requieren contrato aprobado. |
| CA-10 | Logout válido revoca sesión y limpia cookie. |
| CA-11 | Reutilizar cookie luego del logout: `yo` nulo y operación protegida `UNAUTHENTICATED`. |
| CA-12 | Logout repetido o sin sesión resulta idempotente y no crea sesión. |
| CA-13 | CSRF/origen inválidos rechazan logout antes del resolver. |
| CA-14 | Revisión de contenido del panel y README: se informan variables y alcance sin credenciales de ejemplo. |

Las pruebas HTTP usan datos de test aislados y verifican cookies/cabeceras reales. Los tests de contexto y resolvers usan sesiones controladas. No se alteran ni eliminan pruebas REST de TP4; se agregan pruebas de compatibilidad si la migración cambia el montaje.

## Secuencia RED / GREEN / REFACTOR

- **RED**: escribir primero los tests vinculados a los CA en la tabla, ejecutarlos y registrar únicamente fallos causados por comportamiento pendiente. Registrar comando, resultado y commit rojo.
- **GREEN**: implementar y ejecutar los mismos tests, además de las verificaciones requeridas para SDL, Codegen y TypeScript. Registrar resultados reales y commit verde sólo cuando pasen.
- **REFACTOR**: si se justifica, preservar el comportamiento, volver a ejecutar las pruebas afectadas y registrar el cambio en commit separado.

## Dependencias, riesgos y decisiones pendientes

- 001 continúa en borrador; ratificar sus firmas de identidad y el mapeo de usuario antes de cerrar GREEN.
- 026 continúa en borrador; ratificar el presupuesto heredado de nueve intentos por 15 minutos, el conteo de éxitos y el tratamiento de aliases para no duplicar ni contar dos veces una operación.
- Acordar en la PR de la spec qué significa cuenta vigente/deshabilitada y cómo se actualiza el rol de una sesión existente.
- El frontend actual usa REST; la migración de login del panel requiere coordinarse con el cliente de red GraphQL común y debe preservar el uso temporal del endpoint REST mientras corresponda.
- La duración observada en código es de ocho horas; el equipo debe ratificar si se conserva como política de la sesión GraphQL y comprobar consistencia con la política aprobada del TP4.
- El SDL y Codegen ya se actualizaron; el GREEN permanece pendiente de `npm test`, `npm run typecheck` y la aprobación de las dependencias documentales abiertas.
