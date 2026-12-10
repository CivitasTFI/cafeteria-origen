# Especificación 006 — Seguimiento de pedidos

**Feature Branch**: `feature/006-seguimiento`

**Creada**: 2026-12-06

**Estado** — APROBADO.

**Entrada** — F5 del [Plan del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones) y contratos de [001 — Contratos comunes](../001-contratos-comunes/spec.md).

## Alcance y dependencias

Esta funcionalidad permite que cualquier visitante consulte por ID el estado y el resumen público de un pedido confirmado: sus ítems, cantidades, subtotales, total, fecha y mesa, si tiene una. Un pedido para retirar se muestra con `mesa: null`. El acceso público no habilita la lectura de datos reservados al personal.

La funcionalidad depende de la creación y persistencia de pedidos de 005 y reutiliza el contrato compartido de lectura de 001. Los cambios de estado y las listas de pedidos para el personal pertenecen a 007. La medición comparativa de consultas con 1 y 20 pedidos pertenece a 011; esta spec cubre que el detalle use el contrato de lecturas por lote y preserve la proyección y el orden de sus relaciones.

Los contratos compartidos de 001 y las decisiones aplicables de 005 están aprobados. Esta spec aplica esos contratos y no los modifica.

## Escenarios y criterios de aceptación

### US1 — Consultar el detalle público de un pedido (P1)

Como visitante que acaba de confirmar un pedido, quiero consultarlo por su identificador para conocer si está pendiente, en preparación, listo o entregado, y revisar qué pedí y dónde lo recibiré.

**Prioridad**: Es el recorrido F5 y permite al comprador consultar el resultado de una creación válida de 005 sin necesitar una cuenta.

**Prueba independiente**: Con pedidos de prueba de mesa y de retiro, consultar cada ID como visitante y comprobar el estado y todos los campos públicos del detalle.

- **CA-1**. **Dado** un pedido existente y un visitante sin sesión, **cuando** consulta `pedido(id)` con un ID válido, **entonces** recibe su identificador, estado, ítems con cantidades y subtotales, total y fecha; la respuesta se ejecuta con HTTP `200`.
- **CA-2**. **Dado** un pedido existente asociado a una mesa, **cuando** un visitante consulta su detalle seleccionando `mesa`, **entonces** recibe la mesa con su identificador y número. **Dado** un pedido para retirar, **cuando** consulta el mismo campo, **entonces** recibe `mesa: null` sin error.
- **CA-3**. **Dado** un pedido existente con uno o más ítems, **cuando** un visitante consulta `items.producto`, **entonces** cada ítem conserva la cantidad y el subtotal del pedido y muestra los datos públicos del producto asociado, incluso si ese producto dejó de ofrecerse en el catálogo después de la compra.

### US2 — Manejar IDs inválidos y datos sensibles (P1)

Como visitante o integrante del personal, quiero que un ID incorrecto o la solicitud de un dato reservado tenga una respuesta clara, sin ocultar el resto del detalle que sí puedo consultar.

**Prioridad**: El contrato de errores distingue una entrada mal formada de un pedido que no existe y limita los datos del cliente a la autorización administrativa.

**Prueba independiente**: Consultar con un ID mal formado, uno válido que no existe y la selección de `cliente` con contextos anónimo, de cliente autenticado y de administrador.

- **CA-4**. **Dado** un ID con formato inválido, **cuando** se ejecuta `pedido(id)`, **entonces** la operación devuelve `errors[].extensions.code=BAD_USER_INPUT`. **Dado** un ID válido que no corresponde a un pedido, **cuando** se ejecuta la consulta, **entonces** devuelve `data.pedido: null`, `errors[].extensions.code=NOT_FOUND` y HTTP `200`.
- **CA-5**. **Dado** un pedido existente y una selección de `Pedido.cliente`, **cuando** consulta un visitante sin sesión, **entonces** el campo queda nulo por la propagación de nulabilidad y el error indica `UNAUTHENTICATED`; **cuando** consulta una sesión que no es `ADMIN`, **entonces** el error indica `FORBIDDEN`; **cuando** consulta un `ADMIN`, **entonces** recibe el nombre conservado al crear el pedido, o `null` si no se informó. En los casos sin permiso, los demás campos públicos del pedido permanecen disponibles.

### Casos límite

- El detalle de un pedido para retirar puede incluir `mesa: null` y no debe tratar esa ausencia como un pedido inexistente.
- Un pedido con múltiples ítems debe conservar la correspondencia entre cada producto, cantidad y subtotal y el orden de los ítems registrados.
- El pedido puede referir un producto que ya no está activo para nuevas ventas; su detalle histórico sigue disponible.
- Un error al resolver `cliente` no debe hacer inaccesibles los campos públicos del pedido; se aplica la nulabilidad acordada en 001.
- La carga de ítems, productos y mesa sigue el contrato compartido de lecturas por lote, con loaders y caché acotados a cada petición. La medición de cantidad de consultas para 1 y 20 pedidos se verifica en 011.

## Requisitos y contratos

### Requisitos funcionales

- **RF-001**: La consulta pública `pedido(id)` devuelve el pedido existente por su ID sin requerir sesión.
- **RF-002**: La proyección pública del pedido permite consultar estado, ítems, total, fecha y mesa. Cada ítem expone el producto asociado, la cantidad y el subtotal guardados para ese pedido.
- **RF-003**: La relación con mesa es opcional. La ausencia de mesa representa retiro y se devuelve como `null`.
- **RF-004**: El producto asociado a un ítem histórico se puede consultar aunque ya no esté disponible para nuevas ventas.
- **RF-005**: El campo `Pedido.cliente` sólo se revela a `ADMIN`; los errores de autorización respetan la nulabilidad y propagación definidas en 001.
- **RF-006**: Un ID mal formado se rechaza con `BAD_USER_INPUT`. Un ID válido sin pedido correspondiente se devuelve como `null` junto con `NOT_FOUND`.
- **RF-007**: Las relaciones se resuelven según el contrato de lecturas en lote de 001: los resultados mantienen el orden de las claves solicitadas y el estado de loaders y caché no se comparte entre peticiones.
- **RF-008**: Los errores esperados tienen mensaje en castellano y código estable. Una excepción inesperada se enmascara como `INTERNAL_SERVER_ERROR` con mensaje genérico y sin detalles internos.

### SDL

Esta funcionalidad **reutiliza el SDL de 001**. No agrega ni modifica tipos, campos ni operaciones. El fragmento relevante, reproducido para facilitar la revisión, es:

```graphql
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
extend type Pedido { cliente: String }

type Query {
  pedido(id: ID!): Pedido
}
```

`Pedido.cliente` corresponde a la extensión propuesta en 001 y permanece nullable para que un rechazo de autorización no elimine los demás datos del pedido. `pedido(id)` mantiene un retorno nullable para representar un ID válido sin resultado. Las relaciones de cola (`Mesa.pedidos`) y la consulta de listas (`pedidos`) no forman parte del alcance de esta operación de seguimiento.

### Errores públicos

| Situación | `extensions.code` | Resultado esperado |
|---|---|---|
| ID de pedido con formato inválido | `BAD_USER_INPUT` | Se informa una entrada inválida en castellano. |
| ID válido sin un pedido correspondiente | `NOT_FOUND` | `data.pedido` es `null`; la respuesta de ejecución usa HTTP `200`. |
| Selección de `Pedido.cliente` sin sesión | `UNAUTHENTICATED` | El campo protegido queda nulo según la propagación acordada; se conservan los campos públicos. |
| Selección de `Pedido.cliente` con sesión distinta de `ADMIN` | `FORBIDDEN` | El campo protegido queda nulo según la propagación acordada; se conservan los campos públicos. |
| Excepción inesperada al consultar el detalle o sus relaciones | `INTERNAL_SERVER_ERROR` | Mensaje genérico en castellano; no se exponen trazas ni datos internos. |

Los errores de validación y autorización que ocurren durante la ejecución GraphQL usan HTTP `200`, de acuerdo con 001. Los rechazos de transporte previos a la ejecución siguen el contrato de 002.

### Entidades y permisos

- **Pedido**: registro confirmado identificado por ID, con estado, fecha, total y una mesa opcional.
- **Ítem de pedido**: referencia al producto vendido, su cantidad y subtotal histórico.
- **Producto**: información pública asociada a un ítem; la lectura histórica no depende de que el producto siga activo para nuevas ventas.
- **Mesa**: destino opcional del pedido; `null` representa retiro.
- **Cliente del pedido**: dato reservado que sólo puede leer un `ADMIN`.

La consulta `pedido` es pública. Las guardias se aplican al campo sensible `Pedido.cliente`: la ausencia de sesión produce `UNAUTHENTICATED` y una sesión sin rol suficiente produce `FORBIDDEN`, conforme a la matriz de 001. La lectura de una mesa no habilita `Mesa.pedidos`, que conserva sus permisos propios.

## Resultados medibles y decisiones

### Resultados verificables

- El 100 % de las consultas con IDs existentes devuelve la proyección pública del pedido, incluidos sus ítems y el destino correcto como mesa o retiro.
- El 100 % de los IDs mal formados y válidos inexistentes devuelve, respectivamente, `BAD_USER_INPUT` y `NOT_FOUND` con la forma de respuesta especificada.
- El 100 % de las selecciones de `Pedido.cliente` aplica la regla de autorización por rol y conserva el resto del detalle público ante un rechazo.
- Las relaciones de productos, ítems y mesas respetan el contrato de lectura por lotes de 001. La evidencia de conteo SQL con 1 y 20 pedidos corresponde a 011.

### Decisiones y supuestos para revisión

- Se mantiene la propuesta P-01 de 001: un pedido válido inexistente produce `data.pedido: null` y `NOT_FOUND`; la respuesta GraphQL de ejecución usa HTTP `200`.
- Se asume que los identificadores de pedido aceptados son los que el dominio reconoce como válidos. El formato exacto se mantiene alineado con la validación compartida de IDs de 001 y 005.
- Se reutiliza el contrato de DataLoaders por petición de 001 para que la consulta de detalle y sus relaciones no compartan caché entre usuarios o peticiones.
- Esta spec no define una pantalla, formato de URL o mecanismo de envío del ID en el sitio; sólo especifica el resultado de la consulta por ID.
