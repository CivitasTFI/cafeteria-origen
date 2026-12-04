# Tareas 004 — Precio de dominio

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 004](spec.md) · [Plan 004](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 004 en la PR #13, registrada en `5d56798`. Reutilizar la fábrica, el contexto y el formato de errores de 002.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4**. Registrar los fallos de validación y los controles positivos en `71d707e`. La fixture ejecuta `listar` y `obtener` sobre filas controladas y usa la resolución de campo de GraphQL disponible en cada fase. [Pruebas de F3](../../tests/graphql/precio.test.ts).
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4**. Validar los componentes y el precio calculado de `ProductoConPrecio` en `322f03b`. El resolver tipado se compone cuando el SDL declara `Producto.precio`. Los datos inválidos se enmascaran con el error interno de 002.
- [x] T004 Evaluar **REFACTOR**. `calcularPrecio()` sigue siendo el único cálculo. El resolver y el futuro filtro `precioMax` pueden usar la misma validación de dominio.

## Dependencias y verificación final

- [x] T005 Repetir las pruebas de productos y pedidos del TP4 con PostgreSQL de test. Verificar lista y detalle de la fixture sobre filas reales, Codegen y typecheck.
- [ ] T006 Al integrar 003, incorporar las consultas públicas y el mapper de `Producto` a `ProductoConPrecio`. Reutilizar `validarPrecioProducto` para `precioMax`, volver a ejecutar CA-4 con las lecturas del catálogo y repetir Codegen y typecheck. [Plan de 003](../003-catalogo/plan.md).

## Evidencia de ejecución

| Criterio y prueba | RED `71d707e` | GREEN `322f03b` |
|---|---|---|
| CA-1 · Espresso mediano de Colombia y pastelería | El servicio y la resolución por defecto ya devuelven 7360 y 2500 en el esquema de test. | El resolver proyecta los mismos importes en pesos enteros. |
| CA-2 · `NUMERIC`, números y extremos de `Int` | Pasaron los cuatro casos con componentes decimales y límites. | Pasan los cuatro casos, incluidos 0 y 2 147 483 647. La sonda HTTP con PostgreSQL confirmó las columnas `NUMERIC` como texto. |
| CA-3 · Componentes inválidos, salida no representable y nulabilidad | Fallaron nueve casos de detalle y uno de lista. Se publicaban importes de filas con componentes inválidos, incluso precios negativos. GraphQL ya rechazaba los tres casos de precio fraccionario, no finito y fuera de `Int`. | Pasan los 13 casos. El error público es `INTERNAL_SERVER_ERROR` con «Error interno.» y `path` de precio. El detalle queda en `data.producto: null` y el listado no nullable propaga el error a `data: null`. |
| CA-4 · Igualdad de precio en lista y detalle | Ya coincide el cálculo que usan ambos caminos del servicio en la fixture. | Coinciden las dos proyecciones por HTTP, también con la fila real del espresso mediano en PostgreSQL. |

- `npm run test:graphql -- tests/graphql/precio.test.ts` devolvió 1 en RED con 10 fallos y 9 casos aprobados. En GREEN devolvió 0 con 19 de 19 casos aprobados.
- `node --import tsx --test --test-concurrency=1 tests/productos.test.ts tests/pedidos.test.ts` pasó 14 de 14 en RED y GREEN. Una sonda con `node --import tsx -e` y Supertest verificó en GREEN que `pg` entrega `2500.00` y `180.00` como cadenas y que el POST de test devuelve 7360 en lista y detalle.
- `npm run test:graphql` pasó 94 de 94. Con `NODE_ENV=production`, `npm run test:graphql -- tests/graphql/seguridad tests/graphql/precio.test.ts` pasó 61 de 61.
- `npm test` pasó 94 GraphQL y 28 REST. `npm run test:seguridad` pasó 62 GraphQL y 29 REST. Las pruebas con base real usaron PostgreSQL 16.16 descartable en loopback y el rol restringido `origen_app`.
- `npm run check:security` pasó 45 de 45 controles críticos. `npm run codegen` reprodujo los tipos del SDL ejecutable de 002. También pasaron `npm run typecheck` y `git diff --check`.

El precio se valida tal como lo calcula el servicio, en pesos enteros y sin redondeo. El inventario de decimales y desbordes históricos corresponde a la migración de datos prevista en P-05.
