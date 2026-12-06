# Uso de IA — Cafetería Origen

**Estado** — BORRADOR — NO APROBADO.

Completar al menos cinco entradas con experiencias reales y referencias verificables. Las entradas 4 y 5 se reservan para fallas GraphQL 25–32. Revisar que las referencias puedan compartirse sin exponer credenciales ni datos privados.

## Entrada 1

- **Fecha**: 2026-12-04.
- **Integrante responsable**: Homero.
- **Agente utilizado**: Codex.
- **Funcionalidad o vulnerabilidad**: 002, CA-4 y CA-7.
- **Qué se solicitó al agente**: Compartir la sesión y CSRF del TP4, rechazar escrituras antes de resolver y conservar los errores públicos.
- **Qué produjo**: Un guardia en `didResolveOperation` y el formateador común.
- **Qué error, deficiencia o riesgo se detectó**: En el primer intento de GREEN, tres rechazos devolvieron HTTP 403 con `INTERNAL_SERVER_ERROR`. El formateador perdió el código público cuando Apollo envolvió el error del guardia.
- **Cómo se detectó**: `npm run test:graphql -- tests/graphql/csrf.test.ts tests/graphql/errores.test.ts` comparó el sobre y encontró el código incorrecto.
- **Cómo se corrigió**: El formateador reconoce el error público directo o en `originalError`. Los 12 casos del ciclo pasaron al repetir el comando.
- **Referencias a tests, commits, PR o sesiones**: RED `8cd8635`, GREEN `335739d` y [evidencia de 002](specs/002-endpoint/tasks.md#evidencia-de-ejecución).

## Entrada 2

- **Fecha**: 6/12/2026
- **Integrante responsable**: [@fedeheinrich](https://github.com/fedeheinrich)
- **Agente utilizado**: Codex
- **Funcionalidad o vulnerabilidad**: Creación de pedidos GraphQL (005), etapa de especificación y planificación.
- **Qué se solicitó al agente**: `spec.md`, `plan.md` y `tasks.md` de 005-crear-pedido
- **Qué produjo**: Completó `spec.md`, `plan.md` y `tasks.md`, con CA-1 a CA-8 y trazabilidad hacia pruebas futuras. La implementación y esas pruebas no se realizaron.
- **Qué error, deficiencia o riesgo se detectó**: `speckit-analyze` detectó ambigüedad sobre si el estado `PENDIENTE` se guardaba en la base o era una proyección GraphQL; faltaba una prueba RED para impedir la manipulación de precios y otra HTTP para comprobar el enmascaramiento de errores internos. El segundo análisis encontró ambigüedad en CA-3 de 001 y falta de pruebas para las longitudes del campo `cliente`.
- **Cómo se detectó**: Mediante dos análisis cruzados de `spec.md`, `plan.md`, `tasks.md` y `specs/001-contratos-comunes/spec.md`, incluyendo la trazabilidad entre criterios de aceptación y pruebas.
- **Cómo se corrigió**: Se documentó que PostgreSQL persiste `abierto` y GraphQL lo proyecta como `PENDIENTE`, con P-03 como decisión pendiente de aprobación y una prueba para ese mapeo. También se agregaron las pruebas de manipulación de importes, error HTTP genérico y longitudes de `cliente`; se aclaró CA-3 de 001 y se explicitó la separación de commits RED/GREEN/REFACTOR y los límites de entrada.
- **Referencias a tests, commits, PR o sesiones**: No se ejecutaron tests; quedaron planificados en `tasks.md`. [Commit de 005](https://github.com/CivitasTFI/cafeteria-origen/commit/77fad3a) y [aclaración de 001](https://github.com/CivitasTFI/cafeteria-origen/commit/060d6fb). [Sesión](https://github.com/CivitasTFI/cafeteria-origen/blob/feature/005-crearpedido/docs/sesiones/2026-12-06-sdd-fh.jsonl). [PR](https://github.com/CivitasTFI/cafeteria-origen/pull/16)

## Entrada 3

- **Fecha**. Pendiente.
- **Integrante responsable**. Pendiente.
- **Agente utilizado**. Pendiente.
- **Funcionalidad o vulnerabilidad**. Pendiente.
- **Qué se solicitó al agente**. Pendiente.
- **Qué produjo**. Pendiente.
- **Qué error, deficiencia o riesgo se detectó**. Pendiente.
- **Cómo se detectó**. Pendiente.
- **Cómo se corrigió**. Pendiente.
- **Referencias a tests, commits, PR o sesiones**. Pendiente.

## Entrada 4 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. Pendiente.
- **Integrante responsable**. Pendiente.
- **Agente utilizado**. Pendiente.
- **Funcionalidad o vulnerabilidad**. Pendiente.
- **Qué se solicitó al agente**. Pendiente.
- **Qué produjo**. Pendiente.
- **Qué error, deficiencia o riesgo se detectó**. Pendiente.
- **Cómo se detectó**. Pendiente.
- **Cómo se corrigió**. Pendiente.
- **Referencias a tests, commits, PR o sesiones**. Pendiente.

## Entrada 5 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. Pendiente.
- **Integrante responsable**. Pendiente.
- **Agente utilizado**. Pendiente.
- **Funcionalidad o vulnerabilidad**. Pendiente.
- **Qué se solicitó al agente**. Pendiente.
- **Qué produjo**. Pendiente.
- **Qué error, deficiencia o riesgo se detectó**. Pendiente.
- **Cómo se detectó**. Pendiente.
- **Cómo se corrigió**. Pendiente.
- **Referencias a tests, commits, PR o sesiones**. Pendiente.
