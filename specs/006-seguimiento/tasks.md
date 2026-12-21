# Tareas 006 — Seguimiento de pedidos

**Estado** — APROBADO.

**Entradas** — [Spec 006](spec.md) y [Plan 006](plan.md).

**Entorno de pruebas** — Ejecutar las suites desde el host contra PostgreSQL local dedicado a pruebas, preparado según la [guía del README](../../README.md#reproducir-las-pruebas-con-postgresql-local). No usar Docker Compose como proveedor de la base de pruebas.

**Prerrequisitos** — La spec 006 está aprobada. Antes de implementar, los contratos de 001/002 y la creación de pedidos de 005 deben estar integrados o contar con interfaces aprobadas. Resolver la compatibilidad con la rama `feature/005-crearpedido` sin cambiar de rama como parte de estas tareas.

## Organización del ciclo

El trabajo sigue RED → GREEN → REFACTOR opcional: escribir y ejecutar las pruebas RED de ambas historias antes de iniciar cualquier tarea GREEN. En RED, registrar el comando y el fallo esperado por comportamiento pendiente, y seguir las reglas de autorización de commits de [AGENTS.md](../../AGENTS.md). En GREEN, implementar y ejecutar las mismas pruebas y comprobaciones requeridas antes de registrar el resultado. No se inicia GREEN si el rojo se debe a configuración, sintaxis o infraestructura.

## Fase 1: Preparación y contratos compartidos

**Propósito**: confirmar las dependencias que bloquean el trabajo de las dos historias sin duplicar infraestructura común.

- [X] T001 Verificar compatibilidad de SDL, IDs, estados y errores en `specs/001-contratos-comunes/spec.md`, `specs/001-contratos-comunes/plan.md`, `specs/005-crear-pedido/spec.md` y `specs/005-crear-pedido/plan.md` de `feature/005-crearpedido`; las aprobaciones de esos contratos y de la spec 006 están registradas. Registrar cualquier diferencia antes de iniciar RED.
- [X] T002 Verificar que estén disponibles el contexto, los loaders por petición, el formateador de errores y la fábrica HTTP definidos en `src/graphql/contexto.ts`, `src/graphql/loaders.ts`, `src/graphql/errores.ts` y `src/app.ts`; coordinar faltantes como dependencias de 001/002, sin duplicarlos en 006.

## Fase 2: Base de pruebas de seguimiento

**Propósito**: preparar datos independientes y confirmar el harness común antes de comenzar los ciclos por historia.

- [X] T003 Crear fixtures aisladas de pedido con mesa, retiro, varios ítems y producto inactivo en `tests/graphql/seguimiento.fixtures.ts`, usando PostgreSQL local dedicado a pruebas y sin datos de producción.
- [X] T004 Verificar que `tests/graphql/seguimiento.resolver.test.ts` pueda usar `executeOperation` y contexto controlado, y que `tests/graphql/seguimiento.http.test.ts` use Supertest y la fábrica de `src/app.ts`; corregir sólo el harness específico de seguimiento si falta.

**Checkpoint**: no empezar los ciclos de historia hasta tener aprobados los contratos compartidos y disponibles los datos y harness de prueba aislados.

## Fase 3: RED — US1: Consultar el detalle público de un pedido (P1)

**Objetivo**: devolver a un visitante anónimo el resumen completo de un pedido existente, sus relaciones históricas y su destino.

**Prueba independiente**: consultar por HTTP un pedido de mesa y uno para retirar, ambos sin sesión, y verificar el detalle público completo, ordenado y con HTTP 200.

- [X] T005 [US1] Escribir `consultaPublicaDevuelveResumenCompleto` para CA-1 en `tests/graphql/seguimiento.resolver.test.ts` y `consultaServicioPorIdUsaLecturaParametrizada` en `tests/graphql/seguimiento.service.test.ts`; comprobar la proyección pública y la búsqueda parametrizada por ID.
- [X] T006 [US1] Escribir `detalleDevuelveMesaOPedidoParaRetirar` para CA-2 en `tests/graphql/seguimiento.resolver.test.ts`; comprobar ID/número de mesa o `mesa: null` sin error.
- [X] T007 [US1] Escribir `itemsConservanProductoCantidadSubtotalYOrdenHistorico` para CA-3 en `tests/graphql/seguimiento.resolver.test.ts`; incluir varios ítems y un producto inactivo.
- [X] T008 [P] [US1] Escribir `consultaHttpPublicaDevuelveDetalleCompleto` para CA-1, CA-2 y CA-3 en `tests/graphql/seguimiento.http.test.ts`; comprobar HTTP 200 y la proyección pública mediante fixtures aisladas.
- [X] T009 [US1] Ejecutar las pruebas nombradas de T005–T008, comprobar que fallen por el comportamiento pendiente (no por infraestructura) y registrar comando y evidencia RED para US1 conforme a `AGENTS.md`.

## Fase 4: RED — US2: IDs inválidos, roles y errores (P1)

**Objetivo**: distinguir IDs mal formados de pedidos inexistentes, proteger `Pedido.cliente` para todos los roles y comprobar loaders y errores inesperados.

**Dependencia**: requiere los contratos aprobados de 001/005 y las fixtures de la Fase 2. Antes de RED, T001 debe confirmar que `Pedido.cliente: String` está sincronizado en el SDL desde 001/005; si falta o difiere, detenerse y resolver la dependencia común.

**Prueba independiente**: consultar con ID inválido, ID válido inexistente y seleccionar `cliente` para cada contexto; confirmar códigos, nulabilidad y datos públicos restantes.

- [X] T010 [P] [US2] Escribir `idMalformadoDevuelveBadUserInput` para CA-4 en `tests/graphql/seguimiento.validacion.test.ts`; usar los límites y formato de ID aprobados por 001/005.
- [X] T011 [US2] Escribir `idValidoInexistenteDevuelveNullYNotFound` para CA-4 en `tests/graphql/seguimiento.resolver.test.ts`; comprobar `data.pedido: null` y `NOT_FOUND`.
- [X] T012 [US2] Escribir `clienteProtegidoRespetaRolesYSoloAnulaElCampo` para CA-5 en `tests/graphql/seguimiento.resolver.test.ts`; verificar consulta pública para anónimo, `CLIENTE`, `BARISTA`, `MOZO` y `ADMIN`; al seleccionar `cliente`, comprobar `UNAUTHENTICATED` para anónimo, `FORBIDDEN` por separado para cada rol no ADMIN y valor guardado o `null` para ADMIN, conservando el resto del detalle.
- [X] T013 [P] [US2] Escribir `erroresDeIdYClienteConservanContratoHttp` para CA-4 y CA-5 en `tests/graphql/seguimiento.http.test.ts`; verificar HTTP 200, códigos GraphQL exactos y campos públicos parciales.
- [X] T014 [US2] Escribir `loadersSonPorPeticionYConservanOrden` para RF-007 en `tests/graphql/seguimiento.resolver.test.ts`; comprobar orden de claves e ítems, claves faltantes y que dos contextos no comparten loader ni caché.
- [X] T015 [US2] Escribir `errorInesperadoSeEnmascaraSinExponerDetalles` para RF-008 en `tests/graphql/seguimiento.resolver.test.ts` y `tests/graphql/seguimiento.http.test.ts`; provocar un error inesperado al resolver una relación y comprobar `INTERNAL_SERVER_ERROR`, mensaje genérico, ausencia de datos internos y conservación de campos públicos no afectados.
- [X] T016 [US2] Ejecutar las pruebas nombradas T010–T015, confirmar que los fallos se deben al comportamiento pendiente y registrar comando y evidencia RED para US2 conforme a `AGENTS.md`.

### Evidencia RED — 2026-12-11

- `npm run test:graphql -- tests/graphql/seguimiento.service.test.ts tests/graphql/seguimiento.validacion.test.ts tests/graphql/seguimiento.resolver.test.ts tests/graphql/seguimiento.http.test.ts`: código 1; 9 pruebas fallan por ausencia de `obtenerPorId`, el esquema de ID, `Query.pedido`, `NOT_FOUND` y la guardia de `Pedido.cliente`; 7 pasan, incluidas mesa/retiro, proyección HTTP, loaders y enmascaramiento. No hubo errores de sintaxis o infraestructura en esta ejecución focalizada.
- `npm run typecheck`: código 0.
- `npm test`: código 1; 13 fallan, 108 pasan y 72 quedan omitidas. Además de los rojos de 006, las suites que crean el servidor completo quedan bloqueadas porque la composición exige el resolver pendiente `Query.pedido`. REST no se ejecutó por el cortocircuito del script. Una prueba de tamaño de body dio `ENOBUFS` en paralelo y pasó aislada (7/7).
- `npm run test:seguridad`: código 1; 59 pasan, 2 fallan y 8 quedan omitidas; también se bloquea una suite de integración por la ausencia del resolver pendiente `Query.pedido`.
- `npm run test:graphql -- tests/graphql/seguridad/tamano-body.test.ts`: código 0; 7/7 pasan.

### Evidencia GREEN — 2026-12-11

- `npx vitest run tests/graphql/seguimiento.validacion.test.ts tests/graphql/seguimiento.service.test.ts tests/graphql/seguimiento.resolver.test.ts tests/graphql/seguimiento.http.test.ts --reporter=dot`: código 0; 16/16 pruebas de 006 pasan.
- `npm run codegen`: código 0; los tipos generados quedan sincronizados con el SDL.
- `npm run typecheck`: código 0.
- `npm test`: código 0; pasan 193 pruebas GraphQL en 24 archivos y 28 pruebas REST.
- `npm run test:seguridad`: código 0; pasan 69 pruebas GraphQL de seguridad en 9 suites y 29 pruebas REST de seguridad.
- `npm run check:security`: código 0; pasan 45/45 controles críticos.
- `npm run test:e2e`: código 0; pasan los 2 smoke tests locales de Playwright.
- REFACTOR: se revisaron los módulos separados de consulta, campos comunes, cliente protegido y validación; no se encontró duplicación que justifique cambios sin añadir nuevos commits ni modificar contratos.

## Fase 5: GREEN — US1: Implementación de la consulta pública

- [X] T017 [P] [US1] Implementar `obtenerPorId(id)` con lectura parametrizada y proyección de la cabecera en `src/services/pedidos.service.ts`, preservando estado y fecha sin recalcular ni escribir importes.
- [X] T018 [P] [US1] Implementar o ampliar los batch loaders de pedido/ítems, producto y mesa en `src/graphql/loaders.ts`; conservar el orden de claves e ítems y permitir cargar productos referenciados por pedidos aunque estén inactivos.
- [X] T019 [US1] Implementar `Query.pedido` y los resolvers `Pedido.items`, `Pedido.mesa` e `ItemPedido.producto` en `src/graphql/resolvers/pedidos.ts`, consumiendo servicio y loaders comunes y manteniendo `mesa: null` para retiro.
- [X] T020 [US1] Agregar en `src/graphql/schema.graphql` la firma aprobada `pedido(id: ID!): Pedido` y componer los resolvers en `src/graphql/resolvers/index.ts` sin reemplazar campos ni redefinir contratos compartidos; ejecutar `npm run codegen` y `npm run typecheck` y revisar la salida generada.
- [X] T021 [US1] Ejecutar nuevamente las pruebas T005–T009 y `npm test` contra PostgreSQL local; registrar GREEN de US1 sólo si pasan las comprobaciones requeridas.

## Fase 6: GREEN — US2: Errores y autorización

- [X] T022 [P] [US2] Implementar o reutilizar la validación Zod compartida del ID en `src/graphql/validaciones/ids.ts`; normalizar con el mismo formato de 005 y emitir `BAD_USER_INPUT` ante formato inválido.
- [X] T023 [US2] Mapear en `src/graphql/resolvers/pedidos.ts` la ausencia de fila a `null` más `NOT_FOUND`, y traducir errores esperados con los códigos/mensajes comunes sin exponer detalles internos.
- [X] T024 [US2] Implementar la guardia de `Pedido.cliente` en `src/graphql/resolvers/pedidos.ts` antes de consultar o revelar el dato; aplicar `UNAUTHENTICATED`/`FORBIDDEN` y la nulabilidad declarada en el SDL sincronizado.
- [X] T025 [US2] Ejecutar nuevamente las pruebas T010–T016, `npm test` contra PostgreSQL local y `npm run typecheck`; registrar GREEN de US2 sólo si pasan las comprobaciones requeridas.

## Fase 7: REFACTOR (si corresponde)

- [X] T026 [US1] Si la revisión de `src/graphql/resolvers/pedidos.ts` o `src/graphql/loaders.ts` detecta duplicación o una mejora necesaria, refactorizar sin cambiar el contrato y volver a ejecutar las pruebas T005–T009 y comprobaciones aplicables; registrar el resultado separado según `AGENTS.md`.
- [X] T027 [US2] Si la revisión de `src/graphql/validaciones/ids.ts` o `src/graphql/resolvers/pedidos.ts` encuentra duplicación o una mejora necesaria, refactorizar sin alterar códigos ni nulabilidad y volver a ejecutar las pruebas T010–T016 y comprobaciones aplicables; registrar el resultado separado según `AGENTS.md`.

## Fase 8: Integración y cierre

**Propósito**: comprobar convivencia con los controles comunes sin atribuir a 006 mediciones de 011.

- [X] T028 Ejecutar `npm test` desde el host contra PostgreSQL local para unitarios, resolvers, integración HTTP y regresión REST TP4 con datos aislados; registrar resultado, conservando `tests/pedidos.test.ts` sin cambios para forzar compatibilidad.
- [X] T029 Verificar la operación de seguimiento con la política compartida de producción en `tests/graphql/seguimiento.http.test.ts`: introspección (V25), exceso de alias (V26), profundidad (V27), costo (V28), arreglo de operaciones (V29), sugerencias (V31) y body superior a 100 KiB (V32) deben rechazarse en la capa y con el resultado definidos por 001/002; verificar que los rechazos previos a resolver no acceden al servicio.
  - **V27 (027)**: La profundidad máxima se acredita en [`tests/graphql/seguridad/profundidad.test.ts`](../../tests/graphql/seguridad/profundidad.test.ts) (spec [027-profundidad](../027-profundidad/spec.md)); no duplicar el control en el módulo de seguimiento.
- [X] T030 Ejecutar `npm run check:security` desde el host y `npm run test:seguridad` contra PostgreSQL local, registrar resultados y revisar `tests/seguridad.test.ts` para confirmar que la cobertura TP4 no se haya debilitado.

## Dependencias y orden de ejecución

### Dependencias entre fases

- **Fase 1** es una puerta documental y de integración: requiere la aprobación de 001/005, `Pedido.cliente` sincronizado en el SDL fuente y las interfaces compartidas de 002. Si falta una dependencia, detenerse y resolverla en su spec correspondiente.
- **Fase 2** depende de la infraestructura de test de 002 y bloquea ambos ciclos de historia.
- **RED de US1 y US2 (Fases 3 y 4)** depende de Fases 1 y 2. Todas las pruebas RED deben escribirse y ejecutarse antes de iniciar cualquier tarea GREEN o REFACTOR.
- **GREEN de US1 (Fase 5)** depende de la evidencia RED de ambas historias; entrega la consulta pública y sus relaciones.
- **GREEN de US2 (Fase 6)** depende del GREEN de US1; integra validación de IDs, errores y autorización de campo.
- **REFACTOR (Fase 7)** depende del GREEN de ambas historias y sólo se ejecuta si hay una mejora justificada.
- **Integración (Fase 8)** depende del GREEN de ambas historias y del REFACTOR aplicable. La métrica N+1 se valida en 011.

### Oportunidades de trabajo en paralelo

- En RED de US1, T008 puede prepararse en paralelo con T005–T007 porque usa otro archivo; T005–T007 se escriben en orden porque comparten `tests/graphql/seguimiento.resolver.test.ts`. T009 ejecuta el conjunto cuando todas estén escritas.
- En RED de US2, T010 y T013–T015 pueden prepararse en paralelo con T011–T012 sólo si no editan archivos compartidos. T016 ejecuta el conjunto completo; ninguna tarea GREEN puede empezar antes.
- En GREEN de US1, T017 y T018 pueden implementarse en paralelo al afectar el servicio y loaders; T019 depende de ambas. T020 sincroniza el SDL y compone resolvers; T021 verifica GREEN.
- En GREEN de US2, T022 puede avanzar junto con T024 sólo si no se pisan archivos; T023/T024 requieren integración ordenada en `src/graphql/resolvers/pedidos.ts`.
- GREEN de US1 y US2 no se implementan en paralelo: comparten `src/graphql/resolvers/pedidos.ts` y US2 depende del resolver de US1.

## Estrategia de implementación

### MVP incremental

1. Completar Fases 1 y 2.
2. Escribir y ejecutar todas las pruebas RED de US1 y US2 (Fases 3 y 4) antes de implementar.
3. Completar GREEN de US1 (CA-1 a CA-3) y luego GREEN de US2 (CA-4 y CA-5); no publicar el recorrido como completo hasta proteger el dato de cliente.

### Cierre de la funcionalidad

Completar US2, ejecutar la integración de Fase 8, comprobar Codegen y tipos si se modificó o integró SDL, y registrar evidencia RED antes de GREEN. Aplicar REFACTOR sólo si hay una mejora justificada y con sus pruebas nuevamente en verde. No iniciar estas tareas antes de que la spec esté aprobada.

## Trazabilidad de criterios de aceptación

| Criterio o requisito | Tarea(s) RED con prueba nombrada y ruta |
|---|---|
| CA-1 | T005 `consultaPublicaDevuelveResumenCompleto` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-2 | T006 `detalleDevuelveMesaOPedidoParaRetirar` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-3 | T007 `itemsConservanProductoCantidadSubtotalYOrdenHistorico` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-4 | T010 `idMalFormadoDevuelveBadUserInput` — `tests/graphql/seguimiento.validacion.test.ts`; T011 `idValidoInexistenteDevuelveNullYNotFound` — `tests/graphql/seguimiento.resolver.test.ts`; T013 `erroresDeIdYClienteConservanContratoHttp` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-5 | T012 `clienteProtegidoRespetaRolesYSoloAnulaElCampo` — `tests/graphql/seguimiento.resolver.test.ts`; T013 `erroresDeIdYClienteConservanContratoHttp` — `tests/graphql/seguimiento.http.test.ts`. |
| RF-007 | T014 `loadersSonPorPeticionYConservanOrden` — `tests/graphql/loaders.test.ts` o `tests/graphql/seguimiento.resolver.test.ts`. |
| RF-008 | T015 `errorInesperadoSeEnmascaraSinExponerDetalles` — `tests/graphql/seguimiento.resolver.test.ts` y `tests/graphql/seguimiento.http.test.ts`. |

## Notas

- Las tareas RED marcadas `[P]` pueden prepararse en paralelo sólo si editan archivos distintos; toda la ejecución RED de US1 y US2 debe completarse antes de GREEN o REFACTOR.
- Cada tarea de historia lleva `[US1]` o `[US2]` y referencia su ruta. Las tareas de preparación y cierre no llevan etiqueta de historia.
- Los tests de controles V25–V32 son parte de la política compartida de seguridad; 006 comprueba su integración sin duplicar la implementación ni sustituir las suites comunes.
