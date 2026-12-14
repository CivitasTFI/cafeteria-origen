# Especificación 011 — Lecturas sin N+1

**Feature Branch**: `feature/011-sin-n-mas-uno`

**Creada**: 2026-12-11

**Estado** — APROBADO

**Entrada** — F10 del [Plan del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones) y el criterio **CA-9** de [001 — Contratos comunes](../001-contratos-comunes/spec.md) (cierre en **fase B**, tras 007).

## Alcance y dependencias

Este módulo asegura que las lecturas GraphQL de pedidos y sus relaciones (`items`, `producto`, `mesa`) usen **DataLoaders por petición** y SQL **en lote**, sin un `SELECT` por cada pedido, ítem, producto o mesa. La consigna (F10) exige evidencia con conteo SQL y **20 pedidos**; esa evidencia **completa** queda en **fase B** cuando [007 — Cola](../007-cola/spec.md) entregue `Query.pedidos`.

La documentación y la implementación se organizan en **dos fases contractuales**:

| Fase | Qué incluye | Estado |
|---|---|---|
| **A** | Loaders, resolvers en rutas ya integradas (`crearPedido`), medición parcial (CA-7a), tests CA-1–CA-7a | **Entregada** en rama `feature/lectura-sin-n+1` |
| **B** | Medición HTTP 1 vs 20 pedidos, operación `MedicionLecturasPedidos`, cierre F10 y 001 CA-9 | **Habilitada** — [007](../007-cola/spec.md) aprobada; implementación T120–T123 pendiente |

**Dependencias fase A**

| Spec | Aporte |
|---|---|
| [001](../001-contratos-comunes/spec.md) | Contrato DataLoader, presupuesto de referencia (diseño) |
| [002](../002-endpoint/spec.md) | Contexto por petición, Supertest, fábrica de app |
| [003](../003-catalogo/spec.md) | Productos y `calcularPrecio()` |
| [005](../005-crear-pedido/spec.md) | `Mutation.crearPedido`, persistencia, resolvers base de `Pedido` / `ItemPedido` |

**Coordinación opcional**: [006](../006-seguimiento/spec.md) (`Query.pedido`) reutilizará los mismos loaders cuando esté en SDL; 011 no redefine seguimiento.

**Fuera de alcance en todas las fases**

- Transiciones de estado, `Mesa.pedidos` y paridad de cola (**007**).
- Controles V25–V32 (specs 025–032).
- Caché entre peticiones HTTP distintas o optimizaciones de escritura.

## Clarifications

### Session 2026-12-11

- Q: ¿Se implementa `Query.pedidos` dentro de 011? → A: **No en fase A.** En fase B, **007 es prerequisito** (**P-11**). 011 aporta loaders, instrumentación y pruebas; el listado es responsabilidad de 007.
- Q: ¿F10 queda cerrado con fase A? → A: **No.** Fase A entrega evidencia intermedia (**CA-7a**). El checklist [ENTREGABLES F10](../../docs/ENTREGABLES.md) se marca solo tras fase B.

---

## Fase A — Escenarios y criterios de aceptación

### US1 — DataLoaders por petición (P1)

Como desarrollador, quiero loaders que agrupen claves, devuelvan resultados en orden y no compartan caché entre peticiones.

**Prioridad**: Base del contrato 001 y de toda lectura sin N+1.

**Prueba independiente**: Tests de `src/graphql/loaders.ts` con mocks o PostgreSQL aislado.

- **CA-1**. **Dado** un conjunto de IDs de producto con repeticiones y algún ID inexistente, **cuando** `productoPorId` carga en la misma petición, **entonces** ejecuta una sola consulta parametrizada por lote, devuelve una posición por clave en orden, asigna `null` a las claves sin fila y aplica `calcularPrecio()` en la proyección (incluidos productos inactivos para historial).
- **CA-2**. **Dado** un conjunto de números de mesa y varios `pedido_id`, **cuando** `mesaPorNumero` e `itemsPorPedidoId` cargan en la misma petición, **entonces** cada loader usa como máximo **una** consulta `SELECT` por entidad (mesas e ítems), preserva el orden de ítems por `pedido_id` e `id` de ítem e incluye subtotales históricos.
- **CA-3**. **Dados** dos contextos GraphQL distintos creados en secuencia, **cuando** el primero carga un producto y el segundo solicita el mismo ID, **entonces** el segundo contexto vuelve a consultar la base (no reutiliza el caché del primero).

### US2 — Resolvers sin N+1 en rutas existentes (P1)

Como revisor, quiero que los field resolvers de pedidos usen loaders y no disparen SQL por cada ítem en la ruta ya integrada.

**Prioridad**: Comportamiento visible en `crearPedido` y preparación para listado/detalle futuros.

**Prueba independiente**: `executeOperation` o prueba HTTP con espía de `db.query`.

- **CA-4**. **Dado** un `Pedido` sin arreglo `items` prehidratado, **cuando** se resuelve `Pedido.items`, **entonces** usa `itemsPorPedidoId.load(pedido.id)` y no ejecuta un `SELECT` de ítems por cada invocación del campo en la misma petición.
- **CA-5**. **Dado** varios ítems en la misma operación GraphQL, **cuando** se resuelve `ItemPedido.producto` y `Pedido.mesa`, **entonces** solo se usan `productoPorId` y `mesaPorNumero` y el número de lecturas `SELECT` sobre `productos` y `mesas` **no crece linealmente** con la cantidad de ítems (una tanda por tabla y petición).
- **CA-6**. **Dado** el resultado de `Mutation.crearPedido` con ítems embebidos, **cuando** el cliente selecciona `items { cantidad subtotal producto { id precio } }` y `mesa { numero }`, **entonces** la respuesta es correcta y coherente con 005; los loaders pueden deduplicar claves en la misma petición sin lecturas redundantes por ítem (**P-13**).

### US3 — Medición parcial preparatoria (P2)

Como integrante del equipo, quiero evidencia automatizada de lotificación antes de tener el listado de 007.

**Prioridad**: Reduce riesgo técnico; **no** sustituye F10.

**Prueba independiente**: HTTP o resolver con contador de `SELECT` en la proyección post-`crearPedido`.

- **CA-7a**. **Dado** un pedido creado por GraphQL con varios ítems y mesa asignada, **cuando** en la **misma petición** se resuelve la proyección de relaciones (`producto`, `mesa`) o una prueba HTTP equivalente a `crearPedido` con esa selección, **entonces** el contador de SQL registrado durante la resolución de esos campos muestra lecturas **lotificadas** de `productos` y `mesas` (estrictamente menos que un `SELECT` por ítem para esas tablas) y la forma de la respuesta coincide con 005.

### Casos límite (fase A)

- Pedido para **retiro** (`mesa: null`): no debe ejecutar lecturas de mesa por pedido nulo.
- Mismo `producto_id` en varios ítems: el loader deduplica; el conteo no multiplica lecturas por repetición.
- Errores internos: enmascarado según 001/002; fuera del alcance de medición parcial.

---

## Fase A — Requisitos y contratos

### Requisitos funcionales

- **RF-A01**: `crearContexto` instancia loaders nuevos por petición; no hay caché global de módulo.
- **RF-A02**: Loaders para producto por ID, mesa por número (`mesa_id`) e ítems por ID de pedido, con SQL parametrizado.
- **RF-A03**: `Pedido.items` aplica **P-13**: si `pedido.items` está definido y es usable, lo expone; si no, usa `itemsPorPedidoId`.
- **RF-A04**: `ItemPedido.producto` y `Pedido.mesa` solo vía loaders en rutas GraphQL de pedidos.
- **RF-A05**: La fase A **no modifica** el SDL en `src/graphql/schema.graphql`.
- **RF-A06**: Tests de fase A referencian CA-1 a CA-7a en `tasks.md`.

### SDL (fase A)

**Sin cambios.** Se reutilizan `Pedido`, `ItemPedido`, `Mesa` y `Mutation.crearPedido` ya definidos.

### Errores y permisos (fase A)

Sin códigos nuevos. La medición parcial no selecciona campos protegidos (`Pedido.cliente` no está en SDL actual).

### Decisiones fase A

| ID | Decisión |
|---|---|
| **P-12** | El loader `mesaPorNumero` usa la PK `mesas.numero`, alineado con `pedidos.mesa_id` (P-02 de 001). |
| **P-13** | Ítems embebidos en `crearPedido` tienen prioridad; en otro caso, `itemsPorPedidoId`. |

---

## Fase B — Medición final (habilitada; código pendiente)

[007](../007-cola/spec.md) está **aprobada** e integrada (`Query.pedidos`, permisos de personal). Los ítems siguientes cierran F10 y **001 CA-9**; no forman parte de la fase A ya entregada.

| ID | Criterio / entregable | Motivo del bloqueo | Responsable |
|---|---|---|---|
| **CA-7b** | Fixture **1 pedido**, una petición HTTP, misma proyección que la medición final | Requiere `Query.pedidos` | 007 + 011 |
| **CA-8** | Fixture **20 pedidos**, una petición HTTP; presupuesto 001 (~4 lecturas principales + tolerancia documentada) | Listado + claves distintas | 007 + 011 |
| **CA-9** | Segunda petición HTTP; loaders nuevos; datos y orden conservados | Operación nombrada sobre listado | 007 + 011 |
| **001 CA-9** | Cierre de T020/T021 en [001 tasks](../001-contratos-comunes/tasks.md) | Depende de CA-7b–CA-9 | 011 fase B |
| **F10** | [ENTREGABLES](../../docs/ENTREGABLES.md) — conteo SQL con 20 pedidos | CA-8 en verde | Tras fase B |
| **Operación** | `query MedicionLecturasPedidos { pedidos { ... } }` | Borrador comentado en repo; activar en T121 | 007 + 011 |
| **Permisos** | Sesión `BARISTA` / `MOZO` / `ADMIN` en medición | Guardias de cola en 007 / 030 | 007 |
| **006** | Medición opcional de `pedido(id)` con cabecera sin ítems embebidos | `Query.pedido` no está en SDL | 006; 011 solo reutiliza loaders |

### Contrato previsto de medición (activar en fase B)

Borrador a incorporar en `tests/graphql/operaciones/medicion-pedidos.graphql` cuando 007 integre el listado:

```graphql
# ACTIVAR CON 007 — no ejecutar en fase A
query MedicionLecturasPedidos {
  pedidos {
    id
    total
    mesa { id numero }
    items {
      cantidad
      subtotal
      producto { id nombre precio }
    }
  }
}
```

### Propuesta P-11 (fase B)

**007 es prerequisito** de la medición final. 011 **no** incorpora `Query.pedidos` en fase A. Si el equipo necesita destrabar F10 antes, el alcance se negocia en **007**, no se expande 011 fase A.

### Presupuesto de referencia (fase B, diseño 001)

Para 1 o 20 pedidos en **una** petición con la proyección anterior: **cuatro** lecturas principales (`pedidos`, `pedido_items`, `productos`, `mesas`) más hasta **dos** lecturas auxiliares toleradas (p. ej. sesión), documentadas en el test. Umbral anti-N+1: en la fixture de 20 pedidos, los `SELECT` sobre `pedido_items` y `productos` deben ser **estrictamente menores** que `20 + 20`.

---

## Resultados medibles

### Fase A (verificable tras implementación)

- Tests automatizados para CA-1 a CA-7a en verde con `npm test`.
- Evidencia RED/GREEN registrada según [AGENTS.md](../../AGENTS.md).
- **No** marcar F10 en ENTREGABLES.

### Fase B (verificable tras 007)

- CA-7b, CA-8, CA-9 y **001 CA-9** en verde.
- Conteos SQL 1 y 20 pedidos registrados en bitácora o comentario de test.
- F10 marcado en ENTREGABLES.