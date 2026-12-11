# Especificación 006 — Seguimiento de pedidos

**Feature Branch**: `feature/006-seguimiento`

**Creada**: 2026-12-06

**Estado** — APROBADO.

**Entrada** — F5 del [Plan del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones) y contratos de [001 — Contratos comunes](../001-contratos-comunes/spec.md).

## Alcance y dependencias

Esta funcionalidad permite que cualquier visitante consulte por ID el estado y el resumen público de un pedido confirmado: sus ítems, cantidades, subtotales, total, fecha y mesa, si tiene una. Un pedido para retirar se muestra con `mesa: null`. El acceso público no habilita la lectura de datos reservados al personal.

La funcionalidad depende de la creación y persistencia de pedidos de 005 y reutiliza el contrato compartido de lectura de 001. Los cambios de estado y las listas de pedidos para el personal pertenecen a 007. La medición comparativa de consultas con 1 y 20 pedidos pertenece a 011; esta spec cubre que el detalle use el contrato de lecturas por lote y preserve la proyección y el orden de sus relaciones.

Los contratos compartidos de 001 y las decisiones aplicables de 005 están aprobados. Esta spec implementa la consulta aprobada `Query.pedido` y sincroniza su firma en el SDL fuente, sin redefinir los contratos compartidos. El campo `Pedido.cliente` debe estar sincronizado desde 001/005 antes de iniciar la implementación de 006.

## Clarifications

### Session 2026-12-11

- Q: ¿Cómo debe quedar reflejada en la spec 006 la diferencia entre el SDL aprobado en 001 y `src/graphql/schema.graphql`, que todavía no define la consulta `pedido` ni el campo `Pedido.cliente`? → A: 006 agrega `pedido(id: ID!): Pedido` al SDL; `Pedido.cliente: String` sigue siendo el contrato de 001 y debe sincronizarse desde 001/005 antes de implementar 006.

## Escenarios y criterios de aceptación

### US1 — Consultar el detalle público de un pedido (P1)

Como visitante que acaba de confirmar un pedido, quiero consultarlo por su identificador para conocer si está pendiente, en preparación, listo o entregado, y revisar qué pedí y dónde lo recibiré.

**Prioridad**: Es el recorrido F5 y permite al comprador consultar el resultado de una creación válida de 005 sin necesitar una cuenta.

**Prueba independiente**: Con pedidos de prueba de mesa y de retiro, consultar cada ID como visitante y comprobar el estado y todos los campos públicos del detalle.

- **CA-1**. **Dado** un pedido existente y un contexto anónimo o autenticado con cualquier rol, **cuando** consulta `pedido(id)` con un ID válido sin seleccionar campos protegidos, **entonces** recibe su identificador, estado, ítems con cantidades y subtotales, total y fecha; la consulta no requiere sesión y se ejecuta con HTTP `200`.
- **CA-2**. **Dado** un pedido existente asociado a una mesa, **cuando** un visitante consulta su detalle seleccionando `mesa`, **entonces** recibe la mesa con su identificador y número. **Dado** un pedido para retirar, **cuando** consulta el mismo campo, **entonces** recibe `mesa: null` sin error.
- **CA-3**. **Dado** un pedido existente con uno o más ítems, **cuando** un visitante consulta `items.producto`, **entonces** cada ítem conserva la cantidad y el subtotal del pedido y muestra los datos públicos del producto asociado, incluso si ese producto dejó de ofrecerse en el catálogo después de la compra.

### US2 — Manejar IDs inválidos y datos sensibles (P1)

Como visitante o integrante del personal, quiero que un ID incorrecto o la solicitud de un dato reservado tenga una respuesta clara, sin ocultar el resto del detalle que sí puedo consultar.

**Prioridad**: El contrato de errores distingue una entrada mal formada de un pedido que no existe y limita los datos del cliente a la autorización administrativa.

**Prueba independiente**: Consultar con un ID mal formado, uno válido que no existe y la selección de `cliente` con contextos anónimo, de cliente autenticado y de administrador.

- **CA-4**. **Dado** un ID con formato inválido, **cuando** se ejecuta `pedido(id)`, **entonces** `data.pedido` es `null`, `errors[].extensions.code` es `BAD_USER_INPUT` y HTTP es `200`. **Dado** un ID válido que no corresponde a un pedido, **cuando** se ejecuta la consulta, **entonces** `data.pedido` es `null`, `errors[].extensions.code` es `NOT_FOUND` y HTTP es `200`.
- **CA-5**. **Dado** un pedido existente y una selección de `Pedido.cliente`, **cuando** consulta un usuario anónimo, **entonces** `data.pedido.cliente` es `null` y el error tiene `extensions.code=UNAUTHENTICATED`; **cuando** consulta un usuario con rol `CLIENTE`, `BARISTA` o `MOZO`, **entonces** el campo es `null` y el error tiene `extensions.code=FORBIDDEN`; **cuando** consulta un `ADMIN`, **entonces** recibe el nombre conservado al crear el pedido, o `null` si no se informó. En los casos sin permiso, el objeto `pedido` y los demás campos públicos seleccionados permanecen disponibles.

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
- **RF-005**: La raíz `Query.pedido` y sus campos públicos son accesibles sin sesión para todos los roles. `Pedido.cliente` sólo se revela a `ADMIN`; sin sesión el campo es `null` con `UNAUTHENTICATED` y para `CLIENTE`, `BARISTA` y `MOZO` es `null` con `FORBIDDEN`, sin anular el pedido ni sus campos públicos.
- **RF-006**: Un ID mal formado devuelve `data.pedido: null` con `BAD_USER_INPUT`. Un ID válido sin pedido correspondiente devuelve `data.pedido: null` con `NOT_FOUND`. Ambas son respuestas de ejecución GraphQL con HTTP `200`.
- **RF-007**: Las relaciones se resuelven según el contrato de lecturas en lote de 001: los resultados mantienen el orden de las claves solicitadas y el estado de loaders y caché no se comparte entre peticiones.
- **RF-008**: Los errores esperados tienen mensaje en castellano y código estable. Una excepción inesperada se enmascara como `INTERNAL_SERVER_ERROR` con mensaje genérico y sin detalles internos.

### SDL

Esta funcionalidad reutiliza los tipos y nulabilidades aprobados en 001. El SDL actual ya define `Mesa`, `ItemPedido` y `Pedido`, pero todavía no define la consulta `pedido` ni el campo `Pedido.cliente`. 006 agrega la consulta raíz; la extensión nullable `Pedido.cliente: String` pertenece al contrato compartido de 001 y debe sincronizarse desde 001/005 en `src/graphql/schema.graphql` antes de implementar 006. El fragmento contractual relevante es:

```graphql
type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
type Mesa { id: ID!, numero: Int! }
type Pedido {
  id: ID!
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  creadoEn: String!
}
extend type Pedido { cliente: String }
extend type Query {
  pedido(id: ID!): Pedido
}
```

`Pedido.cliente` permanece nullable; ante un rechazo de autorización, el campo queda nulo y no se anula el objeto `Pedido` ni sus otros campos. `pedido(id)` mantiene un retorno nullable para representar un ID válido sin resultado. Las relaciones de cola (`Mesa.pedidos`) y la consulta de listas (`pedidos`) no forman parte del alcance de esta operación de seguimiento.

### Errores públicos

| Situación | `extensions.code` | Resultado esperado |
|---|---|---|
| ID de pedido con formato inválido | `BAD_USER_INPUT` | `data.pedido` es `null`; se informa una entrada inválida en castellano y la respuesta de ejecución usa HTTP `200`. |
| ID válido sin un pedido correspondiente | `NOT_FOUND` | `data.pedido` es `null`; la respuesta de ejecución usa HTTP `200`. |
| Selección de `Pedido.cliente` sin sesión | `UNAUTHENTICATED` | `data.pedido.cliente` es `null`; el objeto y los campos públicos seleccionados se conservan. |
| Selección de `Pedido.cliente` con rol `CLIENTE`, `BARISTA` o `MOZO` | `FORBIDDEN` | `data.pedido.cliente` es `null`; el objeto y los campos públicos seleccionados se conservan. |
| Excepción inesperada al consultar el detalle o sus relaciones | `INTERNAL_SERVER_ERROR` | Mensaje genérico en castellano; no se exponen trazas ni datos internos. |

Los errores de validación y autorización que ocurren durante la ejecución GraphQL usan HTTP `200`, de acuerdo con 001. Los rechazos de transporte previos a la ejecución siguen el contrato de 002.

### Entidades y permisos

- **Pedido**: registro confirmado identificado por ID, con estado, fecha, total y una mesa opcional.
- **Ítem de pedido**: referencia al producto vendido, su cantidad y subtotal histórico.
- **Producto**: información pública asociada a un ítem; la lectura histórica no depende de que el producto siga activo para nuevas ventas.
- **Mesa**: destino opcional del pedido; `null` representa retiro.
- **Cliente del pedido**: dato reservado que sólo puede leer un `ADMIN`.

| Elemento | Anónimo | `CLIENTE` | `BARISTA` | `MOZO` | `ADMIN` |
|---|---|---|---|---|---|
| Raíz `Query.pedido` y campos públicos del pedido | Permitido | Permitido | Permitido | Permitido | Permitido |
| Campo `Pedido.cliente` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Permitido |

La lectura de una mesa no habilita `Mesa.pedidos`, que conserva sus permisos propios.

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
