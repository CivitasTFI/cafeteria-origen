# Plan 031 — Errores de validación y sugerencias

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 031](spec.md) · [Plan 002](../002-endpoint/plan.md)

## Resumen y contexto técnico

Ampliar el `formatError` de 002 en `src/graphql/errores.ts`. En producción reconstruir los mensajes de sintaxis, validación y coerción previos a la ejecución a partir de sus códigos. Conservar el diagnóstico del validador en desarrollo. Reusar el modelo de error de dominio de 002 y la opción de Apollo 4 para que una coerción inválida responda `400`. [Errores en Apollo](https://www.apollographql.com/docs/apollo-server/data/errors) · [Opciones de Apollo 4](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/src/ApolloServer.ts)

## Revisión de la constitución

Los errores públicos de dominio conservan el contrato 001. Los fallos internos mantienen el mensaje genérico de 002. Usar fixtures locales y acreditar la política de producción y la regresión de desarrollo con commits TDD separados.

## Diseño y estructura del proyecto

- En `src/graphql/index.ts`, pasar el perfil de la app al formateador. Usar la misma configuración de producción que 025.
- En `src/graphql/errores.ts`, reconocer primero los errores públicos de dominio emitidos a través del helper de 002. `unwrapResolverError` permite identificar la causa tipada sin depender de su texto.
- Para errores del motor anteriores a la ejecución, usar sus códigos de sintaxis, validación y coerción. La forma de producción publica el código y el mensaje fijo. Las ubicaciones quedan disponibles en desarrollo. La ruta de un error de dominio legítimo se conserva conforme al contrato.
- Mantener el enmascaramiento de excepciones y evitar reenviar `extensions` arbitrarias. El control se integra en [el checker](../../scripts/check-security.ts).

## Estrategia de pruebas

Archivo previsto `tests/graphql/seguridad/sugerencias.test.ts`.

| CA | Prueba prevista |
|---|---|
| CA-1 | `031 CA-1 · oculta nombres y sugerencias en producción`, con esquema pequeño y `executeOperation`. Confirmar código y mensaje genérico. |
| CA-2 | `031 CA-2 · conserva diagnóstico útil en desarrollo`, con el mismo caso y un contador de resolvers. |
| CA-3 | `031 CA-3 · sanitiza coerción de variables`, con Supertest, respuesta `400` y sobre público. |
| CA-4 | `031 CA-4 · conserva datos y errores públicos de dominio`, con una operación legítima y error de dominio controlado por separado. |

## Dependencias y riesgos

Evitar filtrar por un fragmento de texto del error. La clasificación por código y origen cubre errores de validación y coerción, preservando los errores de dominio. Los tests se anclan al contrato público y toleran cambios del mensaje interno de GraphQL.
