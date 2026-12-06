# Tareas 032 — Límite del body de GraphQL

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 032](spec.md) · [Plan 032](plan.md)

## Preparación y base compartida

- [ ] T001 Registrar aprobación individual de 032. Preparar la fixture GraphQL y el directorio de subidas a partir de 002.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2**. Ejecutar `admite exactamente 100 KiB` y `rechaza un byte adicional antes de Apollo` en `tests/graphql/seguridad/tamano-body.test.ts`. Verificar tamaños exactos en bytes, sobre de error y contador de invocaciones.
- [ ] T003 [US2] **RED CA-3**. Ejecutar `conserva el límite REST de imágenes` en el mismo archivo y registrar su resultado antes de tocar el parser GraphQL. Si ya pasa, conservarlo como regresión y vincular el RED de la frontera de GraphQL.
- [ ] T004 [US1] **GREEN CA-1, CA-2**. Fijar 102 400 bytes en el parser de GraphQL antes de los globales y mapear el exceso en el router. Repetir los tests y vincularlos con 002 CA-2.
- [ ] T005 [US2] **GREEN CA-3**. Comprobar, con el límite definitivo de GraphQL, que la subida conserva la aceptación y el rechazo previstos. Repetir la prueba de imágenes de 002 y corregir el montaje si aparece una regresión durante el ciclo.
- [ ] T006 Registrar **REFACTOR** separado si aporta una mejora y las pruebas siguen en verde.

## Dependencias y verificación final

- [ ] T007 Integrar el control en el checker y ejecutar `npm run test:seguridad` y `npm run check:security`. Registrar la comparación de resultados de 029, 032 y la subida en la app integrada.
