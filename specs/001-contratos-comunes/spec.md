# Especificación 001 — Contratos comunes

**Feature Branch**: `docs/planificacion-tp-final`

**Created**: 2026-12-01

**Estado** — APROBADA — INTEGRADA EN `develop` como contrato transversal. [Aprobación en PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [Aclaración de P-03 en PR #16](https://github.com/CivitasTFI/cafeteria-origen/pull/16).

**Input**: Consigna `TP_final_GraphQL.pdf`, auditoría del TP4 y [plan general](../../docs/PLAN-TP-FINAL.md).

## Escenarios y pruebas

### US1 — Implementar módulos contra un contrato común (P1)

Como integrante del equipo, quiero desarrollar y probar mi módulo con los mismos tipos, reglas y errores que los demás. La base común y los datos aislados permiten desarrollar y verificar catálogo y precio de forma independiente de pedidos, identidad y frontend.

- **CA-1**. **Dado** el SDL aprobado y una app de test, **cuando** se validan los tipos generados y se ejecutan operaciones legítimas, **entonces** la API de negocio responde por `POST /graphql`, rechaza otros métodos y conserva la subida de imágenes y el healthcheck REST aprobados.
- **CA-2**. **Dado** un producto con precio calculado y un pedido con precio unitario persistido, **cuando** se piden sus importes y fecha, **entonces** el precio refleja `calcularPrecio()`, el subtotal refleja el precio histórico y la fecha se expresa en ISO 8601 según la política ratificada.
- **CA-3**. **Dado** un pedido de 1–20 ítems con cantidades enteras de 1–20, **cuando** se crea con una mesa existente o sin mesa, **entonces** el pedido y sus ítems se persisten íntegramente en una transacción, PostgreSQL conserva el estado heredado `abierto` y GraphQL proyecta `estado: PENDIENTE`; el total se calcula en el servidor y el retiro se representa con `mesa: null`. Una cantidad fuera de rango, una mesa inexistente o un producto inexistente da `BAD_USER_INPUT` sin escrituras parciales.
- **CA-4**. **Dado** un pedido en un estado válido, **cuando** personal autorizado solicita el siguiente estado, **entonces** el servicio permite sólo las transiciones definidas y las aplica atómicamente. Un salto, reintento inválido o cancelación fuera de `PENDIENTE` da `BAD_USER_INPUT`.

### US2 — Separar acceso público, sesión y funciones del personal (P1)

Como usuario, quiero acceder a lo permitido por mi sesión y recibir errores comprensibles sin acceso a datos de otros ámbitos.

- **CA-5**. **Dado** un visitante sin sesión, **cuando** consulta el catálogo, el seguimiento por ID o las reseñas, **entonces** recibe la proyección pública. Con un ID válido inexistente, `producto(id)` devuelve `data.producto: null` sin error, y `pedido(id)` devuelve `data.pedido: null` con `errors[].extensions.code=NOT_FOUND`. Ambas respuestas de ejecución usan HTTP `200`. Un ID mal formado devuelve `BAD_USER_INPUT`.
- **CA-6**. **Dado** un pedido público que tiene mesa, **cuando** se solicita `Mesa.pedidos`, **entonces** la cola sólo está disponible para `BARISTA`, `MOZO` y `ADMIN`. Sin sesión devuelve `UNAUTHENTICATED` y con rol insuficiente, `FORBIDDEN`. El error señala el campo y la nulabilidad se propaga hasta `Pedido.mesa`, conservando los demás datos públicos del pedido.
- **CA-7**. **Dada** una operación de sesión, reseñas o administración, **cuando** se ejecuta, **entonces** aplica la matriz de permisos. Una reseña válida tiene autor de sesión, texto original de 1–500 caracteres y puntaje 1–5. El cambio de rol propio devuelve `FORBIDDEN`. Una prueba de conexión válida devuelve el resultado booleano para un destino permitido y una entrada no permitida devuelve `BAD_USER_INPUT`. Al cerrar sesión se revoca el contexto anterior y `yo` vuelve a `null`.
- **CA-8**. **Dada** una entrada inválida o una excepción interna en un resolver, **cuando** GraphQL retorna `errors`, **entonces** los errores previstos tienen código estable y mensaje en castellano. El fallo inesperado usa `INTERNAL_SERVER_ERROR` con mensaje genérico, sin datos internos.

### US3 — Verificar seguridad, UI y rendimiento al integrar (P1)

Como revisor, quiero comprobar los contratos con resultados reproducibles y una comprobación real de consultas SQL.

- **CA-9**. **Dadas** dos fixtures de 1 y 20 pedidos con ítems, productos y mesas, con suficientes claves distintas y una sesión autorizada, **cuando** se ejecuta por HTTP la misma proyección sobre cada fixture, **entonces** el contador de SQL registra las lecturas reales y demuestra que las relaciones cargan sus claves en lotes, sin un `SELECT` por cada pedido, ítem, producto o mesa. Ambas respuestas conservan datos y orden. Otra petición usa loaders y cachés nuevos.
- **CA-10**. **Dada** una app de test con la política de producción, **cuando** se ejecuta la prueba identificada para cada control V25–V32, **entonces** se verifica el resultado observable de la [matriz de seguridad](#seguridad-y-datos-de-prueba). Las operaciones válidas de catálogo, panel y barra se ejecutan dentro de los límites, incluida la selección de las dos colas de barra en un solo documento.
- **CA-11**. **Dada** una operación nombrada enviada desde el sitio o el panel, **cuando** el servidor responde con `errors` aun con HTTP 200, **entonces** el cliente común interpreta el código y muestra el mensaje como texto. El estado de la pantalla, los filtros y el carrito se conservan ante el rechazo.
- **CA-12**. **Dado** un checkout con sus dependencias instaladas y sin Docker, **cuando** se ejecuta `npm test`, **entonces** los unitarios, resolvers y pruebas HTTP usan datos aislados. En Playwright, `resetear` y `sembrar` preparan la base de test. Ambas operaciones quedan fuera del esquema de producción.

### US4 — Conservar las funciones visibles del sitio y del panel (P1)

Como visitante o integrante del personal, quiero conservar las funciones de las pantallas al usar la nueva API.

- **CA-13**. **Dado** un catálogo filtrado con más coincidencias que una página, **cuando** se consultan las tarjetas y el total, **entonces** cada tarjeta recibe nombre, precio, origen, tamaño y descripción según corresponda, y el total corresponde a todos los productos activos que cumplen el filtro, incluido `precioMax`.
- **CA-14**. **Dado** un administrador, **cuando** crea, actualiza y da de baja un producto desde el panel, **entonces** consulta su precio calculado y los datos para editarlo, y la baja lo retira del catálogo sin romper pedidos históricos. Las entradas inválidas, incluidos nombres duplicados, dan `BAD_USER_INPUT`. Un ID válido inexistente da `NOT_FOUND` al actualizar o dar de baja. Anónimos y otros roles reciben el código de autorización correspondiente.
- **CA-15**. **Dado** un pedido válido con nombre de cliente y otro para retiro, **cuando** se confirma el pedido y se consultan el panel y el seguimiento, **entonces** el sitio muestra ID, total y mesa o retiro, el panel muestra también cliente, estado y fecha, y el seguimiento público conserva su proyección. `Pedido.cliente` sólo está disponible para `ADMIN`. Pedirlo sin permiso da el código de autorización correspondiente y conserva los demás campos públicos.
- **CA-16**. **Dados** pedidos de test con fechas, tipos y orígenes conocidos, incluido un cancelado, **cuando** un administrador consulta el resumen y el reporte, **entonces** se obtienen los indicadores y las filas por origen y producto, con el filtro solicitado y los importes de compra. El conteo de registrados incluye cancelados y los indicadores de venta los excluyen. Un filtro inválido da `BAD_USER_INPUT` y el acceso sin sesión o sin rol da el código correspondiente.
- **CA-17**. **Dado** un usuario con sesión, **cuando** consulta su identidad y cambia su contraseña, **entonces** recibe ID, usuario, nombre y rol. La interfaz muestra el nombre visible y, ante un cambio válido, pide reiniciar sesión. Las sesiones anteriores quedan revocadas y el siguiente login requiere la contraseña nueva. Una contraseña inválida da `BAD_USER_INPUT` y no se aplica el cambio.

## Requisitos y contratos

### SDL de referencia obligatorio

Este bloque reproduce los tipos y las operaciones de referencia de la [consigna](../../TP_final_GraphQL.pdf). Las extensiones se proponen en la sección siguiente. El SDL definitivo en `src/graphql/schema.graphql` será la fuente de verdad para Codegen y las operaciones del cliente. Los campos de negocio usan camelCase y castellano, los valores de enum usan mayúsculas y los documentos del cliente llevan nombre y variables.

```graphql
enum TipoProducto { EXPRESO FILTRADO PASTELERIA }
enum EstadoPedido { PENDIENTE EN_PREPARACION LISTO ENTREGADO CANCELADO }
enum Rol { ADMIN BARISTA MOZO CLIENTE }

type Variedad { nombre: String!, descripcion: String! }
type Producto {
  id: ID!
  tipo: TipoProducto!
  nombre: String!
  tamanio: String
  gramosCafe: Int
  variedad: Variedad
  precio: Int!
}
type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
type Mesa { id: ID!, numero: Int!, pedidos(estado: EstadoPedido): [Pedido!]! }
type Pedido {
  id: ID!
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  creadoEn: String!
}
type Resena { id: ID!, autor: String!, texto: String!, puntaje: Int!, creadaEn: String! }
type Usuario { id: ID!, usuario: String!, rol: Rol! }
type ReporteOrigen { origen: String!, unidades: Int!, facturado: Int! }

input FiltroProductos { tipo: TipoProducto, origen: String, texto: String, precioMax: Int }
input ItemPedidoInput { productoId: ID!, cantidad: Int! }
input NuevoPedidoInput { mesaId: Int, items: [ItemPedidoInput!]! }

type Query {
  productos(filtro: FiltroProductos): [Producto!]!
  producto(id: ID!): Producto
  pedido(id: ID!): Pedido
  pedidos(mesaId: Int, estado: EstadoPedido): [Pedido!]!
  resenas: [Resena!]!
  reportePorOrigen(desde: String, hasta: String): [ReporteOrigen!]!
  usuarios: [Usuario!]!
  yo: Usuario
}
type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
  logout: Boolean!
  crearPedido(input: NuevoPedidoInput!): Pedido!
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
  crearResena(texto: String!, puntaje: Int!): Resena!
  cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!
  probarConexion(host: String!): Boolean!
}
```

### Extensiones propuestas para la aplicación

```graphql
extend type Producto {
  descripcion: String
  precioBase: Int
  precioPorGramo: Int
}
extend type Usuario { nombre: String }
extend type Pedido { cliente: String }
extend input NuevoPedidoInput { cliente: String }
extend type ReporteOrigen { productos(limit: Int, offset: Int): [VentaProductoOrigen!]! }

type VentaProductoOrigen { nombre: String!, unidades: Int!, facturado: Int! }
type UnidadesPorTipo { tipo: TipoProducto!, unidades: Int! }
type ProductoMasVendido { nombre: String!, unidades: Int! }
type ResumenAdmin {
  facturado: Int!
  pedidosRegistrados: Int!
  unidadesPorTipo: [UnidadesPorTipo!]!
  masVendido: ProductoMasVendido
  ticketPromedio: Float!
}

input ProductoInput {
  nombre: String!
  tipo: TipoProducto!
  variedad: String
  tamanio: String
  gramosCafe: Int
  precioBase: Int!
  precioPorGramo: Int!
  descripcion: String
}
extend type Query {
  totalProductos(filtro: FiltroProductos): Int!
  resumenAdmin: ResumenAdmin!
  csrfToken: String!
}
extend type Mutation {
  crearProducto(input: ProductoInput!): Producto!
  actualizarProducto(id: ID!, input: ProductoInput!): Producto!
  darDeBajaProducto(id: ID!): Boolean!
  cambiarContrasenaPropia(nueva: String!): Boolean!
}
```

- **Páginas y filtros**. Agregar argumentos opcionales `limit: Int` y `offset: Int` a `productos`, `pedidos`, `resenas`, `usuarios`, `reportePorOrigen` y `Mesa.pedidos`, conservando sus tipos de retorno y argumentos de referencia. El valor predeterminado de `limit` es 20, con un rango de 1–50. `offset` es no negativo y su valor predeterminado es 0. Agregar `origen: String` opcional a `reportePorOrigen` para el filtro del panel. Aplicar filtros antes de paginar. `totalProductos` cuenta ese mismo conjunto de productos activos sin paginar. Mantener pedidos recientes primero y un orden estable con desempate por ID para entidades y por nombre dentro de los agrupamientos del reporte.
- **Productos**. Validar con Zod los datos del formulario completo, importes y gramos enteros no negativos y las opciones admitidas de tipo, variedad y tamaño. El precio de salida se calcula con `calcularPrecio()`. La actualización conserva el estado activo previo. La baja lógica devuelve `true` para un producto existente y lo retira de la lista y el detalle público. Los pedidos históricos siguen resolviendo ese producto. Los campos de precio base y por gramo son de edición `ADMIN`.
- **Identidad y pedido**. `Usuario.usuario` corresponde a `username`. La interfaz usa `nombre` y toma `usuario` como nombre visible cuando falta. `NuevoPedidoInput.cliente` permite conservar el nombre del formulario sin hacerlo obligatorio para otras operaciones válidas de creación. Si se envía, se valida el texto de 2–40 caracteres tras recortar bordes. El servicio conserva ese dato para la proyección `ADMIN`. La presentación usa `Mesa.numero` y muestra retiro cuando el pedido tiene `mesa: null` sin error.
- **Indicadores e historial**. `resumenAdmin` devuelve los indicadores de ventas y el total de pedidos registrados. La facturación, las unidades, el ticket promedio y el producto más vendido excluyen los cancelados. Sin ventas, los importes y el promedio son cero, `unidadesPorTipo` es una lista vacía y `masVendido` es `null`. `ReporteOrigen.productos` conserva las filas de nombre, unidades y facturación por producto del origen, con el mismo filtro de fechas que su padre. La pastelería sin variedad se agrupa como «Sin origen» al consultar todos los orígenes. Los importes históricos salen de los ítems persistidos.

### Reglas del dominio

- **IDs y variedades**. Propuesta de representar IDs de entidades como cadenas en el cliente y convertirlos a claves validadas del dominio. Mapear `espresso` a `EXPRESO`. Las variedades proyectan nombre y nota de origen. Pastelería admite variedad, tamaño y gramos nulos.
- **Mesas y relaciones**. Propuesta de tabla `mesas` con número entero positivo como PK y FK nullable `pedidos.mesa_id`. `mesaId` y `Mesa.numero` corresponden al mismo número. `Mesa.id` lo serializa como `ID`. Incorporar al catálogo de mesas los números válidos inventariados en los datos históricos y revisar valores sin equivalencia antes de migrar. Conservar por separado el retiro sin mesa y los registros históricos que requieran revisión.
- **Estado y transacción**. `PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO`. `CANCELADO` sólo desde `PENDIENTE`. Los servicios validan las transiciones y las aplican en la misma operación que verifica el estado anterior. Una petición de creación persiste pedido e ítems dentro de la misma transacción.
- **Fechas e importes**. Emitir UTC en ISO 8601. Para el reporte, validar fechas ISO 8601 con zona y usar el rango `[desde, hasta)`. Omitir un extremo deja ese lado abierto. Un rango inválido devuelve `BAD_USER_INPUT`. Precios, subtotales y totales son pesos enteros según el SDL. El ticket promedio admite fracciones. Verificar decimales históricos y desbordes de `Int` antes de migrar, con revisión explícita de los casos sin conversión exacta.

### Correspondencia con el frontend y autorización

Las firmas de consulta y mutación quedan definidas arriba. Una vez validados transporte, origen y CSRF cuando corresponde, una operación o campo que exige sesión devuelve `UNAUTHENTICATED` si falta y `FORBIDDEN` si la sesión carece del rol exigido. Los errores de la tabla se suman a esa regla.

| Función visible | Operación y respuesta | Acceso | Reutilización en `src/` | Errores y CA |
|---|---|---|---|---|
| Menú, filtros, contador y catálogo del panel | Query `productos`, `totalProductos`, `producto`. Tarjetas con descripción, variedad, tamaño y precio, detalle nullable y conteo filtrado. | Público | `services/catalogo.service.ts` (`listar`, `obtener` y conteo con los mismos filtros), `catalogo.ts` (`calcularPrecio`). | `BAD_USER_INPUT` para filtro o ID inválido. Detalle de producto inexistente con `null` sin error. CA-2, CA-5, CA-13. |
| Carrito y confirmación del sitio | Mutation `crearPedido`. Devuelve ID, estado, total de servidor y mesa o retiro. El carrito conserva su estado local hasta confirmar la operación. | Público con CSRF | `services/pedidos.service.ts` (`crear`, validación de entidades y transacción). | `BAD_USER_INPUT` ante entrada inválida o mesa/producto inexistente. CA-3, CA-11, CA-15. |
| Seguimiento de un pedido | Query `pedido`. Devuelve estado, ítems, total, fecha y mesa según selección. | Público para el pedido, con guardias en campos sensibles | `services/pedidos.service.ts` (`obtenerConItems` adaptado a proyección y lotes). | `NOT_FOUND` y `data.pedido: null` para ID válido inexistente. CA-5, CA-6. |
| Últimos pedidos, panel y nueva cola de barra | Query `pedidos` y campo `Mesa.pedidos`. Lista con estado, fecha, mesa e ítems. `Pedido.cliente` se resuelve ante una selección autorizada. | Cola y relación para `BARISTA`, `MOZO` y `ADMIN`. Cliente sólo para `ADMIN`. | `services/pedidos.service.ts` (`listar` y lecturas por lote). | `BAD_USER_INPUT` para filtro o página inválidos. CA-6, CA-9, CA-15. |
| Acciones sobre el estado | Mutation `cambiarEstadoPedido`. Devuelve el pedido actualizado. La barra llega a `LISTO` y el panel de `ADMIN` puede marcar `ENTREGADO`. | `BARISTA` y `ADMIN`, según la transición de dominio | `services/pedidos.service.ts` (`cambiarEstado` con verificación atómica). | `BAD_USER_INPUT` para transición inválida, `NOT_FOUND` para un ID válido inexistente. CA-4. |
| Lectura y publicación de reseñas | Query `resenas` y mutation `crearResena`. Devuelven autor, texto, puntaje y fecha. El formulario toma el autor de la sesión. | Lectura pública, publicación con sesión y CSRF | `services/comentarios.service.ts` (`listar`, `crear` con límites de la consigna). | `BAD_USER_INPUT` para texto o puntaje inválido. CA-5, CA-7, CA-11. |
| Ingreso, saludo del panel y cierre de sesión | Mutation `login` devuelve identidad, nombre y rol y establece la sesión. Query `yo` devuelve esa identidad o `null`. Mutation `logout` revoca la sesión y devuelve `true`. | Login y `yo` públicos. Logout con CSRF e idempotente. Cada operación del panel verifica sus propios permisos. | `services/usuarios.service.ts` (`autenticar`), `middleware/sesion.ts` y lógica de `routes/auth.routes.ts`. | `UNAUTHENTICATED` uniforme para credenciales rechazadas, `TOO_MANY_REQUESTS` ante el límite. CA-7, CA-10, CA-17. |
| Alta, edición y baja en Productos | Mutations `crearProducto`, `actualizarProducto` y `darDeBajaProducto`. Las dos primeras devuelven el producto y la baja devuelve `true`. El formulario lee `precioBase` y `precioPorGramo` en `Producto`. | `ADMIN`, con CSRF en mutaciones | `services/catalogo.service.ts` (`crear`, `actualizar`, `eliminar` y proyección de edición). | `BAD_USER_INPUT` para datos inválidos o nombre duplicado, `NOT_FOUND` para un ID válido inexistente al editar o dar de baja. CA-14. |
| Indicadores de Resumen y Reportes, ventas por origen y producto | Query `resumenAdmin` y `reportePorOrigen`. El detalle paginado de cada grupo usa `ReporteOrigen.productos`. | `ADMIN`, incluso en la resolución del detalle | `services/reportes.service.ts` (`facturacion`, `cantidadVendidaPorTipo`, `masVendido`, `ticketPromedio`, `ventasPorVariedad`). | `BAD_USER_INPUT` para origen, fechas o página inválidos. CA-16. |
| Listado de usuarios y selector de rol | Query `usuarios` devuelve ID, usuario, nombre y rol. Mutation `cambiarRol` devuelve la identidad actualizada y revoca las sesiones del usuario afectado al cambiar su rol. | `ADMIN`, con CSRF en la mutación | `services/usuarios.service.ts` (`listar`, `actualizar` limitado al rol) y revocación del TP4. | `FORBIDDEN` para rol propio, `BAD_USER_INPUT` para entrada inválida, `NOT_FOUND` para un ID válido inexistente. CA-7, CA-17. |
| Cambio personal de contraseña | Mutation `cambiarContrasenaPropia`. Toma el ID de la sesión, valida el formato y el máximo de 72 bytes UTF-8, actualiza el hash y revoca las sesiones y tokens del usuario. Devuelve `true` y el cliente retorna al login. | Cualquier sesión válida con CSRF | `services/usuarios.service.ts` (`cambiarPassword` y validación), `middleware/sesion.ts` y `middleware/csrf.ts`. | `BAD_USER_INPUT` para contraseña inválida. CA-17. |
| Herramienta de conectividad | Mutation `probarConexion`. Devuelve `true` si el destino permitido responde y `false` cuando la comprobación válida concluye sin respuesta. El panel muestra el estado de conectividad. | `ADMIN` con CSRF | Extraer la comprobación restringida de `routes/admin.routes.ts` con destinos permitidos, ejecución de argumentos separados y tiempo máximo. | `BAD_USER_INPUT` para destino rechazado. Los fallos inesperados usan el error genérico. CA-7, CA-8. |
| Token para formularios y subida | Query `csrfToken`. Devuelve `String!` ligado al contexto anónimo o a la sesión y con `Cache-Control: no-store`. El cliente lo envía en `X-CSRF-Token`. | Mismo origen, sesión opcional | `middleware/csrf.ts` (cookies de contexto, emisión y validación). | `FORBIDDEN` ante rechazo de origen o token exigido. CA-1 y 002 CA-4. |
| Subida de imágenes en Productos | REST `POST /api/admin/imagenes` con JSON `{ nombre, contenidoBase64 }`. Devuelve JSON con `url`, `bytes` y `mensaje`. El cliente común maneja esta excepción. | `ADMIN`, origen permitido y CSRF | Validador de tipo, contenido y tamaño de la subida en `routes/admin.routes.ts`. | HTTP `400`, `401`, `403`, `413` o `415` según el rechazo. CA-1, V32 y 002 CA-3. |

El diagnóstico del servidor se retira de la interfaz y de la API. La baja de reseñas queda fuera del contrato porque carece de pantalla y de requisito en la consigna. Los filtros y el carrito siguen siendo estado local de la interfaz. La API expone las lecturas y escrituras de negocio de la matriz.

`contexto.ts` lee la sesión desde la cookie y crea una vista tipada del usuario o `null`, DataLoaders y acceso acotado a sesión y respuesta HTTP. Las guardias se ejecutan antes de consultar datos protegidos. El error de un campo nullable como `Pedido.cliente` anula ese campo. En `Mesa.pedidos: [Pedido!]!`, el error se propaga hasta `Pedido.mesa`, la relación nullable más cercana en esa selección. Una mesa nula por retiro se devuelve sin ese error.

### Servicios, Zod y DataLoader

Los resolvers convierten argumentos, validan mutaciones con Zod, verifican permisos y llaman a funciones tipadas del dominio. Las transacciones, búsqueda parametrizada, precios y validaciones de persistencia viven en servicios. La fábrica de app propuesta recibe acceso a datos y configuración por parámetros para que producción use PostgreSQL y las pruebas usen sus propias conexiones.

Crear loaders por petición para productos por ID, mesas por ID e ítems por ID de pedido. Una consulta por lote devuelve resultados en el orden de las claves. Para peticiones de `Mesa.pedidos`, incluir estado y parámetros de página en la clave si se usa caché. Aplicar autorización antes de cargar relaciones sensibles y actualizar el caché de la petición si una mutación modifica entidades ya cargadas.

### Errores públicos

| `extensions.code` | Cuándo aplica |
|---|---|
| `BAD_USER_INPUT` | Entrada inválida, Zod, mesa o producto inexistente al crear, transición prohibida por regla de dominio. |
| `NOT_FOUND` | Entidad inexistente cuando la operación exige encontrarla. En `pedido(id)`, conservar `data.pedido: null` y el error con su código. El detalle público de producto inexistente devuelve `null` sin error. |
| `UNAUTHENTICATED` | Operación o campo que requiere sesión válida. |
| `FORBIDDEN` | Rol insuficiente, acción prohibida a esa identidad o rechazo de origen/CSRF. |
| `TOO_MANY_REQUESTS` | Límite de intentos de login o de alias, profundidad o costo de la operación. |
| `INTERNAL_SERVER_ERROR` | Excepción inesperada. Mensaje genérico en castellano. |

El [transporte 002](../002-endpoint/spec.md) define los errores HTTP anteriores a la ejecución. Un cuerpo GraphQL superior a 100 KiB devuelve HTTP `413`, mensaje en castellano y `errors[].extensions.code=BAD_USER_INPUT`. El cliente interpreta el sobre GraphQL cuando está presente. Los errores esperados conservan su código al pasar por `formatError`.

### Seguridad y datos de prueba

Mantener las 24 correcciones heredadas. El contexto conserva sesión y atributos de cookie. Zod, SQL parametrizado, privilegios mínimos, renderizado de texto y guardias se mantienen en sus capas. Habilitar `csrfPrevention` de Apollo y adaptar el control de origen y el token sincronizado del TP4. Validar el token antes de ejecutar una operación seleccionada que incluya mutaciones distintas de `login`. Las consultas y una operación que ejecute sólo `login` usan JSON y control de origen. La subida exige el mismo origen y token. El cliente vuelve a consultar `csrfToken` antes de la siguiente escritura tras un cambio de sesión.

| Control del CA-10 | Resultado observable esperado | Prueba en la suite de seguridad |
|---|---|---|
| [V25 · Introspección](../025-introspeccion/spec.md) | En producción se devuelve un error sin datos del esquema y la ruta no sirve una interfaz interactiva. | HTTP con configuración de producción y una lectura legítima de control. |
| [V26 · Alias e intentos de login](../026-alias-y-login/spec.md) | El exceso de alias da `TOO_MANY_REQUESTS` antes de los resolvers. Cada invocación admitida de login consulta el limitador, aun con alias dentro del tope. Al agotar el cupo, se conserva el mismo código. | Validación de documento y test del limitador con reloj y verificador de credenciales controlados. |
| [V27 · Profundidad](../027-profundidad/spec.md) | Una operación por encima de la profundidad máxima da `TOO_MANY_REQUESTS` antes de las lecturas. | Validar el borde permitido y el excedido con contador de acceso a datos. |
| [V28 · Costo y paginación](../028-complejidad/spec.md) | El costo excedido da `TOO_MANY_REQUESTS` antes de la ejecución. Un tamaño fuera del rango devuelve `BAD_USER_INPUT`. Las páginas válidas respetan el máximo y el orden. | Prueba de presupuesto con operaciones legítimas y prueba de paginación con datos de test. |
| [V29 · Batching](../029-batching/spec.md) | Un body con un arreglo de operaciones devuelve HTTP `400` con `BAD_USER_INPUT` y ninguna ejecución de resolver. | Supertest de la forma del body y de una operación individual admitida. |
| [V30 · Autorización por campo](../030-autorizacion-por-campo/spec.md) | `Mesa.pedidos`, `Pedido.cliente` y campos de edición de `Producto` aplican su guardia, con error de acceso y nulabilidad definida. Personal autorizado recibe los datos correspondientes. | `executeOperation` para los roles y comprobación de que el acceso protegido no se invoca ante el rechazo. CA-6, CA-14 y CA-15. |
| [V31 · Sugerencias](../031-sugerencias/spec.md) | Un nombre de campo inválido da un error en producción sin sugerir campos o tipos del SDL. | Validación con configuración de producción y comprobación del mensaje público. |
| [V32 · Tamaño del body](../032-tamano-body/spec.md) | Un cuerpo GraphQL de más de 100 KiB devuelve HTTP `413` con `BAD_USER_INPUT` antes de los resolvers. Una imagen válida dentro de 512 KiB decodificados sigue admitida aunque su JSON supere 100 KiB. | Supertest con conteo de resolvers y un directorio de subidas temporal. 002 CA-2 y CA-3. |

Unitarios con Vitest validan reglas y Zod. `executeOperation` valida resolvers con contextos controlados de anónimo, cliente, mozo, barista y admin. Supertest cubre cookie, método, CSRF, batching, tamaño y conteo de accesos a SQL. En E2E, dos recorridos con API real usan datos descartables y mutaciones de test para reset y seed. Las fixtures y las credenciales quedan inyectadas al entorno de test.

## Resultados medibles

- Cada CA referencia una tarea de prueba y un dueño de implementación. El equipo puede seguir su rojo y su verde en el historial.
- Catálogo y precio se prueban de forma independiente con los contratos comunes y datos aislados.
- El test HTTP de 1 y 20 pedidos registra conteo y agrupación de lecturas SQL y demuestra que cada relación evita lecturas por elemento. El presupuesto inicial se contrasta con la medición real en 011.
- Las verificaciones académicas al cierre son `npm test`, `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`.

## Decisiones del contrato

El equipo revisó P-01 a P-08 en la PR documental, integrada con el merge `9421a0e`. El commit `060d6fb`, integrado con `7506c79`, aclaró en CA-3 que PostgreSQL conserva `abierto` y GraphQL proyecta `PENDIENTE`. Los cambios de firma, nulabilidad, permisos o resultados compartidos se acuerdan en la revisión del contrato. [Plan general](../../docs/PLAN-TP-FINAL.md#decisiones-para-el-equipo) · [PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [PR #16](https://github.com/CivitasTFI/cafeteria-origen/pull/16)

| ID | Decisión revisada |
|---|---|
| P-01 | SDL de referencia y extensiones de esta spec. Detalle de producto inexistente nullable sin error. Pedido inexistente nullable con `NOT_FOUND`. |
| P-02 | Número de mesa como PK, FK nullable para retiro e inventario de datos históricos previo a la migración. |
| P-03 | Roles de la matriz y transiciones del dominio. `ADMIN` puede marcar `ENTREGADO` desde el panel. |
| P-04 | Paridad de la matriz y token sincronizado para escrituras. La subida conserva la excepción REST. |
| P-05 | UTC, rango de reporte semiabierto, pesos enteros con revisión previa de datos y exclusión de cancelados de las ventas. |
| P-06 | Página de 20 por defecto y máximo 50, profundidad 6, máximo 5 alias, batching deshabilitado y límite de 100 KiB. Medición SQL con datos reales de test. |
| P-07 | PostgreSQL local dedicado a pruebas sin Docker, con fixtures y bases separadas de integración y E2E. |
| P-08 | Spec Kit 1.4.6 genérico, PRs revisadas hacia `main` y consigna vinculada a la revisión documental. |
