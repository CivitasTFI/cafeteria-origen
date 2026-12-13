# Tareas 007 — Cola de la barra y transiciones

**Estado** — BORRADOR — NO APROBADO.

**Entradas** — [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md) y [contracts/cola.md](contracts/cola.md).

## Reglas de ejecución

- Completar la aprobación documental antes de iniciar estas tareas. No escribir implementación antes de concluir los tests RED de ambas historias.
- Ejecutar los comandos de pruebas según [quickstart.md](quickstart.md). Las pruebas automatizadas corren en el host y usan PostgreSQL local dedicado a pruebas; Docker Compose queda para el desarrollo de la aplicación.
- Registrar comandos y resultados reales. Un error de configuración o infraestructura no cuenta como RED. Registrar por separado los commits `test: ... (rojo)` y `feat: ... (verde)` según [AGENTS.md](../../AGENTS.md); no crear commits hasta contar con autorización expresa.
- Las restricciones de datos se definen en [data-model.md](data-model.md). Cuando una tarea implementa esos campos, cita explícitamente sus definiciones canónicas en la descripción.

## Fase 1: Preparación compartida

**Propósito**: habilitar las pruebas HTTP, de navegador y de bases locales descartables, sin implementar comportamiento de la cola.

- [x] T001 Fijar `@playwright/test` como dependencia exacta de desarrollo en `package.json` y `package-lock.json`, y agregar el script `test:e2e` que ejecuta `playwright test`.
- [x] T002 Documentar la instalación local de Chromium con la versión de Playwright fijada; ejecutar Playwright desde el host, sin imagen de navegador ni runner Docker.
- [x] T003 Crear `playwright.config.ts` con `webServer` en el host, URL loopback, Chromium, selección de los tests E2E y reporte de resultados.
- [x] T004 Preparar las bases PostgreSQL locales `origen_test`, `origen_catalogo_test` y `origen_e2e_test` separadas de la base de desarrollo; aplicar esquema, migración y permisos.
- [x] T005 Ejecutar la configuración local de Playwright y comprobar que el servidor E2E usa `origen_e2e_test` sin exponerla al servidor de desarrollo.

**Avance de infraestructura** — `@playwright/test` 1.66.0 y Chromium están instalados; las bases de pruebas locales se prepararon y el servidor E2E usa `origen_e2e_test`, enlazado sólo a loopback. `tests/e2e/schema.graphql` agrega las mutaciones de fixtures únicamente al servidor de pruebas. El recorrido de barra reinicia y siembra la base antes de iniciar sesión como barista.

**Validación del harness** — `npm run typecheck`: código 0. `npm run test:e2e`: los dos smoke tests pasan; el E2E de barra falla como RED esperado porque todavía no existe `/barra.html`.

## Fase 2: Base de pruebas E2E

**Propósito**: proporcionar un servidor real y fixtures reiniciables exclusivos del entorno E2E antes de escribir los recorridos de usuario.

- [x] T006 Crear `tests/e2e/servidor.ts` y `tests/e2e/schema.graphql` para servir los recursos reales y componer los resolvers de negocio contra `origen_e2e_test`; agregar `resetear` y `sembrar` sólo a este SDL de test y garantizar su ejecución antes de cada test.

## Fase 3: RED — US1 Consultar y preparar pedidos en la barra (P1, MVP)

**Objetivo**: definir primero las pruebas de lectura autorizada, experiencia de barra y preparación.

**Prueba independiente**: con datos aislados en `PENDIENTE` y `EN_PREPARACION`, ejecutar las operaciones de cola con roles permitidos y rechazados, comprobar campos, orden y paginación, y llevar un pedido hasta `LISTO`.

- [x] T007 [P] [US1] Agregar el test nombrado «SDL conserva las firmas, argumentos, tipos y nulabilidad de las operaciones de cola» para CA-1, CA-4, CA-5 y CA-9 en `tests/graphql/contrato-base.test.ts`; comprobar `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido` contra 001.
- [x] T008 [P] [US1] Agregar «cola HTTP separa estados, selecciona campos mínimos y pagina con orden estable» para CA-1 en `tests/graphql/cola.http.test.ts`; incluir filtros, límites y medición SQL con 1 y 20 pedidos.
- [x] T009 [P] [US1] Agregar «permisos de cola en raíces y relación Mesa.pedidos» para CA-2 en `tests/graphql/cola.resolver.test.ts`, cubriendo anónimo, `CLIENTE`, `BARISTA`, `MOZO` y `ADMIN`, también al resolver `Mesa.pedidos` desde una raíz pública.
- [x] T010 [P] [US1] Agregar «V30 rechaza acceso anidado a cola sin consultar datos protegidos» para CA-2 en `tests/graphql/seguridad/cola-permisos.test.ts`, incluyendo `Pedido.cliente` y las raíces/relaciones protegidas.
- [x] T011 [US1] Agregar «barra muestra carga, vacío por columna y conserva la última cola ante error» para CA-3 y CA-8 en `tests/graphql/cola-ui.test.ts`; verificar error inicial, refresco, mensajes como texto y documentos GraphQL estáticos que envían valores sólo en `variables`.
- [x] T012 [US1] Agregar «transición de preparación es autorizada, atómica y no mueve la fila antes de confirmar» para CA-4 y CA-6 en `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts` y `tests/graphql/cola-ui.test.ts`.
- [x] T013 [P] [US1] Agregar «barista prepara un pedido sembrado hasta LISTO» para CA-3 y CA-4 en `tests/e2e/barra.spec.ts`; reiniciar y sembrar los datos antes del test usando `tests/e2e/servidor.ts`. El E2E de checkout desde el sitio queda fuera de 007; el plan general lo requiere, pero debe asignarse explícitamente en la feature que el equipo designe como responsable.
- Evidencia RED observada el 2026-12-11: `npm run test:e2e -- --grep "barista prepara un pedido sembrado hasta LISTO"` inicia el servidor, reinicia y siembra fixtures y autentica al barista; falla al no encontrar el encabezado de `/barra.html`, que aún no existe. La ejecución completa `npm run test:e2e` devuelve 2 smoke tests aprobados y este mismo fallo esperado. No es un fallo de configuración.
- [x] T014 [US1] Ejecutar los tests RED de T007–T013, registrar los fallos causados por comportamiento pendiente y el comando real; un fallo de configuración no acredita RED. Crear el commit RED sólo con autorización expresa.

## Fase 4: RED — US2 Consultar pedidos y registrar transiciones administrativas (P1)

**Objetivo**: probar entrega, cancelación, validación de ID y manejo integral de errores antes de cualquier implementación GREEN.

**Prueba independiente**: preparar fixtures en `LISTO` y `PENDIENTE`; como `ADMIN`, entregar y cancelar respectivamente; comprobar transiciones inválidas y rechazos de los demás roles sin cambiar datos.

- [x] T015 [US2] Agregar «ADMIN entrega pedido LISTO y rechaza otros estados» para CA-5 y CA-6 en `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts` y `tests/graphql/cola.http.test.ts`.
- [x] T016 [US2] Agregar «transiciones no permitidas devuelven FORBIDDEN o BAD_USER_INPUT sin escritura» para CA-6 en `tests/graphql/cola.resolver.test.ts` y `tests/graphql/seguridad/cola-permisos.test.ts`, incluyendo `CLIENTE`, `MOZO` y `BARISTA` al solicitar entrega o cancelación.
- [x] T017 [P] [US2] Agregar «ID mal formado da BAD_USER_INPUT e ID válido inexistente da NOT_FOUND» para CA-7 en `tests/graphql/cola.validacion.test.ts`, `tests/graphql/cola.service.test.ts` y `tests/graphql/cola.http.test.ts`.
- [x] T018 [US2] Agregar «panel conserva datos ante errores y muestra mensaje genérico ante excepción inesperada» para CA-8 en `tests/graphql/cola-ui.test.ts` y `tests/graphql/cola.http.test.ts`; el test HTTP debe provocar una excepción interna y verificar `INTERNAL_SERVER_ERROR` sin SQL, stack ni causa expuesta. Incluir `UNAUTHENTICATED`, `FORBIDDEN`, `BAD_USER_INPUT`, `NOT_FOUND` y `TOO_MANY_REQUESTS`.
- [x] T019 [US2] Agregar «ADMIN cancela sólo pedidos PENDIENTE» para CA-9 en `tests/graphql/cola.service.test.ts` y `tests/graphql/cola.resolver.test.ts`; verificar que los demás roles reciben `FORBIDDEN` y el pedido permanece sin cambios.
- [x] T020 [US2] Ejecutar los tests RED de T015–T019 en el host con PostgreSQL local, registrar el fallo esperado causado por comportamiento pendiente y el comando real; un fallo de configuración no acredita RED. Crear el commit RED sólo con autorización expresa.

## Fase 5: GREEN — US1 Consultar y preparar pedidos en la barra

**Objetivo**: implementar lo cubierto por RED de US1 después de que RED de ambas historias esté completo.

- [x] T021 [US1] Agregar a `src/graphql/schema.graphql` las firmas de `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido` acordadas en 001; conservar como verificación `tests/graphql/contrato-base.test.ts`.
- [x] T022 [P] [US1] Crear `src/graphql/validaciones/cola.ts` para validar ID, estado y paginación; respetar las definiciones de `Pedido.id`, `Pedido.estado` y la sección «Validación de consulta» de `specs/007-cola/data-model.md`.
- [x] T023 [US1] Extender `src/services/pedidos.service.ts` con listado parametrizado, filtros antes de paginar y orden estable; conservar las definiciones de `Pedido.id`, `Pedido.estado`, `Pedido.creado_en`, `Pedido.mesa` y `Pedido.items` en `specs/007-cola/data-model.md`.
- [x] T024 [US1] Extender `src/graphql/loaders.ts` y, si hace falta, `src/tipos.ts` para agrupar pedidos por mesa/filtros/página por petición y conservar las definiciones de `Mesa.numero`, `Pedido.items`, `Ítem de pedido.producto`, `Ítem de pedido.cantidad` e `Ítem de pedido.subtotal` en `specs/007-cola/data-model.md`.
- [x] T025 [US1] Crear `src/graphql/resolvers/cola.ts` y registrar el módulo en `src/graphql/resolvers/index.ts`; resolver consultas y transiciones de preparación con autorización previa al servicio. Mantener sin debilitamiento la guardia ya existente de `Pedido.cliente`, conforme a `Pedido.cliente` en `specs/007-cola/data-model.md`.
- [x] T026 [P] [US1] Crear `src/public/barra.html` y `src/public/js/barra.js`, y compartir el cliente en `src/public/js/graphql.js`; actualizar `src/public/js/app.js` y `src/public/css/styles.css` sin alterar el flujo de compra. Usar documentos estáticos nombrados y pasar los datos en variables, sin concatenar ni interpolar valores en el documento GraphQL.
- [x] T027 [US1] Ejecutar Codegen, typecheck y las pruebas desde el host; actualizar sólo el generado `src/graphql/generado/resolvers.ts`, volver a ejecutar los tests RED T007–T014 y registrar los resultados GREEN. Crear commit GREEN sólo con autorización expresa y cuando pasen todos los tests requeridos.

### REFACTOR — US1 (sólo si hace falta)

- [x] T028 [US1] Si el GREEN deja duplicación o complejidad innecesaria, refactorizar únicamente `src/graphql/resolvers/cola.ts`, `src/services/pedidos.service.ts`, `src/graphql/loaders.ts` o `src/public/js/barra.js`; repetir los tests pertinentes de `tests/graphql/cola.*.test.ts` y `tests/e2e/barra.spec.ts`, y crear un commit REFACTOR separado sólo si hay autorización. (Revisado: código limpio, no requiere refactor).

## Fase 6: GREEN — US2 Consultar pedidos y registrar transiciones administrativas

**Objetivo**: completar entrega, cancelación y errores previstos, conservando el servicio y resolver integrados en US1.

- [x] T029 [US2] Extender `src/services/pedidos.service.ts` para verificar y aplicar cada transición de forma atómica; conservar las definiciones de `Pedido.id` y `Pedido.estado` y las transiciones de «Reglas y transiciones» en `specs/007-cola/data-model.md`.
- [x] T030 [US2] Completar `src/graphql/resolvers/cola.ts` para aplicar permisos por rol, distinguir `FORBIDDEN`, `BAD_USER_INPUT`, `NOT_FOUND` e `INTERNAL_SERVER_ERROR`, y mantener la escritura protegida por sesión, origen y CSRF.
- [x] T031 [P] [US2] Actualizar sólo la cola de listos en `src/public/admin.html` y `src/public/js/admin.js` con `PedidosListosParaEntrega` y `EntregarPedido`; conservar filas y controles ante errores según CA-5 y CA-8.
- [x] T032 [US2] Reejecutar los mismos tests RED T015–T020 y las comprobaciones HTTP de CSRF/origen en `tests/graphql/cola.http.test.ts`; registrar resultados GREEN y crear commit GREEN sólo con autorización expresa y pruebas requeridas aprobadas.

### REFACTOR — US2 (sólo si hace falta)

- [x] T033 [US2] Si el GREEN lo justifica, refactorizar sólo `src/services/pedidos.service.ts`, `src/graphql/resolvers/cola.ts` o `src/public/js/admin.js`; repetir `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts`, `tests/graphql/cola-ui.test.ts` y registrar un commit REFACTOR separado si hay autorización. (Revisado: código limpio, no requiere refactor).

## Fase 7: Seguridad, regresión y cierre

**Propósito**: conservar el TP4, verificar los controles comunes y demostrar el flujo de barra sin usar la base de desarrollo.

- [x] T034 Revisar y conservar la intención de los tests TP4 en `tests/pedidos.test.ts`, `tests/seguridad.test.ts`, `tests/seguridad-login.test.ts` y `tests/seguridad-fuerza-bruta.test.ts`; no migrarlos ni eliminarlos mientras sus rutas REST sigan montadas. Si 002 retiró una ruta, migrar sólo su cobertura equivalente a GraphQL y justificar la eliminación en la PR.
- [x] T035 Ejecutar desde el host `npm run test:seguridad` y `npm run check:security`, incluyendo los tests existentes de V25–V32 en `tests/graphql/seguridad/`; comprobar que V30 cubre `Query.pedidos`, `Mesa.pedidos`, `Pedido.cliente` y la mutación, sin modificar pruebas TP4 para forzar verde.
- [x] T036 Ejecutar desde el host `npm test`, `npm run codegen` y `npm run typecheck`; verificar Codegen respecto de `src/graphql/schema.graphql` y registrar los resultados de tests TP4 y GraphQL.
- [x] T037 Ejecutar `tests/e2e/barra.spec.ts` desde el host, sobre `origen_e2e_test`; confirmar que los datos se reinician y se siembran antes del caso sin conectar a la base de desarrollo. El E2E transversal de checkout se verifica en su feature responsable cuando el equipo la designe; no se implementa ni atribuye a 007.

## Trazabilidad de criterios de aceptación

Cada CA tiene al menos una tarea RED con test nombrado y ruta explícitos:

| Criterio | Test nombrado | Tarea y archivo |
|---|---|---|
| CA-1 | «cola HTTP separa estados, selecciona campos mínimos y pagina con orden estable» | T008 — `tests/graphql/cola.http.test.ts` |
| CA-1 | «SDL conserva las firmas, argumentos, tipos y nulabilidad de las operaciones de cola» | T007 — `tests/graphql/contrato-base.test.ts` |
| CA-2 | «permisos de cola en raíces y relación Mesa.pedidos» | T009 — `tests/graphql/cola.resolver.test.ts` |
| CA-2 | «V30 rechaza acceso anidado a cola sin consultar datos protegidos» | T010 — `tests/graphql/seguridad/cola-permisos.test.ts` |
| CA-3 | «barra muestra carga, vacío por columna y conserva la última cola ante error» | T011 — `tests/graphql/cola-ui.test.ts` |
| CA-3 | «barista prepara un pedido sembrado hasta LISTO» | T013 — `tests/e2e/barra.spec.ts` |
| CA-4 | «transición de preparación es autorizada, atómica y no mueve la fila antes de confirmar» | T012 — `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts`, `tests/graphql/cola-ui.test.ts` |
| CA-4 | «SDL conserva las firmas, argumentos, tipos y nulabilidad de las operaciones de cola» | T007 — `tests/graphql/contrato-base.test.ts` |
| CA-5 | «ADMIN entrega pedido LISTO y rechaza otros estados» | T015 — `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts`, `tests/graphql/cola.http.test.ts` |
| CA-5 | «SDL conserva las firmas, argumentos, tipos y nulabilidad de las operaciones de cola» | T007 — `tests/graphql/contrato-base.test.ts` |
| CA-6 | «transiciones no permitidas devuelven FORBIDDEN o BAD_USER_INPUT sin escritura» | T016 — `tests/graphql/cola.resolver.test.ts`, `tests/graphql/seguridad/cola-permisos.test.ts` |
| CA-7 | «ID mal formado da BAD_USER_INPUT e ID válido inexistente da NOT_FOUND» | T017 — `tests/graphql/cola.validacion.test.ts`, `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.http.test.ts` |
| CA-8 | «barra muestra carga, vacío por columna y conserva la última cola ante error» | T011 — `tests/graphql/cola-ui.test.ts` |
| CA-8 | «panel conserva datos ante errores y muestra mensaje genérico ante excepción inesperada» | T018 — `tests/graphql/cola-ui.test.ts`, `tests/graphql/cola.http.test.ts` |
| CA-9 | «ADMIN cancela sólo pedidos PENDIENTE» | T019 — `tests/graphql/cola.service.test.ts`, `tests/graphql/cola.resolver.test.ts` |
| CA-9 | «SDL conserva las firmas, argumentos, tipos y nulabilidad de las operaciones de cola» | T007 — `tests/graphql/contrato-base.test.ts` |

## Dependencias y orden de ejecución

### Dependencias entre fases

- La preparación de la base PostgreSQL local y Playwright en el host precede a la Fase 2 E2E.
- Completar T007–T020 (RED de ambas historias) antes de comenzar cualquier tarea GREEN T021–T032.
- Dentro de cada historia, registrar el fallo esperado antes de implementar; concluir GREEN antes de REFACTOR.
- US2 GREEN reutiliza el servicio, resolver y cliente de US1; US2 RED se escribe antes de US1 GREEN para preservar el orden RED/GREEN por ciclo sin adelantar implementación compartida.
- La Fase 7 depende de ambos GREEN. No eliminar tests REST del TP4 mientras sus endpoints continúen disponibles.

### Oportunidades paralelas

- En la Fase 1, T002 puede avanzar en paralelo con T004; T003 y T005 preparan y verifican Playwright en el host antes de ejecutar E2E.
- En RED de US1, T007–T010 pueden prepararse en paralelo; T011–T013 modifican pruebas de UI o E2E y esperan por sus dependencias. T014 espera a todos los tests de la historia.
- En RED de US2, T015–T019 comparten archivos de prueba; ejecutarlas secuencialmente o coordinar ediciones por archivo. T020 espera a que concluyan.
- En GREEN de US1, T022 y T026 pueden avanzar en paralelo tras completar todo RED; integrar T023–T025 antes de T027.
- En GREEN de US2, T031 puede avanzar en paralelo con los cambios del servicio/resolver si se integra sólo después de sus contratos; T032 espera a que todo GREEN esté listo.

## Estrategia de implementación

### MVP

El MVP es US1: completar la preparación local de PostgreSQL y Playwright, escribir primero RED de ambas historias, implementar consulta, autorización, loaders y pantalla de barra, y validar de forma independiente los pedidos `PENDIENTE` y `EN_PREPARACION` hasta `LISTO`.

### Entrega incremental

1. Preparar PostgreSQL local de pruebas y el servidor E2E restringido a test.
2. Escribir RED de US1 y US2 antes de implementar; registrar los fallos esperados por comportamiento pendiente.
3. Completar US1 y verificar CA-1 a CA-4 y sus regresiones asociadas.
4. Completar US2 y verificar CA-5 a CA-9 mediante tests de servicio, resolver, HTTP y UI.
5. Ejecutar regresiones TP4, controles de seguridad, `npm test`, typecheck, Codegen y el E2E de barra con base descartable.
