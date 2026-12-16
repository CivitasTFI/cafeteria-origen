# Tareas 028 — Consultas costosas

**Estado** — APROBADO.

**Entradas** — [Spec 028](spec.md) · [Plan 028](plan.md)

## Formato y alcance

Usar identificadores `TNNN`, vincular cada prueba con su CA y registrar RED/GREEN según [AGENTS.md](../../AGENTS.md). Esta spec acredita el **presupuesto de costo** de la fila V28 en [001](../001-contratos-comunes/spec.md); la paginación inválida sigue en 003, 007 y 010.

Antes del primer RED de implementación, revisar si [027](../027-profundidad/spec.md) ya integró `seguridad.ts` o `validationRules` para evitar duplicados o colisiones en `index.ts`.

## Reglas de commits TDD

Objetivo: alternar tipos de commit y evitar RED consecutivos o GREEN consecutivos (`RED→GREEN→…`).

| Regla | Aplicación en 028 |
|---|---|
| Un solo commit **test (rojo)** | Agrupa toda la batería que debe fallar por comportamiento o módulo ausente antes de la implementación. No abrir un segundo RED hasta existir un **feat (verde)** intermedio. |
| Acreditar RED | Debe fallar al menos **CA-1** (ataque ejecuta resolvers) y la prueba de **contrato del módulo** (import de `seguridad` / `COSTO_MAXIMO` ausente). **CA-2** HTTP puede pasar en RED (operaciones legítimas sin regla); no invalida el commit si lo anterior falla. |
| No RED huérfano | **CA-3** (regresión V25/V29/V31/V32) no va en el commit RED: hoy pasan sin V28; un RED sólo con CA-3 no fallaría. CA-3 se verifica en el cierre **después** del GREEN. |
| Un solo commit **feat (verde)** | Implementación (`seguridad.ts`, `validationRules`, `formatearError` si aplica), checker **V28-01/V28-02** y paso de CA-1 y CA-2 en la misma entrega. No separar dos `feat` consecutivos. |
| Checker | El fallo de `npm run check:security` por ausencia de V28 se registra en la evidencia del RED; el GREEN lo corrige junto con el código (no commit `test` aparte solo por el checker). |
| REFACTOR | Opcional, **después** del GREEN y con autorización; nunca dos REFACTOR seguidos sin necesidad. |

Secuencia prevista: `spec` (documental, previo) → `test: consultas costosas (rojo)` → `feat: implementa presupuesto de costo (verde)` → cierre documental en T006 → `refactor:` solo si T007 lo exige.

## Preparación y base compartida

- [X] T001 Confirmar [002](../002-endpoint/spec.md) integrado en `develop` (fábrica Apollo, transporte, errores). Revisar estado de 027 en la rama activa. Obtener aprobación de la spec antes del primer `test (rojo)`.

## Fase RED — US1 y contrato del módulo (un commit)

**Propósito:** dejar escrito el comportamiento exigido y fallos reproducibles; un único `test: consultas costosas (rojo)`.

- [X] T002 [P] [US1] Agregar `028 CA-1 · rechaza costo excesivo antes de resolvers` en [complejidad.test.ts](../../tests/graphql/seguridad/complejidad.test.ts): operación deliberadamente costosa, expectativa `TOO_MANY_REQUESTS`, contador de resolver en cero.
- [X] T003 [P] [US1] En el mismo archivo, agregar `028 CA-2 · admite ColaBarra y catálogo bajo el tope` para HTTP `200` con `ColaBarra` (`limit: 20`) y listado `productos` con página default (puede **pasar** en RED; queda como regresión positiva para el GREEN).
- [X] T004 [US1] Agregar `028 · exporta COSTO_MAXIMO y estimador alineado a la spec` en el mismo archivo o en `tests/graphql/seguridad/complejidad.unit.test.ts`: importar desde `../../src/graphql/seguridad` y comprobar `COSTO_MAXIMO === 10_000` y costo estimado de `ColaBarra` ≈ 3 360 según [Estimación P-028-01](#estimación-p-028-01). **Debe fallar** en RED (módulo inexistente o sin export).
- [X] T005 [US1] Ejecutar `npm run test:graphql -- tests/graphql/seguridad/complejidad.test.ts` (y el unitario si está separado) y `npm run check:security`; registrar comando, fallos esperados (CA-1 y T004) y que `check:security` rechaza V28. Un fallo de configuración no acredita RED. Commit único: `test: registra presupuesto de costo (rojo)`.

## Fase GREEN — US1 implementación y checker (un commit)

**Propósito:** hacer pasar CA-1, CA-2 y el contrato del módulo; habilitar checker; sin segundo `feat` seguido.

- [X] T006 [US1] Implementar `src/graphql/seguridad/costo.ts` + `reglas.ts` (`COSTO_MAXIMO = 10_000`, visitor/regla, export del estimador usado en T004), registrar `validationRules` en `index.ts` y ajustar `formatearError` si hace falta.
- [X] T007 [US1] Agregar **V28-01** y **V28-02** en [check-security.ts](../../scripts/check-security.ts).
- [X] T008 [US1] Repetir las pruebas de T005; confirmar GREEN en CA-1, CA-2 y contrato. Commit único: `feat: implementa presupuesto de costo (verde)`.

## Fase cierre — US2 regresión y entrega (sin commit test rojo)

**Propósito:** acreditar CA-3 y evidencia; no introducir un RED que ya pase por feats anteriores.

- [X] T009 [US2] **CA-3:** ejecutar `npm run test:graphql -- tests/graphql/seguridad` (V25, V29, V31, V32) y `npm run test:seguridad` con V28 integrado; confirmar que no se relajan expectativas. Registrar resultado en [Evidencia de ejecución](#evidencia-de-ejecución) (no exige commit propio si todo pasa).
- [X] T010 Actualizar [SEGURIDAD-GRAPHQL.md](../../SEGURIDAD-GRAPHQL.md) §28 y coordinar [001 T023](../001-contratos-comunes/tasks.md) para la fila V28 de CA-10. Completar tabla de evidencia con SHA del RED (T005) y del GREEN (T008).

## REFACTOR (opcional, después del GREEN)

- [ ] T011 Evaluar duplicación con 027 en `seguridad.ts`; si hay refactor justificado, repetir T008–T009 y commit `refactor: consultas costosas` **solo** con autorización y **después** del GREEN (nunca entre dos RED ni dos GREEN).

## Estimación P-028-01

`COSTO_MAXIMO` queda fijado en **10 000** por la spec ([P-028-01 en plan.md](plan.md)). La prueba T004 comprueba coherencia del estimador con la tabla; no recalcula el tope.

| Escenario | Costo estimado (spec) | Bajo 10 000 |
|---|---|---|
| `ColaBarra`, `limit: 20` | ≈ 3 360 | Sí (CA-2) |
| `ColaBarra`, `limit: 50` | ≈ 8 400 | Sí (margen opcional en CA-2) |
| `productos`, página default | ≈ 10² | Sí |
| Ataque CA-1 (varias ramas `pedidos` al tope) | por encima de 10 000 | Debe rechazar |

## Evidencia de ejecución

| Criterio y prueba | RED (commit `test…`) | GREEN (commit `feat…`) |
|---|---|---|
| CA-1 · Rechaza costo excesivo antes de resolvers | Falla (`TOO_MANY_REQUESTS` ausente; resolver ejecutado) | Pasa (`7a0cadd`) |
| CA-2 · Admite operaciones de referencia bajo el tope | Pasa (sin regla) | Pasa (`7a0cadd`) |
| Contrato · `COSTO_MAXIMO` y estimador (T004) | Falla (módulo ausente) | Pasa (`7a0cadd`, ColaBarra ≈ 3 360) |
| CA-3 · Conserva V25/V29/V31/V32 (T009, post-GREEN) | N/A | 62/62 en `tests/graphql/seguridad` |
| `check:security` V28-01/V28-02 | Sin controles (47/47 sin V28) | 47/47 críticos (`7a0cadd`) |

- RED: `a8effb8` — `npm run test:graphql -- tests/graphql/seguridad/complejidad.test.ts` → 2 fallos (CA-1, contrato).
- GREEN: `7a0cadd` — mismas pruebas 3/3; `npm run test:graphql -- tests/graphql/seguridad` → 62/62; `npm run check:security` → OK.
- `npm run test:seguridad`: parte GraphQL 87/87; `test:seguridad:rest` requiere PostgreSQL local (no ejecutado en este entorno).
- [001 CA-10](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba): fila V28 cubierta por esta batería para **costo**; paginación en specs de dominio (T022 en 001).

## Nota para integración 001

En [001 T022](../001-contratos-comunes/tasks.md), la prueba identificada para V28 debe apuntar a [complejidad.test.ts](../../tests/graphql/seguridad/complejidad.test.ts) y acreditar el rechazo por **costo**. Las pruebas de `limit`/`offset` inválidos permanecen en 003, 007 y 010.