# Tareas 025 — Introspección y herramientas de producción

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 025](spec.md) · [Plan 025](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 025 en la PR #13, registrada en `5d56798`, y reutilizar la fábrica y las fixtures de 002.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3**. Registrar fallos esperados y controles positivos en `8edab02`. [Pruebas de V25](../../tests/graphql/seguridad/introspeccion.test.ts).
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3**. Configurar introspección por perfil, deshabilitar la interfaz interactiva y repetir los mismos tests. Implementación en `da11774`.
- [x] T004 Evaluar **REFACTOR**. La configuración nativa de Apollo fue suficiente para este ciclo.

## Dependencias y verificación final

- [x] T005 Integrar V25 en la batería y el checker. Registrar los resultados y los commits de cada fase.
- [x] T006 Verificar que el rechazo de introspección de producción devuelve `400 GRAPHQL_VALIDATION_FAILED` y «La operación GraphQL no es válida.». [Evidencia de la integración con 031](../031-sugerencias/tasks.md#evidencia-de-ejecución).

## Evidencia de ejecución

| Criterio | RED `8edab02` | GREEN `da11774` |
|---|---|---|
| CA-1 | Con `NODE_ENV=test`, Apollo aceptó `__schema` y `__type` con alias en un fragmento en la instancia configurada para producción. Por HTTP se recibieron metadatos en `data`. | Ambos documentos devuelven `GRAPHQL_VALIDATION_FAILED` sin `data` durante la validación. El POST de producción devuelve el mismo código. |
| CA-2 | Con `NODE_ENV=production`, el POST contra la instancia de desarrollo respondió 400. El caso ya pasaba con `NODE_ENV=test`. | El POST de desarrollo devuelve ambos metadatos con HTTP 200 en las dos ejecuciones. |
| CA-3 | El POST con `__typename`, la mutación de prueba y GET 405 con `Allow: POST` ya pasaban. Apollo generaba `text/html` en ambos perfiles cuando se le solicitaba HTML directamente. | Se conservan los POST válidos y el GET 405 con JSON. El plugin deshabilita la página interactiva de Apollo en ambos perfiles. |

- `npm run test:graphql -- tests/graphql/seguridad/introspeccion.test.ts` se ejecutó en cada fase con `NODE_ENV=test` y `NODE_ENV=production`. En RED fallaron 5 de 9 y 3 de 9 respectivamente. En GREEN pasaron los 9 casos en ambas ejecuciones.
- `npm run test:graphql` pasó 42 de 42. `npm test` pasó 42 GraphQL y 28 REST. `npm run test:seguridad` pasó 29 GraphQL y 29 REST. Las suites REST usaron PostgreSQL 16.16 descartable en loopback con el rol restringido `origen_app`.
- `npm run check:security` pasó 39 de 39 controles críticos, incluidos `V25-01` y `V25-02`. También pasó `npm run typecheck`.
- Con `node --import tsx -` se verificó la fábrica por defecto, usando el SDL de 002 y Supertest en loopback. La introspección respondió 200 en desarrollo y 400 con `GRAPHQL_VALIDATION_FAILED` en producción. El POST válido respondió 200 y GET respondió 405 con `Allow: POST` en los dos entornos.

## Verificación posterior a la auditoría

Se repitieron los tres CA en la batería de seguridad. `perfil-efectivo.test.ts`, incorporada en `43a2c94`, verifica la fábrica por defecto con el SDL público y `NODE_ENV` sin pasar un perfil de instancia. La sonda HTTP local recibió `200` con metadatos en desarrollo y `400 GRAPHQL_VALIDATION_FAILED` sin metadatos en producción. En ambos perfiles la consulta legítima respondió `200` y GET devolvió `405` con `Allow: POST`. [Prueba de perfil](../../tests/graphql/seguridad/perfil-efectivo.test.ts) · [Sonda HTTP](../../SEGURIDAD-GRAPHQL.md#comprobación-http-posterior-a-la-auditoría).
