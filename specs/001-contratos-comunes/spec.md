# Especificación 001 — Contratos comunes

**Feature Branch**: `docs/planificacion-tp-final`

**Created**: 2026-12-01

**Status**: Borrador. Pendiente de aprobación del equipo.

**Input**: Consigna `TP_final_GraphQL.pdf`, auditoría del TP4 y [plan general](../../docs/PLAN-TP-FINAL.md).

## Escenarios y pruebas

### US1 — Implementar módulos contra un contrato común (P1)

Como integrante del equipo, quiero desarrollar y probar mi módulo con los mismos tipos, reglas y errores que los demás. La base común y los datos aislados permiten desarrollar y verificar catálogo y precio de forma independiente de pedidos, identidad y frontend.

- **CA-1**. **Dado** el SDL aprobado y una app de test, **cuando** se validan los tipos generados y se ejecutan operaciones legítimas, **entonces** la API de negocio responde por `POST /graphql`, rechaza otros métodos y conserva la subida de imágenes y el healthcheck REST aprobados.
- **CA-2**. **Dado** un producto con precio calculado y un pedido con precio unitario persistido, **cuando** se piden sus importes y fecha, **entonces** el precio refleja `calcularPrecio()`, el subtotal refleja el precio histórico y la fecha se expresa en ISO 8601 según la política ratificada.
- **CA-3**. **Dado** un pedido de 1–20 ítems con cantidades enteras de 1–20, **cuando** se crea con una mesa existente o sin mesa, **entonces** se guarda íntegramente en `PENDIENTE` con total de servidor y `mesa: null` para retiro. Una cantidad fuera de rango, una mesa inexistente o un producto inexistente da `BAD_USER_INPUT` sin escrituras parciales.
- **CA-4**. **Dado** un pedido en un estado válido, **cuando** personal autorizado solicita el siguiente estado, **entonces** el servicio permite sólo las transiciones definidas y las aplica atómicamente. Un salto, reintento inválido o cancelación fuera de `PENDIENTE` da `BAD_USER_INPUT`.

### US2 — Separar acceso público, sesión y funciones del personal (P1)

Como usuario, quiero acceder a lo permitido por mi sesión y recibir errores comprensibles sin acceso a datos de otros ámbitos.

- **CA-5**. **Dado** un visitante sin sesión, **cuando** consulta el catálogo, el seguimiento por ID o las reseñas públicas, **entonces** recibe la proyección pública. Un producto inexistente con ID válido devuelve `null`. Para pedido inexistente se aplica la política P-01. Las consultas administrativas exigen sesión y rol.
- **CA-6**. **Dado** un pedido público que tiene mesa, **cuando** el cliente solicita una relación sensible dentro de esa mesa, **entonces** la guardia del campo aplica la política de la cola y devuelve `UNAUTHENTICATED` sin sesión o `FORBIDDEN` con rol insuficiente. Los datos protegidos quedan fuera de la respuesta.
- **CA-7**. **Dado** un usuario con sesión, **cuando** ejecuta una operación de reseñas o administración reservada, **entonces** la respuesta refleja los permisos definidos. Una reseña válida tiene autor de sesión, texto original de 1–500 caracteres y puntaje 1–5. Un administrador que solicita cambiar su propio rol recibe `FORBIDDEN`. Al cerrar sesión se revoca el contexto anterior y `yo` vuelve a `null`.
- **CA-8**. **Dada** una entrada inválida o una excepción interna en un resolver, **cuando** GraphQL retorna `errors`, **entonces** los errores previstos tienen código estable y mensaje en castellano. El fallo inesperado usa `INTERNAL_SERVER_ERROR` con mensaje genérico, sin datos internos.

### US3 — Verificar seguridad, UI y rendimiento al integrar (P1)

Como revisor, quiero comprobar los contratos con resultados reproducibles y una comprobación real de consultas SQL.

- **CA-9**. **Dado** un conjunto de 20 pedidos con ítems, productos y mesas y una sesión autorizada, **cuando** se solicitan esas relaciones, **entonces** se ejecutan lecturas en lote dentro del presupuesto acordado y los loaders mantienen resultado, orden y permisos sin compartir caché entre peticiones.
- **CA-10**. **Dada** la configuración de producción, **cuando** se ejercita cada límite o restricción de GraphQL en su prueba autorizada, **entonces** se aplica el control correspondiente antes de devolver datos protegidos o iniciar trabajo innecesario. Las operaciones válidas de catálogo y barra siguen dentro de los límites.
- **CA-11**. **Dada** una operación nombrada enviada desde el sitio o el panel, **cuando** el servidor responde con `errors` aun con HTTP 200, **entonces** el cliente común interpreta el código y muestra el mensaje como texto. El estado de la pantalla, los filtros y el carrito se conservan ante el rechazo.
- **CA-12**. **Dado** un checkout con sus dependencias instaladas y sin Docker, **cuando** se ejecuta `npm test`, **entonces** los unitarios, resolvers y pruebas HTTP usan datos aislados. En Playwright, `resetear` y `sembrar` preparan la base de test. Ambas operaciones quedan fuera del esquema de producción.

## Requisitos y contratos

### SDL compartido

El siguiente fragmento toma como referencia el SDL académico. Las extensiones para paginación y paridad del panel requieren aprobación. Las operaciones de negocio se nombran en camelCase y en castellano. Los enum se expresan en mayúsculas. Los documentos del cliente tienen nombre y envían entradas con variables.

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
```

- **IDs y variedades**. Propuesta de representar IDs de entidades como cadenas en el cliente y convertirlos a claves validadas del dominio. Mapear `espresso` a `EXPRESO`. Las variedades proyectan nombre y nota de origen. Pastelería admite variedad, tamaño y gramos nulos.
- **Mesas y relaciones**. Propuesta de tabla `mesas` con PK y número único, FK nullable `pedidos.mesa_id` y catálogo inicial definido. `mesaId` identifica la mesa y se valida contra el catálogo. El equipo debe acordar cómo compatibilizar valores legacy de `pedidos.mesa`. Los ítems conservan ID de producto y precio unitario al comprar. Los detalles históricos deben poder referenciar productos desactivados.
- **Estado y transacción**. `PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO`. `CANCELADO` sólo desde `PENDIENTE`. Los servicios validan las transiciones y las aplican en la misma operación que verifica el estado anterior. Una petición de creación persiste pedido e ítems dentro de la misma transacción.
- **Fechas e importes**. Propuesta de emitir UTC en ISO 8601, validar fechas antes de consultar y usar un límite superior exclusivo para rangos del reporte. Precios y totales se expresan en pesos enteros conforme al SDL. Revisar decimales históricos y límites de `Int` antes de aprobar conversiones. Subtotales y totales se calculan en el servicio con los importes correspondientes.

### Sesión y autorización

| Operación o campo | Acceso según la consigna y propuesta de composición |
|---|---|
| `productos`, `producto`, `pedido`, `resenas`, `crearPedido` | Público. El seguimiento devuelve sólo la proyección acordada del pedido. `yo` devuelve un usuario público o `null`. |
| `login`, `logout`, `crearResena` | Login con rechazo uniforme, logout con revocación y reseña con sesión. El autor de reseña se deriva de la sesión. |
| `pedidos`, `Mesa.pedidos` | `BARISTA`, `MOZO` y `ADMIN`, a ratificar según el SDL. Cada resolver verifica su acceso. |
| `cambiarEstadoPedido` | `BARISTA` y `ADMIN`, a ratificar. El servicio verifica la transición. |
| `usuarios`, `cambiarRol`, `reportePorOrigen`, `probarConexion` | `ADMIN`. Cambio de rol propio prohibido. Mantener salida pública sin credenciales. |
| `POST /api/admin/imagenes` | `ADMIN`, validaciones de subida del TP4 y control de origen y CSRF. |

`contexto.ts` lee la sesión desde la cookie y crea una vista tipada del usuario o `null`, DataLoaders y acceso acotado a sesión y respuesta HTTP. El contrato de sesión debe cubrir coherencia tras login, logout y cambios de rol. El helper de autorización distingue ausencia de sesión de rol insuficiente. Documentar el comportamiento de dato parcial al fallar un campo no nullable.

### Servicios, Zod y DataLoader

Los resolvers convierten argumentos, validan mutaciones con Zod, verifican permisos y llaman a funciones tipadas del dominio. Las transacciones, búsqueda parametrizada, precios y validaciones de persistencia viven en servicios. La fábrica de app propuesta recibe acceso a datos y configuración por parámetros para que producción use PostgreSQL y las pruebas usen sus propias conexiones.

Crear loaders por petición para productos por ID, mesas por ID e ítems por ID de pedido. Una consulta por lote devuelve resultados en el orden de las claves. Para peticiones de `Mesa.pedidos`, incluir estado y parámetros de página en la clave si se usa caché. Aplicar autorización antes de cargar relaciones sensibles y actualizar el caché de la petición si una mutación modifica entidades ya cargadas.

### Errores públicos

| `extensions.code` | Cuándo aplica |
|---|---|
| `BAD_USER_INPUT` | Entrada inválida, Zod, mesa o producto inexistente al crear, transición prohibida por regla de dominio. |
| `NOT_FOUND` | Entidad inexistente cuando la operación exige devolverla. Propuesta para pedido inexistente, sujeta a P-01. El producto inexistente devuelve `null` en su consulta de detalle. |
| `UNAUTHENTICATED` | Operación o campo que requiere sesión válida. |
| `FORBIDDEN` | Rol insuficiente o acción prohibida a esa identidad. |
| `TOO_MANY_REQUESTS` | Límite de intentos de login o de costo de operación. |
| `INTERNAL_SERVER_ERROR` | Excepción inesperada. Mensaje genérico en castellano. |

El transporte define errores HTTP como método inválido y body por encima del máximo. El cliente interpreta el sobre GraphQL cuando está presente. Los errores esperados conservan su código al pasar por `formatError`.

### Seguridad y datos de prueba

Mantener las 24 correcciones heredadas. El contexto conserva sesión y atributos de cookie. Zod, SQL parametrizado, privilegios mínimos, renderizado de texto y guardias se mantienen en sus capas. En GraphQL se habilita `csrfPrevention`; la política de token sincronizado y origen se acuerda en P-04. La subida validada conserva su protección y parser.

| Controles | Contrato de integración |
|---|---|
| V25 y V31 | En producción, deshabilitar introspección y herramientas interactivas, omitir sugerencias y ocultar detalles internos. |
| V26 | Aplicar presupuesto de alias y contar intentos dentro del flujo de autenticación. |
| V27 y V28 | Aplicar límites de profundidad y costo y paginar listas con topes acordados. |
| V29 y V32 | Propuesta de batching HTTP deshabilitado y parser GraphQL de 100 KiB. La subida REST conserva su tamaño específico. |
| V30 | Roles en raíces y campos sensibles, incluida la relación de mesa a pedidos. |

Unitarios con Vitest validan reglas y Zod. `executeOperation` valida resolvers con contextos controlados de anónimo, cliente, mozo, barista y admin. Supertest cubre cookie, método, CSRF, batching, tamaño y conteo de accesos a SQL. En E2E, dos recorridos con API real usan datos descartables y mutaciones de test para reset y seed. Las fixtures y las credenciales quedan inyectadas al entorno de test.

## Resultados medibles

- Cada CA referencia una tarea de prueba y un dueño de implementación. El equipo puede seguir su rojo y su verde en el historial.
- Catálogo y precio se prueban de forma independiente con los contratos comunes y datos aislados.
- Un test HTTP con 20 pedidos registra el total real de SQL y comprueba el límite aprobado.
- Las verificaciones académicas al cierre son `npm test`, `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`.

## Decisiones pendientes

Todas las propuestas se revisan en la PR documental. Los identificadores corresponden al [plan general](../../docs/PLAN-TP-FINAL.md#decisiones-para-el-equipo).

| ID | Propuesta a revisar |
|---|---|
| P-01 | Nombres y nulabilidad del esquema. `producto(id)` inexistente devuelve `null`; para `pedido(id)` se propone un campo nullable con `NOT_FOUND`. |
| P-02 | FK nullable para mesas, identidad frente al número visible, seed y migración de mesas, estados y datos legacy. |
| P-03 | Matriz de roles, acceso por campo, forma de completar `ENTREGADO` y reparto de responsabilidades. |
| P-04 | Campos y mutaciones para paridad del panel, baja de reseñas y token sincronizado en mutaciones y subida REST. |
| P-05 | UTC y semántica de rangos, precisión y desborde de importes, y tratamiento de cancelados en reportes. |
| P-06 | Paginación, presupuestos globales, rechazo de batching, límite de tamaño y presupuesto SQL medible. |
| P-07 | PGlite en memoria o PostgreSQL local de test y separación de fixtures de integración y E2E. |
| P-08 | Ramas, integración a `main`, versión de Spec Kit y publicación del PDF. |
