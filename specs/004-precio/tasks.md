# Tareas 004 — Precio de dominio

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 004](spec.md) · [Plan 004](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 004 en la PR #13, registrada en `5d56798`. Reutilizar la fábrica, el contexto y el formato de errores de 002.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4**. Registrar los fallos de validación y los controles positivos en `71d707e`. La fixture ejecuta `listar` y `obtener` sobre filas controladas y usa la resolución de campo de GraphQL disponible en cada fase. [Pruebas de F3](../../tests/graphql/precio.test.ts).
- [x] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4**. Validar los componentes y el precio calculado de `ProductoConPrecio` en `322f03b`. El resolver tipado se compone cuando el SDL declara `Producto.precio`. Los datos inválidos se enmascaran con el error interno de 002.
- [x] T004 Evaluar **REFACTOR**. En el ciclo inicial se conservó `calcularPrecio()` y se preparó la validación de dominio que hoy comparten el resolver y `precioMax`.

## Dependencias y verificación final

- [x] T005 Repetir las pruebas de productos y pedidos del TP4 con PostgreSQL de test. Verificar lista y detalle de la fixture sobre filas reales, Codegen y typecheck.
- [x] T006 Integrar las consultas y el mapper de `Producto` a `ProductoConPrecio` en `f69a1ec` y `4e1dc15`. Reutilizar `validarPrecioProducto` para `precioMax`, verificar CA-4 en HTTP con PostgreSQL y repetir Codegen y typecheck. [Evidencia de 003](../003-catalogo/tasks.md#evidencia-de-ejecución).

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

El precio se valida tal como lo calcula el servicio, en pesos enteros y sin redondeo.

## Integración con el catálogo público

| Criterio | Evidencia con el SDL ejecutable de 003 |
|---|---|
| CA-1 | El expreso mediano de Colombia devuelve el entero `7360`. Una pieza de pastelería sin gramos devuelve su precio base `2500`. |
| CA-2 | `pg` devuelve las columnas `NUMERIC` como `"2500.00"` y `"180.00"`. Las pruebas de lista y filtro usan el precio validado y cubren `0` y `2147483647`, además de los importes numéricos y decimales de la suite de 004. |
| CA-3 | Una fila con precio fraccionario produce `INTERNAL_SERVER_ERROR`, «Error interno.» y `path` de precio. El detalle queda en `null` y el detalle hermano válido conserva `7360`. Un precio negativo propaga `data: null` al seleccionar `productos { precio }` y se rechaza también al contar con `precioMax`. |
| CA-4 | Un mismo `POST /graphql` con una fila de PostgreSQL obtiene `7360` en `productos` y `producto`. `precioMax: 7360` incluye esa fila y `totalProductos` usa el mismo conjunto filtrado. |

El ciclo de detalle observó RED en `52ffc53` y GREEN en `4e1dc15`. La suite de catálogo y precio pasó 45 de 45. El comando `npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/catalogo-postgres.test.ts` pasó 30 de 30 con PostgreSQL 16.16 descartable. También pasaron `npm run codegen` en dos ejecuciones idénticas y `npm run typecheck`. [Pruebas de catálogo](../../tests/graphql/catalogo.test.ts) · [Pruebas HTTP con PostgreSQL](../../tests/graphql/catalogo-postgres.test.ts).

## Verificación posterior a la auditoría

- **RED A-01 · CA-2 a CA-4** en `bcd129c`. `npm run test:graphql -- tests/graphql/precio.test.ts tests/graphql/catalogo-postgres.test.ts` con PostgreSQL devolvió 1 con cuatro fallos y 23 aprobadas. `0.07 × 100` devolvía `7.000000000000001` en REST y un error en GraphQL. También se aceptaba como entero un componente fraccionario que `Number` perdía al sumarlo a `1`.
- **GREEN** en `3be6e1c`. El cálculo compartido alinea escalas decimales con `BigInt` y comprueba el resto antes de publicar un `Int`. El servicio conserva la condición de entero exacto mediante un símbolo del dominio que se omite en el JSON REST. El detalle REST y la lista y el detalle GraphQL devuelven `7`. El filtro incluye la fila con máximo `7` y la excluye con `6`. Siguen cubiertos cero, máximo de `Int`, desborde, fracciones y nulabilidad. Pasaron 53 casos de precio y catálogo con PostgreSQL y 14 REST de productos y pedidos.
- **Refactor** en `dbdcd30`. Se mantuvo el patrón decimal y se cambió `RegExp.exec` por `String.match` para resolver el falso positivo de `CMD-01`. Pasaron 48 casos de catálogo y precio, TypeScript y 45 controles críticos.

El chequeo de composición verifica que el SDL público tiene un solo resolver de `Producto.precio`. [Pruebas del contrato](../../tests/graphql/contrato-base.test.ts) · [Verificación integral](../002-endpoint/tasks.md#verificación-posterior-a-la-auditoría).

La auditoría integral acreditó CA-2 y CA-3 en las altas y ediciones REST de productos activos. La transacción valida los importes `NUMERIC` que devuelve PostgreSQL y conserva la validación de lecturas de filas históricas. [Ciclo RED/GREEN de las escrituras](../003-catalogo/tasks.md#auditoría-integral-del-tp-final)

## Coordinación de migración de datos

El inventario de decimales y desbordes históricos corresponde a la migración de datos prevista en P-05. [Decisiones del equipo](../../docs/PLAN-TP-FINAL.md#decisiones-para-el-equipo) · [Coordinación del catálogo](../003-catalogo/tasks.md#coordinación-para-la-puesta-en-servicio).
