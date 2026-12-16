# Plan 027 — Consultas profundas

**Estado** — APROBADO — IMPLEMENTADA (rama `feature/profundidad`; plugin `controlarProfundidad` en lugar de `validationRules` por contrato HTTP 200 + `TOO_MANY_REQUESTS`)

**Entradas** — [Spec 027](spec.md) · [Plan 002](../002-endpoint/plan.md) · [Plan general](../../docs/PLAN-TP-FINAL.md)

## Resumen y contexto técnico

Aplicar un tope de profundidad de selección **6** (P-06) mediante una regla de validación GraphQL registrada al crear Apollo Server 4 en la fábrica de 002. La regla replica la semántica de **graphql-depth-limit** sin agregar dependencias. El error público es `TOO_MANY_REQUESTS` durante la validación, antes de ejecutar resolvers o acceder a datos.

El ciclo recurrente del esquema de negocio (`Query.pedidos` → `Pedido.mesa` → `Mesa.pedidos` → …) es el caso de abuso de referencia. Las operaciones legítimas **ColaBarra** (profundidad máxima 4) y la consulta pública de **Seguimiento** (máximo 5) deben seguir admitidas.

## Revisión de la constitución

- Principio IV: control V27 dentro del bloque 25–32, con test y reflexión futura en SEGURIDAD-GRAPHQL.
- Principio III: cada CA tiene prueba nombrada; ciclo RED/GREEN alternado en [tasks.md](tasks.md) (dos `test (rojo)` y dos `feat (verde)` en el núcleo T002–T005).
- P-06 aprobado en 001; no alterar el SDL compartido.
- 031 conserva mensajes genéricos solo para errores de protocolo; `TOO_MANY_REQUESTS` de profundidad mantiene el mensaje de esta spec.

## Diseño y estructura del proyecto

| Archivo | Cambio |
|---------|--------|
| [`src/graphql/seguridad/profundidad.ts`](../../src/graphql/seguridad/profundidad.ts) | **Nuevo.** Exporta `PROFUNDIDAD_MAXIMA`, `crearReglaProfundidad(max)` y mensaje público; la regla reporta `GraphQLError` con `extensions.code = TOO_MANY_REQUESTS`. |
| [`src/graphql/index.ts`](../../src/graphql/index.ts) | Añadir `validationRules: [crearReglaProfundidad(PROFUNDIDAD_MAXIMA)]` (y composición futura con 026/028 en el mismo arreglo, profundidad primero). |
| [`scripts/check-security.ts`](../../scripts/check-security.ts) | **V27-01**: presencia de `validationRules` y uso de la regla con tope 6 en `index.ts`. **V27-02**: módulo `seguridad/profundidad` con constante/regla explícita. |
| [`tests/graphql/seguridad/profundidad.test.ts`](../../tests/graphql/seguridad/profundidad.test.ts) | **Nuevo.** Vitest: `executeOperation` para CA-1, CA-2, CA-5; Supertest vía `montarAplicacion` para CA-3; documentos ColaBarra/Seguimiento adaptados para CA-4. Esquema mínimo con ciclo mesa/pedidos y spies en resolvers (patrón [batching.test.ts](../../tests/graphql/seguridad/batching.test.ts)). |

### Flujo de validación

```mermaid
sequenceDiagram
  participant HTTP as POST_graphql
  participant T as transporte_002
  participant A as Apollo
  participant V as regla_profundidad_V27
  participant R as resolvers_loaders

  HTTP->>T: parser_JSON_032
  T->>T: rechazo_batching_029
  T->>A: execute
  A->>V: validate_document
  alt profundidad mayor a 6
    V-->>A: TOO_MANY_REQUESTS
    A-->>HTTP: 200 errors
  else documento admitido
    A->>R: execute
    R-->>HTTP: 200 data
  end
```

### Autorización, riesgos y errores

| Riesgo | Mitigación |
|--------|------------|
| Regla aplicada tarde (resolvers ya corrieron) | CA-2 y CA-3 exigen contador cero; fallo en RED si hay lecturas. |
| Confundir con `GRAPHQL_VALIDATION_FAILED` | Usar solo `TOO_MANY_REQUESTS` y mensaje en castellano acordado. |
| Romper ColaBarra o Seguimiento | CA-4 en el segundo ciclo GREEN. |
| Acoplar 028 en 027 | REFACTOR opcional solo si 028 necesita la misma constante; no mezclar reglas de costo aquí. |

## Estrategia de pruebas

| CA | Prueba prevista |
|----|-----------------|
| CA-1 | `027 CA-1 · admite profundidad 6 en el borde` — `executeOperation`, documento en el límite. |
| CA-2 | `027 CA-2 · rechaza profundidad 7 antes de resolvers` — `executeOperation`, spy en resolver/SQL. |
| CA-3 | `027 CA-3 · rechaza por HTTP sin invocar Apollo` — `describe.each(['development','production'])`, Supertest. |
| CA-4 | `027 CA-4 · conserva ColaBarra y Seguimiento bajo el tope` — documentos del repo con mocks. |
| CA-5 | `027 CA-5 · expone PROFUNDIDAD_MAXIMA y acredita checker V27` — import de constante y/o ejecución de controles críticos. |

### Ciclo TDD (commits)

| Fase | Commit | Alcance |
|------|--------|---------|
| RED 1 | `test: profundidad (rojo)` | CA-2 + CA-3 únicamente (unificado). |
| GREEN 1 | `feat: profundidad (verde)` | Regla operativa en Apollo; CA-2 y CA-3 verdes. |
| RED 2 | `test: profundidad (rojo)` | CA-1, CA-4, CA-5; fallo acreditado por export/checker ausente. |
| GREEN 2 | `feat: profundidad (verde)` | Export, checker V27, suite completa + `test:seguridad` + `check:security`. |

No encadenar más de un commit RED sin un GREEN intermedio. No dejar commits RED huérfanos cuyos tests ya pasen por un `feat` anterior.

## Dependencias y decisiones abiertas

- Aprobación documental en PR antes de RED (revisor distinto del autor de la spec).
- [006-seguimiento](../006-seguimiento/tasks.md) T029: satisfacer V27 mediante esta suite compartida; opcional nota en tasks de 006 tras GREEN.
- Nicolás (V26) y Matías (V28): compartir el arreglo `validationRules` sin fusionar implementaciones.