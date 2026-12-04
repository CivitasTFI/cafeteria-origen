# Tareas 029 — Rechazo de batching HTTP

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 029](spec.md) · [Plan 029](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 029 en la PR #13, registrada en `5d56798`, y usar el parser y la fábrica de app de 002.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3**. Registrar el fallo del rechazo temprano y los controles que ya pasan en `471f59d`. [Pruebas de V29](../../tests/graphql/seguridad/batching.test.ts).
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3**. Montar el rechazo después del parser JSON y antes de `expressMiddleware`, con el formateador de 002 y `allowBatchedHttpRequests: false` en Apollo. La implementación en `61d2c14` acredita el caso de arreglos de 002 CA-2.
- [x] T004 Evaluar **REFACTOR**. El guardia reutiliza el parser y el formateador de 002 y requiere una sola comprobación de forma.

## Dependencias y verificación final

- [x] T005 Incorporar la prueba a `test:seguridad` y agregar `V29-01` y `V29-02` al checker. Registrar las ejecuciones y vincular la evidencia con 002 CA-2.
- [ ] T006 Al integrar 032, verificar que el parser admita 102 400 bytes y devuelva `413` con 102 401 bytes antes de evaluar la forma del cuerpo. Repetir las pruebas de ambas specs para completar [002 CA-2](../002-endpoint/spec.md#escenarios-y-criterios-de-aceptación).

## Evidencia de ejecución

| Criterio y prueba | RED `471f59d` | GREEN `61d2c14` |
|---|---|---|
| CA-1 · Rechaza arrays antes de Apollo | Los seis casos respondieron `400 BAD_REQUEST` con el mensaje `Operation batching disabled.` de Apollo. Se invocaron Apollo y el contexto una vez por petición. Los resolvers registraron cero llamadas. | En desarrollo y producción, los arreglos vacíos, de una operación y de varias responden `400 BAD_USER_INPUT` con «Enviá una sola operación GraphQL por petición». Apollo, contexto y resolvers registran cero llamadas, incluso con una mutación de prueba y token CSRF válido. |
| CA-2 · Admite campos, alias y listas en variables | Pasó en los dos perfiles. | El objeto individual devuelve `200` con los campos seleccionados y la lista recibida en el alias. |
| CA-3 · Ejecuta sólo la operación seleccionada | Pasaron los casos de selección válida, ausente y desconocida en ambos perfiles. | Con `operationName` válido se ejecuta una sola vez la mutación seleccionada. Si se omite el nombre o se elige uno desconocido, Apollo responde `400 OPERATION_RESOLUTION_FAILURE` con cero ejecuciones. |

- `npm run test:graphql -- tests/graphql/seguridad/batching.test.ts` devolvió 1 en RED con 6 fallos y 8 casos aprobados. En GREEN devolvió 0 con 14 de 14 casos aprobados.
- `npm run test:graphql` pasó 56 de 56. Con `NODE_ENV=production`, `npm run test:graphql -- tests/graphql/seguridad/batching.test.ts tests/graphql/seguridad/introspeccion.test.ts` pasó 23 de 23.
- `npm test` pasó 56 casos GraphQL y 28 REST. `npm run test:seguridad` pasó 43 GraphQL y 29 REST. Las suites REST usaron PostgreSQL 16.16 descartable en loopback, el rol restringido `origen_app` y subidas temporales.
- `npm run check:security` pasó 41 de 41 controles críticos, incluidos `V29-01` y `V29-02`. También pasaron `npm run typecheck` y `git diff --check`.
