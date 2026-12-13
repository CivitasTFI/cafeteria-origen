# Plan 007 — Cola de la barra y transiciones

**Rama**: `feature/007-cola` | **Fecha**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Estado** — BORRADOR — NO APROBADO.

## Resumen

La funcionalidad agrega al SDL fuente las firmas de cola ya aprobadas en 001, implementa la lectura autorizada de pedidos y las transiciones atómicas, y añade `barra.html` con refresco cada 10 segundos. Reutiliza el contexto de sesión y los DataLoaders existentes; `ADMIN` puede ejecutar todas las transiciones válidas y `BARISTA` prepara hasta `LISTO`. El panel administrativo muestra los pedidos listos para entrega. El contrato de UI, datos y validación se detalla en [contracts/cola.md](contracts/cola.md), [data-model.md](data-model.md) y [quickstart.md](quickstart.md).

## Contexto técnico

| Área | Decisión |
|---|---|
| Lenguaje y ejecución | TypeScript estricto, Node.js `>=22.18.0`, sin `any`, según `package.json` y la constitución. |
| Dependencias principales | Apollo Server 4, GraphQL 16, Express 4, Zod y DataLoader ya instalados. No se propone agregar dependencias del servidor. |
| Persistencia | PostgreSQL existente. Los pedidos usan `pedidos.estado`, `pedido_items`, `mesas` y FK nullable `pedidos.mesa_id`; no se agrega una migración de esquema para esta funcionalidad. |
| Pruebas | Vitest, `ApolloServer.executeOperation`, Supertest y PostgreSQL local aislado. Las suites se ejecutan en el host sin Docker. Playwright 1.66.0 y `test:e2e` están configurados para un smoke test en el host contra la base E2E local separada; los recorridos funcionales de compra y barra siguen pendientes. |
| Plataforma | API GraphQL en `POST /graphql`; frontend estático servido desde `src/public/`. |
| Rendimiento | Refresco visible cada 10 segundos. Verificar consultas SQL para 1 y 20 pedidos y evitar una consulta por pedido, ítem, producto o mesa; alinear la medición con 001 CA-9 y la spec 011. |
| Alcance | F6: lista de pedidos de personal, relaciones anidadas protegidas, transiciones de estado y pantalla de barra. No incluye creación de pedidos (005), seguimiento público (006), ni una mutación o botón de cancelar separado. |
| Límite de paginación | `limit` por defecto 20, rango 1–50; `offset` por defecto 0, no negativo. Entradas fuera de rango devuelven `BAD_USER_INPUT`. |

## Revisión de la constitución

| Principio o control | Decisión del plan |
|---|---|
| I. Contratos antes del código | La spec y el SDL contractual de 001 fijan nombres, nulabilidad, roles, errores y CA. La fuente SDL recibirá sólo las tres operaciones aprobadas que faltan. La implementación espera aprobación documental. |
| II. Aprobación humana | Presentar y aprobar la PR documental antes de escribir tests o código. El plan no autoriza commits, staging ni cambios de rama. |
| III. TDD verificable | Desglosar después una prueba RED por cada CA, comprobar el fallo esperado y registrar RED/GREEN separadamente. No eliminar ni debilitar regresiones TP4. |
| IV. Seguridad heredada | Revalidar sesión, permisos por campo, CSRF, límites GraphQL y errores públicos; mantener las 24 correcciones TP4. Las pruebas V25–V32 existentes permanecen intactas. |
| V. Integridad del dominio | Validación de mutación en Zod, autorización en resolver, SQL parametrizado y transición transaccional en servicio. Contexto y loaders por petición; Codegen desde el SDL. |

**Gate previo a diseño**: pasa. La spec no presenta decisiones funcionales abiertas. La autorización de cancelar sólo desde `PENDIENTE` para `ADMIN`, así como los estados de carga/vacío, quedó aclarada en la sesión 2026-12-11.

## Diseño técnico

### SDL, Codegen y resolvers

1. Añadir a `src/graphql/schema.graphql` las operaciones `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido`, copiadas exactamente de 001. Los argumentos de paginación se declararán con defaults `limit: Int = 20` y `offset: Int = 0`. No cambiar tipos, nulabilidad ni contrato común.
2. Ejecutar `npm run codegen`; conservar `src/graphql/generado/resolvers.ts` como salida generada, sin editarlo manualmente. Verificar con `npm run typecheck`.
3. Crear `src/graphql/resolvers/cola.ts` para resolver las tres operaciones:
   - `Query.pedidos`: exigir usuario autenticado con rol `BARISTA`, `MOZO` o `ADMIN` antes de consultar el servicio.
   - `Mesa.pedidos`: aplicar la misma guardia en el campo, incluso cuando `Pedido.mesa` se leyó desde una consulta pública. No confiar en la autorización de otra raíz o resolver.
   - `Mutation.cambiarEstadoPedido`: validar ID y enum, exigir sesión y evaluar permiso de rol más transición permitida antes de escribir. `BARISTA` prepara hasta `LISTO`; `ADMIN` puede preparar, entregar y cancelar únicamente desde `PENDIENTE`; `MOZO` y `CLIENTE` no cambian estados.
4. Registrar el módulo en `src/graphql/resolvers/index.ts`. Reutilizar `ErrorPublicoGraphQL`, el contexto `ContextoGraphQL` y las convenciones del resolver de `Pedido.cliente` en `src/graphql/resolvers/pedidos.ts`. Las lecturas de `Pedido.cliente` siguen protegidas por su resolver existente, sólo para `ADMIN`.
5. El guard de `Mesa.pedidos` puede propagar el error desde `[Pedido!]!` hasta `Pedido.mesa: Mesa`, nullable. Los errores en la raíz no nullable `Query.pedidos` y `Mutation.cambiarEstadoPedido` propagan `data: null`; una denegación de `Pedido.cliente: String` nullable sólo anula ese campo. Validar estas formas HTTP con Supertest.

### Validación y servicios

- Crear `src/graphql/validaciones/cola.ts` con esquemas Zod para ID positivo representable, `EstadoPedido`, `limit` (1–50) y `offset` no negativo. Reutilizar `esquemaIdPedido` de `validaciones/ids.ts` cuando corresponda; rechazar objetos o valores adicionales según el patrón `.strict()` existente.
- Extender `src/services/pedidos.service.ts` con una consulta listada tipada que filtre por mesa y/o estado, aplique filtros antes de paginar y ordene por fecha reciente primero, con ID como desempate estable. Usar placeholders SQL para cada valor.
- Añadir a ese servicio una operación GraphQL de transición, separada del adaptador REST existente si difieren sus errores o estados. La operación debe comprobar estado actual y transición en una transacción con bloqueo de fila o actualización condicional equivalente; diferenciar `NOT_FOUND` de transición inválida y no permitir escrituras parciales.
- No sustituir el actual `cambiarEstado()` REST sin comprobar primero sus consumidores y pruebas TP4. La ruta heredada y su contrato permanecen mientras 002 no retire `/api/pedidos`.
- En errores: ID inválido, estado inválido, transición prohibida por estado, valores de paginación inválidos → `BAD_USER_INPUT`; ID válido inexistente → `NOT_FOUND`; anónimo → `UNAUTHENTICATED`; rol sin permiso → `FORBIDDEN`; costo GraphQL excedido → `TOO_MANY_REQUESTS`; excepción inesperada → `INTERNAL_SERVER_ERROR` genérico. Validación de permisos debe ocurrir antes de lecturas o escrituras protegidas.

### DataLoaders y consultas

- Ampliar `src/graphql/loaders.ts` y `LoadersGraphQL` para resolver pedidos por mesa en lote, con clave que incluya número de mesa, estado, límite y desplazamiento, manteniendo el orden de entrada. No cachear una respuesta bajo parámetros de filtro distintos.
- Reutilizar `itemsPorPedidoId`, `productoPorId` y `mesaPorNumero` para las relaciones existentes; preservar el orden de ítems y el historial de productos inactivos. Crear loaders por petición mediante `crearContexto()`; no compartir caché entre usuarios o peticiones.
- Para `Query.pedidos`, cargar las cabeceras mediante una consulta de servicio y resolver relaciones usando los loaders. Para `Mesa.pedidos`, agrupar lecturas de pedidos de varias mesas; evitar un `SELECT` por mesa o pedido.
- Medir SQL real con fixtures de 1 y 20 pedidos en integración HTTP. La prueba valida que filas, orden y relaciones sean iguales y que las lecturas asociadas sean por lote, coordinándose con 001 CA-9 y 011 (la especificación 011 conserva la medición formal de N+1).

### Frontend

- Crear `src/public/barra.html` y `src/public/js/barra.js`. Añadir el documento compartido de red `src/public/js/graphql.js`; hoy `src/public/js/app.js` incluye una función GraphQL local y el panel aún usa REST. Extraer lo necesario sin cambiar la conducta del sitio fuera del alcance.
- La barra envía la operación nombrada `ColaBarra` con variables `limit` y `offset`, dos alias/selecciones de `Query.pedidos` para `PENDIENTE` y `EN_PREPARACION` en el mismo documento, y los campos mínimos `id`, `estado`, `creadoEn`, `mesa { numero }`, `items { cantidad subtotal producto { id nombre } }`. No solicita `Pedido.cliente`. Los documentos GraphQL permanecen estáticos: ningún dato de usuario se concatena o interpola dentro del texto de la operación; los valores se envían en `variables`.
- Usar `CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!)`; los controles de barra sólo envían `EN_PREPARACION` o `LISTO`. La UI muestra carga inicial, estado vacío por columna y refresca cada 10 segundos. No quita/mueve una fila hasta recibir éxito; en fallas conserva la última respuesta válida y renderiza los mensajes con `textContent` o mecanismo equivalente de texto.
- Modificar `src/public/admin.html` y `src/public/js/admin.js` para sustituir la lista REST correspondiente por `PedidosListosParaEntrega`, solicitando `id`, `estado`, `creadoEn`, `mesa { numero }`, `items { cantidad producto { nombre } }`, y la mutación `EntregarPedido($id: ID!)` que solicita `id estado`. No extender a otras secciones del panel.
- El cliente trata `errors` aun si HTTP es 200. Presenta mensajes claros para `UNAUTHENTICATED`, `FORBIDDEN`, `BAD_USER_INPUT`, `NOT_FOUND`, `TOO_MANY_REQUESTS` y error interno; conserva listas/estado de pantalla, no inserta HTML de usuario ni reintenta inmediatamente ante límite.

### Integración E2E en el host

- Agregar `@playwright/test` como dependencia de desarrollo con versión exacta en `package.json` y `package-lock.json`, junto con el script `test:e2e`. Instalar Chromium siguiendo la versión fijada de Playwright en el host; no agregar una imagen de navegador ni un runner E2E a Docker Compose.
- Configurar `playwright.config.ts` para iniciar el servidor de prueba mediante `webServer` en el host, enlazado a loopback. La configuración debe usar la base local `origen_e2e_test`, sin publicar credenciales ni conectarse al servicio `app` o a la base persistente de desarrollo.
- El servidor iniciado por `webServer` sirve los recursos estáticos reales y conecta los resolvers de negocio a `origen_e2e_test`. `resetear` y `sembrar` se incorporan sólo al SDL y resolvers del servidor E2E; no se habilitan en el servidor normal.
- Mantener `origen_e2e_test` separada de `origen_test` y `origen_catalogo_test`. Preparar esquema, migración y permisos en PostgreSQL local antes de correr Playwright; cada test restablece y siembra sus datos en esa base descartable.
- Ejecutar `npm run test:e2e` desde PowerShell en la raíz del repositorio. El comando debe devolver el código de salida de Playwright sin depender de un ciclo Docker de arranque o limpieza.

## Archivos exactos previstos

| Acción | Ruta | Motivo |
|---|---|---|
| Modificar | `src/graphql/schema.graphql` | Incorporar las operaciones y argumentos ya definidos por 001. |
| Generar | `src/graphql/generado/resolvers.ts` | Sincronizar los tipos usando Codegen, sin cambios manuales. |
| Crear | `src/graphql/resolvers/cola.ts` | Resolver listados y mutación con guardias por raíz/campo y códigos públicos. |
| Modificar | `src/graphql/resolvers/index.ts` | Registrar el nuevo módulo y mantener composición sin duplicados. |
| Crear | `src/graphql/validaciones/cola.ts` | Validar IDs, estado y paginación con Zod. |
| Modificar | `src/services/pedidos.service.ts` | Lectura paginada y transición atómica; mantener adaptadores REST existentes. |
| Modificar | `src/graphql/loaders.ts` | Cargar pedidos por mesa en lote, con clave por parámetros; conservar loaders existentes. |
| Modificar | `src/tipos.ts` | Añadir tipos estrictos de consulta/clave de lote sólo si las filas existentes no cubren la proyección. |
| Crear | `src/public/barra.html` | Pantalla de trabajo del barista. |
| Crear | `src/public/js/barra.js` | Carga, refresco, transiciones y estados de UI de la barra. |
| Crear | `src/public/js/graphql.js` | Cliente GraphQL común, `operationName`, variables, cookie same-origin y manejo de códigos. |
| Modificar | `src/public/js/app.js` | Migrar el helper GraphQL en línea al cliente compartido, sin alterar carrito ni flujo de compra. |
| Modificar | `src/public/admin.html` | Ajustar sólo los contenedores/acciones para cola de pedidos listos si se requiere. |
| Modificar | `src/public/js/admin.js` | Migrar listado y acción de estado de pedidos a las operaciones GraphQL indicadas. |
| Modificar | `src/public/css/styles.css` | Estilos acotados de barra, carga, vacío y mensajes accesibles. |
| Modificar | `tests/graphql/contrato-base.test.ts` | Comprobar SDL fuente, las tres operaciones GraphQL, argumentos, tipos, nulabilidad y Codegen. |
| Crear | `tests/graphql/cola.validacion.test.ts` | Unitarios de Zod: IDs, filtros, límites y offset. |
| Crear | `tests/graphql/cola.service.test.ts` | Unitarios del filtro, estado, orden, transiciones y concurrencia/atomicidad. |
| Crear | `tests/graphql/cola.resolver.test.ts` | `executeOperation`: permisos de los cinco perfiles, autorización por campo, errores y transiciones. |
| Crear | `tests/graphql/cola.http.test.ts` | Supertest: operación nombrada, status/código, datos parciales por nulabilidad y queries SQL sobre fixtures aislados. |
| Crear | `tests/graphql/cola-ui.test.ts` | UI: estados de carga/vacío/error, refresco, conservación de cola y uso de documentos estáticos con variables; usar el patrón de tests de frontend GraphQL existente. |
| Crear | `tests/graphql/seguridad/cola-permisos.test.ts` | Regresión de V30 para raíz, `Mesa.pedidos`, `Pedido.cliente` y mutación, asegurando rechazo antes de acceso protegido. |
| Mantener | `tests/pedidos.test.ts` | Pruebas REST TP4 continúan mientras `/api/pedidos` siga montado. No eliminarlas ni cambiar expectativas del TP4 por el nuevo contrato. |
| Mantener | `tests/seguridad.test.ts`, `tests/seguridad-login.test.ts`, `tests/seguridad-fuerza-bruta.test.ts` | Conservar las regresiones de seguridad TP4. No migrar destructivamente; la batería correspondiente debe seguir ejecutándose. |
| Mantener | `tests/graphql/seguridad/{introspeccion,batching,perfil-efectivo,sugerencias,tamano-body}.test.ts` | Revalidar V25, V29, V30, V31 y V32 sin relajar las pruebas existentes. V26 (alias/login) no cambia en 007 y se conserva en su batería global. |
| Crear | `tests/e2e/barra.spec.ts` | E2E propio de 007: preparar un pedido sembrado desde la barra como `BARISTA` hasta `LISTO`, con reset y seed por test. El E2E de envío desde el sitio es un recorrido transversal de creación de pedidos requerido por el plan general, no pertenece a 007 y necesita una tarea explícita en la feature que el equipo designe como responsable. |
| Crear | `tests/e2e/servidor.ts`, `tests/e2e/schema.graphql` | Servidor de prueba con resolvers reales y SDL que agrega `resetear`/`sembrar` sólo al entorno E2E. |
| Crear | `playwright.config.ts` | Configurar Playwright Test y `webServer` para arrancar el servidor E2E en el host con loopback. |
| Modificar | `package.json`, `package-lock.json` | Fijar `@playwright/test` y definir `test:e2e` para el navegador local. |
| Crear | `tests/postgres/` | Mantener fixtures y permisos de PostgreSQL de prueba fuera de `docker/`; preparar bases locales separadas. |
| Revisar sin cambios de esquema previstos | `docker/initdb/01-esquema.sql`, `docker/migrations/005-mesas.sql` | Confirmar que no se requiere migración nueva; los estados y tablas base ya existen. Cualquier alteración requiere justificación aparte y revisión de 001/005. |

### Pruebas y relación con criterios

| Nivel | Herramienta y superficies | Cobertura |
|---|---|---|
| Unitario | Vitest en `cola.validacion.test.ts` y `cola.service.test.ts` | CA-1, CA-4 a CA-7 y CA-9: paginación, orden estable, tabla de transición, atomicidad, ID ausente, estado concurrente y datos sin cambios en rechazo. |
| Resolver | `server.executeOperation` y contextos controlados con roles `null`, `cliente`, `barista`, `mozo`, `admin` | CA-2, CA-4 a CA-9: guardia antes de servicio, permisos anidados, `Pedido.cliente`, estados y extensiones. |
| HTTP e integración | Supertest + servidor real de test + PostgreSQL local aislado | CA-1 a CA-8: POST `/graphql`, `operationName`, variables, CSRF/origen de escritura, errores GraphQL con HTTP 200, nulabilidad y lecturas/orden reales. Medir el número y patrón SQL para 1 y 20 pedidos; comprobar que no crezca por pedido/mesa/ítem. |
| Seguridad | `npm run test:seguridad` más checker `npm run check:security` | Añadir el caso de V30 para cola y transición. Ejecutar intactas pruebas de CSRF, sesión, errores, perfil, batching, introspección, sugerencias y body. Mantener tests TP4 para las 24 correcciones. |
| E2E | Playwright en el host, PostgreSQL local `origen_e2e_test` y mutaciones `resetear`/`sembrar` exclusivas del SDL E2E | El recorrido propio de 007 lleva un pedido sembrado a `LISTO` desde la barra; reset y seed ocurren antes de cada test. El segundo E2E global, envío desde el sitio, queda fuera de 007 y requiere una tarea explícita en la feature que el equipo designe como responsable. El `webServer` de Playwright inicia el servidor en el host. |
| Regresión general | `npm test`, `npm run typecheck`, `npm run codegen` | Verificar regresiones existentes; Codegen debe reflejar exclusivamente el SDL. No eliminar tests heredados. |

Los tests de seguridad TP4 no se reescriben para hacerlos pasar bajo la API nueva: los tests REST se conservan mientras sus rutas existan, y las nuevas expectativas GraphQL se prueban aparte. Si la integración 002 retira una ruta REST, su test se migra a una operación equivalente sólo después de justificar la paridad y mantener la cobertura de la corrección TP4.

### Riesgos de seguridad y controles aplicables

| Riesgo | Controles y prueba |
|---|---|
| Acceso indebido por campo anidado (V30) | Guardias separadas en `Query.pedidos`, `Mesa.pedidos`, `Mutation.cambiarEstadoPedido` y el resolver existente `Pedido.cliente`. Resolver y HTTP tests con todos los roles; confirmar que no se consulta SQL antes de rechazar. |
| Cambio de estado fuera de secuencia o carrera entre solicitudes | Tabla allowlist por rol, SQL parametrizado y transición atómica con el estado anterior verificado. Unit test de estado inválido y prueba concurrente que confirma una sola transición válida. |
| Lectura de datos de cliente o datos entre usuarios | No seleccionar `Pedido.cliente` en la cola; mantener la guardia `ADMIN`; crear loaders y caché por contexto/petición. |
| CSRF y origen al mutar | Reutilizar plugin/middleware de 001/002 y cookie SameSite; Supertest con origen/token faltante e inválido, se espera `FORBIDDEN` antes de servicio. |
| Costo, profundidad y paginación (V27/V28) | Limitar páginas 1–50, usar selecciones mínimas y medir operación de dos alias bajo el presupuesto compartido. Entrada inválida `BAD_USER_INPUT`; presupuesto agotado `TOO_MANY_REQUESTS`. |
| Exceso de alias/batching (V26/V29) | La operación de barra usa exactamente dos alias con nombres y filtros distintos, dentro del presupuesto V26; el batching HTTP sigue desactivado. No modificar esos controles, reejecutar su suite. |
| Errores que filtran implementación (V31) | Mensajes internos genéricos mediante `formatearError`; test que el body no contiene SQL ni stack. Mantener pruebas de mensajes de producción. |
| Cuerpos excesivos (V32) e introspección (V25) | No cambiar límites ni configuración de transporte. Confirmar que las pruebas existentes de body/introspección siguen pasando con la operación nueva. |
| XSS en pedidos/errores | Renderizar nombres y mensajes como texto; pruebas de UI no deben interpretar contenido GraphQL como HTML. |
| Regresiones de seguridad heredadas | Conservar sin debilitamiento las 24 correcciones TP4 y ejecutar `npm run test:seguridad`/`npm run check:security`. No tocar roles SQL ni secretos. |

## Estructura del proyecto

```text
specs/007-cola/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── cola.md

src/
├── graphql/
│   ├── schema.graphql
│   ├── loaders.ts
│   ├── resolvers/
│   │   ├── cola.ts
│   │   └── index.ts
│   └── validaciones/
│       └── cola.ts
├── services/
│   └── pedidos.service.ts
└── public/
    ├── barra.html
    ├── admin.html
    ├── css/styles.css
    └── js/
        ├── graphql.js
        ├── barra.js
        ├── app.js
        └── admin.js

tests/
├── graphql/
│   ├── cola.validacion.test.ts
│   ├── cola.service.test.ts
│   ├── cola.resolver.test.ts
│   ├── cola.http.test.ts
│   ├── cola-ui.test.ts
│   └── seguridad/cola-permisos.test.ts
└── e2e/
    ├── barra.spec.ts
    ├── servidor.ts
    └── schema.graphql
```

En la raíz se agrega `playwright.config.ts`; `package.json` y `package-lock.json` se modifican para instalar Playwright y ejecutar E2E en el host. Los scripts SQL exclusivos de pruebas locales se mantienen bajo `tests/postgres/`; las bases `origen_test`, `origen_catalogo_test` y `origen_e2e_test` se preparan separadamente.

El recorrido E2E de checkout es transversal a la creación de pedidos y está requerido por el plan general, pero su tarea implementadora no se asigna a 007. `tests/e2e/barra.spec.ts` contiene sólo el flujo de preparación; el responsable del recorrido de checkout debe quedar identificado en la planificación de su feature.

**Decisión de estructura**: integrar F6 en la aplicación GraphQL y frontend estático actuales; el servidor E2E sólo es un harness de pruebas y no agrega persistencia. El detalle de `Producto.precio`, pedido histórico y sesión se conserva bajo resolvers/servicios/loaders ya compartidos.

## Fase 0 — Investigación

Las decisiones derivan de la spec 007, 001, el plan general y los patrones que ya existen: `src/graphql/resolvers/pedidos.ts`, `src/graphql/loaders.ts`, `src/graphql/contexto.ts`, `src/graphql/errores.ts`, `src/services/pedidos.service.ts`, `tests/graphql/seguimiento.*.test.ts` y `tests/graphql/servidor-prueba.ts`. No se identifican elecciones de stack abiertas.

El manifiesto incluye Playwright y `test:e2e` para un smoke test del sitio y el healthcheck, ejecutado en el host contra PostgreSQL local dedicado. El servidor E2E con SDL exclusivo y operaciones `resetear`/`sembrar` para los recorridos funcionales de 007 todavía debe implementarse. Ver [research.md](research.md) para las decisiones y alternativas de esa fase.

## Fase 1 — Diseño y contratos

- [Modelo de datos y estados](data-model.md): reutiliza pedido, mesa e ítems persistidos; no añade tablas ni columnas.
- [Contrato GraphQL y UI](contracts/cola.md): campos, roles, errores, nulabilidad y operaciones nombradas.
- [Guía de validación](quickstart.md): pasos reproducibles desde el host con PostgreSQL local dedicado a pruebas.
- La revalidación posterior del gate no encuentra desviaciones de la constitución: no hay escritura antes de aprobación; todas las mutaciones validan entrada, permisos y estado; los loaders son por petición; las pruebas cubren roles, CSRF y errores sin suprimir regresiones.

## Riesgos, restricciones y decisiones restantes

- Dependencias obligatorias previas: contratos 005 de persistencia/mesa, guardia y contexto 009, cliente común de frontend; coordinar SDL/servicio compartido con los responsables correspondientes.
- La cola de barra usa dos alias en una operación, de acuerdo con 001 CA-10 y el plan general. Confirmar que el coste acumulado queda bajo el límite V28 con la selección mínima; no aumentar alias ni profundidad para ocultar el problema.
- `npm run test:e2e` ejecuta actualmente sólo el smoke test de aplicación. No declarar completa la validación E2E de 007 hasta implementar el servidor de pruebas, los recorridos de compra y barra, y ejecutarlos contra `origen_e2e_test` local descartable.
- La aprobación de este plan y la spec corresponde al equipo. No se crean tareas ni se implementa código en esta fase.

## Complejidad

No se introducen nuevos proyectos, persistencias o dependencias productivas. DataLoader, resolver por campo, servicio existente, Zod, Apollo y cliente web compartido siguen mecanismos ya usados o aprobados por 001. No hay violaciones de la constitución que requieran justificación adicional.
