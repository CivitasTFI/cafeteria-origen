# Tareas 011 — Lecturas sin N+1

**Estado** — BORRADOR — PENDIENTE DE APROBACIÓN EN PR.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

## Formato y alcance

Identificadores `TNNN`, historias **US1–US3** (fase A). Tareas **T12x** etiquetadas **`[007]`** — no iniciar hasta que [007](../007-cola/spec.md) esté aprobada e integrada. Ciclo TDD según [AGENTS.md](../../AGENTS.md).

**Fase A** — documentación + implementación tras aprobar spec en PR.  
**Fase B** — retomar con 007; cierra F10 y 001 CA-9.

---

## Fase 1 — Preparación (fase A)

- [ ] T001 Confirmar aprobación de `spec.md` y `plan.md` en PR; registrar bloqueos aquí.
- [ ] T002 Verificar `src/graphql/contexto.ts`, `loaders.ts`, `resolvers/pedidos.ts` y `crearPedido` de 005 integrados; anotar gaps.
- [ ] T003 Documentar en este archivo que **T120–T123** permanecen bloqueadas hasta 007 (**P-11**).

**Checkpoint**: T001 aprobado antes de RED de implementación.

---

## Fase 2 — Base de pruebas (fase A)

- [ ] T004 Crear `tests/helpers/conteo-sql.ts` (contador `SELECT`, desglose por tabla, reinicio de ventana).
- [ ] T005 Crear `tests/graphql/operaciones/medicion-pedidos.graphql` como borrador comentado «ACTIVAR CON 007» (sin ejecución en fase A).
- [ ] T006 Verificar harness: `tests/graphql/servidor-prueba.ts`, `pedidos.http.test.ts` si existe, para CA-6 y CA-7a.

---

## Fase 3 — RED/GREEN US1 — Loaders (P1)

**CA**: CA-1, CA-2, CA-3.

- [ ] T007 [US1] **RED** — `011 CA-1 · productoPorId lotifica y preserva orden` en `tests/graphql/loaders.test.ts`.
- [ ] T008 [US1] **RED** — `011 CA-2 · items y mesas lotifican con orden de ítems` en `tests/graphql/loaders.test.ts`.
- [ ] T009 [US1] **RED** — `011 CA-3 · dos contextos no comparten caché` en `tests/graphql/loaders.test.ts`.
- [ ] T010 [US1] Ejecutar T007–T009; registrar evidencia RED; commit `test: registra loaders sin n+1 (rojo)` si hay autorización Git.
- [ ] T011 [US1] **GREEN** — Ajustar `src/graphql/loaders.ts` según CA-1–CA-3.
- [ ] T012 [US1] Ejecutar T007–T009 en verde; commit `feat: corrige loaders sin n+1 (verde)` si aplica.

---

## Fase 4 — RED/GREEN US2 — Resolvers (P1)

**CA**: CA-4, CA-5, CA-6.

- [ ] T013 [US2] **RED** — `011 CA-4 · Pedido.items usa itemsPorPedidoId` en `tests/graphql/lecturas-pedidos.resolver.test.ts`.
- [ ] T014 [US2] **RED** — `011 CA-5 · producto y mesa lotifican con varios ítems` en el mismo archivo.
- [ ] T015 [US2] **RED** — `011 CA-6 · crearPedido conserva proyección` en `lecturas-pedidos.resolver.test.ts` o `pedidos.http.test.ts`.
- [ ] T016 [US2] Ejecutar T013–T015; registrar RED; commit `test: registra resolvers sin n+1 (rojo)` si aplica.
- [ ] T017 [US2] **GREEN** — P-13 y loaders en `src/graphql/resolvers/pedidos.ts`.
- [ ] T018 [US2] Ejecutar T013–T015 en verde; `npm run typecheck`; commit `feat: implementa resolvers sin n+1 (verde)` si aplica.

---

## Fase 5 — RED/GREEN US3 — Medición parcial (P2)

**CA**: CA-7a solamente.

- [ ] T019 [US3] **RED** — `011 CA-7a · crearPedido lotifica lecturas de producto y mesa` en `tests/graphql/lecturas-pedidos.http.test.ts` (o extensión acordada en T006).
- [ ] T020 [US3] Ejecutar T019; registrar conteos observados en RED; commit `test: registra medicion parcial sin n+1 (rojo)` si aplica.
- [ ] T021 [US3] **GREEN** — Ajustar resolvers/loaders hasta cumplir CA-7a; repetir T019 en verde.
- [ ] T022 [US3] Ejecutar `npm test` y `npm run typecheck`; **no** marcar F10 en ENTREGABLES.

---

## Fase 6 — REFACTOR fase A (si corresponde)

- [ ] T023 Refactorizar sin cambiar CA; repetir T007–T019; commit `refactor: simplifica lecturas sin n+1` opcional.

---

## Fase 7 — Cierre documental fase A

- [ ] T024 Commit `spec: lecturas sin n+1 (fase a)` con solo `specs/011-sin-n-mas-uno/*` si la documentación se versiona aparte de la implementación (orden Spec Kit: spec antes de RED — ajustar según lo ya committeado en la rama).
- [ ] T025 Informar en PR: CA-1–CA-7a cubiertos o pendientes, conteo CA-7a, y enlace a sección fase B de spec.

---

## Fase 8 — Retomar con 007 `[007]` (BLOQUEADO)

**No iniciar** hasta: 007 aprobada, `Query.pedidos` en SDL, resolver y permisos de personal, fixtures de listado.

| Tarea | Descripción |
|---|---|
| **T120** `[007]` | Verificar integración 007: `Query.pedidos`, guardias, datos de prueba 1 y 20 pedidos. |
| **T121** `[007]` | Activar `medicacion-pedidos.graphql`; crear `lecturas-sin-n-mas-uno.postgres.test.ts` con CA-7b, CA-8, CA-9 (`describe.skip` hasta 007, luego habilitar). |
| **T122** `[007]` | **GREEN** fase B; cerrar [001 T020/T021](../001-contratos-comunes/tasks.md) (CA-9). |
| **T123** `[007]` | Marcar **F10** en [ENTREGABLES.md](../../docs/ENTREGABLES.md); bitácora con conteos 1 y 20. |

Commits fase B sugeridos: `test: registra medicion sql pedidos (rojo)` → `feat: cierra lecturas sin n+1 (verde)` separados de fase A.

---

## Dependencias

```text
T001 → T004–T006 → T007–T012 (US1)
                 → T013–T018 (US2, tras loaders o en paralelo RED si archivos distintos)
                 → T019–T022 (US3)
T120 → T121 → T122 → T123   (solo tras 007)
```

---

## Trazabilidad CA → tests

| CA | Fase | Tareas | Archivo |
|---|---|---|---|
| CA-1 | A | T007, T011 | `loaders.test.ts` |
| CA-2 | A | T008, T011 | `loaders.test.ts` |
| CA-3 | A | T009, T011 | `loaders.test.ts` |
| CA-4 | A | T013, T017 | `lecturas-pedidos.resolver.test.ts` |
| CA-5 | A | T014, T017 | `lecturas-pedidos.resolver.test.ts` |
| CA-6 | A | T015, T017 | resolver o `pedidos.http.test.ts` |
| CA-7a | A | T019–T021 | `lecturas-pedidos.http.test.ts` |
| CA-7b | B `[007]` | T121 | `lecturas-sin-n-mas-uno.postgres.test.ts` |
| CA-8 | B `[007]` | T121 | idem |
| CA-9 | B `[007]` | T121, T122 | idem |
| 001 CA-9 | B `[007]` | T122 | idem + 001 tasks |