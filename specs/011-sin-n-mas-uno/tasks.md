# Tareas 011 — Lecturas sin N+1

**Estado** — APROBADO

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

## Formato y alcance

Identificadores `TNNN`, historias **US1–US3** (fase A). Tareas **T12x** etiquetadas `[007]` — iniciar tras cierre fase A; 007 [aprobada](../007-cola/spec.md). Ciclo TDD según [AGENTS.md](../../AGENTS.md).

**Fase A** — cerrada en esta rama.  
**Fase B** — entregada (`lecturas-listado-pedidos.ts`, medición PostgreSQL CA-7b–CA-9); cierra 001 CA-9; F10 en ENTREGABLES.

---

## Fase 1 — Preparación (fase A)

- [x] T001 Confirmar aprobación de `spec.md` y `plan.md` en PR; registrar bloqueos aquí.
- [x] T002 Verificar `src/graphql/contexto.ts`, `loaders.ts`, `resolvers/pedidos.ts` y `crearPedido` de 005 integrados; gaps cerrados en fase A.
- [x] T003 **P-11** cumplido: 007 aprobada; T120–T123 listas para iniciar (fase B).

**Checkpoint**: T001 aprobado antes de RED de implementación.

---

## Fase 2 — Base de pruebas (fase A)

- [x] T004 Crear `tests/helpers/conteo-sql.ts` (contador `SELECT`, desglose por tabla, reinicio de ventana).
- [x] T005 Crear `tests/graphql/operaciones/medicion-pedidos.graphql` como borrador comentado «ACTIVAR CON 007» (sin ejecución en fase A).
- [x] T006 Harness RED: `lecturas-pedidos.resolver.test.ts` con `ApolloServer` mínimo y solo resolvers `Pedido.items` / `ItemPedido.subtotal`.

---

## Fase 3 — RED/GREEN US1 — Loaders (P1)

**CA**: CA-1, CA-2, CA-3.

- [x] T007 [US1] **RED** — `011 CA-1 · productoPorId lotifica y preserva orden` en `tests/graphql/loaders.test.ts`.
- [x] T008 [US1] **RED** — `011 CA-2 · items y mesas lotifican con orden de ítems` en `tests/graphql/loaders.test.ts`.
- [x] T009 [US1] **RED** — `011 CA-3 · dos contextos no comparten caché` en `tests/graphql/loaders.test.ts`.
- [x] T010 [US1] Ejecutar T007–T009; loaders ya conformes — evidencia `test: registra loaders sin n+1 (rojo)`; sin `feat` adicional.
- [x] T011 [US1] **GREEN** — `loaders.ts` cumple CA-1–CA-3 sin cambios de comportamiento en este cierre.
- [x] T012 [US1] `npm run test:graphql -- tests/graphql/loaders.test.ts` → 3 passed.

---

## Fase 4 — RED/GREEN US2 — Resolvers (P1)

**CA**: CA-4, CA-5.

- [x] T013 [US2] **RED** — tres casos CA-4 en `tests/graphql/lecturas-pedidos.resolver.test.ts`.
- [x] T014 [US2] **RED/GREEN** — `011 CA-5 · producto y mesa lotifican con varios ítems` en `lecturas-pedidos.resolver.test.ts`; commit `test: registra medicion parcial lecturas (rojo)`.
- [ ] T015 [US2] **CA-6 opcional** — cubierto por 005 (`pedidos.http`); no automatizado en 011.
- [x] T016 [US2] **RED** — commit `test: registra lecturas sin n+1 (rojo)`.
- [x] T017 [US2] **GREEN** — P-13 en `Pedido.items`.
- [x] T018 [US2] **GREEN** — commit `feat: implementa lecturas sin n+1 (verde)`.

---

## Fase 5 — RED/GREEN US3 — Medición parcial (P2)

**CA**: CA-7a.

- [x] T019 [US3] **RED** — `011 CA-7a` en `tests/graphql/lecturas-pedidos.http.test.ts` (servicio `crear` mock + conteo SQL).
- [x] T020 [US3] Conteos observados: 1 `SELECT` sobre `productos` y 1 sobre `mesas` con 2 ítems (menor que N ítems).
- [x] T021 [US3] **GREEN** — test en verde sin cambios de producción adicionales.
- [x] T022 [US3] Suite 011 (8 tests) y typecheck de archivos 011 OK; **no** marcar F10 en ENTREGABLES.

---

## Fase 6 — REFACTOR fase A (si corresponde)

- [x] T023 Describe `fase A` en resolver tests; `fix: corrige typecheck en tests 011 fase a`.

---

## Fase 7 — Cierre documental fase A

- [x] T024 Documentación fase A y habilitación fase B en `specs/011-sin-n-mas-uno/*` — commit `spec: cierra fase a y habilita fase b 011`.
- [ ] T025 Informar en PR: CA-1–CA-7a, conteo CA-7a, enlace fase B; CA-6 opcional.

---

## Fase 8 — Fase B `[007]` (entregada)

**Prerrequisitos**: cumplidos (007 aprobada, `Query.pedidos`, permisos de personal).

- [x] **T120** `[007]` Smoke cola + fixtures 1/20 (`lecturas-pedidos.fixtures.ts`).
- [x] **T121** `[007]` `medicion-pedidos.graphql` activo; `lecturas-sin-n-mas-uno.postgres.test.ts` + `lecturas-listado-pedidos.test.ts` (CA-7b–CA-9).
- [x] **T122** `[007]` **GREEN** — `feat: cierra lecturas sin n+1 (verde)`; [001 T020/T021](../001-contratos-comunes/tasks.md) cerrados.
- [x] **T123** `[007]` F10 documentado en [ENTREGABLES.md](../../docs/ENTREGABLES.md) (commit `docs:`).

Commits fase B: `test: registra medicion sql pedidos (rojo)` → `feat: cierra lecturas sin n+1 (verde)` → `spec:` → `docs:`.

---

## Dependencias

```text
T001 → T004–T006 → T007–T012 (US1)
                 → T013–T018 (US2)
                 → T019–T022 (US3)
T120 → T121 → T122 → T123   (fase B)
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
| CA-6 | A | T015 (opc.) | `pedidos.http.test.ts` (005) |
| CA-7a | A | T019–T021 | `lecturas-pedidos.http.test.ts` |
| CA-7b | B `[007]` | T121 | `lecturas-sin-n-mas-uno.postgres.test.ts` |
| CA-8 | B `[007]` | T121 | idem |
| CA-9 | B `[007]` | T121, T122 | idem |
| 001 CA-9 | B `[007]` | T122 | idem + 001 tasks |