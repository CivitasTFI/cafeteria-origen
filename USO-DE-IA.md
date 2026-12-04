# Uso de IA — Cafetería Origen

**Estado** — BORRADOR — NO APROBADO.

Completar al menos cinco entradas con experiencias reales y referencias verificables. Las entradas 4 y 5 se reservan para fallas GraphQL 25–32. Revisar que las referencias puedan compartirse sin exponer credenciales ni datos privados.

## Entrada 1

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. 002, CA-4 y CA-7.
- **Qué se solicitó al agente**. Compartir la sesión y CSRF del TP4, rechazar escrituras antes de resolver y conservar los errores públicos.
- **Qué produjo**. Un guardia en `didResolveOperation` y el formateador común.
- **Qué error, deficiencia o riesgo se detectó**. En el primer intento de GREEN, tres rechazos devolvieron HTTP 403 con `INTERNAL_SERVER_ERROR`. El formateador perdió el código público cuando Apollo envolvió el error del guardia.
- **Cómo se detectó**. `npm run test:graphql -- tests/graphql/csrf.test.ts tests/graphql/errores.test.ts` comparó el sobre y encontró el código incorrecto.
- **Cómo se corrigió**. El formateador reconoce el error público directo o en `originalError`. Los 12 casos del ciclo pasaron al repetir el comando.
- **Referencias a tests, commits, PR o sesiones**. RED `6796264`, GREEN `2658b84` y [evidencia de 002](specs/002-endpoint/tasks.md#evidencia-de-ejecución).

## Entrada 2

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
