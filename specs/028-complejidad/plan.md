# Plan 028 — Consultas costosas

**Estado** — BORRADOR — NO APROBADO.

**Entradas** — [Spec 028](spec.md) · [Plan 002](../002-endpoint/plan.md) · [Contrato 001](../001-contratos-comunes/spec.md)

## Resumen y contexto técnico

Estimar el costo de cada operación validada y rechazarla cuando supere `COSTO_MAXIMO` mediante una regla de validación de GraphQL registrada en Apollo Server, **antes** de que `expressMiddleware` invoque resolvers. Reutilizar el paquete `graphql` ya fijado en el proyecto (`TypeInfo`, visitor sobre el documento). No agregar dependencias de complejidad externas salvo decisión explícita del equipo en PR.

El punto de integración previsto es [`crearServidorGraphQL`](../../src/graphql/index.ts): `validationRules` compuesto, con hueco para reglas de [026](../026-alias-y-login/spec.md) y [027](../027-profundidad/spec.md). Si 027 ya integró `src/graphql/seguridad.ts`, extender ese módulo en lugar de duplicar constantes o arreglos; revisar el estado de 027 antes del primer RED de implementación.

## Revisión de la constitución

El control cumple el principio IV ([constitución](../../.specify/memory/constitution.md)): límite de costo verificable, sin relajar las 24 correcciones del TP4. Las pruebas usan contadores en resolvers y el sobre de errores de 001/002.

## Diseño y estructura del proyecto

| Pieza | Ruta prevista | Motivo |
|---|---|---|
| Regla y constantes de costo | `src/graphql/seguridad.ts` | Ponderación, `COSTO_MAXIMO`, `reglaPresupuestoCosto(schema)` exportados |
| Montaje Apollo | `src/graphql/index.ts` | `validationRules: reglasSeguridadGraphQL(typeDefs)` o equivalente componible |
| Errores públicos | `src/graphql/errores.ts` | Asegurar que `TOO_MANY_REQUESTS` de la regla no se pierda al formatear |
| Checker estático | `scripts/check-security.ts` | Controles `V28-01` y `V28-02` |
| Batería V28 | `tests/graphql/seguridad/complejidad.test.ts` | Supertest + contadores, patrón de [batching.test.ts](../../tests/graphql/seguridad/batching.test.ts) |

La regla lanza `GraphQLError` con `extensions.code = TOO_MANY_REQUESTS` y el mensaje de la spec. No ejecutar servicios ni loaders cuando la validación falla por costo.

### Decisión P-028-01 — `COSTO_MAXIMO` fijo

**Valor:** `COSTO_MAXIMO = 10_000` (misma constante en [spec.md](spec.md), `src/graphql/seguridad.ts` y checker V28-02).

**Motivo (volumen del proyecto, no medición en runtime ni tamaño de tablas PostgreSQL):** el TP acota el dominio en [P-06](../../docs/PLAN-TP-FINAL.md) y en 001: **`limit` entre 1 y 50** (default 20), **hasta 20 ítems por pedido** en creación, fixtures de rendimiento de **1 y 20 pedidos**, y la cola de barra como operación más pesada (`ColaBarra`, dos alias). Con el modelo de costo de la spec, el subárbol por pedido con selección mínima de barra es **84** (tres escalares de pedido, `mesa.numero`, veinte ítems × cuatro campos). Límite superior razonable para una sola petición legítima:

| Escenario | Cálculo estimado |
|---|---|
| `ColaBarra`, `limit: 20` | 2 × 20 × 84 ≈ **3 360** |
| `ColaBarra`, `limit: 50` (página máxima) | 2 × 50 × 84 ≈ **8 400** |
| `productos` con página default (20) y tarjeta pública | orden de **10²** |
| Mutación con selección corta (`id`, `total`, `estado`) | orden de **10¹** |

**10 000** cubre el peor documento previsto del sitio (`ColaBarra` al tope de página) con ~**19 %** de margen y rechaza abusos que combinan varias ramas `pedidos(limit: 50)` o selecciones equivalentes (por ejemplo tres alias pesados superan el tope sin depender del conteo real de filas en base).

**Pruebas de regresión (CA-2):** [007](../007-cola/plan.md) `ColaBarra` con `limit: 20`, [003](../003-catalogo/spec.md) listado con página default; opcionalmente `ColaBarra` con `limit: 50` para acreditar margen respecto del tope fijo.

No hay calibración dinámica en RED: los tests asertan el entero aprobado y que el visitor coincide con el modelo de la spec.

### Coordinación con 026 y 027

- **Orden lógico de reglas (propuesto):** alias → profundidad → costo. V28 no implementa los dos primeros.
- **Integración:** exportar `reglasSeguridadGraphQL` desde `seguridad.ts` y concatenar en `index.ts`. Quien integre 027 después no debe duplicar el registro de Apollo.
- **Aviso:** Si 027 ya está en `develop`, alinear nombres y un solo arreglo de reglas antes del GREEN de 028.

## Estrategia de pruebas

Archivo `tests/graphql/seguridad/complejidad.test.ts`. Usar [`montarAplicacion`](../../tests/graphql/servidor-prueba.ts) con SDL real o fixture dedicada; espiar resolvers de negocio.

| CA | Prueba prevista |
|---|---|
| CA-1 | `028 CA-1 · rechaza costo excesivo antes de resolvers` — documento deliberadamente costoso (por ejemplo varias selecciones `pedidos` con `limit: 50` y árbol profundo de ítems/producto dentro del tope de alias eventual de 026, o fixture sin alias si 026 no está integrado aún) |
| CA-2 | `028 CA-2 · admite operaciones de referencia bajo el tope` — `ColaBarra` y listado de catálogo representativo |
| CA-3 | `028 CA-3 · conserva controles de transporte existentes` — reejecutar o asertar ausencia de regresión en V29/V32; no debilitar expectativas de [introspeccion](../../tests/graphql/seguridad/introspeccion.test.ts) ni [tamano-body](../../tests/graphql/seguridad/tamano-body.test.ts) |

Incluir el archivo en `npm run test:seguridad` (ya agrupa `tests/graphql/seguridad`).

**Disciplina TDD ([tasks.md](tasks.md)):** un commit `test (rojo)` con CA-1 y prueba de contrato del módulo (import/`COSTO_MAXIMO`); un commit `feat (verde)` con regla, montaje y checker V28. CA-3 (regresión V25/V29/V31/V32) se ejecuta tras el GREEN, sin commit RED intermedio. Opcional: `complejidad.unit.test.ts` para el estimador exportado y fallo RED por módulo ausente.

### Checker

| ID | Criterio |
|---|---|
| V28-01 | `index.ts` registra reglas de seguridad que importan la regla de costo desde `seguridad.ts` |
| V28-02 | `seguridad.ts` define `COSTO_MAXIMO` como entero positivo acotado (constante nombrada, no valor mágico disperso) |

## Dependencias y riesgos

- **Umbral bajo `ColaBarra`:** si el visitor no respeta el modelo de la spec, 10 000 podría bloquear la barra; CA-2 con `limit: 20` y, si hace falta, `limit: 50`, comprueba el margen respecto de 8 400 estimado.
- **Listas sin `limit`:** omitir el factor 20 en `Pedido.items` subestima ataques; la spec lo exige en el modelo.
- **HTTP vs GraphQL:** el primer RED documenta el código de estado y el cuerpo; ajustar `formatearError` solo si Apollo envuelve el error de validación.
- **Paginación:** fuera de alcance de implementación; [001](../001-contratos-comunes/spec.md) T022 debe tratar V28 vía esta spec solo para costo (ver nota en tasks de 001).
- **Sin implementación hoy:** RED espera que operaciones costosas ejecuten resolvers hasta integrar la regla.