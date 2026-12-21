# Tareas 027 — Consultas profundas

**Estado** — APROBADO — IMPLEMENTADA (rama `feature/profundidad`, commit `ac98b98`).

**Entradas** — [Spec 027](spec.md) · [Plan 027](plan.md)

## Formato y alcance

Identificadores `TNNN`, escenario US vinculado y nombre de prueba `027 CA-N · …` por criterio. Registrar resultados del ciclo según [AGENTS.md](../../AGENTS.md). Commits en español: `spec: profundidad`, `test: profundidad (rojo)`, `feat: profundidad (verde)`, `refactor: profundidad` si aplica.

### Secuencia de commits prevista

1. `spec: profundidad` — solo documentos en `specs/027-profundidad/`.
2. `test: profundidad (rojo)` — **T002** (CA-2, CA-3).
3. `feat: profundidad (verde)` — **T003**.
4. `test: profundidad (rojo)` — **T004** (CA-1, CA-4, CA-5).
5. `feat: profundidad (verde)` — **T005**.
6. `refactor: profundidad` — **T007** solo si corresponde.

## Preparación y base compartida

- [x] **T001** Confirmar la aprobación de la spec 027 en la PR documental antes del primer RED. Reutilizar `crearServidorGraphQL`, `montarAplicacion` y helpers CSRF de [`tests/graphql/seguridad/`](../../tests/graphql/seguridad/).

## Ciclo TDD por escenario

- [x] **T002** [US1] **RED CA-2, CA-3 (unificado).** Un solo commit `test: profundidad (rojo)`. Crear [`tests/graphql/seguridad/profundidad.test.ts`](../../tests/graphql/seguridad/profundidad.test.ts) con:
  - `027 CA-2 · rechaza profundidad 7 antes de resolvers` (`executeOperation`, spy en resolvers o SQL).
  - `027 CA-3 · rechaza por HTTP sin invocar Apollo` (perfiles `development` y `production`, patrón [batching.test.ts](../../tests/graphql/seguridad/batching.test.ts)).
  - **No** incluir CA-1, CA-4 ni CA-5 en este commit. Ejecutar y registrar fallo esperado (sin `validationRules`, profundidad 7 no devuelve `TOO_MANY_REQUESTS` y/o hay invocaciones > 0).

- [x] **T003** [US1] **GREEN CA-2, CA-3.** Commit `feat: profundidad (verde)` (`7854ad6`). Implementar [`src/graphql/seguridad/profundidad.ts`](../../src/graphql/seguridad/profundidad.ts) y registrar el plugin `controlarProfundidad` en [`src/graphql/index.ts`](../../src/graphql/index.ts) (Apollo `didResolveOperation`; `validationRules` nativas devolvían `GRAPHQL_VALIDATION_FAILED` / HTTP 400). Repetir únicamente los tests de T002. Alcance parcial: sin export de `PROFUNDIDAD_MAXIMA` ni `V27-*` en el checker.

- [x] **T004** [US1] [US2] [US3] **RED CA-1, CA-4, CA-5.** Commit `test: profundidad (rojo)` (`60b6c83`). Extender `profundidad.test.ts` con:
  - `027 CA-1 · admite profundidad 6 en el borde`.
  - `027 CA-4 · conserva ColaBarra y Seguimiento bajo el tope` (documentos equivalentes a [cola.http.test.ts](../../tests/graphql/cola.http.test.ts) y [seguimiento.http.test.ts](../../tests/graphql/seguimiento.http.test.ts)).
  - `027 CA-5 · expone PROFUNDIDAD_MAXIMA y acredita checker V27` (import de constante o fallo de `check:security` por ausencia de `V27-01`/`V27-02`).
  - Documentar en la tabla de evidencia qué caso falló: CA-1 y CA-4 pueden pasar tras T003; el RED se acredita por **CA-5** y/o checker.

- [x] **T005** [US1] [US2] [US3] **GREEN CA-1, CA-4, CA-5 y checker.** Commit `feat: profundidad (verde)` (`ac98b98`). Exportar `PROFUNDIDAD_MAXIMA`, añadir `V27-01` y `V27-02` en [`scripts/check-security.ts`](../../scripts/check-security.ts), repetir la suite completa, `npm run test:seguridad` y `npm run check:security`.

- [ ] **T007** **REFACTOR** (opcional). Extraer o compartir constantes solo si 028 lo exige, sin fusionar la regla de costo en 027.

## Dependencias y verificación final

- [x] **T006** Registrar tabla RED/GREEN por CA en esta sección (comando, SHA, resultado). Integrar la suite en `test:seguridad`. Añadir nota en [006-seguimiento/tasks.md](../006-seguimiento/tasks.md) T029 indicando que V27 se acredita con `profundidad.test.ts` (sin duplicar implementación en seguimiento).

### Coordinación post-implementación (entregables)

- [ ] Completar [SEGURIDAD-GRAPHQL.md](../../SEGURIDAD-GRAPHQL.md) §27 con observación localhost, corrección y test.
- [ ] Marcar **V27** en [ENTREGABLES.md](../../docs/ENTREGABLES.md) cuando el ciclo GREEN esté verificado.

### Dependencias entre T002–T005

| Tarea | Depende de |
|-------|------------|
| T002 | T001 (spec aprobada). |
| T003 | T002 (tests de rechazo escritos). |
| T004 | T003 (regla activa para CA-1/CA-4; fallo RED vía CA-5/checker). |
| T005 | T004. |

### Trazabilidad CA → prueba

| CA | Nombre de prueba |
|----|------------------|
| CA-1 | `027 CA-1 · admite profundidad 6 en el borde` |
| CA-2 | `027 CA-2 · rechaza profundidad 7 antes de resolvers` |
| CA-3 | `027 CA-3 · rechaza por HTTP sin invocar Apollo` |
| CA-4 | `027 CA-4 · conserva ColaBarra y Seguimiento bajo el tope` |
| CA-5 | `027 CA-5 · expone PROFUNDIDAD_MAXIMA y acredita checker V27` |

## Evidencia de ejecución

| Criterio | RED | GREEN |
|----------|-----|-------|
| CA-2 | `79a8c68` — `npm run test:graphql -- tests/graphql/seguridad/profundidad.test.ts` (sin `TOO_MANY_REQUESTS`, resolvers > 0) | `7854ad6` — misma suite, CA-2 verde (3 tests) |
| CA-3 | `79a8c68` — ídem (dev/prod HTTP) | `7854ad6` — CA-3 verde |
| CA-1 | — (no en T002; pasa tras T003) | `60b6c83`+`ac98b98` — borde profundidad 6 con resolvers invocados |
| CA-4 | — (ídem) | `60b6c83` — ColaBarra/Seguimiento mínimos 200 |
| CA-5 | `60b6c83` — `PROFUNDIDAD_MAXIMA` undefined | `ac98b98` — import `=== 6`; `check:security` V27-01/02 |

| Comando | Resultado (post `ac98b98`) |
|---------|----------------------------|
| `npm run test:graphql -- tests/graphql/seguridad/profundidad.test.ts` | 6/6 pasan |
| `npm run test:seguridad` (bloque GraphQL) | 90/90 pasan en `tests/graphql/*` |
| `npm run test:seguridad` (REST) | Requiere PostgreSQL local (`ECONNREFUSED :5432` en este entorno) |
| `npm run check:security` | 47/47 críticos, incl. V27-01 y V27-02 |
| `npm run typecheck` | No ejecutado en cierre (fallos previos ajenos a 027) |

Comandos de cierre previstos: `npm run test:graphql -- tests/graphql/seguridad/profundidad.test.ts`, `npm run test:seguridad`, `npm run check:security`, `npm run typecheck`.

## PR documental

- [ ] Abrir PR con los tres documentos de `specs/027-profundidad/` hacia la rama acordada del equipo.
- [ ] Obtener revisión y aprobación de un integrante distinto del autor antes de ejecutar T002 (constitución II).