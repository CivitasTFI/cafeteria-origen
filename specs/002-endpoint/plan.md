# Plan 002 — Endpoint y transporte GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Infraestructura en PR #15](https://github.com/CivitasTFI/cafeteria-origen/pull/15) · [Cierre de CA-2 y correcciones en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 002](spec.md) · [Plan 001](../001-contratos-comunes/plan.md) · [Plan general](../../docs/PLAN-TP-FINAL.md)

## Resumen y contexto técnico

Usar Node 22, `@apollo/server` **4.13.0**, `graphql` **16.14.2** y `express` **4.22.3**, la versión de Express del lockfile actual. Montar `expressMiddleware` desde `@apollo/server/express4`. Fijar las dependencias directas en `package.json` y resolverlas con el lockfile. Codegen usará `@graphql-codegen/cli`, `@graphql-codegen/typescript` y `@graphql-codegen/typescript-resolvers`. Agregar Zod para validaciones y Vitest para pruebas nuevas. Comprobar los pares de versiones al preparar el entorno sin cambiar el CommonJS actual de la app. Apollo 4 está fuera de soporte oficial y es la versión exigida por la consigna. [Manifiesto de Apollo](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/package.json) · [Versión de GraphQL](https://github.com/graphql/graphql-js/releases/tag/v16.14.2) · [Codegen de resolvers](https://the-guild.dev/graphql/codegen/plugins/typescript/typescript-resolvers)

## Revisión de la constitución

La integración de 001 en la PR #11 es la base de estos contratos. Cada CA tendrá evidencia RED y GREEN antes de acreditar su implementación. Conservar TypeScript estricto, sesión, CSRF, SQL parametrizado, validación de imágenes y los tests REST vigentes. Los checks de producción de V25–V32 se completan en sus responsables. [Constitución](../../.specify/memory/constitution.md)

## Diseño y estructura del proyecto

### Composición y archivos previstos

| Archivo o módulo | Responsabilidad futura |
|---|---|
| `src/graphql/schema.graphql` | Fuente de verdad de la API ejecutable. Empieza con `Query.csrfToken`. Agregar operaciones y campos junto a sus módulos, siguiendo 001. |
| `codegen.ts`, `src/graphql/generado/resolvers.ts` | Generar tipos del SDL y tipos de resolvers con `npm run codegen`, configurando `contextType` y los imports de tipos. Versionar la salida reproducible con el SDL y el lockfile. |
| `src/graphql/index.ts` y `src/graphql/resolvers/index.ts` | Crear e iniciar Apollo con el SDL y un mapa de resolvers tipado. Componer por tipo en un solo punto y detectar campos raíz sin resolver o duplicados. Allí se integran las contribuciones de otros módulos. |
| `src/graphql/contexto.ts` | Construir un contexto nuevo por petición mediante `obtenerSesion(req)`. Exponer el usuario de sesión nullable y el acceso acotado a la petición y la respuesta para cookies. Matías podrá integrar sus loaders por petición al componer el contexto. |
| `src/graphql/transporte.ts` y `src/graphql/errores.ts` | Mantener guards y errores de HTTP separados de la ejecución. Identificar errores de dominio explícitos para conservar su código y mensaje. Usar `formatError` para ocultar excepciones inesperadas y aplicar la política de 031. |
| `src/graphql/resolvers/csrf.ts` y `src/middleware/csrf.ts` | Compartir emisión, validación y revocación de token con los helpers actuales. `csrfToken` usa el mismo store y las cookies del TP4 que la subida REST. |
| `src/app.ts` y `src/server.ts` | Exponer una fábrica Express que recibe el router GraphQL preparado. Mantener el export que usa `tests/helpers.ts` para REST. El arranque productivo inicia Apollo antes de montar su middleware, conserva la carga inicial y escucha en el puerto configurado. |
| `src/routes/admin.routes.ts` | Montar `/api/admin/imagenes` sobre el handler existente dentro del router protegido por sesión y rol `admin`. El montaje bajo `/api` conserva origen y CSRF. Mantener el acceso heredado mientras el panel REST lo usa. Coordinar la transición con 010. |

El registro de otros módulos requiere sus resolvers tipados y la extensión correspondiente del SDL en el punto de composición. Nicolás conserva la implementación de login, logout, revocación y roles. Federico conserva los servicios de pedidos y mesas. Matías integra los loaders y el cliente GraphQL. 002 habilita la integración con contratos concretos y esquemas de test aislados.

### Montaje HTTP

En [`src/app.ts`](../../src/app.ts) los parsers globales se montan antes de las rutas actuales. Montar el router definitivo en el siguiente orden.

1. Mantener Helmet y las cabeceras del TP4.
2. En `/graphql`, responder `405` a métodos distintos de POST. Validar el origen con la política existente y exigir `application/json`.
3. Leer el body con un parser propio antes de `express.json({ limit: '1mb' })` y de `express.urlencoded(...)`. El límite final de 100 KiB y el tratamiento de `entity.too.large` quedan en 032. Mantener los errores del parser en esta ruta.
4. Aplicar el rechazo de arreglos de 029 antes de Apollo. Montar Apollo con `csrfPrevention: true` y el contexto por petición. En `didResolveOperation`, inspeccionar las selecciones de raíz de una mutación por nombre real y seguir fragmentos válidos. Exigir token cuando la operación incluye algún campo distinto de `login`, incluso si ese campo es condicional. Emitir `FORBIDDEN` con HTTP `403` antes de ejecutar los resolvers.
5. Montar los parsers globales, los estáticos y los routers REST existentes. Conservar `GET /api/salud` y una subida REST con el tope propio de 512 KiB decodificados.

Aplicar `status400ForVariableCoercionErrors: true` de Apollo 4 para que fallas de coerción previas a la ejecución tengan HTTP `400`. Los resolvers de cada dominio validan los argumentos de sus mutaciones con Zod y emiten `BAD_USER_INPUT` por el helper común antes de acceder al servicio. La fixture de 002 prueba el patrón para que 009 y los demás módulos lo puedan reutilizar. Representar errores públicos con el sobre y la nulabilidad de 001. Las causas y metadatos internos quedan en el servidor. [Opciones del servidor](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/src/ApolloServer.ts) · [Manejo de errores de Apollo](https://www.apollographql.com/docs/apollo-server/data/errors)

### Build y datos de test

El [Dockerfile actual](../../Dockerfile) instala con `npm install` y omite el lockfile en la copia previa. En su ciclo, copiar `package.json` y `package-lock.json` juntos, usar `npm ci` con las dependencias de desarrollo que requiere el contenedor y conservar `tsconfig.json`, el SDL y los tipos generados bajo las rutas que usa `tsx`. Mantener el usuario `node`, healthcheck, permisos de PostgreSQL y datos persistentes. Probar build e inicio con un Compose descartable y registrar `npm ls @apollo/server graphql express` dentro de la app.

Vitest ejecutará los nuevos tests bajo `tests/graphql/`. Mantener las suites de `node:test` del TP4 y hacer que `npm test` ejecute unitarios, resolvers e integración HTTP sin Docker. Las pruebas de resolvers usan `executeOperation` con contexto controlado y las HTTP usan Supertest con la fábrica de app. Las pruebas SQL usan PostgreSQL local dedicado con `pg`, rol restringido y datos preparados para test, separado de la instancia activa. Integrar las pruebas nuevas de seguridad en `npm run test:seguridad` y sus controles en el checker junto a sus specs.

## Estrategia de pruebas

| CA | Prueba prevista y ubicación |
|---|---|
| CA-1 | `002 CA-1 · sirve GraphQL por POST y conserva salud y estáticos` en `tests/graphql/transporte.test.ts`. Probar método, tipo de contenido, JSON inválido, salud y archivos del sitio. |
| CA-2 | `029 CA-1 · rechaza arrays antes de Apollo`, `032 CA-1 · admite exactamente 100 KiB` y `032 CA-2 · rechaza un byte adicional antes de Apollo` en `tests/graphql/seguridad/`. Registrar la evidencia una vez por cada control. |
| CA-3 | `002 CA-3 · conserva la subida REST y sus guardias` en `tests/graphql/imagenes-rest.test.ts`. Acreditar aislamiento de límites con `032 CA-3`. |
| CA-4 | `002 CA-4 · reconoce sesión y exige CSRF según la operación` en `tests/graphql/csrf.test.ts`. Usar una cookie de prueba, un token del store existente y un esquema exclusivo de test para mutaciones. Probar cambio de origen, token, ausencia de efectos y cabecera de caché. |
| CA-5 | `002 CA-5 · exige lockfile y arranca en Compose`. Ejecutar build con lockfile válido y comparar contra una fixture descartable con lockfile ausente o incompatible. Confirmar el fallo en instalación, la salud y el resultado GraphQL en el build válido. |
| CA-6 | `002 CA-6 · compone el SDL y el contexto tipado` en `tests/graphql/contrato-base.test.ts`, más regeneración y `npm run typecheck`. Verificar que el SDL de test esté separado del ejecutable. |
| CA-7 | `002 CA-7 · conserva errores públicos y oculta internos` en `tests/graphql/errores.test.ts`. Comparar códigos y datos parciales para rechazo de Zod y fallo inesperado simulado. Comprobar que Zod rechaza la entrada antes de invocar el servicio. |

## Orden del bloque y revisión

1. **002**. Dejar el montaje y la consulta de infraestructura, Codegen, sesión y build. Durante su ciclo se conserva la configuración segura que ya ofrece Apollo. El parser específico parte del tope existente hasta que 032 fija la política final.
2. **025, 029, 031 y 032**. Incorporar cada control en su propio ciclo. Los tests de 029 y 032 acreditan CA-2 de 002 y los límites de subida.
3. **004**. Verificar `Producto.precio` con la función de dominio y un esquema de prueba.
4. **003**. Incorporar las consultas de catálogo y conectarlas a la proyección de precio.
5. **Integración del bloque**. Regenerar tipos, correr regresiones REST, las pruebas GraphQL y el checker, y acreditar los casos comunes en Compose descartable.

La PR documental puede revisar juntas las siete specs. Registrar el resultado por ID y respetar sus dependencias antes de implementar. Mantener `feature/bloque-homero-graphql` como rama única. Si la integración conserva los commits documentales y su punta es descendiente de la rama de trabajo, continuar en la misma rama después de una actualización fast-forward autorizada. Si se integra mediante squash y la rama diverge, incorporar la rama de integración con una fusión explícita aprobada antes de RED. Ese ajuste conserva el historial y evita repetir la documentación en el diff posterior.
