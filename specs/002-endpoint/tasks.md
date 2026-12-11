# Tareas 002 — Endpoint y transporte GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Infraestructura en PR #15](https://github.com/CivitasTFI/cafeteria-origen/pull/15) · [Cierre de CA-2 y correcciones en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 002](spec.md) · [Plan 002](plan.md)

## Formato y alcance

Las tareas empiezan después de la aprobación de 002. Registrar cada test por spec y CA. El commit RED evidencia el fallo por el comportamiento pendiente y el commit GREEN registra los mismos tests en verde. Mantener los ciclos de 029 y 032 separados aunque acrediten criterios transversales de 002. Aplicar las reglas de [AGENTS.md](../../AGENTS.md).

## Preparación y base compartida

- [x] T001 Registrar en la revisión conjunta el resultado individual de las siete specs. Confirmar la aprobación de 002, verificar la rama de trabajo y alinear los contratos de contexto, sesión y subida con 009 y 010.
- [x] T002 Preparar, con la autorización de implementación correspondiente, las dependencias y fixtures de Vitest, Supertest y Codegen. Conservar las suites TP4. Identificar el entorno PostgreSQL de test y el directorio de subidas descartables.

## Ciclo TDD por escenario

- [x] T003 [US1] **RED CA-1, CA-6**. Ejecutar `002 CA-1 · sirve GraphQL por POST y conserva salud y estáticos` y `002 CA-6 · compone el SDL y el contexto tipado` en `tests/graphql/transporte.test.ts` y `tests/graphql/contrato-base.test.ts`. Registrar qué comportamiento de montaje y composición falta.
- [x] T004 [US1] **GREEN CA-1, CA-6**. Montar la fábrica Express y el SDL inicial con `csrfToken`. Validar método, formato y JSON. Preparar el registro de resolvers y Codegen con el contexto tipado. Repetir las pruebas y verificar `npm run codegen` y `npm run typecheck`.
- [x] T005 [US2] **RED CA-4, CA-7**. Ejecutar `002 CA-4 · reconoce sesión y exige CSRF según la operación` y `002 CA-7 · conserva errores públicos y oculta internos` en `tests/graphql/csrf.test.ts` y `tests/graphql/errores.test.ts`. Comprobar la política antes de resolver, datos parciales y códigos públicos.
- [x] T006 [US2] **GREEN CA-4, CA-7**. Adaptar contexto, origen y token utilizando sesión y CSRF existentes. Integrar el formateador común y repetir los mismos casos.
- [x] T007 [US1] **RED CA-3**. Ejecutar `002 CA-3 · conserva la subida REST y sus guardias` en `tests/graphql/imagenes-rest.test.ts`. Cubrir la ruta final, sesión, origen, CSRF, formatos y URL.
- [x] T008 [US1] **GREEN CA-3**. Montar la ruta final con el mismo handler y protecciones, mantener el uso por el panel REST durante la transición y repetir el test. Acreditar el aislamiento de tamaños en 032.
- [x] T009 [US3] **RED CA-5**. Ejecutar `002 CA-5 · exige lockfile y arranca en Compose` en un checkout descartable. Observar el incumplimiento del contrato del lockfile en el build actual.
- [x] T010 [US3] **GREEN CA-5**. Copiar el lockfile antes de `npm ci` y conservar los archivos de arranque. Repetir la prueba de instalación y verificar `docker compose build app`, `docker compose up -d`, `docker compose ps`, salud, GraphQL y las versiones instaladas.
- [x] T011 [US1] **RED CA-2**. Vincular los casos de 029 en `471f59d` y los de frontera y precedencia de 032 en `b14d357`. Cada prueba se ejecutó antes del cambio de su spec.
- [x] T012 [US1] **GREEN CA-2**. Repetir juntas las pruebas de 029 y 032 sobre el montaje que incluye `61d2c14` y `b89e889`. Confirmar los estados HTTP, los códigos y la precedencia.
- [x] T013 Aplicar **REFACTOR** si está justificado, repetir las pruebas del ciclo y registrar la fase por separado.

## Dependencias y verificación final

- [x] T014 Verificar el montaje completo con `npm run codegen`, `npm run typecheck`, `npm test`, `npm run test:seguridad` y `npm run check:security`. Registrar los resultados de Docker y la evidencia de los CA. Documentar las regresiones REST y la coordinación de las rutas que quedan para el corte final.

## Trazabilidad de criterios en Git

| Criterios | Pruebas | RED → GREEN |
|---|---|---|
| CA-1 y CA-6 | [Transporte](../../tests/graphql/transporte.test.ts) · [Contrato y Codegen](../../tests/graphql/contrato-base.test.ts) | `76142e7` → `928d14e` |
| CA-2 | [Batching](../../tests/graphql/seguridad/batching.test.ts) · [Tamaño del cuerpo](../../tests/graphql/seguridad/tamano-body.test.ts) | `471f59d` → `61d2c14` · `b14d357` → `b89e889` |
| CA-3 | [Subida REST](../../tests/graphql/imagenes-rest.test.ts) | `7411f10` → `40528af` |
| CA-4 y CA-7 | [Sesión y CSRF](../../tests/graphql/csrf.test.ts) · [Errores](../../tests/graphql/errores.test.ts) | `8cd8635` → `335739d` |
| CA-5 | [Build y arranque con Compose](../../tests/compose/endpoint.test.ts) | `d8517e1` → `6ba614b` |

## Evidencia de ejecución

- **Línea de base TP4 en `5d56798`**. Con Node 22.23.4, PostgreSQL 16.16 en loopback, el rol restringido `origen_app` y subidas temporales, pasaron `npm test` (28), `npm run test:seguridad` (29), `npm run check:security` (37/37) y `npm run typecheck`.
- **RED CA-1 y CA-6**. `npm run test:graphql -- tests/graphql/transporte.test.ts tests/graphql/contrato-base.test.ts` devolvió 1 (12 fallaron, 1 pasó). REST respondió 404 a las solicitudes GraphQL y el JSON inválido devolvió 400 con el sobre REST. Faltaban el SDL y la fábrica con composición. Salud y estáticos pasaron.
- **GREEN CA-1 y CA-6**. El mismo comando pasó 13/13. Pasaron `npm run codegen` con salida reproducible, `npm run typecheck`, `npm test` (13 GraphQL y 28 REST), `npm run test:seguridad` (29) y `npm run check:security` (37/37).
- **RED CA-4 y CA-7**. `npm run test:graphql -- tests/graphql/csrf.test.ts tests/graphql/errores.test.ts` devolvió 1 (8 fallaron, 4 pasaron). El origen rechazado y las escrituras sin token válido obtuvieron 200. El rechazo de Zod devolvió `INTERNAL_SERVER_ERROR` y las excepciones de prueba devolvieron detalles privados. Pasaron la lectura de sesión, la emisión del token compartido, el login aislado y la coerción de variables.
- **GREEN CA-4 y CA-7**. El mismo comando pasó 12/12. Pasaron `npm run typecheck`, `npm test` (25 GraphQL y 28 REST), `npm run test:seguridad` (12 GraphQL y 29 REST) y `npm run check:security` (37/37).
- **RED CA-3**. `npm run test:graphql -- tests/graphql/imagenes-rest.test.ts` devolvió 1 (5 fallaron, 3 pasaron). La ruta final devolvió 404 antes de alcanzar el handler. La ruta heredada guardó y sirvió el PNG de 512 KiB. Los guardias de permisos, origen y CSRF ya rechazaban las solicitudes correspondientes.
- **GREEN CA-3**. El mismo comando pasó 8/8. Ambas rutas guardaron y sirvieron el PNG de 512 KiB con un JSON mayor a 100 KiB. Un byte adicional obtuvo 413 y los casos inválidos no escribieron archivos. Pasaron `npm run typecheck`, `npm test`, `npm run test:seguridad` y `npm run check:security`. [Comprobación conjunta con el límite de GraphQL](../032-tamano-body/tasks.md#evidencia-de-ejecución).
- **RED CA-5**. `npm run test:compose` devolvió 1 (2 fallaron, 1 pasó). `docker compose build app` terminó con código 0 en las copias con lockfile ausente e incompatible. El control con lockfile válido inició app y PostgreSQL saludables y verificó salud, `csrfToken` y las tres versiones fijadas en el contenedor.
- **GREEN CA-5**. El mismo comando pasó 3/3. El build sin lockfile falló en `COPY` y `npm ci` rechazó el lockfile que omitía GraphQL. Con el lockfile válido, `docker compose up -d --wait` y `docker compose ps` mostraron app y PostgreSQL saludables. Salud y `csrfToken` obtuvieron 200. Las versiones instaladas en el contenedor fueron Apollo 4.13.0, GraphQL 16.14.2 y Express 4.22.3. En el host, `npm ci` conservó el lockfile y pasaron Codegen y TypeScript.
- **REFACTOR y cierre de 002**. Las fixtures llaman directamente a la fábrica y al validador implementados. Pasaron `npm run codegen`, `npm run typecheck`, `npm test` (33 GraphQL y 28 REST), `npm run test:seguridad` (20 GraphQL y 29 REST), `npm run check:security` (37/37), `npm run test:compose` (3/3) y `git diff --check`. La salida de Codegen y el lockfile coincidieron con los registrados en Git.
- **Cierre de CA-2**. La ejecución conjunta de las pruebas de 029, 032 e imágenes pasó 29 de 29. Un objeto UTF-8 de 102 400 bytes llega al resolver una vez. Un arreglo de ese tamaño recibe `400 BAD_USER_INPUT` de V29. Con 102 401 bytes, ambas formas reciben `413 BAD_USER_INPUT` de V32. Todas las solicitudes rechazadas registran cero llamadas a Apollo, contexto y resolvers. [Evidencia de V29](../029-batching/tasks.md#evidencia-de-ejecución) · [Evidencia de V32](../032-tamano-body/tasks.md#evidencia-de-ejecución).

## Verificación posterior a la auditoría

| Corrección | RED observado | GREEN y regresiones |
|---|---|---|
| M-01 · CA-4 · Lectura de cookies | `37d4d0c`. Cuatro fallos y 20 aprobadas al ejecutar `npm run test:graphql -- tests/graphql/csrf.test.ts tests/graphql/catalogo-postgres.test.ts` con PostgreSQL. GraphQL y REST devolvían `500` por una cookie ilegible. | `57fc0ec`. La cookie ajena se descarta y la sesión válida se reconoce. Una cookie de sesión ilegible, incluso como última aparición del nombre, deja al visitante anónimo. Pasaron 35 casos de CSRF, catálogo PostgreSQL, contrato e imágenes, 28 REST y la batería de seguridad. |
| M-02 · CA-4 · Contexto CSRF | `8982fbe`. Dos fallos y 12 aprobadas en `npm run test:graphql -- tests/graphql/csrf.test.ts tests/graphql/csrf-caducidad.test.ts`. Una petición con dos selecciones produjo dos tokens y dos cookies. El reloj de la prueba mostró que un contexto abandonado permanecía vencido en el store. | `a21bd06`. Se reutiliza un token dentro de la petición. El siguiente cliente anónimo recibe su propio contexto. Un barrido retira los tokens caducados y conserva los vigentes. Pasaron 64 casos de CSRF, imágenes y seguridad GraphQL, 6 de autenticación y 29 de seguridad REST. |
| M-03 · CA-6 · Tipos y composición | Ampliación de cobertura de comportamiento existente en `43a2c94`. | `contrato-base.test.ts` genera los tipos con la configuración real en un directorio temporal, compara el contenido y verifica que `Producto.precio` se registre una sola vez. Dos ejecuciones de `npm run codegen` dieron la misma huella SHA-256 y coincidieron con el archivo versionado. Pasó `npm run typecheck`. |

| Verificación integral | Resultado |
|---|---|
| `npm run test:graphql` con `ORIGEN_CATALOGO_TEST_PORT` y `ORIGEN_CATALOGO_TEST_PASSWORD` | 145 aprobadas, incluidas las 13 de PostgreSQL. Se usó PostgreSQL 16.16 descartable en loopback con `origen_app`. |
| `npm test` | 132 GraphQL y 28 REST aprobadas. Las 13 GraphQL con PostgreSQL se ejecutaron en el comando dedicado. |
| `npm run test:seguridad` | 69 GraphQL y 29 REST aprobadas. |
| `npm run test:graphql -- tests/graphql/seguridad tests/graphql/errores.test.ts tests/graphql/catalogo.test.ts tests/graphql/precio.test.ts` con `NODE_ENV=production` | 95 aprobadas. |
| `npm run check:security`, `npm run codegen`, `npm run typecheck` y `git diff --check` | 45 controles críticos aprobados, generación reproducible y comprobaciones de tipos y diff aprobadas. |
| `npm run test:compose` | 3 de 3 con Compose 5.1.3. Lockfile ausente e incompatible rechazados. App y base saludables en el arranque válido. |

La sonda HTTP local del perfil efectivo registró `HttpOnly` y `SameSite=Lax` en las cookies de sesión y contexto, con `Secure` en producción. También volvió a comprobar CA-2. [Sonda HTTP](../../SEGURIDAD-GRAPHQL.md#comprobación-http-posterior-a-la-auditoría)

## Auditoría integral del TP Final

- **AUD-01 · CA-6 · Regresión de tipado.** El commit `e429caa` activó la resolución Node16. La suite de ejecución seguía en verde y `npm run typecheck` devolvía 2 por imports dinámicos incompatibles. La prueba de contrato también verifica que una consulta SQL sin proyección explícita exponga valores `unknown`.
- **RED** en `9ab956c`. `npm run test:graphql -- tests/graphql/contrato-base.test.ts -t "el proyecto completo conserva el contrato de tipos estricto"` devolvió 1. El test observó `TS2834` y `TS2835` del compilador.
- **GREEN** en `5e94d42`. La resolución Node16 se conserva. Se corrigieron los imports de las fixtures, se reincorporó `codegen.ts` al alcance de TypeScript y las filas sin proyección pasaron de `any` a valores `unknown`. Pasaron `npm run typecheck` y 36 casos de contrato, catálogo PostgreSQL, imágenes y perfiles.
- Después de las dos correcciones locales, Codegen reprodujo los tipos versionados. En PostgreSQL 16.16 descartable, `npm test` pasó 149 pruebas GraphQL y 28 REST, incluidas 16 pruebas GraphQL con SQL real. `npm run check:security` pasó 45/45 controles críticos y `npm run test:compose` pasó 3/3.

## Pendientes de coordinación y entrega

- El panel REST usa `/api/admin/subir-archivo` durante la transición. El retiro del alias se coordina con 010 y la migración del panel.
- Las exportaciones de sesiones corresponden a la entrega final. [Checklist de entregables](../../docs/ENTREGABLES.md#obligatorio-para-la-modalidad-con-agentes-elegida-por-el-equipo)
