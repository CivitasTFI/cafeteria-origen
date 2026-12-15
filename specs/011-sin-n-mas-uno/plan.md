# Plan 011 — Lecturas sin N+1

**Estado** — APROBADO

**Entradas** — [spec.md](spec.md) · [Contratos comunes 001](../001-contratos-comunes/plan.md) · [Endpoint 002](../002-endpoint/plan.md) · [Creación de pedidos 005](../005-crear-pedido/plan.md) · [Plan general](../../docs/PLAN-TP-FINAL.md).

## Resumen y contexto técnico

La spec 011 se ejecuta en **fase A** (ahora) y **fase B** (tras **007**). Fase A completa loaders, resolvers en la ruta `crearPedido` y una **medición parcial** (CA-7a) con conteo SQL. Fase B activa la operación `MedicionLecturasPedidos` sobre `Query.pedidos`, cierra **001 CA-9** y **F10**.

Fase A integrada: [`loaders.ts`](../../src/graphql/loaders.ts), P-13 en [`pedidos.ts`](../../src/graphql/resolvers/pedidos.ts), tests `loaders.test.ts`, `lecturas-pedidos.resolver.test.ts` y `lecturas-pedidos.http.test.ts` (CA-1–CA-7a). Fase B: [`lecturas-listado-pedidos.ts`](../../src/graphql/lecturas-listado-pedidos.ts) usado por [007](../007-cola/spec.md) en `Query.pedidos`; medición `MedicionLecturasPedidos` en `lecturas-sin-n-mas-uno.postgres.test.ts`.

```mermaid
sequenceDiagram
  participant HTTP as POST_graphql
  participant Ctx as contexto.ts
  participant M as crearPedido
  participant L as loaders.ts
  participant DB as PostgreSQL

  HTTP->>Ctx: crearContexto
  Ctx->>L: crearLoaders
  HTTP->>M: mutacion
  M->>DB: transaccion escritura
  M-->>HTTP: Pedido con items embebidos
  Note over HTTP,L: Field resolvers fase A
  HTTP->>L: productoPorId / mesaPorNumero
  L->>DB: SELECT lote
```

Fase B agregará `Query.pedidos` (007) al flujo: una lectura de cabeceras + tres lotes (ítems, productos, mesas), según diseño de 001.

## Revisión de la constitución

| Principio | Fase A | Fase B |
|---|---|---|
| Contratos antes del código | Sin cambio SDL; P-13 en resolvers | Activar query de 007; no redefinir 007 en 011 |
| TDD verificable | RED/GREEN CA-1–CA-7a | RED/GREEN CA-7b–CA-9 tras merge 007 |
| Seguridad | SQL parametrizado en loaders | Medición con rol de personal (007) |
| Integridad / tipado | Sin `any`; resolvers delgados | Misma regla |
| N+1 medible | Conteo parcial en CA-7a | Conteo 1 vs 20 pedidos |

**Puerta fase A**: cerrada. **Puerta fase B**: cerrada (CA-7b–CA-9, F10, 001 CA-9); ver T120–T123 en [tasks.md](tasks.md).

## Diseño — Fase A

### Loaders y resolvers

1. Revisar batch functions en `loaders.ts` (orden, `ANY($1::integer[])`, productos inactivos).
2. En `pedidos.ts`, implementar P-13 en `Pedido.items`.
3. Confirmar `ItemPedido.producto` y `Pedido.mesa` sin bucles SQL adicionales.
4. No agregar queries raíz nuevas en fase A.

### Archivos previstos (fase A)

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/graphql/loaders.ts` | Modificar si fallan CA-1–CA-2 | Lotes y orden |
| `src/graphql/resolvers/pedidos.ts` | Modificar | P-13, sin N+1 en campos |
| `src/graphql/contexto.ts` | Reutilizar | Loaders por petición |
| `src/graphql/schema.graphql` | Sin cambio fase A | — |
| `tests/graphql/loaders.test.ts` | Crear | CA-1–CA-3 |
| `tests/graphql/lecturas-pedidos.resolver.test.ts` | Crear | CA-4–CA-5 (espía `db.query`) |
| `tests/graphql/lecturas-pedidos.http.test.ts` o extensión de `pedidos.http.test.ts` | Crear/ampliar | CA-6, CA-7a |
| `tests/helpers/conteo-sql.ts` | Crear | Contador reutilizable en fase B |
| `tests/graphql/operaciones/medicion-pedidos.graphql` | Crear borrador | Comentario «ACTIVAR CON 007»; no ejecutar en fase A |

### Instrumentación (CA-7a)

- Envolver `db.query` durante la ventana de resolución post-mutación (o petición HTTP única con `crearPedido` + selección de campos).
- Contar `SELECT` hacia `productos` y `mesas`; afirmar menos que N ítems.
- Excluir escrituras de la transacción de creación del umbral de «lecturas de relación» o documentar partición en el test.

## Diseño — Fase B (documentado; no implementar hasta 007)

| Archivo | Acción |
|---|---|
| `tests/graphql/lecturas-sin-n-mas-uno.postgres.test.ts` | Crear; `describe.skip` o flag hasta 007 |
| `tests/graphql/lecturas-pedidos.fixtures.ts` | Fixtures 1 y 20 pedidos |
| Activar `medicacion-pedidos.graphql` | Tras SDL con `Query.pedidos` |

Coordinar con 006: cuando `pedido(id)` exista, el detalle debe usar P-13 y los mismos loaders sin duplicar `obtenerConItems` + loader en la misma petición.

## Estrategia de pruebas

| CA | Fase | Archivo |
|---|---|---|
| CA-1 – CA-3 | A | `loaders.test.ts` |
| CA-4 – CA-5 | A | `lecturas-pedidos.resolver.test.ts` |
| CA-6, CA-7a | A | `lecturas-pedidos.http.test.ts` o `pedidos.http.test.ts` |
| CA-7b – CA-9 | B `[007]` | `lecturas-sin-n-mas-uno.postgres.test.ts` |

**RED/GREEN fase A**: mismos tests en rojo luego verde; registrar comando y resultado en AGENTS.md. **Fase B**: tareas T120–T123 en [tasks.md](tasks.md).

Sin nuevas dependencias npm.

## Complejidad y decisiones abiertas

- **P-11**: 007 es prerequisito de fase B; no expandir 011 fase A con `Query.pedidos`.
- **P-13**: equilibrio entre ítems embebidos (`crear`) y loader (listado futuro).
- **CA-7a vs F10**: la parcial valida lotificación en una ruta real; no reemplaza 20 pedidos.

Este plan documenta fase A y B; la implementación de código queda sujeta a aprobación de la spec y al ciclo TDD por fase.