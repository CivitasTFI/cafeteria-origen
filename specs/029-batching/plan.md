# Plan 029 — Rechazo de batching HTTP

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 029](spec.md) · [Plan 002](../002-endpoint/plan.md)

## Resumen y contexto técnico

En `src/graphql/transporte.ts`, después del parser de 002 y antes de `expressMiddleware`, verificar que el body no sea un arreglo de operaciones. Usar el formateador HTTP común para `400` y `BAD_USER_INPUT`. Configurar `allowBatchedHttpRequests: false` en el Apollo de `src/graphql/index.ts`, que ya usa ese valor de manera predeterminada. [Código de Apollo 4](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/src/ApolloServer.ts#L297-L329)

## Revisión de la constitución

Se verifica la política de 001 con una prueba HTTP de forma rechazada y controles positivos. Se conserva la composición y validación de documentos delegada a Apollo.

## Diseño y estructura del proyecto

- El chequeo examina la envoltura HTTP en la ruta GraphQL. Apollo procesa los argumentos, campos, alias y `operationName` de los objetos admitidos.
- Reutilizar el tipo y formato de errores de 002. Los cuerpos que superan el límite se rechazan antes por 032. La ruta REST de imágenes usa su parser y su validador actuales.
- Añadir la verificación V29 al [checker](../../scripts/check-security.ts). 026 mantiene la responsabilidad de limitar alias e intentos de login.

## Estrategia de pruebas

Archivo previsto `tests/graphql/seguridad/batching.test.ts`, con Supertest y un contador en contexto y resolver del esquema de test.

| CA | Prueba prevista |
|---|---|
| CA-1 | `029 CA-1 · rechaza arrays antes de Apollo`. Cubrir el estado, código, mensaje y cero invocaciones de la ejecución. |
| CA-2 | `029 CA-2 · admite campos, alias y listas en variables`. Verificar los resultados de un objeto HTTP válido. |
| CA-3 | `029 CA-3 · ejecuta sólo la operación seleccionada`. Verificar selección y rechazo de ambigüedad con la validación de Apollo. |

## Dependencias y riesgos

El rechazo de batching nativo sirve de regresión durante RED. La diferencia que agrega 029 es el rechazo antes de Apollo con el código y mensaje de 001. Usar contadores y el sobre público para demostrar ese comportamiento, sin cambiar el valor seguro de Apollo para provocar la prueba.
