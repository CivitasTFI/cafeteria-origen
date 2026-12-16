# Especificación 007 — Cola de la barra y transiciones

**Creada**: 2026-12-11

**Estado** — APROBADO

**Entrada** — F6 del [Plan del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones), la [constitución](../../.specify/memory/constitution.md) y el contrato de [001 — Contratos comunes](../001-contratos-comunes/spec.md).

## Alcance y dependencias

Esta funcionalidad permite al personal autorizado consultar los pedidos pendientes y en preparación, y avanzar los pedidos por las transiciones previstas. Incluye la pantalla `barra.html` para el trabajo del barista y la acción administrativa de marcar como entregado. No cambia la creación de pedidos de 005 ni el seguimiento público por ID de 006.

La funcionalidad depende de los pedidos, mesas y estados definidos en 001 y 005, y de la sesión y los roles definidos en 001 y 009. Reutiliza las firmas aprobadas de `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido` y las sincroniza en `src/graphql/schema.graphql` con el contrato de 001, sin alterar tipos, nulabilidad ni comportamiento común. Cualquier cambio al contrato común debe acordarse primero en 001 y revisar las specs dependientes.

## Clarifications

### Session 2026-12-11

- Q: ¿Qué debe especificar 007 sobre las operaciones de cola que están en 001 pero todavía faltan en `src/graphql/schema.graphql`? → A: 007 agrega al SDL fuente `Query.pedidos`, `Mesa.pedidos` y `Mutation.cambiarEstadoPedido`, copiando exactamente firmas, tipos y nulabilidad de 001; no altera el contrato funcional.
- Q: ¿Qué rol debe poder cambiar un pedido de `PENDIENTE` a `CANCELADO` mediante `cambiarEstadoPedido`? → A: Sólo `ADMIN` puede cancelar pedidos en `PENDIENTE`; `BARISTA` no tiene esa acción.
- Q: ¿Qué debe mostrar `barra.html` mientras carga por primera vez y cuando una de las listas no tiene pedidos? → A: Muestra un estado de carga inicial, un mensaje vacío explícito por cada columna sin pedidos tras una respuesta exitosa, y el error visible si falla la primera carga.
- Q: ¿Debe `ADMIN` poder ejecutar también las dos transiciones de preparación que realiza `BARISTA`, o sólo marcar pedidos listos como entregados y cancelar pendientes? → A: `ADMIN` puede realizar todas las transiciones válidas (`PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO`) y cancelar sólo desde `PENDIENTE`; `BARISTA` sólo prepara hasta `LISTO`.

## Escenarios y pruebas

### US1 — Consultar y preparar pedidos en la barra (P1)

Como barista, quiero ver los pedidos pendientes y en preparación con sus ítems y mesa, para comenzar su preparación y marcarla como lista.

**Prioridad**: La cola operativa permite cumplir el recorrido F6 y llevar los pedidos confirmados hasta `LISTO`.

**Prueba independiente**: Con pedidos de prueba en ambos estados, consultar la cola con una sesión `BARISTA`, comprobar sus datos y avanzar un pedido por cada transición admitida.

**Criterios relacionados**: CA-1 a CA-4 y CA-8.

### US2 — Consultar pedidos y registrar su entrega (P1)

Como administrador, quiero consultar los pedidos listos y marcarlos como entregados, para cerrar el ciclo de atención.

**Prioridad**: La transición a `ENTREGADO` está asignada al panel administrativo en el contrato de 001.

**Prueba independiente**: Con un pedido `LISTO`, consultarlo como `ADMIN`, marcarlo entregado y comprobar el nuevo estado; repetir la mutación desde roles sin permiso.

**Criterios relacionados**: CA-2, CA-5 a CA-9.

### Criterios de aceptación

- **CA-1**. **Dado** que hay pedidos en estados `PENDIENTE` y `EN_PREPARACION`, **cuando** el personal autorizado consulta la cola, **entonces** recibe dos listas separadas por estado y cada pedido incluye ID, estado, fecha, mesa (si existe) e ítems con cantidad, subtotal y nombre del producto. Los pedidos conservan el orden común de más recientes primero y desempate estable por ID; la paginación respeta los límites de 001.
- **CA-2**. **Dado** un usuario de cualquiera de los cinco perfiles, **cuando** ejecuta `Query.pedidos` o solicita la relación `Mesa.pedidos`, **entonces** `BARISTA`, `MOZO` y `ADMIN` pueden consultar la cola; un anónimo recibe `UNAUTHENTICATED` y `CLIENTE` recibe `FORBIDDEN`. La autorización de `Mesa.pedidos` se aplica aunque se haya podido consultar el pedido y su mesa por un campo público.
- **CA-3**. **Dada** la pantalla de barra al iniciar su primera consulta, **cuando** espera la respuesta, **entonces** muestra un estado de carga. **Dado** que una respuesta válida no contiene pedidos para uno o ambos estados, **cuando** se muestran los resultados, **entonces** presenta un mensaje vacío explícito en cada columna sin pedidos y conserva la lista que sí tiene resultados. **Dada** una cola ya cargada, **cuando** se completa una consulta periódica válida, **entonces** actualiza ambas listas al menos cada 10 segundos sin duplicar pedidos entre estados. Si una consulta falla, conserva la última cola correcta y muestra el error como texto; si falla la primera consulta, muestra el error y no representa el resultado como una cola vacía válida.
- **CA-4**. **Dado** un pedido en `PENDIENTE` o `EN_PREPARACION`, **cuando** un `BARISTA` o `ADMIN` solicita su transición siguiente (`EN_PREPARACION` o `LISTO`, respectivamente), **entonces** el servidor aplica la transición válida y la respuesta incluye el pedido con su estado actualizado. La interfaz no mueve ni quita el pedido de la cola antes de confirmar el resultado.
- **CA-5**. **Dado** un pedido en `LISTO`, **cuando** un `ADMIN` solicita `ENTREGADO` desde el panel, **entonces** la transición se aplica y el panel muestra el estado actualizado. Un pedido que no está `LISTO` no se puede marcar como entregado.
- **CA-6**. **Dado** un pedido existente, **cuando** `BARISTA` o `ADMIN` solicita una transición que su rol puede ejecutar pero que no es válida desde el estado actual, **entonces** se devuelve `BAD_USER_INPUT` y el estado no cambia. **Dado** un `CLIENTE` o `MOZO` autenticado, o un `BARISTA` que solicita `ENTREGADO` o `CANCELADO`, **cuando** intenta cambiar el estado, **entonces** recibe `FORBIDDEN` y el pedido no cambia. `CANCELADO` sólo es válido desde `PENDIENTE` y sólo `ADMIN` puede solicitarlo; `barra.html` no ofrece una acción de cancelación.
- **CA-7**. **Dada** una mutación con un ID mal formado o con un ID válido que no corresponde a un pedido, **cuando** se intenta cambiar su estado, **entonces** el primero se rechaza con `BAD_USER_INPUT` y el segundo con `NOT_FOUND`; no se modifica ningún pedido.
- **CA-8**. **Dada** una consulta o mutación que devuelve un error de GraphQL, **cuando** la procesa `barra.html` o el panel administrativo, **entonces** la interfaz interpreta `errors[].extensions.code`, muestra un mensaje en castellano como texto y conserva los datos y controles actuales. Ante `TOO_MANY_REQUESTS` no inicia reintentos inmediatos; ante errores inesperados presenta un mensaje genérico sin detalles internos.
- **CA-9**. **Dado** un pedido en `PENDIENTE`, **cuando** un `ADMIN` solicita cambiarlo a `CANCELADO`, **entonces** la mutación devuelve el pedido actualizado y el estado queda `CANCELADO`. Si otro rol autenticado solicita esa transición, recibe `FORBIDDEN` y el pedido permanece `PENDIENTE`.

## Requisitos

### Requisitos funcionales

- **RF-001**: La cola presenta por separado los pedidos `PENDIENTE` y `EN_PREPARACION`, con los campos mínimos definidos en CA-1.
- **RF-002**: La lista acepta filtros por estado y mesa, y paginación con `limit` y `offset` según 001. Usa el orden común de pedidos recientes primero y desempata por ID de forma estable.
- **RF-003**: La pantalla `barra.html` consulta ambos estados en una operación nombrada, muestra carga durante la primera consulta, un mensaje vacío por cada lista vacía válida, y actualiza la cola cada 10 segundos. Una carga fallida no borra el último resultado correcto; si falla la primera, informa el error sin simular una respuesta vacía.
- **RF-004**: `BARISTA` puede avanzar `PENDIENTE` a `EN_PREPARACION` y `EN_PREPARACION` a `LISTO`. `ADMIN` puede realizar todas las transiciones válidas, incluidas las dos de preparación, avanzar `LISTO` a `ENTREGADO` desde el panel y cancelar sólo desde `PENDIENTE`. `MOZO` y `CLIENTE` no pueden cambiar estados.
- **RF-005**: Cada transición verifica el estado actual y el nuevo estado dentro de una operación atómica. Un rechazo o error no deja un cambio parcial ni un estado intermedio.
- **RF-006**: La raíz de cola y la relación `Mesa.pedidos` requieren roles autorizados. Cada campo anidado conserva su propia autorización: la consulta permitida de `Pedido.mesa` no concede acceso a `Mesa.pedidos`, y `Pedido.cliente` sigue reservado a `ADMIN` según 001.
- **RF-007**: El panel administrativo consulta pedidos listos y permite marcarlos como entregados. La pantalla de barra no ofrece la acción administrativa de entrega ni la cancelación.
- **RF-008**: Los errores previstos usan los códigos estables de esta spec y mensajes en castellano. Las excepciones internas se enmascaran como `INTERNAL_SERVER_ERROR`.
- **RF-009**: Las operaciones del navegador usan documentos GraphQL nombrados, estáticos y enviados con variables mediante el cliente común; no interpolan ni concatenan valores de usuario en el documento. Los datos del pedido, el estado, los filtros y los controles permanecen disponibles ante un rechazo.

### SDL y permisos

La funcionalidad **reutiliza el contrato y las firmas de 001**, pero agrega al SDL fuente las operaciones que aún faltan en `src/graphql/schema.graphql`. Es una sincronización de la fuente de verdad con el contrato aprobado, no un cambio funcional a 001. El siguiente fragmento resume las firmas de cola de 001, incluyendo los argumentos de paginación:

```graphql
extend type Query {
  pedidos(
    mesaId: Int
    estado: EstadoPedido
    limit: Int = 20
    offset: Int = 0
  ): [Pedido!]!
}

extend type Mesa {
  pedidos(
    estado: EstadoPedido
    limit: Int = 20
    offset: Int = 0
  ): [Pedido!]!
}

extend type Mutation {
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
}
```

Los tipos `EstadoPedido`, `Pedido`, `Mesa`, `ItemPedido` y `Producto` también se reutilizan de 001. La selección de la cola usa `Pedido.id`, `estado`, `creadoEn`, `mesa { numero }` e `items { cantidad subtotal producto { id nombre } }`. `Pedido.cliente` no es necesario para la cola y conserva su guardia administrativa de 001. La paginación usa `limit: 20` por defecto, con rango 1–50, y `offset: 0` por defecto, con rango no negativo; cualquier valor fuera de esos rangos devuelve `BAD_USER_INPUT`.

| Raíz, campo o relación | anónimo | `CLIENTE` | `BARISTA` | `MOZO` | `ADMIN` |
|---|---|---|---|---|---|
| `Query.pedidos` | `UNAUTHENTICATED` | `FORBIDDEN` | Permitido | Permitido | Permitido |
| `Mesa.pedidos` | `UNAUTHENTICATED` | `FORBIDDEN` | Permitido | Permitido | Permitido |
| Campos públicos de `Pedido` en la lista | No obtiene la lista protegida | No obtiene la lista protegida | Permitido tras autorizar la raíz | Permitido tras autorizar la raíz | Permitido tras autorizar la raíz |
| `Pedido.mesa`, `Mesa.numero`, `Pedido.items`, `ItemPedido.producto`, `ItemPedido.cantidad`, `ItemPedido.subtotal` | Públicos en una consulta de pedido permitida | Públicos en una consulta de pedido permitida | Permitidos | Permitidos | Permitidos |
| `Pedido.cliente` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido |
| `Mutation.cambiarEstadoPedido` | `UNAUTHENTICATED` | `FORBIDDEN` | Sólo las dos transiciones de preparación indicadas | `FORBIDDEN` | Todas las transiciones válidas |
| `BARISTA`: `PENDIENTE → EN_PREPARACION` y `EN_PREPARACION → LISTO` | — | — | Permitido | — | Permitido |
| `ADMIN`: `PENDIENTE → EN_PREPARACION`, `EN_PREPARACION → LISTO`, `LISTO → ENTREGADO`, `PENDIENTE → CANCELADO` | — | — | — | — | Permitido |

`ADMIN` puede ejecutar cualquier transición válida del ciclo; `BARISTA` puede preparar hasta `LISTO` y no puede entregar ni cancelar. `MOZO` y `CLIENTE` no pueden cambiar estados. La transición `PENDIENTE → CANCELADO` sólo está autorizada para `ADMIN`, y `barra.html` no ofrece una acción de cancelación.

### Operaciones y comportamiento de las interfaces

**`barra.html`** consume estas operaciones nombradas:

```graphql
query ColaBarra($limit: Int!, $offset: Int!) {
  pendientes: pedidos(estado: PENDIENTE, limit: $limit, offset: $offset) {
    id estado creadoEn
    mesa { numero }
    items { cantidad subtotal producto { id nombre } }
  }
  enPreparacion: pedidos(estado: EN_PREPARACION, limit: $limit, offset: $offset) {
    id estado creadoEn
    mesa { numero }
    items { cantidad subtotal producto { id nombre } }
  }
}

mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
}
```

La barra envía `limit` y `offset` como variables, muestra la mesa o indica retiro cuando `mesa` es `null`, y solicita los dos estados en la misma operación. El texto de las operaciones permanece estático: no se concatenan ni interpolan datos de pedido, filtros o usuario en el documento GraphQL; los valores se transmiten en `variables`. En la primera consulta muestra carga; cuando una respuesta correcta deja vacía una columna, comunica explícitamente que no hay pedidos en ese estado. Refresca cada 10 segundos. Un clic de preparación envía sólo `EN_PREPARACION`; un clic de pedido listo envía sólo `LISTO`. No incluye `cliente` ni otros campos reservados.

El panel `admin.html` usa una operación nombrada `PedidosListosParaEntrega` con `Query.pedidos(estado: LISTO, limit, offset)` y los campos mínimos `id`, `estado`, `creadoEn`, `mesa { numero }` e `items { cantidad producto { nombre } }`. Si no hay pedidos listos, muestra un estado vacío explícito. Para la acción de entrega usa `EntregarPedido($id: ID!)`, que llama a `cambiarEstadoPedido(id: $id, estado: ENTREGADO)` y solicita `id` y `estado`. El texto de esta operación también permanece estático y envía el ID sólo en `variables`. No se especifica un rediseño adicional del panel ni una acción visual para cancelar.

En ambas interfaces, los errores de ejecución de GraphQL pueden llegar con HTTP 200: se debe revisar `errors` y `extensions.code`, no sólo el estado HTTP. Un error muestra un mensaje comprensible como texto y no elimina filas ni cambia visualmente el estado. `UNAUTHENTICATED` informa que se requiere iniciar sesión; `FORBIDDEN` indica que la acción no está permitida. `BAD_USER_INPUT` y `NOT_FOUND` dejan el pedido visible hasta la siguiente consulta correcta. `TOO_MANY_REQUESTS` conserva la última lista y no dispara una petición inmediata. `INTERNAL_SERVER_ERROR` muestra un mensaje genérico, sin detalles del servidor.

### Errores públicos

| Situación | `extensions.code` | Resultado y respuesta de la interfaz |
|---|---|---|
| Estado, transición o paginación inválidos; ID con formato inválido | `BAD_USER_INPUT` | Rechazo en castellano; no cambia el estado. Se conserva la cola visible. |
| ID válido de pedido inexistente al cambiar estado | `NOT_FOUND` | Rechazo en castellano; no cambia otro pedido y la fila actual se conserva hasta una consulta válida. |
| Consulta de cola o mutación sin sesión | `UNAUTHENTICATED` | Se rechaza la raíz protegida; la UI informa que debe iniciarse sesión y conserva su contenido anterior. |
| Consulta de cola o mutación por `CLIENTE`, mutación por `MOZO`, transición a `ENTREGADO` o `CANCELADO` solicitada por `BARISTA`, o selección de `Pedido.cliente` por `CLIENTE`, `BARISTA` o `MOZO` | `FORBIDDEN` | Se rechaza la acción sin escritura; la UI informa que el rol no tiene permiso. |
| Selección de `Pedido.cliente` sin sesión | `UNAUTHENTICATED` | El campo queda `null` con error; el pedido y los demás campos seleccionados permanecen disponibles, conforme a 001. |
| La operación excede el presupuesto compartido de costo de 001/V28 | `TOO_MANY_REQUESTS` | No se ejecutan los resolvers; la UI conserva la última respuesta válida y no reintenta inmediatamente. |
| Excepción inesperada al listar o cambiar estado | `INTERNAL_SERVER_ERROR` | Mensaje genérico en castellano, sin trazas ni detalles internos; no se representa el cambio como exitoso. |
| Transición inválida por estado actual o condición de concurrencia | `BAD_USER_INPUT` | La operación no persiste el nuevo estado; el cliente conserva la lista y puede reconciliarla en el próximo refresco. |

Los errores de ejecución GraphQL usan HTTP `200`. Por la nulabilidad del SDL, un error en la raíz no anulable `Query.pedidos: [Pedido!]!` o `Mutation.cambiarEstadoPedido: Pedido!` propaga `data: null`. En cambio, un error al resolver `Mesa.pedidos: [Pedido!]!` se propaga hasta la relación anulable `Pedido.mesa`; los demás campos del pedido se conservan. `Pedido.cliente: String` es nullable: sin sesión queda `null` con `UNAUTHENTICATED`, y para `CLIENTE`, `BARISTA` o `MOZO` queda `null` con `FORBIDDEN`, sin anular el pedido. Las operaciones de escritura conservan la protección de origen y CSRF establecida por 001; su rechazo se informa con `FORBIDDEN`.

### Entidades clave

- **Pedido**: orden identificada por ID, con estado, fecha, ítems, total y mesa opcional.
- **Ítem de pedido**: producto, cantidad y subtotal histórico que se muestran en la cola.
- **Mesa**: destino opcional; una mesa ausente representa retiro.
- **Estado del pedido**: situación del flujo: `PENDIENTE`, `EN_PREPARACION`, `LISTO`, `ENTREGADO` o `CANCELADO`.
- **Usuario de personal**: cuenta con un rol que determina el acceso a la cola y las transiciones permitidas.

## Criterios de éxito

### Resultados verificables

- El 100 % de los pedidos de prueba en `PENDIENTE` y `EN_PREPARACION` aparece en su lista correspondiente, con sus ítems y destino correctos.
- Con consultas exitosas, un cambio de estado aparece en la barra dentro del siguiente intervalo de actualización de 10 segundos.
- El 100 % de las transiciones válidas por rol se aplica una sola vez; el 100 % de las transiciones inválidas deja el estado original intacto.
- El 100 % de los intentos de cada rol no autorizado recibe el código de permiso correspondiente y no cambia datos.
- Ante cualquier error, la interfaz conserva la última cola correcta y comunica el resultado sin exponer datos internos.

## Supuestos

- La spec implementa la política de lectura de 001: el acceso a las colas se limita a `BARISTA`, `MOZO` y `ADMIN`. `BARISTA` prepara pedidos hasta `LISTO`; `ADMIN` puede ejecutar todas las transiciones válidas, incluida la entrega, y cancelar sólo desde `PENDIENTE`.
- Se adopta el contrato común de paginación y ordenación de 001: límite por defecto 20, máximo 50, más recientes primero y desempate estable por ID.
- La cola de barra se refresca cada 10 segundos, tal como propone el plan general. Los errores no borran ni reemplazan la última respuesta válida.
- La cancelación sigue la regla de dominio de 001 (`PENDIENTE → CANCELADO`) y la autorización aclarada para esta funcionalidad: sólo `ADMIN`; no hay control de cancelación en la barra.
- Las pruebas y la implementación usan sesiones y datos aislados; el código y los tests quedaron integrados según [tasks.md](tasks.md) (T021–T037).
