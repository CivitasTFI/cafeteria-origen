# Tareas 029 — Rechazo de batching HTTP

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 029](spec.md) · [Plan 029](plan.md)

## Preparación y base compartida

- [ ] T001 Registrar aprobación individual de 029 y usar el parser y la fábrica de app de 002.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2, CA-3**. Ejecutar `rechaza arrays antes de Apollo`, `admite campos, alias y listas en variables` y `ejecuta sólo la operación seleccionada` en `tests/graphql/seguridad/batching.test.ts`. Registrar la falta del rechazo temprano y los controles positivos que ya se cumplen.
- [ ] T003 [US1] **GREEN CA-1, CA-2, CA-3**. Montar el rechazo de la forma raíz antes de Apollo, conservar su batching deshabilitado y repetir los tests. Acreditar el caso común de 002 CA-2.
- [ ] T004 Registrar **REFACTOR** separado si aporta una mejora revisada y las pruebas pasan.

## Dependencias y verificación final

- [ ] T005 Integrar el checker, ejecutar `npm run test:seguridad` y `npm run check:security` y vincular los resultados a los CA de 029 y al CA compartido. Repetir la verificación de tamaño y orden de middlewares al integrar 032.
