# Tareas 006 — Seguimiento de pedidos

**Estado** — APROBADO.

**Entradas** — [Spec 006](spec.md) y [Plan 006](plan.md).

**Prerrequisitos** — La spec 006 está aprobada. Antes de implementar, los contratos de 001/002 y la creación de pedidos de 005 deben estar integrados o contar con interfaces aprobadas. Resolver la compatibilidad con la rama `feature/005-crearpedido` sin cambiar de rama como parte de estas tareas.

## Organización del ciclo

Cada historia sigue RED → GREEN → REFACTOR opcional. En RED, escribir y ejecutar primero las pruebas nombradas, registrar el comando y el fallo esperado por comportamiento pendiente, y seguir las reglas de autorización de commits de [AGENTS.md](../../AGENTS.md). En GREEN, implementar y ejecutar las mismas pruebas y comprobaciones requeridas antes de registrar el resultado. No se inicia GREEN si el rojo se debe a configuración, sintaxis o infraestructura.

## Fase 1: Preparación y contratos compartidos

**Propósito**: confirmar las dependencias que bloquean el trabajo de las dos historias sin duplicar infraestructura común.

- [ ] T001 Verificar compatibilidad de SDL, IDs, estados y errores en `specs/001-contratos-comunes/spec.md`, `specs/001-contratos-comunes/plan.md`, `specs/005-crear-pedido/spec.md` y `specs/005-crear-pedido/plan.md` de `feature/005-crearpedido`; las aprobaciones de esos contratos y de la spec 006 están registradas. Registrar cualquier diferencia antes de iniciar RED.
- [ ] T002 Verificar que estén disponibles el contexto, los loaders por petición, el formateador de errores y la fábrica HTTP definidos en `src/graphql/contexto.ts`, `src/graphql/loaders.ts`, `src/graphql/errores.ts` y `src/app.ts`; coordinar faltantes como dependencias de 001/002, sin duplicarlos en 006.

## Fase 2: Base de pruebas de seguimiento

**Propósito**: preparar datos independientes y confirmar el harness común antes de comenzar los ciclos por historia.

- [ ] T003 Crear fixtures aisladas de pedido con mesa, retiro, varios ítems y producto inactivo en `tests/graphql/seguimiento.fixtures.ts`, reutilizando la base de test y sin datos de producción.
- [ ] T004 Verificar que `tests/graphql/seguimiento.resolver.test.ts` pueda usar `executeOperation` y contexto controlado, y que `tests/graphql/seguimiento.http.test.ts` use Supertest y la fábrica de `src/app.ts`; corregir sólo el harness específico de seguimiento si falta.

**Checkpoint**: no empezar los ciclos de historia hasta tener aprobados los contratos compartidos y disponibles los datos y harness de prueba aislados.

## Fase 3: US1 — Consultar el detalle público de un pedido (P1)

**Objetivo**: devolver a un visitante anónimo el resumen completo de un pedido existente, sus relaciones históricas y su destino.

**Prueba independiente**: consultar por HTTP un pedido de mesa y uno para retirar, ambos sin sesión, y verificar el detalle público completo, ordenado y con HTTP 200.

### RED — Pruebas para US1

- [ ] T005 [US1] Escribir `consultaPublicaDevuelveResumenCompleto` para CA-1 en `tests/graphql/seguimiento.resolver.test.ts` y `consultaServicioPorIdUsaLecturaParametrizada` en `tests/graphql/seguimiento.service.test.ts`; comprobar la proyección pública y la búsqueda parametrizada por ID.
- [ ] T006 [US1] Escribir `detalleDevuelveMesaOPedidoParaRetirar` para CA-2 en `tests/graphql/seguimiento.resolver.test.ts`; comprobar ID/número de mesa o `mesa: null` sin error.
- [ ] T007 [US1] Escribir `itemsConservanProductoCantidadSubtotalYOrdenHistorico` para CA-3 en `tests/graphql/seguimiento.resolver.test.ts`; incluir varios ítems y un producto inactivo.
- [ ] T008 [P] [US1] Escribir `consultaHttpPublicaDevuelveDetalleCompleto` para CA-1, CA-2 y CA-3 en `tests/graphql/seguimiento.http.test.ts`; comprobar HTTP 200 y la proyección pública mediante fixtures aisladas.
- [ ] T009 [US1] Ejecutar las pruebas nombradas de T005–T008, comprobar que fallen por el comportamiento pendiente (no por infraestructura) y registrar comando y evidencia RED para US1 conforme a `AGENTS.md`.

### GREEN — Implementación para US1

- [ ] T010 [P] [US1] Implementar `obtenerPorId(id)` con lectura parametrizada y proyección de la cabecera en `src/services/pedidos.service.ts`, preservando estado y fecha sin recalcular ni escribir importes.
- [ ] T011 [P] [US1] Implementar o ampliar los batch loaders de pedido/ítems, producto y mesa en `src/graphql/loaders.ts`; conservar el orden de claves e ítems y permitir cargar productos referenciados por pedidos aunque estén inactivos.
- [ ] T012 [US1] Implementar `Query.pedido` y los resolvers `Pedido.items`, `Pedido.mesa` e `ItemPedido.producto` en `src/graphql/resolvers/pedidos.ts`, consumiendo servicio y loaders comunes y manteniendo `mesa: null` para retiro.
- [ ] T013 [US1] Integrar los resolvers de pedidos en `src/graphql/resolvers/index.ts` sin reemplazar campos existentes ni modificar el SDL común de `src/graphql/schema.graphql`.
- [ ] T014 [US1] Ejecutar nuevamente T005–T008 y las comprobaciones `npm test`, `npm run codegen` y `npm run typecheck` definidas en `package.json`; revisar la salida generada en `src/graphql/generado/resolvers.ts` y registrar resultados GREEN de US1 sólo si pasan.

### REFACTOR — US1 (si corresponde)

- [ ] T015 [US1] Si la revisión de `src/graphql/resolvers/pedidos.ts` o `src/graphql/loaders.ts` detecta duplicación o una mejora necesaria, refactorizar sin cambiar el contrato y volver a ejecutar las pruebas de T005–T008 y comprobaciones aplicables; registrar el resultado separado según `AGENTS.md`.

## Fase 4: US2 — Manejar IDs inválidos y datos sensibles (P1)

**Objetivo**: distinguir IDs mal formados de pedidos inexistentes y proteger `Pedido.cliente` sin perder los campos públicos.

**Dependencia**: requiere US1 para reutilizar `Query.pedido` y su proyección. Las pruebas de autorización usan fixtures independientes y contextos anónimo, no ADMIN y ADMIN.

**Prueba independiente**: consultar con ID inválido, ID válido inexistente y seleccionar `cliente` para cada contexto; confirmar códigos, nulabilidad y datos públicos restantes.

### RED — Pruebas para US2

- [ ] T016 [P] [US2] Escribir `idMalFormadoDevuelveBadUserInput` para CA-4 en `tests/graphql/seguimiento.validacion.test.ts`; usar los límites y formato de ID aprobados por 001/005.
- [ ] T017 [US2] Escribir `idValidoInexistenteDevuelveNullYNotFound` para CA-4 en `tests/graphql/seguimiento.resolver.test.ts`; comprobar `data.pedido: null` y `NOT_FOUND`.
- [ ] T018 [US2] Escribir `clienteProtegidoRespetaRolesYSoloAnulaElCampo` para CA-5 en `tests/graphql/seguimiento.resolver.test.ts`; cubrir anónimo (`UNAUTHENTICATED`), rol no ADMIN (`FORBIDDEN`) y ADMIN (nombre guardado o `null`), conservando el resto del detalle.
- [ ] T019 [P] [US2] Escribir `erroresDeIdYClienteConservanContratoHttp` para CA-4 y CA-5 en `tests/graphql/seguimiento.http.test.ts`; verificar HTTP 200, códigos GraphQL y campos públicos parciales.
- [ ] T020 [US2] Ejecutar las pruebas nombradas de T016–T019, confirmar fallos por comportamiento pendiente y registrar comando y evidencia RED para US2 conforme a `AGENTS.md`.

### GREEN — Implementación para US2

- [ ] T021 [P] [US2] Implementar o reutilizar la validación Zod compartida del ID en `src/graphql/validaciones/ids.ts`; normalizar con el mismo formato de 005 y emitir `BAD_USER_INPUT` ante formato inválido.
- [ ] T022 [US2] Mapear en `src/graphql/resolvers/pedidos.ts` la ausencia de fila a `null` más `NOT_FOUND`, y traducir errores esperados con los códigos/mensajes comunes sin exponer detalles internos.
- [ ] T023 [US2] Implementar la guardia de `Pedido.cliente` en `src/graphql/resolvers/pedidos.ts` antes de consultar o revelar el dato; aplicar `UNAUTHENTICATED`/`FORBIDDEN` y la nulabilidad declarada en `src/graphql/schema.graphql`.
- [ ] T024 [US2] Ejecutar nuevamente T016–T019 y las comprobaciones `npm test`, `npm run codegen` y `npm run typecheck` definidas en `package.json`; revisar la salida generada en `src/graphql/generado/resolvers.ts` y registrar resultados GREEN de US2 sólo si pasan.

### REFACTOR — US2 (si corresponde)

- [ ] T025 [US2] Si la revisión de `src/graphql/validaciones/ids.ts` o `src/graphql/resolvers/pedidos.ts` encuentra duplicación o una mejora necesaria, refactorizar sin alterar códigos ni nulabilidad y volver a ejecutar T016–T019 y comprobaciones aplicables; registrar el resultado separado según `AGENTS.md`.

## Fase 5: Integración y cierre

**Propósito**: comprobar convivencia con los controles comunes sin atribuir a 006 mediciones de 011.

- [ ] T026 Ejecutar `npm test` para unitarios, resolvers, integración HTTP y regresión REST TP4 con datos aislados; registrar resultado, conservando `tests/pedidos.test.ts` sin cambios para forzar compatibilidad.
- [ ] T027 Verificar la operación de seguimiento con la política compartida de producción en `tests/graphql/seguimiento.http.test.ts`: introspección (V25), exceso de alias (V26), profundidad (V27), costo (V28), arreglo de operaciones (V29), sugerencias (V31) y body superior a 100 KiB (V32) deben rechazarse en la capa y con el resultado definidos por 001/002; verificar que los rechazos previos a resolver no acceden al servicio.
- [ ] T028 Confirmar que los loaders usados por `tests/graphql/seguimiento.resolver.test.ts` y `tests/graphql/seguimiento.http.test.ts` son nuevos por petición y mantienen orden de resultados; dejar la medición SQL con 1 y 20 pedidos al alcance de 011 y su prueba compartida, sin declarar una medición propia de 006.
- [ ] T029 Ejecutar `npm run check:security` y `npm run test:seguridad` definidos en `package.json`, registrar resultados observados y revisar `tests/seguridad.test.ts` para confirmar que la cobertura TP4 no se haya debilitado.

## Dependencias y orden de ejecución

### Dependencias entre fases

- **Fase 1** es una puerta documental y de integración: requiere la aprobación de 001/005 y las interfaces compartidas de 002. Si no están disponibles, detener la implementación y resolver la dependencia en su spec correspondiente.
- **Fase 2** depende de la infraestructura de test de 002 y bloquea ambos ciclos de historia.
- **US1 (Fase 3)** depende de Fases 1 y 2; entrega la lectura pública básica y sus relaciones.
- **US2 (Fase 4)** depende de US1 porque extiende el resolver del detalle con validación y autorización de campo. Sus fixtures permiten comprobar los escenarios de forma independiente.
- **Integración (Fase 5)** depende de GREEN de ambas historias. La métrica N+1 se valida en 011.

### Oportunidades de trabajo en paralelo

- En US1, T008 puede prepararse en paralelo con las pruebas T005–T007 porque usa otro archivo; T005–T007 se escriben en orden porque comparten `tests/graphql/seguimiento.resolver.test.ts`. T009 espera a que terminen todas.
- En US1, T010 y T011 pueden implementarse en paralelo al afectar `src/services/pedidos.service.ts` y `src/graphql/loaders.ts`; T012 depende de ambas. T013 sigue a T012.
- En US2, T016 y T019 pueden prepararse en paralelo con T017–T018 porque usan archivos distintos; T017 y T018 se escriben en orden porque comparten `tests/graphql/seguimiento.resolver.test.ts`. T020 espera a que terminen todas. T021 puede avanzar en paralelo con la guardia T023, pero T022/T023 requieren integración ordenada en `src/graphql/resolvers/pedidos.ts`.
- US1 y US2 no se implementan en paralelo: comparten `src/graphql/resolvers/pedidos.ts` y US2 depende del resolver de US1.

## Estrategia de implementación

### MVP incremental

1. Completar Fases 1 y 2.
2. Completar US1 (CA-1 a CA-3) para consultar como visitante el resumen público, productos históricos y destino del pedido.
3. No publicar el recorrido como completo hasta terminar US2 (CA-4 y CA-5), que valida IDs y protege el dato de cliente.

### Cierre de la funcionalidad

Completar US2, ejecutar la integración de Fase 5, comprobar Codegen y tipos si se modificó o integró SDL, y registrar evidencia real de cada ciclo RED/GREEN. Aplicar REFACTOR sólo si hay una mejora justificada y con sus pruebas nuevamente en verde. No iniciar estas tareas antes de que la spec esté aprobada.

## Trazabilidad de criterios de aceptación

| Criterio | Tarea(s) RED con prueba nombrada y ruta |
|---|---|
| CA-1 | T005 `consultaPublicaDevuelveResumenCompleto` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-2 | T006 `detalleDevuelveMesaOPedidoParaRetirar` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-3 | T007 `itemsConservanProductoCantidadSubtotalYOrdenHistorico` — `tests/graphql/seguimiento.resolver.test.ts`; T008 `consultaHttpPublicaDevuelveDetalleCompleto` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-4 | T016 `idMalFormadoDevuelveBadUserInput` — `tests/graphql/seguimiento.validacion.test.ts`; T017 `idValidoInexistenteDevuelveNullYNotFound` — `tests/graphql/seguimiento.resolver.test.ts`; T019 `erroresDeIdYClienteConservanContratoHttp` — `tests/graphql/seguimiento.http.test.ts`. |
| CA-5 | T018 `clienteProtegidoRespetaRolesYSoloAnulaElCampo` — `tests/graphql/seguimiento.resolver.test.ts`; T019 `erroresDeIdYClienteConservanContratoHttp` — `tests/graphql/seguimiento.http.test.ts`. |

## Notas

- Las tareas marcadas `[P]` pueden prepararse en paralelo porque editan archivos de prueba distintos o cubren casos separados; la ejecución RED espera a todas las pruebas de su historia.
- Cada tarea de historia lleva `[US1]` o `[US2]` y referencia su ruta. Las tareas de preparación y cierre no llevan etiqueta de historia.
- Los tests de controles V25–V32 son parte de la política compartida de seguridad; 006 comprueba su integración sin duplicar la implementación ni sustituir las suites comunes.
