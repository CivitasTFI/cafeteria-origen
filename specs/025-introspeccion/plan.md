# Plan 025 — Introspección y herramientas de producción

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 025](spec.md) · [Plan 002](../002-endpoint/plan.md)

## Resumen y contexto técnico

Configurar explícitamente `introspection: false` cuando el modo de la app es producción y habilitarlo en desarrollo. Usar el valor de `nodeEnv` de [config.ts](../../src/config.ts) al crear Apollo. Montar `ApolloServerPluginLandingPageDisabled` de `@apollo/server/plugin/disabled` en ambos modos. Para el trabajo legítimo de desarrollo alcanza con un cliente local por `POST /graphql`. [Configuración de Apollo 4](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/src/ApolloServer.ts) · [Exports de Apollo 4](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/package.json)

## Revisión de la constitución

El control sigue el contrato de 001 y el filtro de métodos de 002. Los tests sobre una misma fixture cubren rechazo y trabajo legítimo. Mantener el formateador de errores compartido de 031.

## Diseño y estructura del proyecto

- Ajustar `src/graphql/index.ts` dentro de la fábrica de 002. Usar la validación de Apollo y su plugin incluido. El tipo `ContextoGraphQL`, el SDL y los servicios de datos se conservan.
- Conservar el método POST de `src/graphql/transporte.ts` y servir la página estática por Express. El perfil de producción verifica la ausencia de la interfaz interactiva por HTTP.
- Crear instancias separadas para test, con entorno pasado a la fábrica. Evitar cambiar `process.env.NODE_ENV` entre tests compartidos.
- Incorporar el control V25 en [el checker](../../scripts/check-security.ts) y cubrirlo en `npm run test:seguridad`.

## Estrategia de pruebas

Archivo previsto `tests/graphql/seguridad/introspeccion.test.ts`.

| CA | Prueba prevista |
|---|---|
| CA-1 | `025 CA-1 · bloquea introspección en producción`, con `executeOperation` y perfil explícito. Confirmar el error y la ausencia de datos del esquema. |
| CA-2 | `025 CA-2 · habilita introspección en desarrollo`, con el mismo documento y una instancia separada. |
| CA-3 | `025 CA-3 · conserva POST legítimo y rechaza la interfaz interactiva`, mediante Supertest, incluido el campo de tipo legítimo. |

## Dependencias y riesgos

El defecto que debe observar RED es la diferencia entre la configuración explícita de la app y el default ligado al entorno global de Apollo. Si un caso ya pasa con el default, registrar esa parte como regresión. La redacción pública final de los errores se comprueba al integrar 031. La prueba de GET se ejecuta contra la app Express real.
