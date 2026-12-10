# Tareas 031 — Errores de validación y sugerencias

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 031](spec.md) · [Plan 031](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 031 en la PR #13, registrada en `5d56798`. Reutilizar el formateador, el contexto y la fábrica de 002 y el perfil de instancia que usa 025.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4**. Registrar en `e4c1d17` los casos de sintaxis, validación, coerción, perfiles locales y errores de dominio. [Pruebas de V31](../../tests/graphql/seguridad/sugerencias.test.ts).
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4**. Aplicar en `a8a4347` los mensajes fijos por código en producción. Reconocer primero el error público tipado y preservar el diagnóstico local y los estados HTTP.
- [x] T004 Evaluar **REFACTOR**. La fábrica pasa el perfil al formateador común. La política de mensajes queda en una tabla de códigos dentro del formateador.

## Dependencias y verificación final

- [x] T005 Incorporar las pruebas a `test:seguridad` y los controles `V31-01` y `V31-02` al checker. Verificar la redacción de producción de 025 y la regresión de 002 y 029.

## Evidencia de ejecución

| Criterio y prueba | RED `e4c1d17` | GREEN `a8a4347` |
|---|---|---|
| CA-1 · Errata de campo, argumentos, sintaxis e introspección | Los cinco casos devolvieron `400` y los códigos previstos. El cuerpo incluyó diagnósticos y ubicaciones de Apollo. Los errores de campo y argumento revelaron nombres y sugerencias del esquema de prueba. | Los cinco casos publican únicamente «La operación GraphQL no es válida.» y el código previsto, `GRAPHQL_VALIDATION_FAILED` o `GRAPHQL_PARSE_FAILED` según el caso. Cero llamadas al resolver. |
| CA-2 · Diagnóstico local | Pasaron los dos casos de desarrollo y test, con ubicación, sugerencia y cero llamadas al resolver. | Se conserva el diagnóstico del mismo documento en ambos perfiles. |
| CA-3 · Coerción de enum e input | Los dos casos devolvieron `400 BAD_USER_INPUT` y mostraron valores recibidos, nombres sugeridos y ubicación. | Los dos casos devuelven `400 BAD_USER_INPUT` y «Las variables de la operación no son válidas.». Cero llamadas al resolver. |
| CA-4 · Consulta válida y rechazo de dominio | Pasaron ambos casos con `200`. | Se conservan los datos, la nulabilidad y el mensaje público de Zod con `BAD_USER_INPUT` y `path`. El sobre exacto verifica la ausencia de trazas y metadatos internos. |

- `npm run test:graphql -- tests/graphql/seguridad/sugerencias.test.ts` devolvió 1 en RED con 7 fallos y 5 casos aprobados, incluido el control de CSRF. En GREEN devolvió 0 con 12 de 12 casos aprobados.
- En el primer intento de GREEN, el control de CSRF de producción y tres regresiones de 002 recibieron `403 INTERNAL_SERVER_ERROR`. Con la recuperación de `originalError` del guardia de 002, los cuatro casos volvieron a dar `403 FORBIDDEN`.
- `npm run test:graphql` pasó 68 de 68. La selección de transporte, contrato base, CSRF, errores e imágenes de 002 pasó 33 de 33. Con `NODE_ENV=production`, `npm run test:graphql -- tests/graphql/seguridad` pasó 35 de 35 entre 025, 029 y 031.
- `npm test` pasó 68 GraphQL y 28 REST. `npm run test:seguridad` pasó 55 GraphQL y 29 REST. Las suites REST usaron PostgreSQL 16.16 descartable en loopback, el rol restringido `origen_app` y subidas temporales.
- `npm run check:security` pasó 43 de 43 controles críticos. También pasaron `npm run typecheck` y `git diff --check`.

## Verificación posterior a la auditoría

`OPERATION_RESOLUTION_FAILURE` recibe un mensaje fijo en producción con el código y estado originales. La prueba de 029 CA-3 cubre la selección ausente y desconocida, el diagnóstico local y la ausencia de ejecuciones. RED `be9da04` observó los dos mensajes originales en producción. GREEN `c6f6593` pasó los 26 casos de 029 y 031. Se repitieron los cuatro CA de 031 en la batería y se observó la diferencia de diagnóstico en el SDL público de ambos perfiles. [Evidencia conjunta](../029-batching/tasks.md#verificación-posterior-a-la-auditoría) · [Sonda HTTP](../../SEGURIDAD-GRAPHQL.md#comprobación-http-posterior-a-la-auditoría).
