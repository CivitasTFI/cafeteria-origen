# Uso de IA — Cafetería Origen

**Estado** — APROBADO.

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

- **Fecha**: 2026-12-06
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

- **Fecha**: 2026-12-18.
- **Integrante responsable**: Matías Oviedo.
- **Agente utilizado**: Cursor (Grok Build).
- **Funcionalidad o vulnerabilidad**: V28 — consultas costosas (`028-complejidad`): presupuesto de costo antes de resolvers, fila CA-10 de 001.
- **Qué se solicitó al agente**: Redactar `spec.md`, `plan.md` y `tasks.md` de 028 (solo presupuesto de costo; paginación en 003/007/010); fijar `COSTO_MAXIMO = 10_000` según P-06; disciplina TDD con un RED y un GREEN; luego implementar la regla en `validationRules`, el estimador y los tests sin interferir con V027 (profundidad en otra rama).
- **Qué produjo**: Documentación aprobada y commits `spec` en `001` y `028`; regla `crearReglaPresupuestoCosto` en `src/graphql/seguridad/costo.ts`, compositor `reglas.ts`, montaje en `index.ts`, controles V28-01/V28-02, `tests/graphql/seguridad/complejidad.test.ts` (CA-1, CA-2, contrato del estimador) y §28 en [SEGURIDAD-GRAPHQL.md](SEGURIDAD-GRAPHQL.md). V028 standalone: sin `profundidad.test.ts` ni plugin de 027 en esta entrega.
- **Qué error, deficiencia o riesgo se detectó**: En RED, operaciones costosas ejecutaban resolvers (sin `TOO_MANY_REQUESTS`). En el primer GREEN, Apollo expuso `GRAPHQL_VALIDATION_FAILED` en lugar del código público; el estimador llamaba `getArgumentValues` sin variables de petición en la fase de validación y rompía con HTTP 500 las suites V25/V29/V31/V32. Riesgo de coordinación: 027 usa plugin en `didResolveOperation` y 028 usa `validationRules`; hay que no pisar `index.ts` al integrar ambas ramas.
- **Cómo se detectó**: `npm run test:graphql -- tests/graphql/seguridad/complejidad.test.ts` (RED: fallos CA-1 y contrato; GREEN: 3/3). Regresión con `npm run test:graphql -- tests/graphql/seguridad` (62/62 tras el ajuste del estimador). `npm run check:security` para V28-01/V28-02.
- **Cómo se corrigió**: `ErrorPublicoGraphQL` con `TOO_MANY_REQUESTS` en la regla; `formatearError` preserva ese código sin `path`; coerción segura de argumentos y tope conservador cuando falta `$limit` en validación (Apollo valida antes de inyectar variables). El integrante fijó el entero **10_000** y la secuencia de commits en `tasks.md`. CA-1 documenta HTTP **400** en rechazo de validación, coherente con V31.
- **Referencias a tests, commits, PR o sesiones**: Spec `542d31b`, `21499ec`; TDD RED `a8effb8`, GREEN `7a0cadd`, docs `45a27bd`. [Evidencia de 028](specs/028-complejidad/tasks.md#evidencia-de-ejecución) · [Sesión SDD](docs/sesiones/2026-12-18-sdd-om.jsonl) · [Sesión TDD](docs/sesiones/2026-12-18-tdd-om.jsonl).

## Entrada 4 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. V25, política de introspección y página interactiva de Apollo.
- **Qué se solicitó al agente**. Implementar los tres criterios de 025 mediante TDD y verificar la regresión de 002.
- **Qué produjo**. Pruebas de validación y transporte, configuración de Apollo por perfil y controles de V25 en el checker y la batería de seguridad.
- **Qué error, deficiencia o riesgo se detectó**. La configuración implícita de Apollo dependía del entorno global. El perfil de producción en la prueba devolvió metadatos bajo `NODE_ENV=test`. Apollo también generó la página interactiva en ambos perfiles.
- **Cómo se detectó**. `npm run test:graphql -- tests/graphql/seguridad/introspeccion.test.ts` observó cinco fallos con `NODE_ENV=test` y tres con `NODE_ENV=production` antes de la corrección.
- **Cómo se corrigió**. La fábrica configura introspección a partir de `nodeEnv` y registra el plugin que deshabilita la página interactiva. Los nueve casos pasaron en ambos entornos globales.
- **Referencias a tests, commits, PR o sesiones**. RED `8edab02`, GREEN `da11774` y [evidencia de V25](specs/025-introspeccion/tasks.md#evidencia-de-ejecución).

## Entrada 5 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. V29, rechazo temprano de batching HTTP.
- **Qué se solicitó al agente**. Cubrir los tres criterios de 029 con TDD, conservar las regresiones de 002 y V25 y documentar el avance de 002 CA-2.
- **Qué produjo**. Pruebas de transporte con Supertest, el guardia de forma raíz y los controles de V29 en el checker y la batería de seguridad.
- **Qué error, deficiencia o riesgo se detectó**. En el primer RED, Vitest imprimió la cookie y el token CSRF efímeros de la fixture al detallar las llamadas a Apollo.
- **Cómo se detectó**. El diagnóstico del espía incluyó las cabeceras de las peticiones de prueba.
- **Cómo se corrigió**. Las aserciones comparan conteos de invocación. Al repetir RED se observaron los mismos seis fallos y ocho casos aprobados con diagnósticos de conteo. Se registró la prueba con ese ajuste.
- **Referencias a tests, commits, PR o sesiones**. RED `471f59d`, GREEN `61d2c14` y [evidencia de V29](specs/029-batching/tasks.md#evidencia-de-ejecución).

## Entrada 6 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. V31, presentación de errores de GraphQL según el perfil.
- **Qué se solicitó al agente**. Ocultar sugerencias y datos de coerción en producción mediante TDD, conservando el diagnóstico local y los errores públicos de 002.
- **Qué produjo**. Pruebas con un esquema descartable, una política de mensajes por código en el formateador y controles de V31 en la batería de seguridad.
- **Qué error, deficiencia o riesgo se detectó**. En el primer intento de GREEN, restringir la lectura de `originalError` a instancias de `GraphQLError` hizo que el formateador devolviera `INTERNAL_SERVER_ERROR` para rechazos del guardia CSRF.
- **Cómo se detectó**. El nuevo test de producción y tres pruebas de 002 recibieron HTTP `403` y fallaron al comparar `extensions.code` con `FORBIDDEN`.
- **Cómo se corrigió**. Se recuperó la comprobación de `originalError` de 002 para los errores de guardia y se usó `unwrapResolverError` para los de resolvers. Las pruebas específicas pasaron 12 de 12 y la suite GraphQL pasó 68 de 68.
- **Referencias a tests, commits, PR o sesiones**. RED `e4c1d17`, GREEN `a8a4347` y [evidencia de V31](specs/031-sugerencias/tasks.md#evidencia-de-ejecución).

## Entrada 7 — Vulnerabilidad GraphQL (25–32)

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. V32, límite del cuerpo HTTP y cierre de 002 CA-2.
- **Qué se solicitó al agente**. Fijar la frontera de 100 KiB mediante TDD, verificar la precedencia con V29 y preservar las dos rutas REST de imágenes.
- **Qué produjo**. Pruebas de frontera y orden con Supertest, el ajuste del parser específico y los controles para `test:seguridad` y el checker.
- **Qué error, deficiencia o riesgo se detectó**. El tope anterior de 1 MiB seguía activo para GraphQL. La fixture de 102 401 bytes mide 102 400 unidades de cadena, por lo que medir la longitud del texto incumpliría la frontera.
- **Cómo se detectó**. La prueba midió el JSON serializado con `Buffer.byteLength`. En RED, el objeto excedido llegó al resolver con y sin `Content-Length` y el arreglo excedido recibió `400` de batching.
- **Cómo se corrigió**. Se configuró el límite numérico sólo en el parser de GraphQL y se reutilizó el sobre HTTP para `entity.too.large`. La prueba conjunta de 029, 032 e imágenes pasó 29 de 29.
- **Referencias a tests, commits, PR o sesiones**. RED `b14d357`, GREEN `b89e889` y [evidencia de V32](specs/032-tamano-body/tasks.md#evidencia-de-ejecución).

## Entrada 8 — Precio de dominio

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. 004, proyección GraphQL del precio de dominio.
- **Qué se solicitó al agente**. Verificar y validar el precio en pesos enteros con TDD, reutilizar `calcularPrecio()` y respetar la integración de catálogo asignada a 003.
- **Qué produjo**. Pruebas con el SDL de test, un validador de `ProductoConPrecio` y un resolver tipado compuesto por la fábrica de 002.
- **Qué error, deficiencia o riesgo se detectó**. La resolución por defecto publicaba importes de filas inválidas cuando el cálculo daba un entero. Por ejemplo, un dato de precio ausente terminaba tratándose como cero al calcular.
- **Cómo se detectó**. El RED de `tests/graphql/precio.test.ts` mostró diez fallos de validación y propagación del error, con el cálculo REST de productos y pedidos como regresión.
- **Cómo se corrigió**. Se validaron los componentes persistidos y el resultado de `calcularPrecio()` al proyectar el campo. Se mantuvo el cálculo del servicio y la prueba HTTP con una fila real de PostgreSQL confirmó el mismo precio en la lista y el detalle de test.
- **Referencias a tests, commits, PR o sesiones**. RED `71d707e`, GREEN `322f03b` y [evidencia de F3](specs/004-precio/tasks.md#evidencia-de-ejecución).

## Entrada 9 — Catálogo público e integración de precio

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. 003, catálogo público, e integración de 004 CA-4.
- **Qué se solicitó al agente**. Implementar catálogo y detalle en dos ciclos TDD, verificar precio en el SDL público con PostgreSQL y repetir las regresiones del bloque.
- **Qué produjo**. Tres consultas públicas tipadas, pruebas sobre el SDL ejecutable y cuatro pruebas HTTP con PostgreSQL descartable.
- **Qué error, deficiencia o riesgo se detectó**. Lista y total podían repetir la consulta para el mismo filtro. Paginar antes de aplicar `precioMax` podía devolver un total incoherente. La primera validación de F3 todavía dependía del esquema de prueba.
- **Cómo se detectó**. El primer ciclo verificó la selección y el conteo juntos con un contador de SQL. El segundo RED hizo visible la ausencia de `producto` en el SDL público al ejecutar lista y detalle por HTTP.
- **Cómo se corrigió**. Lista y total comparten la selección por filtro dentro de una petición. El servicio compara el precio validado antes de contar y paginar. Con los importes `NUMERIC` de PostgreSQL, ambas consultas devolvieron `7360`. Una fila con un precio inválido produjo el error interno genérico y la nulabilidad prevista.
- **Referencias a tests, commits, PR o sesiones**. RED `c0cd1de` y `52ffc53`, GREEN `f69a1ec` y `4e1dc15`. [Evidencia de 003](specs/003-catalogo/tasks.md#evidencia-de-ejecución) · [Integración de 004](specs/004-precio/tasks.md#integración-con-el-catálogo-público).

## Entrada 10 — Correcciones posteriores a la auditoría

- **Fecha**. 2026-12-04.
- **Integrante responsable**. Homero.
- **Agente utilizado**. Codex.
- **Funcionalidad o vulnerabilidad**. Precio, representabilidad del catálogo, contexto de sesión y CSRF, y mensajes públicos de selección de operación.
- **Qué se solicitó al agente**. Reproducir los defectos con TDD, corregirlos y acreditar el orden real y la salida de Codegen manteniendo la rama local.
- **Qué produjo**. Cinco ciclos RED/GREEN, pruebas sobre PostgreSQL descartable y una sonda HTTP de ambos perfiles con el SDL público.
- **Qué error, deficiencia o riesgo se detectó**. El checker interpretó `RegExp.exec` del analizador decimal como una llamada a un comando. La primera prueba de reproducibilidad excedió su tiempo al cargar Codegen dentro de Vitest. El intento con `tsx` en el subproceso falló al consultar los datos de usuario del entorno Windows.
- **Cómo se detectó**. `npm run check:security` señaló `CMD-01` en `src/catalogo.ts`. `contrato-base.test.ts` registró primero el vencimiento y luego `uv_os_get_passwd` en el cargador de `tsx`. Estos incidentes quedaron fuera de la evidencia RED funcional.
- **Cómo se corrigió**. Se empleó `String.match` con la misma expresión y el checker volvió a 45/45. La prueba de Codegen ejecuta Node 22 sobre la configuración vigente y genera el archivo en un directorio temporal. La comprobación de perfiles registra estados y atributos de cookies sin guardar sus valores.
- **Referencias a tests, commits, PR o sesiones**. Cobertura `43a2c94`, refactor `dbdcd30`. [Precio](specs/004-precio/tasks.md#verificación-posterior-a-la-auditoría) · [Resultados integrales](specs/002-endpoint/tasks.md#verificación-posterior-a-la-auditoría) · [Sonda HTTP](SEGURIDAD-GRAPHQL.md#comprobación-http-posterior-a-la-auditoría).
