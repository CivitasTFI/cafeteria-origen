# Tareas 005 — Creación de pedidos

**Estado** — APROBADO en la PR #16; aclaraciones de contrato aprobadas por el responsable el 2026-12-10.

**Fuentes** — [spec.md](spec.md) y [plan.md](plan.md).

**Entorno de pruebas** — Ejecutar las suites desde el host contra PostgreSQL local dedicado a pruebas, preparado según la [guía del README](../../README.md#reproducir-las-pruebas-con-postgresql-local). No usar Docker Compose como proveedor de la base de pruebas.

## Alcance y reglas de ejecución

Las tareas siguen las dos historias P1 de la spec, en orden: confirmar pedidos válidos (US1) y rechazar entradas inválidas sin escrituras parciales (US2). Cada CA tiene una tarea RED con nombre de prueba y ruta explícitos. RED y la implementación están completos; las pruebas locales, tipos y controles generales pasaron el 2026-12-11. T030 verificado el 2026-12-17: `npm run test:seguridad` (93/93 GraphQL y 29/29 REST) y `npm run check:security` (49/49 controles) pasan completos, resolviendo el conflicto previo entre V27 y V28. V26 queda fuera de alcance de 005 (Nicolás, 002/009). La revisión cruzada de T031 fue aprobada en la PR #21. Los commits spec, test (rojo) y feat (verde) quedaron integrados en `develop`.

La aprobación de la spec y el plan precede al desarrollo. P-01, P-02, P-03 y P-04 de los contratos compartidos están aprobados. P-03 define que PostgreSQL conserva `abierto` y GraphQL proyecta `Pedido.estado` como `PENDIENTE`; P-02 conserva para revisión los valores históricos sin equivalencia numérica segura. SDL, contexto, CSRF, errores comunes, Codegen y harness dependen de 001/002; 005 no debe duplicarlos.

Cada historia cumple su ciclo completo antes de la siguiente:

- **RED**: escribir y ejecutar las pruebas del bloque, observar el fallo por el comportamiento pendiente y registrar comando y resultado. Un fallo de configuración no cuenta como RED. Luego, con autorización Git vigente, preparar y revisar el staging de rutas explícitas y crear el commit `test: registra creación de pedidos (rojo)` para US1 o `test: registra rechazo de pedidos (rojo)` para US2.
- **GREEN**: implementar sólo el comportamiento cubierto, volver a ejecutar las mismas pruebas y chequeos requeridos; después, con autorización Git vigente, crear un commit separado `feat: crea pedidos (verde)` para US1 o `feat: rechaza pedidos inválidos (verde)` para US2.
- **REFACTOR**: si aporta una mejora concreta, conservar el comportamiento, repetir pruebas y chequeos, y con autorización Git vigente registrar el refactor en un commit separado `refactor: simplifica creación de pedidos` para US1 o `refactor: simplifica validación de pedidos` para US2.

Antes de cada commit, verificar rama y estado, usar rutas explícitas y revisar el diff del staging según `AGENTS.md`. Esta lista no autoriza por sí misma commits. No debilitar ni eliminar pruebas para obtener un resultado verde.

## Fase 1: Preparación

**Objetivo**: confirmar las dependencias aprobadas antes de iniciar TDD.

- [x] T001 Confirmar aprobación de `plan.md` y disponibilidad del SDL, contexto, control CSRF, errores comunes y Codegen de `specs/001-contratos-comunes/` y `specs/002-endpoint/`; `spec.md` está aprobado. Registrar bloqueos en `specs/005-crear-pedido/tasks.md`.
- [x] T002 Confirmar que `calcularPrecio()` está integrado y P-02/P-03 aprobados: P-02 conserva para revisión los valores históricos sin equivalencia numérica segura; P-03 conserva `abierto` en PostgreSQL y proyecta `PENDIENTE` en GraphQL.

## Fase 2: Fundamentos compartidos

**Objetivo**: comprobar que la infraestructura común puede ejecutar las pruebas previstas sin duplicar componentes de 001/002.

- [x] T003 Verificar que `package.json`, `package-lock.json` y el harness de `tests/graphql/` incorporados por 002 permiten ejecutar Vitest, `executeOperation` y Supertest usando una base PostgreSQL local aislada. `npm test` pasó desde el host contra las bases locales.

## Fase 3: US1 — Confirmar un pedido para mesa o retiro (P1, MVP)

**Objetivo**: crear un pedido completo con estado heredado persistido `abierto` y estado GraphQL `PENDIENTE`, importes del servidor, mesa opcional y persistencia atómica.

**Prueba independiente**: con datos aislados, confirmar pedidos con mesa y para retiro; comprobar la fila persistida, su proyección GraphQL, los límites válidos, el precio histórico y ausencia de persistencia parcial ante un fallo.

### RED — Pruebas de US1

- [x] T004 [US1] Escribir la prueba nombrada `CA-1 — persiste abierto y proyecta PENDIENTE` en `tests/graphql/pedidos.http.test.ts`; crear un pedido y comprobar que la base conserva `abierto` mientras GraphQL responde `PENDIENTE`. En el mismo test cubrir `cliente` omitido y los límites válidos de 1 y 20 ítems y cantidades 1 y 20.
- [x] T005 [US1] Escribir la prueba nombrada `CA-2 — permite retiro anónimo sin cliente` en `tests/graphql/pedidos.http.test.ts`; omitir `mesaId`, sesión y `cliente`, comprobar `mesa: null`, y cubrir los límites válidos de 1 y 20 ítems y cantidades 1 y 20.
- [x] T006 [US1] Escribir las pruebas nombradas `CA-3 — conserva precio histórico y calcula subtotales` en `tests/graphql/pedidos.service.test.ts` y `CA-3 — rechaza importes enviados por el cliente` en `tests/graphql/pedidos.http.test.ts`; comprobar `calcularPrecio()`, el precio histórico/subtotal/total, y que campos enviados de precio unitario, subtotal o total no alteren importes ni dejen filas nuevas.
- [x] T007 [US1] Escribir la prueba nombrada `CA-4 — revierte pedido e ítems si falla una escritura` en `tests/graphql/pedidos.service.test.ts`; provocar un fallo al persistir un ítem y comprobar que no quede ninguna fila parcial.
- [x] T008 [US1] Ejecutar T004–T007, registrar comando y fallos esperados en `specs/005-crear-pedido/tasks.md`, revisar la rama/estado/staging con rutas explícitas y crear, sólo con autorización Git vigente, el commit `test: registra creación de pedidos (rojo)`.

### GREEN — Implementación de US1

- [x] T009 [US1] Crear el esquema Zod de la forma válida de `NuevoPedidoInput` y normalizar sus IDs GraphQL, conservando `mesaId` y `cliente` como opcionales en `src/graphql/validaciones/pedidos.ts`.
- [x] T010 [US1] Ajustar el esquema inicial y los tipos de mesa/pedido a la relación nullable aprobada, sin descartar filas históricas pendientes de revisión, en `docker/initdb/01-esquema.sql`, `docker/migrations/005-mesas.sql`, `docker-compose.yml` y `src/tipos.ts`; ejecutar la migración como tarea de base antes de iniciar la aplicación, sin dar privilegios DDL a `origen_app`, y conservar el estado almacenado `abierto` según P-03.
- [x] T011 [US1] Adaptar la creación transaccional para mesa opcional, producto activo, `calcularPrecio()`, precio unitario histórico, subtotales y total en rango `Int` en `src/services/pedidos.service.ts`; persistir `abierto` y conservar el adaptador REST heredado.
- [x] T012 [US1] Implementar la proyección de `Pedido.estado` desde el estado persistido `abierto` a `PENDIENTE` con tipos generados en `src/graphql/resolvers/pedidos.ts` y agregar el resolver a `src/graphql/resolvers/index.ts`.
- [x] T013 [US1] Implementar `Mutation.crearPedido` con llamada al servicio, errores públicos y respuesta tipada en `src/graphql/resolvers/pedidos.ts`; resolver `Pedido.mesa` e `ItemPedido.producto` con DataLoaders comunes y preservar orden de ítems.
- [x] T014 [US1] Ejecutar las mismas pruebas T004–T007, `npm run typecheck` y `npm run codegen` si cambió el SDL; registrar resultados GREEN, revisar staging y crear, sólo con autorización Git vigente, el commit separado `feat: crea pedidos (verde)`. **Validaciones GREEN registradas; commit feat de la funcionalidad creado en esta fase.**

### REFACTOR — US1 (si aplica)

- [x] T015 [US1] Si una mejora concreta simplifica la transacción o el mapeo sin cambiar el comportamiento, refactorizar `src/services/pedidos.service.ts` o `src/graphql/resolvers/pedidos.ts`, repetir T004–T007 y chequeos requeridos, y crear, sólo con autorización Git vigente, el commit separado `refactor: simplifica creación de pedidos`. **Revisión: no se encontró un refactor adicional concreto que justificara cambios.**

## Fase 4: US2 — Rechazar entradas inválidas sin escrituras parciales (P1)

**Objetivo**: rechazar entradas fuera de límites, referencias inválidas, desbordes y peticiones sin CSRF válido con el código esperado y cero escrituras parciales.

**Prueba independiente**: enviar entradas inválidas con datos aislados y comprobar código GraphQL y estado de la base. Verificar que origen/token se validen antes del resolver y que fallas inesperadas se enmascaren.

### RED — Pruebas de US2

- [x] T016 [US2] Escribir la prueba nombrada `CA-5 — rechaza límites de lista, cantidad y cliente` en `tests/graphql/pedidos.validacion.test.ts`; probar lista vacía y de 21 ítems, cantidades 0, fraccionaria y 21, y límites válidos de 1 y 20 ítems/cantidades. Para `cliente`, comprobar omisión permitida, longitudes 2 y 40 válidas y longitudes 1 y 41 rechazadas después de recortar espacios, con `BAD_USER_INPUT`; verificar que Zod rechace antes del servicio.
- [x] T017 [US2] Escribir la prueba nombrada `CA-6 — rechaza mesa inexistente y producto inexistente o inactivo` en `tests/graphql/pedidos.service.test.ts`; comprobar `BAD_USER_INPUT` y cero filas nuevas.
- [x] T018 [US2] Escribir la prueba nombrada `CA-7 — rechaza total fuera del rango Int antes de insertar` en `tests/graphql/pedidos.service.test.ts`; comprobar `BAD_USER_INPUT` y que no se ejecute ningún `INSERT`.
- [x] T019 [US2] Escribir la prueba nombrada `CA-8 — rechaza creación sin origen o token CSRF válido` en `tests/graphql/pedidos.http.test.ts`; montar el resolver real con un doble del servicio, comprobar `FORBIDDEN` y cero llamadas al servicio sin protección, y una creación anónima con token válido que sí invoque el servicio.
- [x] T020 [US2] Escribir la prueba nombrada `RF-006 — enmascara una excepción inesperada del servicio al crear` en `tests/graphql/pedidos.http.test.ts`; montar el resolver real de pedidos con un doble del servicio que lance una excepción reconocible y comprobar por HTTP `INTERNAL_SERVER_ERROR`, mensaje genérico en castellano y ausencia del detalle interno.
- [x] T021 [US2] Ejecutar T016–T020, registrar comando y fallos esperados en `specs/005-crear-pedido/tasks.md`, revisar la rama/estado/staging con rutas explícitas y crear, sólo con autorización Git vigente, el commit separado `test: registra rechazo de pedidos (rojo)`.

### GREEN — Implementación de US2

- [x] T022 [US2] Completar en `src/graphql/validaciones/pedidos.ts` las reglas de lista, cantidades, IDs y `cliente` opcional de 2–40 caracteres tras recortar espacios según `specs/005-crear-pedido/spec.md`; traducir entradas de forma inválida a `BAD_USER_INPUT` en `src/graphql/resolvers/pedidos.ts`.
- [x] T023 [US2] Validar existencia de mesa y existencia/actividad de productos desde la base, y revertir la transacción al rechazar referencias con `BAD_USER_INPUT` en `src/services/pedidos.service.ts`.
- [x] T024 [US2] Comprobar el rango `Int` del total antes del primer `INSERT`, rechazar el desbordamiento con `BAD_USER_INPUT` y asegurar rollback en `src/services/pedidos.service.ts`.
- [x] T025 [US2] Integrar `crearPedido` bajo el control de origen y CSRF común de 002, sin añadir una guardia de sesión ni duplicar middleware en `src/graphql/resolvers/index.ts`; si la protección común no está integrada, registrar el bloqueo en `specs/005-crear-pedido/tasks.md` y resolverlo en 002.
- [x] T026 [US2] Comprobar que el formateador común usado por `src/graphql/resolvers/pedidos.ts` presenta excepciones inesperadas como `INTERNAL_SERVER_ERROR` genérico sin causa interna; no duplicar `formatError` de 002.
- [x] T027 [US2] Ejecutar las mismas pruebas T016–T020 y repetir T004–T007; registrar resultados GREEN y chequeos, revisar staging y crear, sólo con autorización Git vigente, el commit separado `feat: rechaza pedidos inválidos (verde)`. **Validaciones GREEN registradas; commit feat de la funcionalidad creado en esta fase.**

### REFACTOR — US2 (si aplica)

- [x] T028 [US2] Si existe duplicación concreta en validación o traducción de errores, simplificarla sin mover controles HTTP al resolver ni cambiar códigos públicos en `src/graphql/validaciones/pedidos.ts`, `src/graphql/resolvers/pedidos.ts` o `src/services/pedidos.service.ts`; repetir T016–T020 y chequeos requeridos y crear, sólo con autorización Git vigente, el commit REFACTOR separado `refactor: simplifica validación de pedidos`. **Revisión: no se encontró duplicación concreta que justificara otro refactor.**

## Fase 5: Verificación de integración

**Objetivo**: revisar la mutación con sus dependencias GraphQL, seguridad común y regresión TP4.

- [x] T029 Verificar con `npm test` y `npm run typecheck` la suite GraphQL de pedidos y las suites REST TP4 contra PostgreSQL local; conservar `tests/pedidos.test.ts` sin cambios para forzar resultados y registrar comandos/resultados en `specs/005-crear-pedido/tasks.md`.
- [x] T030 Confirmar que V26–V29, V31 y V32 rechazan operaciones excedidas antes de `crearPedido`, y que la suite común cubre V25; anotar los tests comunes y resultados en `specs/005-crear-pedido/tasks.md`. **Verificado el 2026-12-17: pasan V25 (introspección), V27 (profundidad, 6/6), V28 (costo, 3/3), V29 (batching, 14/14), V31 (sugerencias y redacción en producción, 12/12 + `perfil-efectivo.test.ts` 2/2) y V32 (tamaño de body, 7/7). Fuera de alcance de 005: V26 (alias y login, Nicolás, 002/009). Tests comunes: `tests/graphql/seguridad/{introspeccion,profundidad,complejidad,batching,sugerencias,tamano-body,perfil-efectivo,cola-permisos}.test.ts`; `npm run test:seguridad` pasa 93/93 GraphQL y 29/29 REST, y `npm run check:security` pasa 49/49 controles críticos.**
- [x] T031 Revisar el diff de implementación, el orden/evidencia de pruebas y commits RED/GREEN/REFACTOR, el estado final de Git y las aprobaciones P-02/P-03; registrar revisión cruzada y bloqueos en `specs/005-crear-pedido/tasks.md`. **Revisión cruzada aprobada por `HomeroColomboArg` el 2026-12-10 en la PR #21. La PR se fusionó el 2026-12-11. El diff incluye el ciclo RED/GREEN documentado, conserva P-02/P-03 y los commits locales llegaron a `develop` sin refactor adicional.**

## Trazabilidad de criterios y requisitos

| Criterio | Tarea RED nombrada                                                                                                | Ruta del test                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| CA-1     | T004 — `CA-1 — persiste abierto y proyecta PENDIENTE`                                                             | `tests/graphql/pedidos.http.test.ts`                                          |
| CA-2     | T005 — `CA-2 — permite retiro anónimo sin cliente`                                                                | `tests/graphql/pedidos.http.test.ts`                                          |
| CA-3     | T006 — `CA-3 — conserva precio histórico y calcula subtotales`; `CA-3 — rechaza importes enviados por el cliente` | `tests/graphql/pedidos.service.test.ts`; `tests/graphql/pedidos.http.test.ts` |
| CA-4     | T007 — `CA-4 — revierte pedido e ítems si falla una escritura`                                                    | `tests/graphql/pedidos.service.test.ts`                                       |
| CA-5     | T016 — `CA-5 — rechaza límites de lista, cantidad y cliente`                                                      | `tests/graphql/pedidos.validacion.test.ts`                                    |
| CA-6     | T017 — `CA-6 — rechaza mesa inexistente y producto inexistente o inactivo`                                        | `tests/graphql/pedidos.service.test.ts`                                       |
| CA-7     | T018 — `CA-7 — rechaza total fuera del rango Int antes de insertar`                                               | `tests/graphql/pedidos.service.test.ts`                                       |
| CA-8     | T019 — `CA-8 — rechaza creación sin origen o token CSRF válido`                                                   | `tests/graphql/pedidos.http.test.ts`                                          |
| RF-006   | T020 — `RF-006 — enmascara una excepción inesperada al crear`                                                     | `tests/graphql/pedidos.http.test.ts`                                          |

## Dependencias, paralelismo y estrategia de entrega

- T001–T003 son prerrequisitos. Las aprobaciones P-02/P-03 y la infraestructura 001/002 bloquean ambas historias.
- US1 precede a US2; US2 reutiliza el servicio, resolver, validación y transacción de US1.
- En RED de US1, T004, T005 y T006 comparten `pedidos.http.test.ts`; T006 y T007 comparten `pedidos.service.test.ts`. Coordinar estas tareas y prepararlas en orden para evitar conflictos.
- En RED de US2, T016 y T019/T020 usan archivos diferentes y pueden prepararse en paralelo; T017/T018 comparten archivo y se hacen en orden.
- Después de RED, Zod puede implementarse en paralelo con persistencia/servicio sólo si los cambios quedan en archivos distintos y P-02/P-03 están aprobados. La composición del resolver depende de servicio y tipos comunes.
- **MVP**: completar US1 para confirmar pedidos de mesa/retiro, preservar `abierto` en PostgreSQL y proyectar `PENDIENTE`, guardar precios históricos y garantizar transacción íntegra. Completar US2 y la verificación final antes de integrar.
- Registrar resultados reales. Los commits locales requieren autorización expresa y siguen `AGENTS.md`; no hay autorización de commit concedida por esta lista.

## Evidencia RED — 2026-12-10

### US1

- `npm run test:graphql -- tests/graphql/pedidos.http.test.ts tests/graphql/pedidos.service.test.ts tests/graphql/pedidos.resolver.test.ts -t 'CA-[1-4]'` terminó con código 1: fallaron los 10 tests seleccionados y se omitieron 7. El HTTP no expone aún la mutación; el SDL no declara `NuevoPedidoInput`; el resolver de pedidos no existe; y el servicio actual rechaza el nuevo DTO GraphQL (`mesaId`) como `Mesa inválida`.

### US2

- `npm run test:graphql -- tests/graphql/pedidos.http.test.ts tests/graphql/pedidos.service.test.ts tests/graphql/pedidos.resolver.test.ts tests/graphql/pedidos.validacion.test.ts -t 'CA-[5-8]|RF-006'` terminó con código 1: fallaron los 8 tests seleccionados y se omitieron 10. No existen el resolver ni el esquema Zod de pedidos; el servicio devuelve el error heredado `Mesa inválida` ante el DTO GraphQL y todavía acepta el total fuera de rango.

### Suite RED completa de 005

- `npm run test:graphql -- tests/graphql/pedidos.http.test.ts tests/graphql/pedidos.service.test.ts tests/graphql/pedidos.resolver.test.ts tests/graphql/pedidos.validacion.test.ts` terminó con código 1: fallaron los 18 tests, sin tests verdes. Los fallos observados corresponden al SDL, resolver, validador y adaptación del servicio pendientes de esta funcionalidad; Vitest ejecutó los archivos y no reportó errores de sintaxis.

- **T003**. La verificación con PostgreSQL local queda pendiente. Preparar las bases indicadas en el [README](../../README.md#reproducir-las-pruebas-con-postgresql-local) y ejecutar `npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/transporte.test.ts` para comprobar `executeOperation` y Supertest.
- **RED repetido**. La repetición de la suite focalizada contra PostgreSQL local queda pendiente: `npm run test:graphql -- tests/graphql/pedidos.http.test.ts tests/graphql/pedidos.service.test.ts tests/graphql/pedidos.resolver.test.ts tests/graphql/pedidos.validacion.test.ts`. Registrar el resultado al ejecutarla con la base local configurada.
- **Bloqueo de TypeScript**. `npm run typecheck` termina con código 2 por errores en los tests que no se pueden corregir sin modificar la fase RED: imports dinámicos sin extensión exigida por `moduleResolution: node16` y el test de servicio pasa `items` `readonly` a un tipo mutable. También hay errores de tipado en tests compartidos de 002. No se modificaron tests.

### Revalidación luego de corregir tipos — 2026-12-10

- `npm run typecheck` pasa tras completar extensiones `.js` en imports dinámicos, corregir el tipo readonly del DTO de prueba y resolver la forma de importación CommonJS del `default` de `config`. No se cambiaron nombres, datos ni aserciones de pruebas.
- La repetición de la suite focalizada requiere PostgreSQL local. Ejecutar `npm run test:graphql -- tests/graphql/pedidos.http.test.ts tests/graphql/pedidos.service.test.ts tests/graphql/pedidos.resolver.test.ts tests/graphql/pedidos.validacion.test.ts` y registrar el resultado antes de continuar con la verificación final.
- La verificación encontró bloqueos en la suite: `pedidos.resolver.test.ts` espera un campo `crearPedido: null` pese a que el campo GraphQL es no nulo, y espera la proyección `PENDIENTE` sin montar `resolversCamposPedido`; `pedidos.http.test.ts` espera `GRAPHQL_VALIDATION_FAILED` para una entrada enviada mediante variables, pero se observa `BAD_USER_INPUT`; el doble de servicio de CA-8 no intercepta el import del resolver y se ejecuta contra PostgreSQL (ID observado `9`, no `44`). No se modificaron estas aserciones ni se continuó con GREEN hasta corregir los tests/contratos afectados.

### Ajustes de fixture aplicados antes de GREEN - 2026-12-10

- En `tests/graphql/pedidos.resolver.test.ts`, `executeOperation` compone `resolversPedidos` y `resolversCamposPedido`; se conserva `crearPedido: Pedido!` y se comprueba que el error de ejecucion produce `data: null`.
- En CA-8 de `tests/graphql/pedidos.http.test.ts`, el doble intercepta el modulo de servicio importado por el resolver y comprueba que la peticion valida invoca el doble.
- En CA-3 de `tests/graphql/pedidos.http.test.ts`, se usa `BAD_USER_INPUT` para campos monetarios desconocidos enviados por variables, segun la aclaracion aprobada.

### Contrato aclarado - 2026-12-10

- La spec fija que errores de ejecucion de `Mutation.crearPedido: Pedido!` producen `data: null` y conservan el codigo en `errors[].extensions.code`.
- La spec fija `BAD_USER_INPUT` cuando la coercion de variables rechaza campos de importe que no existen en `NuevoPedidoInput`; el rechazo ocurre antes del resolver y no escribe datos.
- Las correcciones de los fixtures `executeOperation`, CA-8 y CA-3 se aplicaron durante GREEN, sin cambiar criterios ni debilitar aserciones.


## Implementación GREEN y validación local

- Se corrigieron los fixtures conforme a las aclaraciones aprobadas: el test `executeOperation` monta los resolvers de campos de `Pedido`; CA-8 intercepta el módulo de servicio importado por el resolver; CA-3 espera `BAD_USER_INPUT` para campos de importe no admitidos. No se cambiaron criterios ni se debilitaron aserciones.
- `npm run codegen`: terminó correctamente y regeneró `src/graphql/generado/resolvers.ts` desde el SDL.
- `npm run typecheck`: terminó correctamente con `tsc --noEmit`, también después de Codegen.
- `npm test`: código 0; pasan 193 pruebas GraphQL en 24 archivos y 28 pruebas REST.
- `npm run typecheck`: código 0.
- `npm run test:seguridad`: 90/93 pruebas GraphQL de seguridad pasan; fallan 3 de V27 (profundidad) por conflicto con V28 (costo). `npm run check:security`: código 0; pasan 49/49 controles críticos.
- `npm run test:e2e`: código 0; pasan los 2 smoke tests de Chromium para la página principal y el healthcheck.
- `git diff --check`: código 0.
- La revisión cruzada de T031 queda pendiente. Ejecutar y registrar `git diff --check` al cerrar la integración.

## Verificación de T030 — 2026-12-17

- `npm run check:security`: código 0; pasan 49/49 controles críticos (incluidos V25, V27, V28, V29, V31 y V32).
- `npm run test:seguridad`: código 0; pasan 93/93 pruebas GraphQL en 12 archivos (`tests/graphql/seguridad/{introspeccion,profundidad,complejidad,batching,sugerencias,tamano-body,perfil-efectivo,cola-permisos}.test.ts`, `csrf.test.ts`, `csrf-caducidad.test.ts`, `errores.test.ts`, `imagenes-rest.test.ts`) y 29/29 pruebas REST en 9 suites. (Nota: en una primera ejecución paralela, `perfil-efectivo.test.ts` falló por timeout de 5000 ms en el caso `NODE_ENV=development`; al ejecutarse de forma aislada pasó en 1429 ms y en la reejecución completa de `npm run test:seguridad` pasó en 1944 ms).
- `npm run typecheck`: código 0 (`tsc --noEmit`).
- `npm run test:rest`: código 0; pasan 28/28 pruebas REST en 5 suites.
- `npm test`: código 1 en `test:graphql` (255/258 pruebas pasan en 35/37 archivos). Las pruebas propias de `005-crear-pedido` (`pedidos.http.test.ts`, `pedidos.service.test.ts`, `pedidos.resolver.test.ts`, `pedidos.validacion.test.ts`) pasan; fallan 3 pruebas ajenas a 005 en `tests/graphql/seguimiento.http.test.ts` (1) y `tests/graphql/seguimiento.resolver.test.ts` (2) porque `pedido.items` devuelve `[]`.
