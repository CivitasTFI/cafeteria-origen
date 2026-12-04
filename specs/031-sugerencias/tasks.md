# Tareas 031 — Errores de validación y sugerencias

**Estado** — APROBADO en la [PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13).

**Entradas** — [Spec 031](spec.md) · [Plan 031](plan.md)

## Preparación y base compartida

- [ ] T001 Registrar aprobación individual de 031. Usar el formateador, el contexto y la fábrica de 002, y coordinar la política de entorno con 025.

## Ciclo TDD por escenario

- [ ] T002 [US1] **RED CA-1, CA-2, CA-3, CA-4**. Ejecutar `oculta nombres y sugerencias en producción`, `conserva diagnóstico útil en desarrollo`, `sanitiza coerción de variables` y `conserva datos y errores públicos de dominio` en `tests/graphql/seguridad/sugerencias.test.ts`. Registrar el detalle público inesperado, sin guardar entradas o datos sensibles.
- [ ] T003 [US1] **GREEN CA-1, CA-2, CA-3, CA-4**. Integrar la política de validación y coerción en el formateador central. Repetir los casos y verificar la presentación de producción, desarrollo y el código de dominio.
- [ ] T004 Registrar **REFACTOR** separado sólo si hace falta y los tests siguen en verde.

## Dependencias y verificación final

- [ ] T005 Incorporar el control al checker, repetir `npm run test:seguridad` y `npm run check:security`, y comprobar la respuesta de validación usada por 025. Vincular los resultados reales a sus CA.
