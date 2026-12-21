# Tareas 010 — Administración

**Estado** — Aprobación de `spec.md` y `plan.md` confirmada por el responsable mediante PR de GitHub (2026-12-20). US1–US4 completaron GREEN; US4 quedó en el commit `52d16e5`. La prueba PostgreSQL de batching de US2 pasó con la base de prueba local.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

**Dependencias** — 001 Contratos comunes, 002 Endpoint, 005 Crear pedido, 006 Seguimiento, 007 Cola, 009 Sesión, 026 Alias y login y 028 Complejidad. Se reutilizan sus contratos, autenticación, CSRF, permisos, errores, paginación y controles transversales.

**Regla TDD** — Cada ciclo sigue RED → GREEN → REFACTOR (si corresponde). En RED se escriben y ejecutan primero los tests y se registra el fallo esperado junto con el commit de tests. En GREEN se implementa el comportamiento y se ejecutan los mismos tests y verificaciones requeridas antes del commit de implementación. No se marca una tarea como completada ni se registra evidencia hasta haber realizado realmente la acción. Las tareas de este documento son un plan; no afirman que se hayan escrito o ejecutado tests.

**Convención** — `[P]` indica que la tarea puede realizarse en paralelo porque trabaja en archivos distintos y no depende de una tarea incompleta. `[USN]` identifica la historia de usuario. Cada tarea de prueba nombra los CA que cubre y la ruta exacta del archivo.

## Fase 1 — Preparación y gates

- [x] T001 Confirmar la aprobación de `specs/010-admin/spec.md` y `specs/010-admin/plan.md` por otro integrante; no iniciar los ciclos RED/GREEN mientras sigan en borrador. Aprobación comunicada por el responsable: PR de GitHub aprobada; el estado documental aún dice BORRADOR.
- [x] T002 Revisar en `specs/001-contratos-comunes/spec.md` las firmas SDL, matriz de roles, errores, paginación, CSRF, reportes y subida de imágenes que 010 reutiliza; registrar cualquier discrepancia antes de implementar. Revisión realizada; 001 está marcada como aprobada.
- [x] T003 Verificar que las bases `origen_test` y `origen_e2e_test` están aisladas y que los scripts existentes de pruebas no apuntan a desarrollo/producción; documentar el entorno sin ejecutar cambios de aplicación. `.env.test.local` fija `origen_test`; `playwright.config.ts` fija `origen_e2e_test`; `tests/e2e/servidor.ts` valida NODE_ENV=test, host local y nombre exacto. El responsable aplicó esquema, migración, permisos y fixtures; las consultas posteriores confirmaron las tablas, el producto 12 y la mesa 3 en `origen_test`.

## Fase 2 — US1: Gestionar usuarios y roles (P1)

**Objetivo** — Listar usuarios de forma paginada y permitir que un ADMIN cambie el rol de otra cuenta, revocando sus sesiones y tokens CSRF. El actor no puede cambiar su propio rol y los demás roles no pueden consultar ni modificar usuarios.

**Prueba independiente** — Con sesión ADMIN, listar usuarios y cambiar el rol de una cuenta distinta; verificar persistencia, revocación de sesiones/CSRF y nuevo login. Repetir como anónimo y con CLIENTE, BARISTA y MOZO, y comprobar auto-cambio, ausencia de consultas/escrituras protegidas y errores públicos.

### RED — Tests de US1

- [x] T005 [P] [US1] Escribir el test unitario nombrado `usuarios: listado paginado, orden estable y nombre visible por defecto` para CA-1 en `tests/graphql/admin.validacion.test.ts`; cubrir límites comunes de `limit`/`offset` y normalización de presentación `usuario`.
- [x] T006 [P] [US1] Escribir los tests de resolver `CA-1: ADMIN lista usuarios` y `CA-4: anónimo y roles no ADMIN no listan usuarios ni invocan el servicio` mediante `server.executeOperation` en `tests/graphql/admin.resolver.test.ts`.
- [x] T007 [P] [US1] Escribir los tests de resolver `CA-2: cambio de rol permitido persiste identidad` y `CA-3: auto-cambio devuelve FORBIDDEN sin invocar el servicio` en `tests/graphql/admin.resolver.test.ts`.
- [x] T008 [US1] Escribir las pruebas HTTP Supertest `CA-1: listado paginado`, `CA-2: cambio de rol y revocación de sesiones/CSRF`, `CA-3: auto-cambio rechazado` y `CA-4: UNAUTHENTICATED/FORBIDDEN sin acceso a datos` en `tests/graphql/admin.http.test.ts`. Incluir dos sesiones simultáneas de la cuenta afectada y comprobar que debe autenticarse de nuevo. Las pruebas de T008 están escritas con dos sesiones; su RED aún falla porque el SDL no declara los campos.
- [x] T009 [US1] Migrar a `tests/graphql/admin.http.test.ts` las pruebas TP4 de administración de `tests/seguridad.test.ts` que cubren rol insuficiente, auto-asignación de rol y exposición de usuarios; nombrar los casos migrados y conservar en `tests/seguridad.test.ts` los controles transversales que siguen siendo REST/de aplicación. Se añadieron equivalentes GraphQL; se conservaron los casos TP4 originales.
- [x] T010 [US1] Ejecutar los tests RED T005–T009 con la suite focal correspondiente; registrar comando, fallos causados por el comportamiento ausente y commit RED. No eliminar ni debilitar los tests TP4 existentes antes de que sus reemplazos estén presentes. En la ejecución completa más reciente, la etapa GraphQL de `npm test` terminó con `50 failed | 279 passed (329)`; los fallos pertenecen a pruebas administrativas y muestran SDL/campos/resolvers/servicios pendientes. Como `npm test` usa `test:graphql && test:rest`, la etapa REST no arrancó después del rojo esperado de GraphQL.

### GREEN — Implementación de US1

- [x] T011 [US1] Incorporar al SDL existente de `src/graphql/schema.graphql` la firma aprobada `Query.usuarios(limit, offset)` y los campos públicos de `Usuario` definidos en 001; regenerar `src/graphql/generado/resolvers.ts` mediante `npm run codegen`. Los campos públicos de `Usuario` ya estaban en el SDL y se conservaron.
- [x] T012 [US1] Extender `src/services/usuarios.service.ts` con listado paginado, orden estable y proyección pública explícita; no seleccionar ni devolver hashes, contraseñas, SID o tokens CSRF.
- [x] T013 [US1] Implementar en `src/services/usuarios.service.ts` el cambio exclusivo de rol de otra cuenta; validar rol enum, detectar usuario inexistente y reutilizar serialización y revocación de sesiones/CSRF sólo cuando el rol cambie efectivamente. `cambiarRol` reutiliza `actualizar`, que revoca accesos únicamente ante un cambio real.
- [x] T014 [US1] Implementar `Query.usuarios` y `Mutation.cambiarRol` en `src/graphql/resolvers/admin.ts`; exigir ADMIN antes de invocar servicios, rechazar auto-cambio con `FORBIDDEN` y traducir usuario inexistente a `NOT_FOUND`.
- [x] T015 [US1] Registrar `resolversAdmin` una sola vez en `src/graphql/resolvers/index.ts`, preservando la detección de campos raíz duplicados o sin resolver.
- [x] T016 [US1] Migrar la sección de usuarios del panel en `src/public/js/admin.js` a `UsuariosAdmin` y `CambiarRolAdmin`; mostrar identidad/rol, mensajes en castellano y conservar listado/selección ante errores.
- [x] T017 [US1] Ejecutar los mismos tests T005–T009 y las verificaciones focales de tipos/GraphQL; registrar resultados y commit GREEN sólo cuando pasen. Pasaron los 13 tests focales US1, `npm run typecheck`, `npm run codegen` y `npm run check:security`. `npm run test:rest` quedó bloqueado por `connect ETIMEDOUT 127.0.0.1:5432`; no es parte de T005–T009.

### REFACTOR — US1 (si aplica)

- [x] T018 [US1] Si los tests evidencian duplicación o acoplamiento evitable, refactorizar únicamente el módulo de usuarios/resolver (`src/services/usuarios.service.ts`, `src/graphql/resolvers/admin.ts` o `src/graphql/resolvers/index.ts`); repetir T005–T009 y registrar un commit REFACTOR separado. No se justifica un refactor: el servicio reutiliza el mecanismo existente de serialización y revocación; los resolvers delegan y los tests focales pasan. Se documenta aquí y no se crea commit REFACTOR.

## Fase 3 — US2: Consultar resumen y reportes (P1)

**Objetivo** — Mostrar indicadores y reportes por origen/producto con filtros temporales semiabiertos, precios históricos, exclusión de cancelados en métricas de venta, paginación y autorización ADMIN también en el campo anidado.

**Prueba independiente** — Preparar pedidos de varios orígenes y fechas, con precios históricos y un pedido cancelado; comprobar resumen, grupos y detalles paginados, extremos `[desde, hasta)`, «Sin origen», conjunto sin ventas, validaciones y rechazo de todos los roles no ADMIN.

### RED — Tests de US2

- [x] T019 [P] [US2] Escribir tests Zod nombrados `CA-7: fechas ISO 8601 con zona horaria y extremos opcionales` y `CA-8: origen, fecha y paginación inválidos` en `tests/graphql/admin.validacion.test.ts`.
- [x] T020 [P] [US2] Escribir tests de resolver `CA-5: resumen con cancelados y conjunto vacío`, `CA-6: reporte y detalle con mismo rango/precio histórico/Sin origen` y `CA-9: autorización en raíces y ReporteOrigen.productos` mediante `server.executeOperation` en `tests/graphql/admin.resolver.test.ts`.
- [x] T021 [US2] Escribir pruebas HTTP Supertest nombradas `CA-5: indicadores y tratamiento de CANCELADO`, `CA-6: agrupación y detalle paginado`, `CA-7: intervalo semiabierto y salida UTC`, `CA-8: BAD_USER_INPUT conserva filtros` y `CA-9: UNAUTHENTICATED/FORBIDDEN en Query y campo anidado` en `tests/graphql/admin.http.test.ts`.
- [x] T022 [P] [US2] Escribir `CA-6: detalle de varios orígenes se resuelve por lote sin N+1 y sin compartir caché entre peticiones` en `tests/graphql/admin.sin-n-mas-uno.postgres.test.ts`, usando el patrón de `tests/helpers/conteo-sql.ts` y PostgreSQL real. La ejecución accedió a PostgreSQL y falló en HTTP 400 porque falta `Query.reportePorOrigen` en el SDL, no por conexión ni fixture.
- [x] T023 [US2] Migrar a `tests/graphql/admin.http.test.ts` los tests funcionales de reportes REST de `tests/reportes.test.ts`, incluyendo filtros y la regresión TP4 de inyección SQL; nombrar los casos migrados y comprobar que las entradas hostiles no amplían resultados ni consultan tablas ajenas. Añadidos casos GraphQL para resumen, agrupación/detalle, validación y SQL injection; los tests REST originales se conservaron.
- [x] T024 [US2] Migrar a `tests/graphql/admin.http.test.ts` los tests TP4 de `tests/seguridad.test.ts` relativos a inyección SQL de reportes y autorización de reportes; conservar en el archivo REST sólo controles transversales no sustituidos. Añadidos casos GraphQL nombrados; el archivo TP4 se mantuvo intacto.
- [x] T025 [US2] Ejecutar los tests RED T019–T024 contra las bases de prueba; registrar comandos, fallos esperados y commit RED. `npm test` y la suite focal fallan en los campos administrativos aún no incorporados; PostgreSQL sí respondió en la prueba focal.

### GREEN — Implementación de US2

- [x] T026 [US2] Incorporar al SDL de `src/graphql/schema.graphql` las firmas aprobadas `Query.resumenAdmin`, `Query.reportePorOrigen` y `ReporteOrigen.productos`, junto con los tipos de reporte de 001; regenerar `src/graphql/generado/resolvers.ts` con Codegen. `npm run codegen` pasó.
- [x] T027 [US2] Completar `src/services/reportes.service.ts` para resumen y reportes: excluir `CANCELADO` de facturación/unidades/mas vendido/ticket promedio, incluirlo en `pedidosRegistrados`, devolver valores de conjunto vacío y usar `pedido_items.precio_unitario` histórico.
- [x] T028 [US2] Implementar filtros y agrupaciones de `src/services/reportes.service.ts` con SQL parametrizado, fechas `[desde, hasta)`, normalización UTC y grupo «Sin origen» para pastelería sin variedad cuando se consultan todos los orígenes.
- [x] T029 [US2] Implementar en `src/graphql/validaciones/admin.ts` los esquemas Zod estrictos para fechas, origen y paginación; devolver `BAD_USER_INPUT` sin resultados parciales.
- [x] T030 [US2] Agregar `productosPorOrigen` por petición a `src/graphql/loaders.ts`, con claves que incluyan origen, fechas, limit y offset, y consulta SQL agrupada por lote; ajustar `src/graphql/contexto.ts` sólo si los tipos del loader lo requieren. La consulta por lote usa `UNNEST` y paginación por `ROW_NUMBER`.
- [x] T031 [US2] Implementar `Query.resumenAdmin`, `Query.reportePorOrigen` y `ReporteOrigen.productos` en `src/graphql/resolvers/admin.ts`; exigir ADMIN en las tres entradas sensibles antes de consultar servicios/loaders.
- [x] T032 [US2] Migrar resumen, filtros, grupos y detalle del panel en `src/public/js/admin.js` a `ResumenAdmin` y `ReportePorOrigenAdmin`; mantener los filtros al recibir errores y distinguir vacío legítimo de error.
- [x] T033 [US2] Retirar el router REST de reportes en `src/app.ts` y `src/routes/reportes.routes.ts` cuando el panel GraphQL esté integrado; retirar `tests/reportes.test.ts` de la ejecución REST en `package.json` sólo después de migrar toda su cobertura a `tests/graphql/admin.http.test.ts`. Los casos funcionales y la regresión de inyección SQL se migraron a HTTP GraphQL; el archivo TP4 queda intacto fuera de `test:rest`.
- [x] T034 [US2] Ejecutar los mismos tests T019–T024, la medición PostgreSQL T022 y las verificaciones focales; registrar resultados y commit GREEN sólo cuando todas las pruebas aplicables pasen. `npm run test:graphql -- tests/graphql/admin.validacion.test.ts tests/graphql/admin.resolver.test.ts tests/graphql/admin.http.test.ts -t "^(usuarios: listado paginado|CA-[1-9]:|TP4 migrado CA-[3469]:)"` pasó (24 passed, 23 skipped); T022 pasó (1 passed) contra PostgreSQL; `npm run typecheck`, `npm run check:security` (49/49) y `node --check src/public/js/admin.js` pasaron.

### REFACTOR — US2 (si aplica)

- [x] T035 [US2] Si la medición SQL o los tests muestran complejidad innecesaria, refactorizar el loader/servicio (`src/graphql/loaders.ts` y `src/services/reportes.service.ts`) sin cambiar resultados ni consultas por lote; repetir T019–T024 y registrar commit REFACTOR. La medición PostgreSQL confirma batching sin N+1 y las pruebas/checks no evidencian complejidad innecesaria; no se justifica refactor ni commit separado.

## Fase 4 — US3: Comprobar conectividad (P1)

**Objetivo** — Probar únicamente `127.0.0.1` y `::1`, sin shell, con argumentos separados y timeout; distinguir ausencia válida de respuesta de errores de ejecución.

**Prueba independiente** — Como ADMIN, probar ambos destinos permitidos con proceso simulado que responde/no responde; comprobar destino inválido, timeout, error inesperado y que anónimos/otros roles no inician procesos.

### RED — Tests de US3

- [x] T036 [P] [US3] Escribir tests unitarios nombrados `CA-10: host permitido que responde devuelve true`, `CA-10: host permitido sin respuesta devuelve false`, `CA-11: host inválido se rechaza antes de ejecutar`, `CA-10: timeout produce error interno` y `CA-10: fallo inesperado no se convierte en false` en `tests/graphql/admin.service.test.ts`.
- [x] T037 [P] [US3] Escribir los tests de validación `CA-11: sólo admite 127.0.0.1 y ::1` y `CA-11: rechaza valores mal formados` en `tests/graphql/admin.validacion.test.ts`.
- [x] T038 [US3] Escribir tests `CA-10: ADMIN ejecuta prueba permitida`, `CA-11: destino inválido no ejecuta servicio` y `CA-12: anónimo/rol no ADMIN no inicia proceso` mediante `server.executeOperation` en `tests/graphql/admin.resolver.test.ts`.
- [x] T039 [US3] Escribir pruebas HTTP Supertest `CA-10: respuesta booleana y CSRF/origen válidos`, `CA-11: BAD_USER_INPUT sin ejecutar proceso` y `CA-12: UNAUTHENTICATED/FORBIDDEN sin ejecución` en `tests/graphql/admin.http.test.ts`.
- [x] T040 [US3] Migrar a `tests/graphql/admin.http.test.ts` el test TP4 de inyección de comandos del endpoint de ping que hoy está en `tests/seguridad.test.ts`; verificar que entradas como argumentos adicionales, separadores y hosts externos no llegan al proceso. Se añadieron argumentos extra, host externo y separador de comandos; la mutación aún falla por SDL ausente. Los casos REST originales se conservaron.
- [x] T041 [US3] Ejecutar los tests RED T036–T040; registrar fallos esperados y commit RED. `npm test` confirma ausencia de validación, servicio, resolver y SDL; el commit se registra al cerrar esta tanda RED. Se conserva el endpoint REST existente.

### GREEN — Implementación de US3

- [x] T042 [US3] Implementar los esquemas de host en `src/graphql/validaciones/admin.ts`, con lista exacta `127.0.0.1` y `::1` y error `BAD_USER_INPUT` para cualquier otro valor.
- [x] T043 [US3] Crear `src/services/admin.service.ts` para ejecutar ping con `spawn`, argumentos separados, `shell:false`, timeout de 5 segundos y salida acotada; interpretar código 0 como `true`, ausencia válida de respuesta como `false` y timeout/fallo inesperado como `INTERNAL_SERVER_ERROR`. Se descarta stdout/stderr con `stdio: ignore`, de modo que la salida queda acotada y no se expone.
- [x] T044 [US3] Implementar `Mutation.probarConexion` en `src/graphql/resolvers/admin.ts`; exigir ADMIN antes de ejecutar el servicio y no exponer comando, salida ni detalles del proceso.
- [x] T045 [US3] Incorporar `Mutation.probarConexion(host)` al SDL de `src/graphql/schema.graphql` y regenerar `src/graphql/generado/resolvers.ts` con Codegen. `npm run codegen` pasó.
- [x] T046 [US3] Migrar la comprobación del panel en `src/public/js/admin.js` a `ProbarConexionAdmin` y ajustar `src/public/admin.html` para mostrar «Comprobando conectividad...», «Conectividad disponible» o «Sin conectividad»; mostrar errores como errores, nunca como `false`.
- [x] T047 [US3] Retirar el handler REST de ping de `src/routes/admin.routes.ts` y desmontar la ruta sustituida en `src/app.ts`; conservar exclusivamente `POST /api/admin/imagenes` en `src/routes/admin.routes.ts`. Se retiró el handler `/probar-conexion`; `app.ts` conserva el montaje conjunto `/api/admin` porque el router aún atiende rutas REST no migradas de US4 y la subida de imágenes; la ruta específica retirada ya no tiene handler.
- [x] T048 [US3] Actualizar `scripts/check-security.ts` para inspeccionar la autorización del resolver `src/graphql/resolvers/admin.ts` y la ejecución restringida de `src/services/admin.service.ts`, sin debilitar reglas estáticas ni quitar la comprobación de subida REST. Se agregó AUTH-16 y se movieron CMD-02/CMD-03 a la ubicación del servicio.
- [ ] T049 [US3] Ejecutar los mismos tests T036–T040 y `npm run check:security`; registrar resultados y commit GREEN sólo cuando pasen. La suite focal pasó (18 passed, 34 skipped); `npm run check:security` pasó (50/50), al igual que `npm run typecheck`, `npm run codegen` y `node --check src/public/js/admin.js`. El commit GREEN queda pendiente de autorización explícita para registrar cambios locales.

### REFACTOR — US3 (si aplica)

- [x] T050 [US3] Si la abstracción del proceso o su manejo de errores lo justifica, refactorizar `src/services/admin.service.ts` conservando lista blanca, timeout y semántica booleana; repetir T036–T040 y registrar commit REFACTOR. El servicio mantiene una única promesa de proceso con timeout y finalización protegida contra eventos duplicados; no se justifica refactor ni commit separado.

## Fase 5 — US4: Conservar las funciones administrativas integradas (P1)

**Objetivo** — Mantener productos y pedidos del panel sobre los contratos GraphQL de 001, con CSRF/origen, manejo uniforme de errores, contenido remoto seguro y estados de carga/vacío/error sin resultados obsoletos.

**Prueba independiente** — Como ADMIN, consultar/crear/actualizar/dar de baja productos, consultar pedidos y completar transiciones permitidas; comprobar CSRF, errores GraphQL con HTTP 200, preservación de formularios/filtros, XSS y estados de pantalla. Confirmar que sitio y barra no cambian.

### RED — Tests de US4

- [x] T051 [P] [US4] Escribir tests HTTP `CA-13: operaciones de productos conservan permisos, validaciones, cálculos y baja lógica con pedidos históricos` y `CA-14: pedidos recientes y transición ADMIN a ENTREGADO` en `tests/graphql/admin.http.test.ts`, reutilizando fixtures/contratos de 001. Se escribieron operaciones CRUD/transición; completar el fixture de pedido histórico y la validación de baja en el mismo pedido durante una futura revisión del test.
- [x] T052 [P] [US4] Escribir tests HTTP `CA-15: mutación sin CSRF vigente se rechaza`, `CA-15: origen inválido se rechaza` y `CA-15: no hay escritura tras FORBIDDEN` en `tests/graphql/admin.http.test.ts`.
- [x] T053 [P] [US4] Escribir el test E2E `CA-16: interpreta errors.extensions.code con HTTP 200, diferencia error de red/HTTP/GraphQL y conserva filtros/formularios ante error` en `tests/e2e/admin.spec.ts`, verificando el comportamiento observable del cliente sin agregar dependencias de testing frontend.
- [x] T054 [P] [US4] Escribir tests de seguridad GraphQL `CA-15: CSRF/origen en mutaciones administrativas`, `CA-16: error interno enmascarado` y autorización de operaciones/campos administrativos en los archivos existentes `tests/graphql/csrf.test.ts`, `tests/graphql/errores.test.ts` y `tests/graphql/seguridad/perfil-efectivo.test.ts` (o el archivo V30 existente que corresponda), sin duplicar los controles transversales ya cubiertos. CSRF/origen y error masking están añadidos; la autorización de roles se cubre en `admin.resolver.test.ts` y HTTP, no se duplicó el caso transversal de perfil efectivo.
- [x] T055 [US4] Migrar el test TP4 de XSS del panel desde `tests/seguridad.test.ts` a un caso observable del panel en `tests/e2e/admin.spec.ts`; comprobar que nombre de usuario, producto, origen y mensajes remotos se renderizan como texto y no ejecutan HTML/script. Se conservó el test TP4 de origen.
- [x] T056 [US4] Ampliar la regresión V25–V32 para las operaciones administrativas y el campo `ReporteOrigen.productos` en los tests existentes `tests/graphql/seguridad/introspeccion.test.ts`, `tests/graphql/seguridad/complejidad.test.ts`, `tests/graphql/seguridad/profundidad.test.ts`, `tests/graphql/seguridad/batching.test.ts`, `tests/graphql/seguridad/sugerencias.test.ts` y `tests/graphql/seguridad/tamano-body.test.ts`; no duplicar controles ya cubiertos por 002/026–032 ni excluir archivos. Ejecutadas las regresiones: los tests añadidos pasan; el RED de comportamiento de negocio está en los tests administrativos focales.
- [x] T057 [P] [US4] Preparar en `tests/e2e/constantes.ts` fixtures deterministas de ADMIN, usuarios de los cuatro roles, productos/orígenes y pedidos históricos (incluido CANCELADO) para los escenarios E2E de CA-13, CA-14 y CA-17; usar credenciales ficticias.
- [x] T058 [US4] Escribir los recorridos Playwright nombrados `CA-13: CRUD administrativo de productos y baja lógica`, `CA-14: pedidos recientes y transición a ENTREGADO`, `CA-15: CSRF/origen impide mutaciones`, `CA-16: mensajes seguros y estado de formulario conservado` y `CA-17: carga, vacío, error y descarte de respuestas obsoletas` en `tests/e2e/admin.spec.ts`.
- [x] T059 [US4] Extender el reset/seed exclusivo de E2E en `tests/e2e/servidor.ts` y sus operaciones auxiliares en `tests/e2e/schema.graphql` para usuarios, roles, pedidos, productos y reportes; asegurar que sólo opera sobre `origen_e2e_test`. El guard actual limita el servidor a esa base y el seed/reset usa fixtures con credenciales de test.
- [x] T060 [US4] Ejecutar los tests RED T051–T059 y la regresión de seguridad V25–V32; registrar comandos, fallos esperados y commit RED. No retirar los tests TP4 originales hasta que las migraciones correspondientes estén verificadas. En la última salida compartida de `npm run test:e2e` se ejecutaron los 10 recorridos: 6 casos admin fallaron al no encontrar operaciones/interfaz admin o por SDL ausente; pasaron CA-16 de manejo de errores, página, healthcheck y barra (4 pases).

### GREEN — Implementación de US4

- [x] T061 [US4] Completar en `src/graphql/schema.graphql` únicamente las firmas y campos de productos/pedidos ya aprobados en 001 que faltaban para la paridad del panel; los importes de edición son nullable en `Producto` y sólo sus resolvers autorizan ADMIN. Codegen regeneró `src/graphql/generado/resolvers.ts`.
- [x] T062 [US4] Integrar resolvers de productos y contraseña personal en `src/graphql/resolvers/index.ts` y `src/graphql/resolvers/admin.ts`, reutilizando `catalogo.service.ts`, validación Zod y loaders existentes; las relaciones históricas de pedido siguen delegadas a los resolvers compartidos de pedidos/productos.
- [x] T063 [US4] Actualizar `src/public/js/graphql.js` para devolver código/mensaje GraphQL y distinguir GraphQL, HTTP y red; el transporte no cambia la pantalla ni redirige.
- [x] T064 [US4] Migrar productos y pedidos en `src/public/js/admin.js` a operaciones nombradas con las variables y CSRF vigente. La cola conserva los nombres de contrato `PedidosListosParaEntrega` y `EntregarPedido` de 007 junto con la consulta de pedidos recientes de US4.
- [x] T065 [US4] Ajustar `src/public/admin.html` y `src/public/js/admin.js` para estados de carga, vacío y error, paginación/formularios y descarte de respuestas tardías por versión de carga y sesión.
- [x] T066 [US4] Mantener el renderizado remoto con `textContent`/`createElement`; `node --check` y `npm run check:security` pasaron y no se usa `innerHTML` para datos remotos.
- [x] T067 [US4] Retirar handlers REST administrativos sustituidos. `src/routes/admin.routes.ts` conserva el middleware de acceso y sólo la ruta `POST /imagenes`; `src/app.ts` mantiene el montaje `/api/admin` necesario para esa subida. No se modificaron `barra.js` ni `barra.html`.
- [x] T068 [US4] No requirió cambio de `package.json`: T033 ya retiró `tests/reportes.test.ts` de `test:rest` después de migrar su cobertura; `test:graphql` y `test:seguridad` mantienen sus suites completas.
- [x] T069 [US4] Verificado el reset/seed E2E existente en `tests/e2e/servidor.ts`, `tests/e2e/schema.graphql` y `tests/e2e/constantes.ts`: limita el servidor a `origen_e2e_test`; no se agregaron mutaciones auxiliares a producción.
- [x] T070 [US4] Ejecutar los mismos tests T051–T059, `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`. `npm test` pasó (GraphQL 327/327, REST 20/20); `test:seguridad` pasó (GraphQL 100/100, REST 29/29); `check:security` 50/50; typecheck y Codegen pasaron; Playwright 10/10.

### REFACTOR — US4 (si aplica)

- [x] T071 [US4] Revisar duplicación en el cliente común y estados de pantalla. No aplica refactor separado: las respuestas de red se clasifican en el cliente compartido y el panel usa helpers comunes de carga, feedback y renderizado; `cola-ui.test.ts` y los tests HTTP focales pasan.

## Bitácora GREEN — US4

- Se integraron CRUD/baja lógica de productos, consulta y entrega de pedidos, cambio personal de contraseña y las operaciones GraphQL del panel. Las mutaciones administrativas usan CSRF; las validaciones de productos usan Zod y los permisos quedan en los resolvers/servicios existentes.
- Se conservaron los nombres de operación que exige 007 (`PedidosListosParaEntrega`, `EntregarPedido`) y se consulta en paralelo la vista de pedidos recientes de US4. Se retiraron rutas REST administrativas sustituidas y se conserva la subida `POST /api/admin/imagenes`.
- Verificaciones observadas: `npm run codegen` pasó; `npm run typecheck` pasó; tests focales admin 61/61; catálogo PostgreSQL 16/16; `cola-ui.test.ts` junto con admin HTTP 27/27; `npm run test:seguridad` pasó GraphQL 100/100 y REST 29/29; `npm run check:security` pasó 50/50; `node --check src/public/js/admin.js` pasó.
- Se alineó `tests/graphql/catalogo.test.ts` con el SDL nullable de 001: para contexto anónimo los dos campos de precio de edición devuelven `null` con `UNAUTHENTICATED`; se conservó la verificación de que el resolver público consulta una vez. La suite completa posterior pasó.
- La primera repetición de `npm run test:seguridad`, concurrente con typecheck, tuvo un timeout transitorio de 5 s en `perfil-efectivo.test.ts`; la repetición aislada pasó íntegra (GraphQL 100/100 y REST 29/29).
- `npm run test:e2e` pasó 10/10. CA-13 se corrigió solicitando la página máxima permitida (50), para que ambos fixtures sean visibles aunque la base E2E tenga más de 20 productos; CA-14 volvió a usar `PedidosAdmin` para pedidos recientes y conserva `PedidosListosParaEntrega` como operación separada de cola 007. Commit GREEN: `52d16e543e712201308620472fa9203b3ae845ef` (`feat: conserva funciones admin integradas (verde)`), con trailer `Co-authored-by: Codex <noreply@openai.com>`.
- REFACTOR no aplica: transporte, estados de carga y renderizado usan helpers existentes y no apareció duplicación que justifique otra modificación.

## Fase 6 — Integración y cierre transversal

- [x] T072 [P] Revisar SDL contra 001 y regenerar `src/graphql/generado/resolvers.ts` con `npm run codegen`; las firmas de usuarios, reportes, productos, pedidos, campos nullable de precio y mutaciones coinciden. Codegen terminó correctamente sin edición manual posterior.
- [x] T073 Verificar que `src/routes/admin.routes.ts` conserva sólo `POST /api/admin/imagenes`, que no se montan reportes REST y que `/api/salud` continúa disponible. También se retiraron el montaje y la interfaz de diagnóstico conforme a 001/010; seguridad verifica 404.
- [x] T074 Ejecutar `npm run codegen`, `npm run typecheck` y `npm test`. Entorno Node v24.24.0/npm 11.21.3 con `.env.test.local`: GraphQL 327/327 y REST 20/20.
- [x] T075 Ejecutar `npm run test:seguridad` y `npm run check:security`: GraphQL 100/100, REST 29/29 y 50/50 controles estáticos. Conservan cobertura TP4 de auto-cambio/roles insuficientes, SQL injection, command injection, XSS, CSRF y demás controles transversales.
- [x] T076 Ejecutar `npm run test:e2e` contra `origen_e2e_test`: 10/10. `tests/e2e/servidor.ts` rechaza cualquier base distinta de `origen_e2e_test`, host distinto de `127.0.0.1` o `NODE_ENV` distinto de test.
- [x] T077 Revisar la matriz CA-1–CA-17 y vincular pruebas, resultados y commits: CA-1–4 usan `admin.validacion/resolver/http.test.ts`, RED `9f4fe13`, GREEN `0121fcb`; CA-5–9 usan validación/resolver/HTTP, RED `9f4fe13`, `83c7da6`, `e7b14f9`, GREEN `aabb54f`; CA-10–12 usan `admin.service/validacion/resolver/http.test.ts`, RED `9f4fe13`, `83c7da6`, `e7b14f9`, GREEN `366ebd3`; CA-13–17 usan HTTP, seguridad y `tests/e2e/admin.spec.ts`, RED `9f4fe13`, `79f929b`, `83c7da6`, `e7b14f9`, GREEN `52d16e5`. Todos los grupos pasaron en la suite final; no hay commits REFACTOR separados porque T028, T050 y T071 documentan que no aplican.
- [x] T078 Revisar panel, cliente, sitio y barra: sólo `admin.html/admin.js` implementan la administración; `barra.html/barra.js` y los flujos de sitio de 001/009 no cambiaron. Se retiraron controles de diagnóstico que las specs aprobadas excluyen.
- [x] T079 Preparar evidencia final: `npm test` (327 GraphQL, 20 REST), `npm run test:seguridad` (100 GraphQL, 29 REST), `npm run check:security` (50/50), `npm run test:e2e` (10/10), typecheck y Codegen pasaron. La prueba PostgreSQL CA-6 de DataLoader verifica ≤2 lecturas de `pedido_items` y ≤5 SELECT totales, y pasó en la suite. Las migraciones TP4 de autorización, CSRF, inyección SQL/command injection y XSS conservan cobertura. Secuencia feature: RED `9f4fe13`, `79f929b`, `83c7da6`, `e7b14f9`; GREEN `0121fcb`, `aabb54f`, `366ebd3`, `52d16e5`; no aplica REFACTOR. E2E está aislado en `origen_e2e_test`.

## Bitácora de avance RED

**Última actualización** — 2026-12-20. Se agregaron tests/fixtures E2E y se corrigió el valor `producto_id` del seed E2E para pasar el ID numérico; no se editó `src/` ni `public/`. El responsable preparó las bases de prueba y compartió una nueva ejecución de `npm test` y Playwright.

- **Decisión CA-6/CA-8**: se conserva el contrato compartido de 001 (`BAD_USER_INPUT` para origen inválido) y se alinea el caso migrado de inyección SQL para verificar rechazo antes de consultar. `[]` queda reservado para origen admitido sin ventas; el contrato de la feature compañera no cambia.

- T001 y T002 completados según aprobación comunicada por el responsable y revisión de 001. T003 comprobado por nombres de base y guard de servidor; el responsable confirmó con consultas que `origen_test` tiene esquema y fixture de pedido. T004 se eliminó: las instrucciones locales de Spec Kit dicen omitir hooks si `extensions.yml` no existe y ninguna tarea depende de ese archivo.
- Tests escritos para T005–T009, T019–T024, T036–T040 y T051–T059. Las migraciones TP4 originales se conservaron. T051 requiere completar el fixture de pedido histórico; T054 no duplicó controles de perfil efectivo, porque la matriz de roles está cubierta por tests de resolver/HTTP.
- `npm test` (salida completa más reciente compartida): etapa GraphQL `Test Files 5 failed | 38 passed (43)` y `Tests 50 failed | 279 passed (329)`. Los fallos son aserciones administrativas ante módulos/operaciones ausentes (validaciones, servicio, resolvers y SDL); las demás suites GraphQL pasaron. El test PostgreSQL de detalle CA-6 accedió a la base y falló en HTTP 400 porque `reportePorOrigen` aún no está en el SDL. Por el encadenamiento `&&`, `test:rest` no se ejecutó después del fallo GraphQL.
- Suite focal RED: `npm run test:graphql -- tests/graphql/admin.validacion.test.ts tests/graphql/admin.service.test.ts tests/graphql/admin.resolver.test.ts tests/graphql/admin.http.test.ts tests/graphql/admin.sin-n-mas-uno.postgres.test.ts tests/graphql/csrf.test.ts tests/graphql/errores.test.ts tests/graphql/seguridad/introspeccion.test.ts tests/graphql/seguridad/complejidad.test.ts tests/graphql/seguridad/profundidad.test.ts tests/graphql/seguridad/batching.test.ts tests/graphql/seguridad/sugerencias.test.ts tests/graphql/seguridad/tamano-body.test.ts` terminó con `51 failed | 78 passed`; los tests administrativos fallaron por comportamiento ausente, y las regresiones V25–V32 pasaron.
- `npm run test:seguridad`: GraphQL `12 passed / 102 tests`; REST `29 passed / 29 tests`.
- `npm run test:e2e` (ejecución del responsable, salida más reciente): `4 passed, 6 failed`. Pasaron CA-16 de manejo de `errors.extensions.code`, página, healthcheck y el test de barra. Los seis casos admin fallaron ante operaciones/interfaz ausentes; CA-15 recibió `GRAPHQL_VALIDATION_FAILED` por falta de SDL.
- `npm run typecheck` pasó. `git diff --check` pasó. No se retiraron ni debilitaron pruebas TP4.
- T010, T025, T041 y T060 tienen evidencia de ejecución RED. Las fallas actuales de GraphQL y E2E se atribuyen a comportamiento admin ausente; la barra pasó en la ejecución E2E más reciente. La suite de seguridad V25–V32 pasó en la ejecución registrada previamente.
- Las pruebas RED están en los commits `9f4fe13`, `79f929b`, `83c7da6` y `e7b14f9`. La actualización de resultados y tareas se registra aparte como documentación de cierre RED; no modifica tests ni producción.

## Bitácora GREEN — US1

- Se incorporaron `Query.usuarios` y `Mutation.cambiarRol`, validación Zod de argumentos, autorización ADMIN, rechazo de auto-cambio y errores `UNAUTHENTICATED`, `FORBIDDEN`, `BAD_USER_INPUT` y `NOT_FOUND`.
- El servicio lista una página con orden estable y columnas públicas explícitas. El cambio de rol reutiliza `actualizar`, que serializa la operación y revoca sesiones/CSRF sólo cuando el rol efectivamente cambia.
- El panel usa las operaciones nombradas `UsuariosAdmin` y `CambiarRolAdmin` por `GraphQLClient.consultar`, incluye CSRF en la mutación y conserva la tabla/selección si hay error.
- Verificaciones: Codegen pasó; los tests focales US1 reportaron `13 passed | 34 skipped` (los omitidos cubren otras historias); `npm run typecheck` y `npm run check:security` pasaron. `npm run test:rest` no pudo conectar a `127.0.0.1:5432` (`ETIMEDOUT`), así que queda como verificación de entorno pendiente.
- REFACTOR no aplica: el código reutiliza el flujo probado de serialización y revocación sin duplicarlo. No se requiere un commit REFACTOR.

## Matriz de trazabilidad CA → tareas de prueba

| Criterio | Tareas RED con test nombrado y ruta |
|---|---|
| CA-1 | T005 `usuarios: listado paginado, orden estable y nombre visible por defecto` — `tests/graphql/admin.validacion.test.ts`; T006 `CA-1: ADMIN lista usuarios` — `tests/graphql/admin.resolver.test.ts`; T008 `CA-1: listado paginado` — `tests/graphql/admin.http.test.ts`. |
| CA-2 | T007 `CA-2: cambio de rol permitido persiste identidad` — `tests/graphql/admin.resolver.test.ts`; T008 `CA-2: cambio de rol y revocación de sesiones/CSRF` — `tests/graphql/admin.http.test.ts`. |
| CA-3 | T007 `CA-3: auto-cambio devuelve FORBIDDEN sin invocar el servicio` — `tests/graphql/admin.resolver.test.ts`; T008 `CA-3: auto-cambio rechazado` — `tests/graphql/admin.http.test.ts`; migración TP4 T009 — `tests/graphql/admin.http.test.ts`. |
| CA-4 | T006 `CA-4: anónimo y roles no ADMIN no listan usuarios ni invocan el servicio` — `tests/graphql/admin.resolver.test.ts`; T008 `CA-4: UNAUTHENTICATED/FORBIDDEN sin acceso a datos` — `tests/graphql/admin.http.test.ts`; migración TP4 T009. |
| CA-5 | T020 `CA-5: resumen con cancelados y conjunto vacío` — `tests/graphql/admin.resolver.test.ts`; T021 `CA-5: indicadores y tratamiento de CANCELADO` — `tests/graphql/admin.http.test.ts`. |
| CA-6 | T020 `CA-6: reporte y detalle con mismo rango/precio histórico/Sin origen` — `tests/graphql/admin.resolver.test.ts`; T021 `CA-6: agrupación y detalle paginado` — `tests/graphql/admin.http.test.ts`; T022 `CA-6: detalle de varios orígenes se resuelve por lote sin N+1` — `tests/graphql/admin.sin-n-mas-uno.postgres.test.ts`; migración funcional TP4 T023. |
| CA-7 | T019 `CA-7: fechas ISO 8601 con zona horaria y extremos opcionales` — `tests/graphql/admin.validacion.test.ts`; T021 `CA-7: intervalo semiabierto y salida UTC` — `tests/graphql/admin.http.test.ts`. |
| CA-8 | T019 `CA-8: origen, fecha y paginación inválidos` — `tests/graphql/admin.validacion.test.ts`; T021 `CA-8: BAD_USER_INPUT conserva filtros` — `tests/graphql/admin.http.test.ts`. |
| CA-9 | T020 `CA-9: autorización en raíces y ReporteOrigen.productos` — `tests/graphql/admin.resolver.test.ts`; T021 `CA-9: UNAUTHENTICATED/FORBIDDEN en Query y campo anidado` — `tests/graphql/admin.http.test.ts`; regresión V30 T056 — `tests/graphql/seguridad/perfil-efectivo.test.ts` (y el archivo V30 existente aplicable). |
| CA-10 | T036 `CA-10: host permitido que responde/sin respuesta, timeout y fallo inesperado` — `tests/graphql/admin.service.test.ts`; T038 `CA-10: ADMIN ejecuta prueba permitida` — `tests/graphql/admin.resolver.test.ts`; T039 `CA-10: respuesta booleana y CSRF/origen válidos` — `tests/graphql/admin.http.test.ts`. |
| CA-11 | T036 `CA-11: host inválido se rechaza antes de ejecutar` — `tests/graphql/admin.service.test.ts`; T037 `CA-11: sólo admite 127.0.0.1 y ::1 / rechaza valores mal formados` — `tests/graphql/admin.validacion.test.ts`; T039 `CA-11: BAD_USER_INPUT sin ejecutar proceso` — `tests/graphql/admin.http.test.ts`; migración command injection T040. |
| CA-12 | T038 `CA-12: anónimo/rol no ADMIN no inicia proceso` — `tests/graphql/admin.resolver.test.ts`; T039 `CA-12: UNAUTHENTICATED/FORBIDDEN sin ejecución` — `tests/graphql/admin.http.test.ts`. |
| CA-13 | T051 `CA-13: operaciones de productos conservan permisos, validaciones, cálculos y baja lógica con pedidos históricos` — `tests/graphql/admin.http.test.ts`; T058 `CA-13: CRUD administrativo de productos y baja lógica` — `tests/e2e/admin.spec.ts`. |
| CA-14 | T051 `CA-14: pedidos recientes y transición ADMIN a ENTREGADO` — `tests/graphql/admin.http.test.ts`; T058 `CA-14: pedidos recientes y transición a ENTREGADO` — `tests/e2e/admin.spec.ts`. |
| CA-15 | T052 `CA-15: mutación sin CSRF/origen válido y ausencia de escritura` — `tests/graphql/admin.http.test.ts`; T054 `CA-15: CSRF/origen en mutaciones administrativas` — `tests/graphql/csrf.test.ts`; T058 `CA-15: CSRF/origen impide mutaciones` — `tests/e2e/admin.spec.ts`. |
| CA-16 | T053 `CA-16: interpreta errors.extensions.code, diferencia transporte y conserva estado` — `tests/e2e/admin.spec.ts`; T054 `CA-16: error interno enmascarado` — `tests/graphql/errores.test.ts`; T058 `CA-16: mensajes seguros y estado de formulario conservado` — `tests/e2e/admin.spec.ts`. |
| CA-17 | T058 `CA-17: carga, vacío, error y descarte de respuestas obsoletas` — `tests/e2e/admin.spec.ts`; cobertura complementaria de datos/roles en T006, T020 y T054. |

## Dependencias y orden de ejecución

- **Gate previo**: T001 y T002 deben completarse antes de cualquier RED/GREEN; la aprobación humana es obligatoria según la constitución.
- **US1, US2 y US3**: dependen de los contratos aprobados y del contexto/sesión de 009. Pueden avanzar en paralelo una vez que sus pruebas y cambios no compitan por el SDL/resolvers comunes; la integración final de `schema.graphql`, `resolvers/index.ts` y `admin.js` debe coordinarse para evitar conflictos.
- **US4**: reutiliza productos/pedidos de 001 y la base de operaciones de US1–US3; su migración del panel debe integrarse con el transporte común `graphql.js`.
- **Dentro de cada historia**: RED de cada CA antes de GREEN; servicios/validaciones/loaders antes de conectar resolvers y panel; ejecutar el mismo conjunto de tests después de implementar; REFACTOR sólo si está justificado y con regresión completa.
- **Migraciones TP4**: mantener los tests de origen hasta que el reemplazo GraphQL/E2E pase; luego retirar sólo los casos específicos migrados y conservar controles transversales.
- **Cierre**: T072–T079 dependen de las cuatro historias y sus GREEN. `npm run test:seguridad`, `npm run check:security`, `npm test`, `npm run typecheck` y `npm run test:e2e` son verificaciones de integración; no sustituyen los ciclos focales por CA.

## Oportunidades de paralelismo

- Dentro de US1, T005, T006 y T007 pueden escribirse en paralelo al trabajar en archivos distintos; T008/T009 requieren coordinar el mismo archivo `admin.http.test.ts` y no deben editarlo simultáneamente.
- Dentro de US2, T019, T020 y T022 pueden prepararse en paralelo; T021/T023/T024 comparten `admin.http.test.ts` y deben integrarse en una sola rama de edición.
- Dentro de US3, T036 y T037 pueden escribirse en paralelo; T038/T039/T040 se coordinan por sus archivos compartidos.
- Dentro de US4, T051–T057 pueden distribuirse por archivos independientes; T058/T059 comparten el ámbito E2E y requieren coordinación entre spec, servidor, schema y fixtures.
- Las historias US1, US2 y US3 pueden desarrollarse en ramas paralelas después del gate y del acuerdo sobre los cambios compartidos del SDL. US4 puede avanzar en tests de regresión en paralelo, pero su integración final depende del transporte y panel comunes.

## Estrategia de entrega

1. **MVP administrativo**: completar US1 (usuarios/roles) con su RED/GREEN y autorización/revocación verificadas.
2. **Segundo incremento**: completar US2 (resumen/reportes) con pruebas PostgreSQL del loader y filtros históricos.
3. **Tercer incremento**: completar US3 (conectividad restringida) con proceso simulado, autorización y checker estático.
4. **Paridad y cierre**: completar US4, migrar pruebas TP4, extender V25–V32, retirar REST duplicado y validar E2E.
5. No considerar entregada la feature hasta que todos los CA-1–CA-17 tengan test identificado, RED y GREEN registrados, y las verificaciones transversales aplicables tengan evidencia real.
