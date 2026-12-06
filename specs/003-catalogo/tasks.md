# Tareas 003 — Catálogo y filtros

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 003](spec.md) · [Plan 003](plan.md)

## Preparación y base compartida

- [ ] T001 Registrar la aprobación individual de 003 y disponer de la ejecución de 002 y el precio de 004. Preparar filas aisladas de catálogo para resolvers e integración SQL.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4, CA-6**. Ejecutar las pruebas del plan de proyección, filtros, páginas y la validación de lista de `valida argumentos antes de consultar` en `tests/graphql/catalogo.test.ts`. Ejecutar el caso de SQL y conteo en `tests/graphql/catalogo-postgres.test.ts`.
- [ ] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4, CA-6**. Incorporar SDL, validación de filtros y página, mapeos y resolvers de lista y conteo. Reusar el SQL parametrizado, aplicar el filtro de precio y cortar la página después de filtrar. Repetir los tests de resolvers y PostgreSQL.
- [ ] T004 [US2] **RED CA-5, CA-6**. Ejecutar `devuelve detalle activo o null` y los casos de ID de `valida argumentos antes de consultar` en `tests/graphql/catalogo.test.ts`. Cubrir nulabilidad e IDs inválidos antes de agregar el detalle.
- [ ] T005 [US2] **GREEN CA-5, CA-6**. Conectar detalle público y validaciones Zod y repetir los casos de ambas consultas. Comprobar el resultado, los códigos y la ausencia de lecturas ante argumentos inválidos.
- [ ] T006 Registrar **REFACTOR** separado si hace falta. Repetir los tests de cada ciclo afectado.

## Dependencias y verificación final

- [ ] T007 Ejecutar `004 CA-4` contra listado y detalle de 003 y verificar el filtro de precio. Regenerar tipos con `npm run codegen` y ejecutar `npm run typecheck`, las pruebas de catálogo y las regresiones del TP4 en la base descartable. Registrar comando, resultado, CA y evidencia de cada ciclo en la PR.
