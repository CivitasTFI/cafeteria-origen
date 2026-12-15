# Especificación 028 — Consultas costosas

**Estado** — BORRADOR — NO APROBADO.

**Referencia** — V28. [Contrato común 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba) · [Transporte 002](../002-endpoint/spec.md) · [Plan general P-06](../../docs/PLAN-TP-FINAL.md#decisiones-para-el-equipo)

## Objetivo, alcance y dependencias

Aplicar un **presupuesto de costo** por operación GraphQL y rechazar las que lo superen **antes de ejecutar resolvers** de negocio. El transporte, el parser de 100 KiB y el formateador de errores provienen de [002](../002-endpoint/spec.md). Los códigos públicos y la matriz CA-10 siguen [001](../001-contratos-comunes/spec.md).

El control de **alias**, **profundidad** y **paginación** (`limit`/`offset` fuera de 1–50 u offset negativo) corresponde a [026](../026-alias-y-login/spec.md), [027](../027-profundidad/spec.md) y a cada feature de dominio (por ejemplo [003](../003-catalogo/spec.md), [007](../007-cola/spec.md)), respectivamente. Esta spec **no** unifica validadores Zod de página ni duplica sus CA; solo referencia P-06 y la fila V28 de 001 en lo relativo a paginación.

**Coordinación:** [026](../026-alias-y-login/spec.md) y [027](../027-profundidad/spec.md) compartirán el arreglo de `validationRules` con V28; cada spec conserva su responsabilidad.

## Escenarios y criterios de aceptación

### US1 — Limitar el costo estimado de una operación (P1)

- **CA-1**. **Dada** una app de test con el SDL público compuesto y una operación cuyo costo estimado supera `COSTO_MAXIMO` (10 000), **cuando** llega por `POST /graphql` como objeto JSON válido dentro del límite de tamaño, **entonces** la validación devuelve `errors[].extensions.code=TOO_MANY_REQUESTS`, el mensaje público «La operación supera el límite de costo permitido.» y no invoca el resolver de negocio bajo prueba. La prueba registra cero ejecuciones de ese resolver.
- **CA-2**. **Dadas** las operaciones legítimas del alcance del TP (como mínimo `ColaBarra` con `limit: 20` según [007](../007-cola/plan.md) y un listado de catálogo con página por defecto según [003](../003-catalogo/spec.md)), **cuando** se envían con la selección y variables habituales, **entonces** el costo estimado queda por debajo de `COSTO_MAXIMO`, la operación se ejecuta y devuelve HTTP `200` con los datos esperados.

### US2 — Integrar el control sin relajar el resto de la batería (P1)

- **CA-3**. **Dado** el montaje Express/Apollo de 002 con V28 integrado, **cuando** se ejecutan las suites existentes de V25, V29, V31 y V32 en `tests/graphql/seguridad/`, **entonces** conservan su resultado observable previo. El rechazo por costo ocurre en la fase de validación de GraphQL y no sustituye alias (V26) ni profundidad (V27).

## Requisitos y contratos

- **SDL:** sin cambios de firmas. El costo se calcula sobre el documento validado, los valores de argumentos resueltos (literales y variables) y el esquema ejecutable.
- **Modelo de costo:**
  - Cada campo escalar seleccionado suma **1**.
  - Un campo objeto suma el costo del subárbol seleccionado.
  - Un campo lista en el esquema multiplica el subárbol por un factor de cardinalidad:
    - Si el campo declara el argumento `limit`, usar `min(limit resuelto, 50)`; si el argumento falta en la operación, usar **20** (P-06).
    - Si la lista no declara `limit` en el SDL (por ejemplo `Pedido.items`), usar **20** como máximo de ítems por pedido ([001 CA-3](../001-contratos-comunes/spec.md)).
  - Cada selección raíz y **cada alias** aporta su costo de forma independiente (documentos multi-alias como `ColaBarra`).
  - `__typename` no incrementa el presupuesto de negocio (mismo criterio que [025](../025-introspeccion/spec.md)).
- **Umbral `COSTO_MAXIMO`:** **`10_000`** (entero fijo en código y en esta spec). Se deriva del volumen acotado del dominio Cafetería Origen (P-06 y [001 CA-3](../001-contratos-comunes/spec.md)): páginas de hasta **50** filas, **20** ítems por pedido en proyecciones sin `limit` en SDL, documento `ColaBarra` con **dos** alias y selección mínima de barra, y catálogo de una sola página por consulta. El peor caso previsto (`ColaBarra` con `limit: 50` en ambas columnas y subárbol de barra) ronda **8 400** unidades con este modelo; el tope deja margen para variaciones de selección sin abrir la puerta a operaciones que repiten varias listas al máximo (véase [plan.md](plan.md) P-028-01). Cambiar el entero requiere revisión de la spec.
- **Errores:** `TOO_MANY_REQUESTS` con el mensaje anterior. El formateador central de [errores.ts](../../src/graphql/errores.ts) conserva el código público. El estado HTTP observable se fija en RED y se documenta en las tareas; debe ser coherente con [002](../002-endpoint/spec.md) y con la presentación de validación en [031](../031-sugerencias/spec.md) cuando corresponda.

## Casos límite y resultado medible

- Varias ramas con `limit: 50` en variables elevan el costo; el rechazo no debe ejecutar resolvers.
- Mutaciones con selección de respuesta amplia (por ejemplo `crearPedido`) entran en el mismo presupuesto.
- Peticiones ya rechazadas por [029](../029-batching/spec.md) o [032](../032-tamano-body/spec.md) conservan la precedencia de esos controles; un caso de regresión cruzada queda en [tasks.md](tasks.md).
- La fila V28 de la matriz CA-10 de 001 se acredita con esta spec para el **presupuesto de costo**; las pruebas de **paginación inválida** (`BAD_USER_INPUT`, máximo 50) siguen en las specs de catálogo, cola y administración.

Los ciclos RED y GREEN se registran en un commit `test` y un commit `feat` cada uno, según [tasks.md](tasks.md#reglas-de-commits-tdd).

[Plan](plan.md) · [Tareas](tasks.md)