# Tareas 004 — Precio de dominio

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 004](spec.md) · [Plan 004](plan.md)

## Preparación y base compartida

- [ ] T001 Revisar 004 en la PR del bloque. Usar el contexto, el formato de errores y el esquema de test de 002.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4**. Ejecutar `devuelve 7360 y el precio base de pastelería`, `acepta NUMERIC y ambos límites de Int`, `rechaza importes persistidos no representables` y `mantiene el mismo precio en lista y detalle` en `tests/graphql/precio.test.ts`. Acreditar el fallo del contrato de validación con la fixture GraphQL y registrar los casos de precio REST que ya pasan.
- [ ] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4**. Usar el resultado de `calcularPrecio()`, validar los componentes y la salida `Int!`, y aplicar la política de errores de 002. Repetir los mismos casos en el esquema de test.
- [ ] T004 Registrar **REFACTOR** separado si mejora el código y los tests del ciclo siguen en verde.

## Dependencias y verificación final

- [ ] T005 Repetir las pruebas de precio y catálogo del TP4 con datos de test. Al integrar 003, repetir CA-4 con listado y detalle reales del módulo y comprobar `npm run typecheck` y Codegen. Asociar los resultados de integración a los commits RED y GREEN de 004.
