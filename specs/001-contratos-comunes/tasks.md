# Tareas 001 — Contratos comunes

**Estado** — APROBADA — INTEGRADA EN `develop` como contrato transversal. [Aprobación en PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [Aclaración de P-03 en PR #16](https://github.com/CivitasTFI/cafeteria-origen/pull/16).

**Entradas**: [spec.md](spec.md) y [plan.md](plan.md).

**Prerrequisito** — Cada módulo requiere su spec aprobada antes de implementar.

**Formato**: `[ID] [P si puede avanzar en paralelo] [Historia] tarea`. Nombrar los tests con la spec y el CA, por ejemplo `001 CA-3 · valida mesa existente`. Registrar el fallo esperado observado en el commit RED antes de implementar. Ejecutar los mismos tests y las verificaciones exigidas para registrar un commit GREEN separado. Un REFACTOR justificado se prueba y registra después. Se pueden agrupar CA relacionados en el mismo ciclo conforme a [AGENTS.md](../../AGENTS.md).

## Fase 1 — Aprobación y base común

- [x] T001 Revisar la spec con el equipo y registrar P-01 a P-08 en el PR documental. [Decisiones revisadas](spec.md#decisiones-del-contrato)
- [x] T002 [P] Acreditar la línea de base TP4 con las tres verificaciones en datos descartables. Guardar la medición REST del recorrido de pedidos. [Línea de base de 002](../002-endpoint/tasks.md#evidencia-de-ejecución) · [Medición REST](../../REST-VS-GRAPHQL.md#medición-rest-del-1-de-diciembre-de-2026)
- [x] T003 Definir en la spec 002 cómo integrar el SDL, `package.json`, Codegen y la fábrica de app. Pasar los contratos de sesión, datos y cliente a sus responsables. [Contratos revisados por el equipo](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [Plan aprobado de 002](../002-endpoint/plan.md)

## Fase 2 — US1 · Contratos y dominio

- [x] T004 [US1] **Rojo CA-1**. Probar montaje HTTP, métodos, salud, subida y compilación de tipos generados en 002.
- [x] T005 [US1] **Verde CA-1**. Componer Express y Apollo, el parser y los servicios de test en la spec 002. [Pruebas y commits de 002](../002-endpoint/tasks.md#trazabilidad-de-criterios-en-git)
- [ ] T006 [P] [US1] **Rojo CA-2**. Probar precio de catálogo de $7.360, salida ISO y subtotal de un ítem con precio persistido en 004 y 005.
- [ ] T007 [US1] **Verde CA-2**. Reusar `calcularPrecio()` y adaptar fechas e importes según P-05.
- [ ] T008 [US1] **Rojo CA-3**. Probar creación con mesa y para retiro, los límites 1–20, entidades inexistentes y rollback en 005.
- [ ] T009 [US1] **Verde CA-3**. Adaptar el servicio de pedidos, la validación Zod, la referencia a mesas y la transacción.
- [ ] T010 [P] [US1] **Rojo CA-4**. Probar transiciones válidas e inválidas y dos actualizaciones concurrentes del mismo estado en 007.
- [ ] T011 [US1] **Verde CA-4**. Aplicar la matriz de estados y persistir con verificación atómica del estado anterior.

## Fase 3 — US2 · Sesiones, acceso y errores

- [ ] T012 [P] [US2] **Rojo CA-5**. Probar catálogo, seguimiento y reseñas con contexto anónimo. Con un ID válido inexistente, comprobar el caso `producto inexistente sin errors` y el caso `pedido inexistente con data.pedido null y NOT_FOUND`. Probar `BAD_USER_INPUT` para IDs inválidos.
- [ ] T013 [US2] **Verde CA-5**. Componer las proyecciones públicas en 003, 006 y 008. Adaptar el detalle de pedido para emitir `NOT_FOUND` en su campo nullable.
- [ ] T014 [P] [US2] **Rojo CA-6**. Probar `Mesa.pedidos` con anónimo, cliente y personal autorizado en 030, incluidos código y datos parciales.
- [ ] T015 [US2] **Verde CA-6**. Verificar rol en el resolver de campo antes de consultar sus datos.
- [ ] T016 [P] [US2] **Rojo CA-7**. Probar autor de sesión, límites de texto y puntaje, login uniforme, logout y `yo` en 008–009. En 010, probar roles de `usuarios`, `cambiarRol` y `probarConexion`, prohibición de cambiar el rol propio y resultado booleano de conectividad con un comprobador controlado.
- [ ] T017 [US2] **Verde CA-7**. Adaptar sesión y resolvers con exposición de datos públicos, Zod y revocación.
- [x] T018 [P] [US2] **Rojo CA-8**. Probar formato uniforme para validación y fallo interno, con mensajes en castellano y códigos estables.
- [x] T019 [US2] **Verde CA-8**. Reutilizar el mapeador de errores en los resolvers e integrar `formatError`. [CA-7 de 002 y ciclo `8cd8635` → `335739d`](../002-endpoint/tasks.md#trazabilidad-de-criterios-en-git)

## Fase 4 — US3 · Rendimiento, seguridad y frontend

- [ ] T020 [P] [US3] **Rojo CA-9**. En 011, probar `agrupa SQL para 1 y 20 pedidos` mediante la misma proyección HTTP con ítems, productos y mesas, con claves distintas. Registrar conteo y agrupación de lecturas reales contra PostgreSQL y comprobar datos, orden y aislamiento entre peticiones.
- [ ] T021 [US3] **Verde CA-9**. Incorporar loaders por petición y métodos por lote. Repetir la medición y comprobar que cada relación evita un `SELECT` por elemento. Registrar el conteo observado junto al presupuesto de referencia.
- [ ] T022 [P] [US3] **Rojo CA-10**. Vincular un test identificado V25–V32 por cada fila de la matriz del CA-10 en la spec correspondiente. Reusar los casos de CA-6, CA-14 y CA-15 para V30 y los casos HTTP de 002 para V29 y V32. Probar catálogo, panel y ambas colas de barra como controles admitidos.
- [ ] T023 [US3] **Verde CA-10**. Integrar los controles de cada fila y repetir sus tests, verificando códigos, datos, ejecución y límites explícitos. Actualizar el checker en las specs de seguridad.
- [ ] T024 [P] [US3] **Rojo CA-11**. Probar que el cliente conserva la pantalla ante errores de GraphQL con HTTP 200 y muestra el mensaje como texto.
- [ ] T025 [US3] **Verde CA-11**. Adaptar el cliente común, el sitio público, el panel y la cola a documentos nombrados y variables.
- [ ] T026 [P] [US3] **Rojo CA-12**. Probar la separación del esquema de test y la ejecución de HTTP con una fuente descartable. Definir los dos E2E con datos restablecidos por caso.
- [ ] T027 [US3] **Verde CA-12**. Conectar las fixtures, configurar Vitest y Playwright y verificar `npm test` sin Docker y `npm run test:e2e` con la API real de test.

## Fase 5 — US4 · Paridad del sitio y del panel

- [ ] T028 [P] [US4] **Rojo CA-13**. En 003, probar `describe tarjetas y cuenta coincidencias antes de paginar` con varias páginas, filtros y precio máximo. Verificar los campos seleccionados por el cliente.
- [ ] T029 [US4] **Verde CA-13**. Exponer `Producto.descripcion` y `totalProductos` sobre los filtros comunes del catálogo y adaptar tarjetas y contador del sitio.
- [ ] T030 [P] [US4] **Rojo CA-14**. En 010, probar `crea, edita y da de baja un producto` con precio calculado y campos de edición. Cubrir validación, autorización, ausencia en el catálogo tras la baja y consulta de pedidos históricos.
- [ ] T031 [US4] **Verde CA-14**. Adaptar los servicios de catálogo para las tres mutaciones y la proyección del formulario. Proteger las mutaciones y los campos de edición. Verificar el resultado con el panel.
- [ ] T032 [P] [US4] **Rojo CA-15**. En 005–007 y 030, probar `presenta mesa o retiro y protege el nombre del cliente` en confirmación, seguimiento y panel. Verificar datos parciales y códigos ante acceso insuficiente.
- [ ] T033 [US4] **Verde CA-15**. Adaptar el input con nombre opcional y el servicio de pedidos. Resolver y proteger `Pedido.cliente`, y usar `Mesa.numero` o retiro en el cliente.
- [ ] T034 [P] [US4] **Rojo CA-16**. En 010, probar `resume ventas y reporta por origen y producto` con datos conocidos, rango de fechas, cancelados, falta de ventas y distintos roles. Verificar los importes históricos de las filas.
- [ ] T035 [US4] **Verde CA-16**. Adaptar los servicios de reportes para los indicadores y el detalle de ventas con filtros, permisos y paginación. Conectar las tarjetas y la tabla administrativa.
- [ ] T036 [P] [US4] **Rojo CA-17**. En 009 y 010, probar `conserva identidad visible y revoca sesiones al cambiar la contraseña propia`. Incluir otro rol autenticado, ausencia de sesión, entradas inválidas e inicio de sesión con la contraseña nueva.
- [ ] T037 [US4] **Verde CA-17**. Completar la proyección de `Usuario` y la mutación personal con los servicios de sesión y contraseña. Verificar el saludo y el retorno a login.

## Dependencias y verificación de entrega

- La aprobación del contrato precede a las implementaciones. Cada tarea verde requiere observar el rojo correspondiente. Las tareas marcadas con `[P]` pueden avanzar en módulos distintos una vez aprobados sus contratos y specs.
- Catálogo y precio aportan evidencia parcial para CA-2, CA-5 y CA-13. V25, V29, V31 y V32 acreditan parte de CA-10. Las pruebas de pedidos y autenticación pueden empezar con tipos y dependencias controladas. El conteo SQL y los E2E cierran cuando estén integrados los módulos que usan. [Evidencia de catálogo](../003-catalogo/tasks.md#evidencia-de-ejecución) · [Evidencia de precio](../004-precio/tasks.md#integración-con-el-catálogo-público) · [Controles integrados](../../docs/PLAN-TP-FINAL.md#integración-del-bloque-de-homero)
- [ ] T038 Verificar todo en `npm test`, `npm run test:seguridad`, `npm run check:security`, `npm run test:e2e` y `npm run typecheck`. Comprobar Codegen, Compose y la comparativa REST/GraphQL en un entorno de test.
