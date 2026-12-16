# Tareas 032 — Límite del body de GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 032](spec.md) · [Plan 032](plan.md)

## Preparación y base compartida

- [x] T001 Confirmar la aprobación de 032 en la PR #13, registrada en `5d56798`. Reutilizar la fábrica de 002 y compartir su fixture PNG con las pruebas de V32.

## Ciclo TDD por escenario

- [x] T002 [US1] **RED CA-1, CA-2**. Registrar en `b14d357` la frontera UTF-8, el exceso con y sin `Content-Length` y la precedencia con 029. [Pruebas de V32](../../tests/graphql/seguridad/tamano-body.test.ts).
- [x] T003 [US2] **RED CA-3**. Verificar previamente las dos rutas de imágenes con el PNG compartido. Ambos casos ya pasan y quedan como regresión del montaje.
- [x] T004 [US1] **GREEN CA-1, CA-2**. Fijar 102 400 bytes en el parser propio de GraphQL y mapear `entity.too.large` al sobre de 002. La implementación en `b89e889` completa el caso común de 002 CA-2 con 029.
- [x] T005 [US2] **GREEN CA-3**. Repetir la aceptación de 512 KiB y el rechazo de un byte adicional en ambas rutas REST con el límite de GraphQL activo. Repetir los ocho casos de imágenes de 002.
- [x] T006 Evaluar **REFACTOR**. El parser y el formateador existentes resuelven el control con el límite numérico y un caso de error por tipo.

## Dependencias y verificación final

- [x] T007 Integrar las pruebas en `test:seguridad` y los controles `V32-01` y `V32-02` en el checker. Repetir 029, 032 y la subida REST juntos y cerrar [002 CA-2](../002-endpoint/tasks.md#evidencia-de-ejecución).

## Evidencia de ejecución

| Criterio y prueba | RED `b14d357` | GREEN `b89e889` |
|---|---|---|
| CA-1 · Objeto UTF-8 de 102 400 bytes | Devolvió `200` con los datos esperados y una ejecución. | Devolvió `200` con una llamada a Apollo, una al contexto y una al resolver. |
| CA-2 · Objeto de 102 401 bytes con y sin `Content-Length` | Ambos devolvieron `200`. Apollo, contexto y resolver registraron una llamada por petición. | Ambos devuelven `413 BAD_USER_INPUT` y «El cuerpo de la solicitud supera 100 KiB». El sobre contiene sólo el error público. Los tres contadores quedan en cero. |
| CA-2 · Precedencia con arreglos de 102 400 y 102 401 bytes | Ambos devolvieron `400 BAD_USER_INPUT` de V29 con cero invocaciones a Apollo, contexto y resolver. Falló la precedencia para el arreglo mayor. | El arreglo de 102 400 bytes devuelve `400` de batching y el de 102 401 bytes devuelve `413` de tamaño. Ambos conservan `BAD_USER_INPUT` y cero invocaciones. |
| CA-3 · `/api/admin/imagenes` y `/api/admin/subir-archivo` | Pasaron los dos casos REST. | Cada ruta devuelve la URL y guarda el PNG de 512 KiB con un JSON superior a 100 KiB. El PNG de 512 KiB más un byte obtiene `413` con el error REST y el listado de archivos se conserva. |

- `npm run test:graphql -- tests/graphql/seguridad/tamano-body.test.ts` devolvió 1 en RED con 3 fallos y 4 casos aprobados. En GREEN devolvió 0 con 7 de 7 casos aprobados. `npm run test:graphql -- tests/graphql/imagenes-rest.test.ts` pasó 8 de 8 en RED.
- `npm run test:graphql -- tests/graphql/seguridad/batching.test.ts tests/graphql/seguridad/tamano-body.test.ts tests/graphql/imagenes-rest.test.ts` pasó 29 de 29 en GREEN. La selección de transporte, contrato base, CSRF, errores e imágenes de 002 pasó 33 de 33.
- `npm run test:graphql` pasó 75 de 75. Con `NODE_ENV=production`, `npm run test:graphql -- tests/graphql/seguridad` pasó 42 de 42 entre V25, V29, V31 y V32.
- `npm test` pasó 75 GraphQL y 28 REST. `npm run test:seguridad` pasó 62 GraphQL y 29 REST. Las suites REST usaron PostgreSQL 16.16 descartable en loopback, el rol restringido `origen_app` y subidas temporales.
- `npm run check:security` pasó 45 de 45 controles críticos, incluidos `V32-01` y `V32-02`. También pasaron `npm run typecheck` y `git diff --check`.

## Verificación posterior a la auditoría

La batería volvió a verificar los tres CA, incluido el exceso sin `Content-Length`, la precedencia sobre batching y el tope de 512 KiB en ambas rutas REST. Una sonda HTTP del SDL público en desarrollo y producción observó `200` con 102 400 bytes y `413 BAD_USER_INPUT` al superar ese límite en un byte. [Resultados integrales](../002-endpoint/tasks.md#verificación-posterior-a-la-auditoría) · [Sonda HTTP](../../SEGURIDAD-GRAPHQL.md#comprobación-http-posterior-a-la-auditoría).
