# Especificación 010 — Administración

**Estado** — BORRADOR — NO APROBADO.

**Feature** — Administración de usuarios, roles, reportes y conectividad.

**Referencia** — F9 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones).

**Responsable propuesto** — Nicolás. **Revisión** — otro integrante del equipo.

## Alcance y dependencias

Esta funcionalidad completa las funciones administrativas del TP Final que no quedan resueltas por las pantallas y operaciones de las demás funcionalidades: listado de usuarios, cambio de roles, indicadores y reportes de ventas, y comprobación de conectividad. También establece la integración de esas funciones con el panel existente y conserva la paridad de las demás acciones administrativas ya acordadas.

Depende de:

- [001 — Contratos comunes](../001-contratos-comunes/spec.md), aprobado: SDL de referencia y extensiones, matriz de roles, errores públicos, paginación, reportes, identidad, cambio de contraseña, conectividad, CSRF y subida de imágenes.
- [009 — Sesión](../009-sesion/spec.md): autenticación, sesión, `yo`, `login`, `logout`, revocación y contexto de usuario. La administración no implementa un segundo mecanismo de autenticación.
- [005 — Crear pedido](../005-crear-pedido/spec.md), [006 — Seguimiento](../006-seguimiento/spec.md) y [007 — Cola](../007-cola/spec.md): pedidos, estados, mesa e historial que consumen el panel y los reportes.
- [002 — Endpoint](../002-endpoint/spec.md): transporte GraphQL, origen, CSRF, cliente común y subida REST.
- [026 — Alias y login](../026-alias-y-login/spec.md) y [028 — Complejidad](../028-complejidad/spec.md): límites transversales de solicitudes, alias, costo y paginación.

El alcance funcional de esta spec es el panel `admin.html`. El sitio `sitio` conserva el acceso de sesión y el cambio de contraseña propia acordados en 001/009; no incorpora una pantalla de reportes ni de gestión de usuarios. `barra.html` no recibe operaciones nuevas ni cambios de comportamiento. La administración conserva en el panel las acciones de productos y pedidos ya definidas en 001; no redefine sus contratos.

Fuera de alcance: alta/baja física de usuarios, edición de nombre o nombre de usuario, cambio de contraseña de terceros, asignación de permisos granulares, diagnóstico del servidor, ejecución de comandos arbitrarios, cambios en la cola de barra y baja de reseñas. No se expone información de infraestructura ni credenciales.

## Escenarios y criterios de aceptación

### US1 — Gestionar usuarios y roles (P1)

Como administrador, quiero consultar las cuentas y cambiar el rol de una cuenta para mantener los accesos del personal y de los clientes.

- **CA-1**. **Dado** un `ADMIN` con sesión válida, **cuando** abre la sección de usuarios, **entonces** el panel obtiene el listado paginado y muestra para cada usuario su ID, nombre de usuario, nombre visible y rol actual; el orden es estable y la paginación respeta los límites comunes. Un usuario sin nombre visible usa `usuario` como texto de presentación.
- **CA-2**. **Dado** un `ADMIN` y un usuario existente distinto de sí mismo, **cuando** cambia el rol a uno de los valores permitidos (`CLIENTE`, `BARISTA`, `MOZO` o `ADMIN`), **entonces** el cambio queda persistido, la respuesta contiene la identidad actualizada y se revocan las sesiones y tokens CSRF anteriores de la cuenta afectada. La persona afectada debe autenticarse nuevamente para obtener los permisos del nuevo rol.
- **CA-3**. **Dado** un `ADMIN` que intenta asignarse otro rol a sí mismo, **cuando** confirma el cambio, **entonces** la operación se rechaza con `FORBIDDEN`, no modifica el rol ni revoca su sesión actual y el panel conserva el listado mostrando un mensaje comprensible.
- **CA-4**. **Dado** un usuario con sesión válida cuyo rol no es `ADMIN`, **cuando** intenta listar usuarios o cambiar un rol, **entonces** la API rechaza la operación con `FORBIDDEN` y no consulta ni modifica datos protegidos. Si no existe sesión válida, devuelve `UNAUTHENTICATED`.

### US2 — Consultar resumen y reportes (P1)

Como administrador, quiero consultar indicadores generales y desgloses de ventas por origen y producto para revisar el desempeño del negocio en un período.

- **CA-5**. **Dado** un `ADMIN` con pedidos conocidos, **cuando** abre Resumen, **entonces** ve facturación, cantidad de pedidos registrados, unidades por tipo, producto más vendido y ticket promedio. Los indicadores de ventas excluyen pedidos `CANCELADO`, mientras que `pedidosRegistrados` los incluye. Si no hay ventas, los importes y el promedio son cero, `unidadesPorTipo` está vacío y `masVendido` es `null`.
- **CA-6**. **Dado** un `ADMIN` y un rango de fechas válido, **cuando** consulta el reporte por origen, **entonces** recibe los grupos de origen con unidades y facturación, y puede consultar el detalle paginado de productos de cada grupo. Se aplica el mismo rango de fechas al grupo y a su detalle; los importes se calculan a partir de los precios unitarios históricos persistidos. La pastelería sin variedad se agrupa como «Sin origen» cuando se consultan todos los orígenes.
- **CA-7**. **Dado** un reporte con extremos de fecha omitidos o informados, **cuando** se ejecuta la consulta, **entonces** cada extremo omitido deja abierto ese lado del período y el rango informado se interpreta como `[desde, hasta)`, con fechas ISO 8601 que incluyen zona horaria. Los datos temporales se exponen en UTC ISO 8601.
- **CA-8**. **Dado** un administrador que selecciona un origen, fechas o página inválidos, **cuando** solicita el reporte, **entonces** la API responde con `BAD_USER_INPUT`, no devuelve resultados parciales engañosos y el panel informa el error sin borrar los filtros que el usuario había ingresado.

**Decisión de compatibilidad (001 y TP4).** Un origen desconocido o malformado, incluido un payload de inyección SQL, es una entrada inválida y recibe `BAD_USER_INPUT`, de acuerdo con 001. El reporte devuelve `[]` cuando el origen es válido pero no tiene ventas. El test migrado de TP4 debe comprobar el rechazo antes de ejecutar SQL, sin relajar el contrato compartido.
- **CA-9**. **Dado** un usuario anónimo o una cuenta con rol `CLIENTE`, `BARISTA` o `MOZO`, **cuando** intenta consultar `resumenAdmin`, `reportePorOrigen` o el detalle `ReporteOrigen.productos`, **entonces** la operación o el campo protegido se rechaza con `UNAUTHENTICATED` si no hay sesión y `FORBIDDEN` si el rol no es `ADMIN`.

### US3 — Comprobar conectividad (P1)

Como administrador, quiero comprobar la conectividad de un destino local permitido para detectar si responde sin exponer herramientas de ejecución arbitraria. Los únicos destinos admitidos son `127.0.0.1` y `::1`, que coinciden con la lista explícita `HOSTS_PRUEBA_CONEXION` del endpoint administrativo existente.

- **CA-10**. **Dado** un `ADMIN` con sesión y protección CSRF válidas, **cuando** solicita probar `127.0.0.1` o `::1`, **entonces** la comprobación se ejecuta con tiempo máximo y parámetros separados, y devuelve `true` si responde o `false` si la comprobación termina válidamente sin respuesta. Mientras espera, el panel muestra «Comprobando conectividad...».
- **CA-11**. **Dado** un `ADMIN` que ingresa un destino distinto de `127.0.0.1` o `::1`, o un valor mal formado, **cuando** ejecuta la comprobación, **entonces** la API responde `BAD_USER_INPUT`, no ejecuta el destino y el panel muestra el error como texto.
- **CA-12**. **Dado** un usuario anónimo o con rol distinto de `ADMIN`, **cuando** solicita la prueba de conectividad, **entonces** recibe `UNAUTHENTICATED` o `FORBIDDEN`, respectivamente, y no se inicia ninguna comprobación.

### US4 — Conservar las funciones administrativas integradas (P1)

Como administrador, quiero seguir operando las funciones administrativas existentes desde el mismo panel sin perder seguridad ni datos ante errores.

- **CA-13**. **Dado** un `ADMIN`, **cuando** consulta, crea, actualiza o da de baja productos desde el panel, **entonces** se conservan las operaciones `productos`, `totalProductos`, `producto`, `crearProducto`, `actualizarProducto` y `darDeBajaProducto`, con sus permisos, validaciones, cálculos y errores definidos en 001. La baja lógica no elimina la posibilidad de resolver productos de pedidos históricos.
- **CA-14**. **Dado** un `ADMIN`, **cuando** consulta los pedidos recientes o actualiza su estado desde el panel, **entonces** se conservan `pedidos` y `cambiarEstadoPedido` con los campos, transiciones y permisos definidos en 001; el panel puede completar la transición a `ENTREGADO` permitida para `ADMIN`.
- **CA-15**. **Dado** un `ADMIN` que utiliza una mutación protegida del panel, **cuando** el cliente envía la operación, **entonces** incluye el token CSRF vigente y el servidor valida origen y token antes de ejecutar la mutación. Ante rechazo de origen o token, recibe `FORBIDDEN` y no se realiza el cambio.
- **CA-16**. **Dado** que una operación del panel falla por validación, autenticación, autorización, límite o error inesperado, **cuando** el cliente común procesa la respuesta GraphQL, **entonces** interpreta `errors[].extensions.code` aunque HTTP sea 200, presenta el mensaje en castellano como texto y conserva filtros, paginación y estado de formularios no confirmados. Un error inesperado no revela trazas, SQL, rutas ni detalles internos.
- **CA-17**. **Dado** un `ADMIN` que carga la pantalla o cambia de sección, **cuando** se consultan los datos de administración, **entonces** la interfaz muestra estados de carga, vacío y error diferenciados; no presenta datos de una respuesta anterior como si fueran actuales y no considera que ocultar controles en el navegador sustituya la autorización del servidor.

## Requisitos funcionales

- **RF-1 — Usuarios.** Listar cuentas con ID, `usuario`, `nombre` y `rol`. Permitir cambiar únicamente el rol de otra cuenta a un valor válido del enum `Rol`. No ofrecer eliminación de cuentas ni edición de credenciales ajenas.
- **RF-2 — Revocación.** Un cambio efectivo de rol invalida las sesiones y tokens CSRF de la cuenta afectada. No se permite el cambio del propio rol.
- **RF-3 — Resumen.** Exponer los indicadores definidos en 001: `facturado`, `pedidosRegistrados`, `unidadesPorTipo`, `masVendido` y `ticketPromedio`, con el tratamiento de cancelados y del conjunto vacío indicado en CA-5.
- **RF-4 — Reporte por origen.** Permitir filtrar por fecha inicial, fecha final y origen; exponer unidades y facturación por origen y detalle paginado por producto. Aplicar el intervalo semiabierto `[desde, hasta)` y usar valores históricos de pedidos.
- **RF-5 — Conectividad.** Probar exclusivamente `127.0.0.1` y `::1`, coincidentes con la lista permitida que ya utiliza `POST /api/admin/probar-conexion` (`HOSTS_PRUEBA_CONEXION`). La comprobación no acepta comandos, argumentos ni otros hosts del cliente; aplica tiempo máximo y devuelve booleano ante resultado válido.
- **RF-6 — Paridad.** Mantener las operaciones administrativas de productos y pedidos de 001. El diagnóstico del servidor y la baja de reseñas no forman parte de la API ni de la UI.
- **RF-7 — Frontend.** `admin.html` usa el cliente GraphQL común, operaciones nombradas y variables. La UI distingue carga, vacío, éxito y error, presenta errores como texto y conserva los datos de formulario y filtros ante fallos. `sitio` sólo mantiene los flujos comunes de sesión/cambio propio de contraseña; `barra.html` no cambia.
- **RF-8 — Seguridad.** Cada raíz y campo protegido verifica el rol requerido en servidor. Las mutaciones requieren el control de origen y CSRF común. Se preservan SQL parametrizado, privilegios mínimos, mensajes públicos genéricos y los límites transversales de 001/002/026/028.

## Requisitos y contratos

### SDL

**No se agrega ni modifica SDL respecto de 001.** La funcionalidad reutiliza íntegramente el SDL de referencia y las extensiones aprobadas en [001 — Contratos comunes](../001-contratos-comunes/spec.md). El SDL fuente continúa siendo `src/graphql/schema.graphql`; el fragmento siguiente es una vista consolidada de las firmas relevantes para 010, no un bloque para anexar literalmente al esquema ni una propuesta de campos nuevos.

```graphql
# Vista consolidada de las firmas relevantes (SDL definitivo de 001).
# Usuario y los tipos de reporte/resumen ya están definidos en 001.
extend type Usuario { nombre: String }
extend type ReporteOrigen {
  productos(limit: Int, offset: Int): [VentaProductoOrigen!]!
}

# Estos campos se incorporan/modifican dentro de los tipos Query y Mutation
# existentes de 001; no deben declararse como una segunda extensión duplicada.
type Query {
  usuarios(limit: Int, offset: Int): [Usuario!]!
  resumenAdmin: ResumenAdmin!
  reportePorOrigen(desde: String, hasta: String, limit: Int, offset: Int, origen: String): [ReporteOrigen!]!
}
type Mutation {
  cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!
  probarConexion(host: String!): Boolean!
}
```

Las firmas de `usuarios`, `reportePorOrigen` y `ReporteOrigen.productos` incorporan los argumentos de paginación establecidos en 001. El SDL de referencia de 001 define también `csrfToken`, `cambiarContrasenaPropia` y las operaciones de productos/pedidos; 010 las consume cuando corresponda, sin alterar sus firmas.

### Autorización por rol: raíces y campos anidados

La autorización se aplica en el servidor tanto al resolver de raíz como al resolver de cada campo sensible. Los permisos de presentación de la UI no son controles de seguridad. `anónimo` significa petición sin sesión válida.

| Raíz/campo | anónimo | `CLIENTE` | `BARISTA` | `MOZO` | `ADMIN` |
|---|---|---|---|---|---|
| `Query.usuarios` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido |
| `Usuario.id`, `Usuario.usuario`, `Usuario.nombre`, `Usuario.rol` cuando provienen de `Query.usuarios` | No se alcanza; guardia de raíz | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `Query.resumenAdmin` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido |
| `ResumenAdmin.facturado`, `pedidosRegistrados`, `unidadesPorTipo`, `masVendido`, `ticketPromedio` | No se alcanza; guardia de raíz | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `UnidadesPorTipo.tipo`, `UnidadesPorTipo.unidades` | No se alcanza; guardia de raíz | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `ProductoMasVendido.nombre`, `ProductoMasVendido.unidades` | No se alcanza; guardia de raíz | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `Query.reportePorOrigen` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido |
| `ReporteOrigen.origen`, `unidades`, `facturado`, `productos` | No se alcanza; guardia de raíz | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `VentaProductoOrigen.nombre`, `unidades`, `facturado` | No se alcanza; guardia de `ReporteOrigen.productos` | No se alcanza | No se alcanza | No se alcanza | Permitido |
| `Mutation.cambiarRol` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido, excepto rol propio (`FORBIDDEN`) |
| `Mutation.probarConexion` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido con CSRF |

`Usuario` también se reutiliza en `yo` y en `login`: esos campos conservan la política de sesión de 001/009 y no heredan el permiso de `Query.usuarios`. `yo` es consultable sin sesión y devuelve `null`; con sesión devuelve la identidad propia. `login` es público. La mutación `cambiarContrasenaPropia` requiere cualquier sesión válida y CSRF, no rol `ADMIN`. La matriz de productos, pedidos, cola y `Pedido.cliente` sigue siendo exactamente la de 001: no se amplían permisos de `CLIENTE`, `BARISTA` ni `MOZO` por integrar el panel.

### Operaciones de frontend y campos mínimos

Todas las operaciones GraphQL se envían por `POST /graphql` con nombre y variables mediante `src/public/js/graphql.js`. Las selecciones siguientes son los campos mínimos requeridos por las pantallas; pueden agregarse campos estrictamente necesarios para presentación, pero no se deben solicitar datos sensibles que la vista no utiliza.

| Pantalla | Operación nombrada | Selección mínima | Comportamiento ante error |
|---|---|---|---|
| `admin.html` — listado de usuarios | `UsuariosAdmin` (`usuarios(limit, offset)`) | `id usuario nombre rol` | Mostrar error en el panel, conservar página/filtros y no reemplazar el listado previo con una lista vacía. En sesión vencida, volver al flujo de ingreso según el cliente común. |
| `admin.html` — cambio de rol | `CambiarRolAdmin` (`cambiarRol(usuarioId, rol)`) | `id usuario nombre rol` | No actualizar optimistamente como definitivo. Mantener selección y mostrar validación, prohibición o ausencia de usuario; tras éxito, actualizar la fila y advertir que la cuenta afectada debe iniciar sesión nuevamente. |
| `admin.html` — resumen | `ResumenAdmin` (`resumenAdmin`) | `facturado pedidosRegistrados ticketPromedio unidadesPorTipo { tipo unidades } masVendido { nombre unidades }` | Mostrar error y mantener los filtros/estado de la pantalla; no mostrar ceros como si fueran datos válidos. El vacío legítimo usa los valores definidos en CA-5. |
| `admin.html` — reporte | `ReportePorOrigenAdmin` (`reportePorOrigen(desde, hasta, origen, limit, offset)`) | `origen unidades facturado productos(limit, offset) { nombre unidades facturado }` | Conservar fechas, origen y página; indicar `BAD_USER_INPUT` junto al filtro aplicable y permitir corregirlo. En error inesperado, mostrar mensaje genérico. |
| `admin.html` — conectividad | `ProbarConexionAdmin` (`probarConexion(host)`) | Boolean de resultado | Mientras espera, mostrar «Comprobando conectividad...». Si devuelve `true`, mostrar «Conectividad disponible»; si devuelve `false`, mostrar «Sin conectividad». Ante un error GraphQL o de transporte, mostrar el mensaje de error y no convertirlo en un falso resultado negativo. |
| `admin.html` — productos y pedidos ya acordados | `ProductosAdmin`, `TotalProductosAdmin`, `ProductoAdmin`, `CrearProductoAdmin`, `ActualizarProductoAdmin`, `DarDeBajaProductoAdmin`, `PedidosAdmin`, `CambiarEstadoPedidoAdmin` | Exactamente las selecciones mínimas definidas en 001 para tarjetas/formularios y pedidos del panel | Aplicar el manejo común de errores de 001; conservar formularios, filtros y confirmaciones no completadas. |
| `sitio` — sesión y contraseña propia | `YoSesion`, `CambiarContrasenaPropia` y `Logout` según 001/009 | `yo { id usuario nombre rol }`; la mutación de contraseña devuelve `Boolean` | Conservar los mensajes comunes; si cambia la contraseña correctamente, invalidar la sesión local y retornar al login. No agregar vistas de administración. |
| `barra.html` | Ninguna nueva operación de 010 | Sin cambios | Sin cambios; conserva exclusivamente las operaciones y permisos de 007/001. |

La subida de imágenes de productos continúa por `POST /api/admin/imagenes`, con JSON `{ nombre, contenidoBase64 }`, origen permitido y token CSRF. Su respuesta conserva `url`, `bytes` y `mensaje`; los errores HTTP previstos por 001/002 se muestran con el cliente común. No se migra esta ruta a GraphQL.

### Validaciones y reglas de negocio

- `usuarios`: `limit` por defecto 20, entre 1 y 50; `offset` por defecto 0 y no negativo. Orden estable con desempate por ID.
- `cambiarRol`: `usuarioId` debe identificar una cuenta existente y `rol` debe pertenecer al enum `Rol`. No se admite cambiar el rol de la identidad autenticada. La revocación ocurre sólo al aplicar un cambio efectivo.
- `reportePorOrigen`: fechas ISO 8601 con zona horaria; intervalo `[desde, hasta)`; extremos omitidos abiertos. `origen` es opcional y, si se informa, debe ser uno de los orígenes admitidos o `Sin origen`; un origen válido sin ventas da `[]`, y uno desconocido/malformado da `BAD_USER_INPUT` antes de consultar. Validar rango y página antes de consultar. Los parámetros de paginación respetan los topes comunes de 001/028.
- `ReporteOrigen.productos`: conserva el mismo filtro temporal y de origen de su grupo padre; paginación estable por nombre.
- `probarConexion`: aceptar exclusivamente `127.0.0.1` y `::1`, como en la lista `HOSTS_PRUEBA_CONEXION` del endpoint administrativo existente. Rechazar cualquier otro valor con `BAD_USER_INPUT` antes de iniciar el proceso. No resolver destinos arbitrarios aportados por el usuario ni aceptar sintaxis de comandos. Ejecutar sin interpolar shell, con timeout acotado. Un destino permitido que responde produce `true`; si la comprobación termina válidamente sin respuesta produce `false`. Los fallos operativos inesperados se informan como error y nunca se presentan como `false`.
- Los importes de reportes son pesos enteros; `ticketPromedio` puede ser fraccionario. El conteo de pedidos registrados incluye cancelados; facturación, unidades, promedio y producto más vendido los excluyen.
- Las mutaciones protegidas usan CSRF sincronizado y validación de origen. Una petición sin permiso no debe ejecutar servicios ni acceder a los datos protegidos.

### Errores públicos

Los códigos se ajustan al contrato de 001. Los errores de ejecución GraphQL pueden acompañar HTTP 200; el cliente debe inspeccionar `errors[].extensions.code`.

| `extensions.code` | Situación en 010 | Resultado esperado |
|---|---|---|
| `BAD_USER_INPUT` | Rol fuera del enum, ID mal formado, rango de fechas inválido, filtro de origen no válido, paginación fuera de rango o destino de conectividad no permitido. | Rechazar antes de mutar o ejecutar la comprobación; mensaje en castellano, sin cambios parciales. |
| `NOT_FOUND` | ID válido de usuario inexistente al cambiar rol. | Rechazar el cambio sin alterar otras cuentas; el panel conserva la selección y comunica que la cuenta no existe. |
| `UNAUTHENTICATED` | Acceso a raíz administrativa sin sesión válida o sesión vencida. | No acceder a datos ni ejecutar servicios; el cliente deriva al ingreso conforme al flujo común. |
| `FORBIDDEN` | Rol distinto de `ADMIN`, cambio del propio rol o rechazo de origen/CSRF. | No ejecutar la acción protegida; mostrar mensaje de permiso/seguridad sin filtrar datos. |
| `TOO_MANY_REQUESTS` | Se excede el presupuesto de alias, costo o frecuencia definido por los controles transversales. | Rechazar la operación según 002/026/028 antes de ejecutar resolvers; mostrar aviso y permitir reintentar cuando corresponda. 010 no crea un límite paralelo. |
| `INTERNAL_SERVER_ERROR` | Excepción inesperada en servicio de reporte, usuarios o conectividad. | Mensaje genérico en castellano; no incluir stack, SQL, host interno, ruta ni salida de procesos. |

Los errores previos al resolver, como cuerpo GraphQL superior a 100 KiB, batching o controles HTTP, conservan el contrato y estado HTTP definidos en 002/029/032; no se reinterpretan como errores de negocio propios de 010.

## Seguridad, privacidad y riesgos

- La autorización se verifica en resolvers de raíz y campos sensibles, nunca sólo en la UI. Los roles de una sesión se toman del contexto validado por el servidor.
- Cambiar un rol revoca las sesiones y tokens CSRF de la cuenta afectada. La actualización y la revocación deben dejar un estado consistente.
- Los reportes exponen datos agregados sólo a `ADMIN`; no deben revelar pedidos, clientes ni datos personales por relaciones no autorizadas.
- La conectividad no es un proxy ni una consola. La lista permitida, timeout, ejecución sin shell y ausencia de salida interna limitan abuso y exposición de red.
- Mantener consultas SQL parametrizadas, privilegios mínimos de PostgreSQL, errores internos enmascarados y contenido de usuario renderizado como texto.
- Las pruebas usan datos aislados y destinos de conectividad controlados; no dependen de servicios públicos ni de hosts reales. No incluir credenciales o datos personales en evidencias.

## Resultados medibles y decisiones para revisión

- Cada CA-1 a CA-17 tendrá al menos una prueba que lo referencie, según el flujo TDD de la constitución. La spec no autoriza todavía implementación ni tests.
- Para usuarios: comprobar permisos de los cinco perfiles, cambio permitido, prohibición de auto-cambio, revocación efectiva y ausencia de consultas/escrituras ante rechazo.
- Para reportes: usar fixtures con distintos orígenes, productos, fechas límite y pedidos cancelados; verificar `[desde, hasta)`, valores históricos, agrupación «Sin origen», paginación y comportamiento sin ventas.
- Para conectividad: simular destino permitido que responde, permitido sin respuesta, destino rechazado y timeout; comprobar que ningún caso inicia comandos arbitrarios.
- Para el frontend: comprobar las operaciones nombradas, campos mínimos, errores GraphQL con HTTP 200, conservación de formularios/filtros y estados de carga/vacío/error.
- Verificaciones de integración aplicables al cierre del módulo: `npm test`, `npm run typecheck`, Codegen al cambiar SDL y, en la integración general, `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`.

**Decisiones heredadas que 010 debe respetar:** SDL y errores de 001; matriz de roles de 001; revocación de sesión al cambiar rol; reportes con fechas UTC e intervalo semiabierto; paginación de 20 por defecto y máximo 50; conectividad restringida; subida de imágenes por REST; controles de alias, profundidad, costo, batching y tamaño compartidos.

**Decisiones cerradas para `probarConexion`:** los únicos destinos permitidos son `127.0.0.1` y `::1`, reutilizando la lista `HOSTS_PRUEBA_CONEXION` que ya existe en `src/routes/admin.routes.ts`. No se admiten hosts arbitrarios ni se amplía la lista. En `admin.html`, los textos visibles son «Comprobando conectividad...» durante la solicitud, «Conectividad disponible» cuando el resultado es `true` y «Sin conectividad» cuando el resultado es `false`. Los errores de validación, autorización, timeout o ejecución se muestran como errores y no se traducen a un resultado negativo. Estas decisiones quedan definidas en la especificación y no requieren una ratificación adicional antes del plan técnico.
