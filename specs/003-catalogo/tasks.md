# Tareas 003 — Catálogo y filtros

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 003](spec.md) · [Plan 003](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 003 en la PR #13, registrada en `5d56798`. Reutilizar la ejecución de 002 y el precio de 004. Preparar filas aisladas de catálogo para resolvers e integración SQL.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4, CA-6**. Verificar proyección, filtros, páginas, conteo, validación de argumentos y SQL real en `c0cd1de`.
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4, CA-6**. Incorporar lista y conteo, compartir su selección y aplicar el filtro de precio antes de paginar en `f69a1ec`.
- [x] T004 [US2] **RED CA-5, CA-6**. Verificar detalle, IDs inválidos y la integración de 004 CA-3 y CA-4 en `52ffc53`.
- [x] T005 [US2] **GREEN CA-5, CA-6**. Conectar detalle público y validación del ID en `4e1dc15`. Repetir las pruebas de lista y detalle.
- [x] T006 Evaluar **REFACTOR**. `listar` y `obtener` conservan el SQL y `calcularPrecio()`. El filtro usa `validarPrecioProducto` y lista y conteo comparten la consulta por filtro dentro de la petición. La reutilización se resolvió en GREEN.

## Dependencias y verificación final

- [x] T007 Verificar 004 CA-4 con listado y detalle públicos y el mismo precio en `precioMax`. Repetir Codegen, TypeScript y las regresiones del TP4. La evidencia local queda disponible para la revisión de la PR de implementación.

## Evidencia de ejecución

| Ciclo y criterios | RED observado | GREEN verificado |
|---|---|---|
| Lista y conteo · CA-1 a CA-4 y CA-6 | `c0cd1de` · 15 fallos. El SDL rechazó `productos`, `totalProductos` y `FiltroProductos` con `GRAPHQL_VALIDATION_FAILED`. El POST de PostgreSQL devolvió `400`. | `f69a1ec` · 15 de 15. Proyección de activos, filtros combinados, orden, página y total, validación antes del acceso a datos y SQL parametrizado en PostgreSQL. |
| Detalle e integración de precio · CA-5, CA-6 y 004 CA-3 y CA-4 | `52ffc53` · 13 fallos por ausencia de `producto`, con `GRAPHQL_VALIDATION_FAILED` y HTTP `400` en las pruebas HTTP afectadas. Pasaron 17 controles de lista, conteo y contrato público. | `4e1dc15` · 30 de 30. Detalle activo o `null`, argumentos inválidos sin lecturas, mismo precio en lista y detalle, y propagación de errores de precio. |

| Criterio | Evidencia en GREEN |
|---|---|
| CA-1 | Café y pastelería activos, con origen, tamaño y gramos según corresponda. La pastelería conserva los campos opcionales en `null`. |
| CA-2 | Intersección de tipo, origen, texto y precio. Un precio igual a `precioMax` entra en el conjunto. Los filtros nulos y el origen o texto vacíos se tratan como ausentes. |
| CA-3 | Orden por tipo, origen con nulos primero e ID. `limit` por defecto de 20 y máximo de 50. El total precede al corte y se conserva si el `offset` deja la página vacía. Cero coincidencias devuelve `[]` y total `0`. |
| CA-4 | PostgreSQL buscó `D'ABRIL` y un identificador de prueba en nombre y descripción con `ILIKE` y un parámetro SQL. Las dos páginas y el total con el mismo filtro compartieron una lectura. |
| CA-5 | Detalle público para un activo y `null` sin error para un inactivo o un ID inexistente. El SDL público omite los campos de edición. |
| CA-6 | IDs, orígenes, textos, precios máximos y páginas inválidos devuelven `BAD_USER_INPUT` con cero lecturas. |

[Pruebas del SDL ejecutable](../../tests/graphql/catalogo.test.ts) · [POST y PostgreSQL](../../tests/graphql/catalogo-postgres.test.ts) · [Integración de 004](../004-precio/tasks.md#integración-con-el-catálogo-público)

| Comando | Resultado final |
|---|---|
| `npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/catalogo-postgres.test.ts` | 30 de 30 con PostgreSQL 16.16, base descartable `origen_catalogo_test` en loopback y rol `origen_app`. La fixture revierte sus filas al terminar. Este comando se ejecutó en ambos RED y ambos GREEN. |
| `npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/precio.test.ts` | 45 de 45, incluidos los 19 controles originales de 004. |
| `npm run test:graphql` | 120 aprobadas. Las 4 pruebas de PostgreSQL se ejecutan con la configuración indicada en el [README](../../README.md#verificar-la-infraestructura-graphql). |
| `node --import tsx --test --test-concurrency=1 tests/productos.test.ts tests/pedidos.test.ts` | 14 de 14 con PostgreSQL descartable. |
| `npm test` | 120 GraphQL aprobadas y 4 omitidas por configuración, más 28 REST aprobadas. |
| `npm run test:seguridad` y `npm run check:security` | 62 pruebas GraphQL, 29 REST y 45 controles críticos aprobados. |
| `npm run test:graphql -- tests/graphql/seguridad tests/graphql/catalogo.test.ts tests/graphql/precio.test.ts` con `NODE_ENV=production` | 87 de 87. |
| `npm run codegen`, `npm run typecheck` y `git diff --check` | Codegen produjo el mismo archivo en dos ejecuciones. TypeScript y la revisión de espacios pasaron. |
| `npm run test:compose` | 3 de 3 para 002 CA-5. Se verificaron ambos rechazos de lockfile y el arranque con GraphQL y PostgreSQL saludables. |
