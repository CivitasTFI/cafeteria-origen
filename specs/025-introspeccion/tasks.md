# Tareas 025 — Introspección y herramientas de producción

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 025](spec.md) · [Plan 025](plan.md)

## Preparación y base compartida

- [ ] T001 Registrar aprobación individual de 025 y disponer de la fábrica y el SDL de test de 002.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2, CA-3**. Ejecutar los casos `bloquea introspección en producción`, `habilita introspección en desarrollo` y `conserva POST legítimo y rechaza la interfaz interactiva` en `tests/graphql/seguridad/introspeccion.test.ts`. Registrar fallos esperados y controles positivos ya satisfechos.
- [ ] T003 [US1] **GREEN CA-1, CA-2, CA-3**. Configurar introspección según el perfil de la fábrica y deshabilitar la interfaz interactiva. Repetir los tests y comprobar la política HTTP en la suite.
- [ ] T004 Registrar **REFACTOR** por separado si hace falta y repetir los mismos tests antes de cerrar esa fase.

## Dependencias y verificación final

- [ ] T005 Integrar el control en el checker, repetir `npm run test:seguridad` y `npm run check:security`, y verificar junto a 031 el error de producción. Registrar la evidencia con el CA y los commits de su ciclo.
