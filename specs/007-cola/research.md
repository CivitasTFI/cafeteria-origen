# Investigación 007 — Cola de la barra y transiciones

## Decisiones

### SDL y resolvers

- **Decisión**: copiar las firmas de `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido` de 001 al SDL ejecutable y luego regenerar los tipos.
- **Motivo**: el SDL fuente actual (`src/graphql/schema.graphql`) contiene los tipos de pedido y la consulta de seguimiento, pero no las dos consultas de cola ni la mutación de estado. 001 ya define estas operaciones y la spec 007 aclara que no se modifica ese contrato.
- **Alternativas consideradas**: declarar el contrato sólo en documentación o redefinir tipos/campos incompatibles. La primera alternativa deja Codegen y el servidor sin operaciones; la segunda diverge de 001.

### Autorización por campo

- **Decisión**: autorizar cada raíz y campo sensible antes de acceder al servicio o al loader. Proteger `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido` para `BARISTA`, `MOZO` y `ADMIN` según la operación; `Pedido.cliente` conserva su guardia actual de `ADMIN`.
- **Motivo**: `src/graphql/resolvers/pedidos.ts` ya demuestra el patrón para el campo `Pedido.cliente`, y 001 exige proteger `Mesa.pedidos` aunque el pedido o la mesa sean consultables públicamente.
- **Alternativas consideradas**: confiar en el control de `Query.pedidos` o filtrar controles sólo en frontend. Ambas dejan relaciones o mutaciones accesibles por operaciones GraphQL distintas.

### Transiciones y concurrencia

- **Decisión**: separar la operación GraphQL de la compatibilidad REST si sus errores o estados difieren y aplicar cada transición dentro de una transacción con verificación del estado actual. La mutación deberá distinguir pedido inexistente (`NOT_FOUND`) de estado inválido (`BAD_USER_INPUT`) y rol sin permiso (`FORBIDDEN`).
- **Motivo**: `src/services/pedidos.service.ts` ya tiene `cambiarEstado()` para REST, pero actualiza con una lista distinta de estados y no refleja por sí solo todos los permisos GraphQL de 007. 001 requiere comprobar el estado anterior en forma atómica.
- **Alternativas consideradas**: reutilizar sin cambios el adaptador REST o hacer un `UPDATE` incondicional. Ambos arriesgan diferencias de códigos públicos, permisos y carreras.

### Relaciones y consultas SQL

- **Decisión**: reutilizar `productoPorId`, `mesaPorNumero` e `itemsPorPedidoId` y agregar carga agrupada de pedidos por mesa en `src/graphql/loaders.ts`, con una clave que incluya mesa, estado y paginación.
- **Motivo**: el contexto ya crea loaders por petición; 001 pide incluir filtros/página en la clave y verificar el orden entre las claves y resultados.
- **Alternativas consideradas**: una consulta SQL por cada mesa/pedido, o una caché compartida entre peticiones. La primera produce N+1; la segunda puede mezclar peticiones/usuarios o parámetros.

### Cliente y pantalla

- **Decisión**: extraer el helper GraphQL de `src/public/js/app.js` hacia `src/public/js/graphql.js`; crear `barra.html` y `barra.js`; migrar sólo la cola de pedidos listos de `admin.html`/`admin.js`.
- **Motivo**: el sitio ya hace una petición GraphQL, pero el helper es local; el panel actual todavía carga pedidos desde REST. El plan general exige cliente común, operación nombrada, variables y dos colas de barra en una operación.
- **Alternativas consideradas**: duplicar `fetch` o reescribir todo el panel. Duplicar dispersa el manejo de errores; reescribir el panel excede F6.

### E2E y dependencias

- **Decisión**: agregar `@playwright/test` fijado en `package.json`/lockfile y el comando `test:e2e`; ejecutar Playwright y Chromium en el host contra la API real iniciada localmente. Conectar el servidor E2E a una base PostgreSQL local dedicada, separada de las bases de integración, REST y desarrollo.
- **Motivo**: la constitución y el plan general exigen E2E y que las pruebas no dependan de Docker. El repositorio todavía no tiene Playwright ni `test:e2e`; la infraestructura local debe ser reproducible sin usar contenedores de base de datos.
- **Alternativas consideradas**: omitir E2E o sustituirlo por pruebas de resolver no demuestra el recorrido de navegador real. Usar la base de desarrollo arriesga datos persistentes y no permite aislar con seguridad `resetear`/`sembrar`.
- **Aislamiento**: el servidor de test sirve los recursos reales y añade las mutaciones de fixtures sólo en su SDL; el servidor normal no las registra. Playwright debe sembrar y reiniciar exclusivamente la base E2E local.
- **Condición**: no afirmar que E2E está listo hasta incorporar la dependencia, configuración, servidor y pruebas, y ejecutar los recorridos contra la base E2E descartable.

## Riesgos revisados

- V30 aplica directamente a las raíces y relaciones sensibles del módulo.
- V27/V28 aplican a la profundidad, los alias y las listas paginadas.
- V29, V31 y V32 se deben preservar en las suites comunes, aunque 007 no cambia el transporte.
- V25 y V26 no requieren cambios específicos en la cola; sus pruebas siguen como regresión global.
- No se requiere modificar tablas o añadir migraciones para listar/transicionar pedidos; el modelo actual contiene estado, mesa opcional y fecha. Cualquier divergencia encontrada en integración debe volver a revisarse contra 001 y 005.
